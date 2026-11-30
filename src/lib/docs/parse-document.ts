import 'server-only';
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/db/types';
import type { AlertInput, AlertResult } from '@/lib/alerts';
import { CrawlFetchError, politeFetch, type FetchDeps } from '@/lib/crawl/fetch';
import { sanitizeText } from '@/lib/sanitize';
import { chunkPages } from '@/lib/docs/chunk';
import { docxToText } from '@/lib/docs/docx';
import { pdfToPages } from '@/lib/docs/pdf';
import { xlsxToText } from '@/lib/docs/xlsx';
import { isPdf, isZip, safeUnzip, ZipLimitError } from '@/lib/docs/zip';

// Worker parse_doc (docs/03 §4): pobranie → Storage → tekst (PDF/DOCX/XLSX/ZIP) → sanitize → fragmenty → embeddingi.
// Skan PDF → parse_status='needs_ocr' (OCR przez Claude w kroku 4b). Formaty binarne doc/xls/odt/ods → 'skipped' z powodem.

type Db = SupabaseClient<Database>;
type Kind = 'pdf' | 'docx' | 'xlsx' | 'zip' | 'unsupported';
export const MAX_ZIP_FILES = 20;

export type ParseDeps = {
  db: Db;
  fetch?: FetchDeps;
  storeRaw: (path: string, body: Uint8Array, contentType: string) => Promise<string | null>;
  /** null = brak klucza Voyage — fragmenty bez embeddingów (alert, nie cisza) */
  embed: ((texts: string[], ref: { table: string; id: string }) => Promise<number[][]>) | null;
  alert: (a: AlertInput) => Promise<AlertResult>;
};

export type ParseOutcome =
  | { kind: 'done'; chunks: number; embedded: boolean; pages: number | null }
  | { kind: 'unchanged' }
  | { kind: 'needs_ocr'; pages: number }
  | { kind: 'skipped'; reason: string }
  | { kind: 'failed'; error: string; retry: boolean };

