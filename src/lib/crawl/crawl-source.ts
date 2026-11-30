import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/db/types';
import type { AlertInput, AlertResult } from '@/lib/alerts';
import { sanitizeText } from '@/lib/sanitize';
import {
  CrawlFetchError,
  decodeBody,
  isHtml,
  politeFetch,
  type FetchDeps,
  type FetchResult,
} from '@/lib/crawl/fetch';
import { contentHash, extractPage, fileExtOf, MAX_FILE_LINKS, type FileExt, type FileLink } from '@/lib/crawl/normalize';

// Crawl jednego źródła (docs/03 §1–3): fetch → normalizacja → hash → snapshot (gdy zmiana) →
// dokumenty + kolejka parse_doc → kolejka extract. Każdy błąd zapisany w source_runs (bez cichych awarii).

export const MAX_PAGES = 2; // brief F1: paginacja list — min. 2 strony
export const FAILURES_TO_ATTENTION = 5;

type Db = SupabaseClient<Database>;
type Source = Database['public']['Tables']['sources']['Row'];

export type CrawlDeps = {
  db: Db;
  fetch?: FetchDeps;
  /** Zapis surowego HTML do Storage; zwraca ścieżkę albo null (np. w testach). */
  storeRaw: (path: string, body: Uint8Array, contentType: string) => Promise<string | null>;
  alert: (a: AlertInput) => Promise<AlertResult>;
  now?: () => Date;
};

export type CrawlOutcome =
  | { kind: 'skipped'; reason: string }
  | { kind: 'unchanged'; runId: string; hash: string }
  | { kind: 'changed'; runId: string; hash: string; snapshotId: string; newDocuments: number }
  | { kind: 'document'; runId: string; documentId: string }
  | { kind: 'failed'; runId: string; error: string; failures: number };

export type PageCrawl = {
  pages: FetchResult[];
  title: string | null;
  text: string;
  truncatedText: boolean;
  hash: string;
  fileLinks: FileLink[];
  html: string;
};

/** Pobranie + normalizacja (bez zapisu) — wspólne dla crawlera i dry-run. */
export async function fetchAndNormalize(url: string, fetchDeps: FetchDeps = {}, maxPages = MAX_PAGES): Promise<PageCrawl | { document: FetchResult }> {
  const pages: FetchResult[] = [];
  const texts: string[] = [];
  const htmls: string[] = [];
  const links = new Map<string, FileLink>();
  let title: string | null = null;
  let next: string | null = url;

  while (next && pages.length < maxPages) {
    const res = await politeFetch(next, fetchDeps);
    if (res.status >= 400) {
      if (pages.length === 0) throw new CrawlFetchError(`HTTP ${res.status}: ${res.finalUrl}`, 'http', res.status);
      break; // kolejna strona paginacji niedostępna — zostajemy przy tym, co mamy
    }
    if (!isHtml(res.contentType)) {
      if (pages.length === 0) return { document: res };
      break;
    }
    pages.push(res);
    const html = decodeBody(res.bytes, res.contentType);
    htmls.push(html);
    const page = extractPage(html, res.finalUrl);
    if (pages.length === 1) title = page.title;
    texts.push(pages.length === 1 ? page.text : `--- strona ${pages.length} ---\n${page.text}`);
    for (const l of page.fileLinks) if (!links.has(l.url)) links.set(l.url, l);
    next = page.nextPageUrl;
  }

  const joined = texts.join('\n\n');
  const s = sanitizeText(joined);
  const text = s.kind === 'text' ? s.value : '';
  return {
    pages,
    title,
    text,
    truncatedText: s.kind === 'text' && s.truncated,
    hash: contentHash(text),
    fileLinks: [...links.values()].slice(0, MAX_FILE_LINKS),
    html: htmls.join('\n<!-- grantmonitor:page-break -->\n'),
  };
}

function extFromContentType(ct: string | null): FileExt | null {
  const t = (ct ?? '').toLowerCase();
  if (t.includes('application/pdf')) return 'pdf';
  if (t.includes('spreadsheetml')) return 'xlsx';
  if (t.includes('ms-excel')) return 'xls';
  if (t.includes('wordprocessingml')) return 'docx';
  if (t.includes('msword')) return 'doc';
  if (t.includes('zip')) return 'zip';
  return null;
}

function docFileType(ext: string | null): Database['public']['Tables']['documents']['Insert']['file_type'] {
  return ext && ['pdf', 'docx', 'doc', 'xlsx', 'xls', 'odt', 'ods', 'zip'].includes(ext) ? ext : 'other';
}

async function upsertDocuments(db: Db, sourceId: string, links: FileLink[], now: Date): Promise<string[]> {
  const newIds: string[] = [];
  for (const l of links) {
    const existing = await db.from('documents').select('id').eq('url', l.url).maybeSingle();
    if (existing.error) throw new Error(`documents select: ${existing.error.message}`);
    if (existing.data) {
      await db.from('documents').update({ last_seen_at: now.toISOString() }).eq('id', existing.data.id);
      continue;
    }
    const ins = await db
      .from('documents')
      .insert({ source_id: sourceId, url: l.url, title: l.text || null, file_type: docFileType(l.ext) })
      .select('id')
      .single();
    if (ins.error) {
      if (ins.error.code === '23505') continue; // równoległy crawl dodał ten sam URL
      throw new Error(`documents insert: ${ins.error.message}`);
    }
    newIds.push(ins.data.id);
  }
  return newIds;
}

async function enqueue(db: Db, queue: 'parse_doc' | 'extract', message: Record<string, string>) {
  const r = await db.rpc('queue_send', { p_queue: queue, p_message: message });
  if (r.error) throw new Error(`queue_send(${queue}): ${r.error.message}`);
}

