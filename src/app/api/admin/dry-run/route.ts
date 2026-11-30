import { supabaseServer } from '@/lib/supabase/server';
import { fetchAndNormalize } from '@/lib/crawl/crawl-source';
import { CrawlFetchError } from '@/lib/crawl/fetch';
import { signalCounts } from '@/lib/crawl/normalize';
import { findCallNumbers } from '@/lib/calls/call-number';
import { load } from 'cheerio';

// GET /api/admin/dry-run?url=… — próbny crawl BEZ zapisu (checklista źródła, docs/03 §2 pkt 5).
// Dostęp: zalogowany z rolą verifier/admin. Na deploymentach preview — także przez ochronę Vercel
// (deployment protection), do researchu źródeł z sesji Claude Code.
export const maxDuration = 60;

async function authorized(): Promise<boolean> {
  if (process.env.VERCEL_ENV === 'preview') return true;
  const supabase = await supabaseServer();
  const r = await supabase.rpc('has_platform_role', { p_role: 'verifier' });
  return !r.error && r.data === true;
}

export async function GET(request: Request): Promise<Response> {
  if (!(await authorized())) return Response.json({ error: 'forbidden' }, { status: 403 });
  const params = new URL(request.url).searchParams;
  const url = params.get('url');
  const debugDownloads = params.get('debug') === 'downloads';
  if (!url) return Response.json({ error: 'missing url' }, { status: 400 });
  const started = Date.now();
  try {
    const r = await fetchAndNormalize(url);
    if ('document' in r) {
      return Response.json({
        url,
        kind: 'document',
        finalUrl: r.document.finalUrl,
        status: r.document.status,
        contentType: r.document.contentType,
        bytes: r.document.bytes.byteLength,
        ms: Date.now() - started,
      });
    }
    const first = r.pages[0]!;
    return Response.json({
      url,
      kind: 'html',
      finalUrl: first.finalUrl,
      status: first.status,
      pages: r.pages.map((p) => ({ url: p.finalUrl, status: p.status, bytes: p.bytes.byteLength })),
      title: r.title,
      hash: r.hash,
      textLength: r.text.length,
      signals: signalCounts(r.text),
      callNumbers: findCallNumbers(r.text).slice(0, 20),
      fileLinks: r.fileLinks,
      textSample: r.text.slice(0, 4000),
      // diagnoza stron renderowanych JS / bramek anty-bot: surowy początek HTML, gdy tekstu prawie nie ma
      rawHead: r.text.length < 200 ? r.html.slice(0, 1500) : undefined,
      // ?debug=downloads — surowy HTML elementów „Pobierz/Download” (do dopasowania selektorów linków do plików)
      downloads: debugDownloads ? downloadElements(r.html) : undefined,
      ms: Date.now() - started,
    });
  } catch (e) {
    const err = e instanceof CrawlFetchError ? e : null;
    return Response.json(
      { url, kind: 'error', code: err?.code ?? 'internal', status: err?.status ?? null, error: (e as Error).message, ms: Date.now() - started },
      { status: 200 },
    );
  }
}

function downloadElements(html: string): string[] {
  const $ = load(html);
  const out: string[] = [];
  $('a, button, [data-url], [data-href], [data-file]').each((_, el) => {
    if (out.length >= 12) return;
    const node = $(el);
    if (!/pobierz|download/i.test(node.text() + ' ' + (node.attr('aria-label') ?? ''))) return;
    const box = node.parent().parent().clone();
    box.find('svg, path, img').remove();
    out.push(($.html(box) ?? '').replace(/\s+/g, ' ').slice(0, 1500));
  });
  return out;
}