export function detectKind(bytes: Uint8Array, contentType: string, nameOrUrl: string): Kind {
  const ext = /\.([a-z0-9]{2,4})(?:$|[?#])/i.exec(nameOrUrl)?.[1]?.toLowerCase();
  const ct = contentType.toLowerCase();
  if (isPdf(bytes)) return 'pdf';
  if (isZip(bytes)) {
    if (ext === 'docx' || ct.includes('wordprocessingml')) return 'docx';
    if (ext === 'xlsx' || ct.includes('spreadsheetml')) return 'xlsx';
    // OOXML bez rozszerzenia — rozpoznanie po zawartości archiwum
    try {
      const names = Object.keys(safeUnzip(bytes, { filter: (n) => n === 'word/document.xml' || n === 'xl/workbook.xml' }));
      if (names.includes('word/document.xml')) return 'docx';
      if (names.includes('xl/workbook.xml')) return 'xlsx';
    } catch {
      /* zwykły ZIP */
    }
    return 'zip';
  }
  return 'unsupported';
}

async function extractPages(bytes: Uint8Array, kind: Kind, depth = 0): Promise<{ pages: string[]; needsOcr: boolean; pageCount: number | null }> {
  if (kind === 'pdf') {
    const r = await pdfToPages(bytes);
    return { pages: r.pages, needsOcr: r.needsOcr, pageCount: r.pages.length };
  }
  if (kind === 'docx') return { pages: [docxToText(bytes)], needsOcr: false, pageCount: null };
  if (kind === 'xlsx') return { pages: [xlsxToText(bytes).text], needsOcr: false, pageCount: null };
  if (kind === 'zip' && depth === 0) {
    const files = safeUnzip(bytes, { maxEntries: 200, filter: (n) => /\.(pdf|docx|xlsx)$/i.test(n) });
    const parts: string[] = [];
    let ocr = false;
    for (const [name, data] of Object.entries(files).slice(0, MAX_ZIP_FILES)) {
      const inner = await extractPages(data, detectKind(data, '', name), depth + 1).catch((e: Error) => ({
        pages: [`[błąd odczytu: ${e.message}]`],
        needsOcr: false,
        pageCount: null,
      }));
      ocr ||= inner.needsOcr;
      parts.push(`## [plik: ${name}]\n\n${inner.pages.join('\n\n')}`);
    }
    return { pages: parts, needsOcr: ocr && parts.length === 1, pageCount: null };
  }
  throw new Error('format nieobsługiwany');
}

export async function parseDocument(deps: ParseDeps, documentId: string): Promise<ParseOutcome> {
  const { db } = deps;
  const docRes = await db.from('documents').select('*').eq('id', documentId).maybeSingle();
  if (docRes.error) throw new Error(`documents select: ${docRes.error.message}`);
  const doc = docRes.data;
  if (!doc) return { kind: 'skipped', reason: 'document_not_found' };

  const fail = async (error: string, retry: boolean): Promise<ParseOutcome> => {
    await db.from('documents').update({ parse_status: retry ? 'pending' : 'failed', parse_error: error.slice(0, 2000) }).eq('id', doc.id);
    return { kind: 'failed', error, retry };
  };

  await db.from('documents').update({ parse_status: 'processing' }).eq('id', doc.id);

  let res;
  try {
    res = await politeFetch(doc.url, deps.fetch);
  } catch (e) {
    const err = e instanceof CrawlFetchError ? e : null;
    // timeout/sieć/DNS — ponów; blocked/robots — trwały błąd
    return fail(`${err?.code ?? 'internal'}: ${(e as Error).message}`, !err || ['timeout', 'network', 'dns'].includes(err.code));
  }
  if (res.status >= 400) return fail(`HTTP ${res.status}`, res.status >= 500 || res.status === 429);

  const sha = createHash('sha256').update(res.bytes).digest('hex');
  if (doc.sha256 === sha && doc.parse_status === 'done') {
    await db.from('documents').update({ parse_status: 'done', last_seen_at: new Date().toISOString() }).eq('id', doc.id);
    return { kind: 'unchanged' };
  }

  const kind = detectKind(res.bytes, res.contentType, res.finalUrl);
  const ext = kind === 'unsupported' ? doc.file_type : kind;
  const storagePath = await deps.storeRaw(`${doc.id}/${sha}.${ext}`, res.bytes, res.contentType || 'application/octet-stream');
  const meta = { sha256: sha, size_bytes: res.bytes.byteLength, storage_path: storagePath };

  if (kind === 'unsupported') {
    const reason = `format nieobsługiwany (${doc.file_type}, ${res.contentType || 'brak Content-Type'})`;
    await db.from('documents').update({ ...meta, parse_status: 'skipped', parse_error: reason }).eq('id', doc.id);
    return { kind: 'skipped', reason };
  }

  let pages: string[];
  let pageCount: number | null;
  try {
    const r = await extractPages(res.bytes, kind);
    if (r.needsOcr) {
      await db.from('documents').update({ ...meta, parse_status: 'needs_ocr', page_count: r.pageCount, parse_error: null }).eq('id', doc.id);
      return { kind: 'needs_ocr', pages: r.pageCount ?? 0 };
    }
    pages = r.pages;
    pageCount = r.pageCount;
  } catch (e) {
    const msg = e instanceof ZipLimitError ? `ZIP: ${e.message}` : `parser ${kind}: ${(e as Error).message}`;
    await db.from('documents').update({ ...meta }).eq('id', doc.id);
    return fail(msg, false);
  }

  const cleanPages = pages.map((p) => {
    const s = sanitizeText(p);
    return s.kind === 'text' ? s.value : '';
  });
  const full = sanitizeText(cleanPages.join('\n\n'));
  const parsedText = full.kind === 'text' ? full.value : null;
  const chunks = chunkPages(cleanPages).slice(0, 400);

  let vectors: number[][] | null = null;
  if (chunks.length && deps.embed) {
    vectors = await deps.embed(
      chunks.map((c) => (c.heading ? `${c.heading}\n\n${c.content}` : c.content)),
      { table: 'documents', id: doc.id },
    ); // błąd/limit budżetu → wyjątek → worker ponowi (wiadomość wraca do kolejki)
  } else if (chunks.length) {
    await deps.alert({
      key: 'voyage-key-missing',
      severity: 'warning',
      subject: 'Brak VOYAGE_API_KEY — fragmenty dokumentów bez embeddingów',
      body: 'parse_doc zapisuje fragmenty bez wektorów. Ustaw VOYAGE_API_KEY w Vercel env; potem reembedding: document_chunks where embedding is null.',
      windowMinutes: 1440,
    });
  }

  const del = await db.from('document_chunks').delete().eq('document_id', doc.id);
  if (del.error) throw new Error(`document_chunks delete: ${del.error.message}`);
  if (chunks.length) {
    const ins = await db.from('document_chunks').insert(
      chunks.map((c, i) => ({
        document_id: doc.id,
        chunk_index: c.index,
        page_from: c.pageFrom,
        page_to: c.pageTo,
        heading: c.heading,
        content: c.content,
        embedding: vectors?.[i] ? JSON.stringify(vectors[i]) : null,
      })),
    );
    if (ins.error) throw new Error(`document_chunks insert: ${ins.error.message}`);
  }
  const upd = await db
    .from('documents')
    .update({ ...meta, parse_status: 'done', parse_error: null, parsed_text: parsedText, page_count: pageCount, last_seen_at: new Date().toISOString() })
    .eq('id', doc.id);
  if (upd.error) throw new Error(`documents update: ${upd.error.message}`);
  return { kind: 'done', chunks: chunks.length, embedded: vectors !== null, pages: pageCount };
}
