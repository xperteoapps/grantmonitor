import { strToU8, zipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AlertInput, AlertResult } from '@/lib/alerts';
import { __resetCrawlState } from '@/lib/crawl/fetch';
import { detectKind, parseDocument } from '@/lib/docs/parse-document';
import { serviceClient, sql, uniq } from './helpers';

const db = serviceClient();
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const docx = (paras: string[]) =>
  zipSync({
    'word/document.xml': strToU8(
      `<w:document ${W}><w:body>${paras.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`,
    ),
  });

let files: Record<string, { body: Uint8Array; type: string; status?: number }> = {};
const fetchImpl = (async (input: string | URL | Request) => {
  const url = String(input);
  if (url.endsWith('/robots.txt')) return new Response('', { status: 404 });
  const f = files[url];
  if (!f) return new Response('nie ma', { status: 404 });
  return new Response(new Blob([f.body as Uint8Array<ArrayBuffer>]), { status: f.status ?? 200, headers: { 'content-type': f.type } });
}) as typeof fetch;

const alerts: AlertInput[] = [];
const embedded: string[][] = [];
const deps = (withEmbed = true) => ({
  db,
  fetch: { fetchImpl, lookup: async () => [{ address: '93.184.216.34', family: 4 }], sleep: async () => {}, now: () => 0 },
  storeRaw: async (path: string) => `documents/${path}`,
  embed: withEmbed
    ? async (texts: string[]) => (embedded.push(texts), texts.map((_, i) => Array.from({ length: 1024 }, (__, j) => (i + j) % 7 / 7)))
    : null,
  alert: async (a: AlertInput): Promise<AlertResult> => (alerts.push(a), { sent: true } as AlertResult),
});

async function newDoc(url: string, fileType = 'docx') {
  const r = await db.from('documents').insert({ url, file_type: fileType }).select('id').single();
  if (r.error) throw r.error;
  return r.data.id;
}

beforeEach(() => {
  __resetCrawlState();
  files = {};
  alerts.length = 0;
  embedded.length = 0;
});

describe('parseDocument', () => {
  it('DOCX → parsed_text + fragmenty z embeddingami; ponownie ten sam plik → unchanged', async () => {
    const url = `https://${uniq('d')}.example.gov.pl/regulamin.docx`;
    files[url] = { body: docx(['Regulamin naboru FENG.01.01-IP.02-001/27', 'Termin składania wniosków: 31.03.2027']), type: 'application/octet-stream' };
    const id = await newDoc(url);
    expect(await parseDocument(deps(), id)).toEqual({ kind: 'done', chunks: 1, embedded: true, pages: null });
    const d = await sql<{ parse_status: string; parsed_text: string; sha256: string; storage_path: string }>(
      `select parse_status::text, parsed_text, sha256, storage_path from public.documents where id = $1`,
      [id],
    );
    expect(d.rows[0]!.parse_status).toBe('done');
    expect(d.rows[0]!.parsed_text).toContain('31.03.2027');
    expect(d.rows[0]!.storage_path).toBe(`documents/${id}/${d.rows[0]!.sha256}.docx`);
    const ch = await sql<{ n: string; dims: number }>(
      `select count(*)::text n, max(vector_dims(embedding)) dims from public.document_chunks where document_id = $1`,
      [id],
    );
    expect(ch.rows[0]).toEqual({ n: '1', dims: 1024 });

    __resetCrawlState();
    expect(await parseDocument(deps(), id)).toEqual({ kind: 'unchanged' });
    expect(embedded).toHaveLength(1); // drugi raz bez kosztu embeddingów
  });

  it('bez klucza Voyage: fragmenty bez wektorów + alert (nie cisza)', async () => {
    const url = `https://${uniq('d')}.example.gov.pl/kryteria.docx`;
    files[url] = { body: docx(['Kryteria wyboru projektów']), type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
    const id = await newDoc(url);
    expect(await parseDocument(deps(false), id)).toMatchObject({ kind: 'done', embedded: false });
    expect(alerts.map((a) => a.key)).toEqual(['voyage-key-missing']);
    const ch = await sql<{ n: string }>(`select count(*)::text n from public.document_chunks where document_id = $1 and embedding is null`, [id]);
    expect(ch.rows[0]!.n).toBe('1');
  });

  it('format binarny (.doc) → skipped z powodem; 404 → failed bez ponawiania; 503 → do ponowienia', async () => {
    const docUrl = `https://${uniq('d')}.example.gov.pl/stary.doc`;
    files[docUrl] = { body: new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3]), type: 'application/msword' };
    const a = await newDoc(docUrl, 'doc');
    expect(await parseDocument(deps(), a)).toMatchObject({ kind: 'skipped' });

    const b = await newDoc(`https://${uniq('d')}.example.gov.pl/brak.pdf`, 'pdf');
    expect(await parseDocument(deps(), b)).toEqual({ kind: 'failed', error: 'HTTP 404', retry: false });

    const cUrl = `https://${uniq('d')}.example.gov.pl/chwilowo.pdf`;
    files[cUrl] = { body: new Uint8Array(), type: 'text/plain', status: 503 };
    const c = await newDoc(cUrl, 'pdf');
    expect(await parseDocument(deps(), c)).toMatchObject({ kind: 'failed', retry: true });

    const st = await sql<{ id: string; parse_status: string; parse_error: string }>(
      `select id, parse_status::text, parse_error from public.documents where id in ($1,$2,$3)`,
      [a, b, c],
    );
    const by = Object.fromEntries(st.rows.map((r) => [r.id, r]));
    expect(by[a]!.parse_status).toBe('skipped');
    expect(by[a]!.parse_error).toMatch(/nieobsługiwany/);
    expect(by[b]).toMatchObject({ parse_status: 'failed', parse_error: 'HTTP 404' });
    expect(by[c]).toMatchObject({ parse_status: 'pending', parse_error: 'HTTP 503' });
  });

  it('detectKind: OOXML bez rozszerzenia rozpoznany po zawartości', () => {
    expect(detectKind(docx(['x']), '', 'https://x.pl/download?id=1')).toBe('docx');
    expect(detectKind(zipSync({ 'a.pdf': strToU8('%PDF') }), 'application/zip', 'https://x.pl/z')).toBe('zip');
  });
});