export async function crawlSource(deps: CrawlDeps, sourceId: string): Promise<CrawlOutcome> {
  const { db } = deps;
  const now = (deps.now ?? (() => new Date()))();
  const src = await db.from('sources').select('*').eq('id', sourceId).maybeSingle();
  if (src.error) throw new Error(`sources select: ${src.error.message}`);
  const source: Source | null = src.data;
  if (!source) return { kind: 'skipped', reason: 'source_not_found' };
  if (source.status !== 'active' || !source.scope_approved) return { kind: 'skipped', reason: 'not_active_or_not_approved' };

  const run = await db.from('source_runs').insert({ source_id: source.id, started_at: now.toISOString() }).select('id').single();
  if (run.error) throw new Error(`source_runs insert: ${run.error.message}`);
  const runId = run.data.id;
  const nextCheck = new Date(now.getTime() + source.check_interval_minutes * 60_000).toISOString();

  try {
    const result = await fetchAndNormalize(source.url, deps.fetch);

    // Źródło wskazuje bezpośrednio na plik (np. harmonogram w XLSX/PDF)
    if ('document' in result) {
      const d = result.document;
      const url = new URL(d.finalUrl);
      const ids = await upsertDocuments(db, source.id, [{ url: url.href, text: source.name, ext: fileExtOf(url) ?? extFromContentType(d.contentType) }], now);
      const doc = await db.from('documents').select('id').eq('url', url.href).single();
      if (doc.error) throw new Error(`documents select: ${doc.error.message}`);
      for (const id of ids) await enqueue(db, 'parse_doc', { document_id: id });
      await db
        .from('source_runs')
        .update({ finished_at: new Date().toISOString(), http_status: d.status, bytes: d.bytes.byteLength, changed: ids.length > 0 })
        .eq('id', runId);
      await db
        .from('sources')
        .update({ last_checked_at: now.toISOString(), next_check_at: nextCheck, consecutive_failures: 0 })
        .eq('id', source.id);
      return { kind: 'document', runId, documentId: doc.data.id };
    }

    const last = await db
      .from('source_snapshots')
      .select('id, content_hash')
      .eq('source_id', source.id)
      .order('captured_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (last.error) throw new Error(`source_snapshots select: ${last.error.message}`);
    const changed = last.data?.content_hash !== result.hash;
    const firstPage = result.pages[0]!;
    const totalBytes = result.pages.reduce((n, p) => n + p.bytes.byteLength, 0);

    const newDocIds = await upsertDocuments(db, source.id, result.fileLinks, now);
    for (const id of newDocIds) await enqueue(db, 'parse_doc', { document_id: id });

    let snapshotId: string | null = null;
    if (changed) {
      const path = `${source.id}/${now.toISOString().replace(/[:.]/g, '-')}.html`;
      const storagePath = await deps.storeRaw(path, new TextEncoder().encode(result.html), 'text/html; charset=utf-8');
      const snap = await db
        .from('source_snapshots')
        .insert({
          source_id: source.id,
          run_id: runId,
          url: firstPage.finalUrl,
          captured_at: now.toISOString(),
          content_hash: result.hash,
          storage_path: storagePath,
          extracted_text: result.text,
        })
        .select('id')
        .single();
      if (snap.error && snap.error.code !== '23505') throw new Error(`source_snapshots insert: ${snap.error.message}`);
      if (snap.error) {
        // treść wróciła do wcześniejszej wersji (ten sam hash) — używamy istniejącego snapshotu
        const again = await db.from('source_snapshots').select('id').eq('source_id', source.id).eq('content_hash', result.hash).single();
        snapshotId = again.data?.id ?? null;
      } else {
        snapshotId = snap.data.id;
      }
      if (snapshotId) await enqueue(db, 'extract', { snapshot_id: snapshotId });
    }

    await db
      .from('source_runs')
      .update({
        finished_at: new Date().toISOString(),
        http_status: firstPage.status,
        bytes: totalBytes,
        content_hash: result.hash,
        changed,
      })
      .eq('id', runId);
    await db
      .from('sources')
      .update({
        last_checked_at: now.toISOString(),
        last_changed_at: changed ? now.toISOString() : source.last_changed_at,
        next_check_at: nextCheck,
        consecutive_failures: 0,
      })
      .eq('id', source.id);

    return changed && snapshotId
      ? { kind: 'changed', runId, hash: result.hash, snapshotId, newDocuments: newDocIds.length }
      : { kind: 'unchanged', runId, hash: result.hash };
  } catch (e) {
    const err = e instanceof CrawlFetchError ? e : null;
    const message = e instanceof Error ? e.message : String(e);
    const failures = source.consecutive_failures + 1;
    await db
      .from('source_runs')
      .update({
        finished_at: new Date().toISOString(),
        http_status: err?.status ?? null,
        error_code: err?.code ?? 'internal',
        error_message: message.slice(0, 2000),
      })
      .eq('id', runId);
    const toAttention = failures >= FAILURES_TO_ATTENTION;
    await db
      .from('sources')
      .update({
        last_checked_at: now.toISOString(),
        next_check_at: nextCheck,
        consecutive_failures: failures,
        ...(toAttention ? { status: 'needs_attention' as const } : {}),
      })
      .eq('id', source.id);
    if (toAttention) {
      await deps.alert({
        key: `source-needs-attention-${source.id}`,
        severity: 'warning',
        subject: `Źródło „${source.name}” — ${failures} błędów z rzędu`,
        body: `URL: ${source.url}\nOstatni błąd: ${message}\nStatus zmieniony na needs_attention.`,
        windowMinutes: 1440,
      });
    }
    return { kind: 'failed', runId, error: message, failures };
  }
}
