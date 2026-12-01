// Server-side check of an offer's destination: follow it like a visitor would and report the final page,
// flagging any of the owner's name words in the URL or HTML. Admin-only (it costs one click on the network).
export interface LinkCheck { at: string; safe: boolean; status: number | null; final_url: string; hits: string[]; error?: string }

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

export function nameHits(text: string, tokens: string[]): string[] {
  const t = text.toLowerCase();
  return tokens.map((x) => x.trim().toLowerCase()).filter((x) => x.length >= 3 && t.includes(x));
}

export async function checkDestination(url: string, tokens: string[], fetchImpl: typeof fetch = fetch): Promise<LinkCheck> {
  const at = new Date().toISOString();
  let u: URL;
  try { u = new URL(url); if (!/^https?:$/.test(u.protocol)) throw new Error('not http(s)'); } catch { return { at, safe: false, status: null, final_url: url, hits: [], error: 'Not a valid http(s) URL' }; }
  try {
    const res = await fetchImpl(u.toString(), { redirect: 'follow', headers: { 'user-agent': UA, accept: 'text/html,*/*' }, signal: AbortSignal.timeout(8000) });
    const reader = res.body?.getReader();
    let html = ''; let bytes = 0;
    if (reader) {
      const dec = new TextDecoder();
      while (bytes < 2_000_000) { const { done, value } = await reader.read(); if (done) break; bytes += value.length; html += dec.decode(value, { stream: true }); }
      reader.cancel().catch(() => undefined);
    }
    const final = res.url || u.toString();
    const hits = [...new Set([...nameHits(decodeURIComponent(final), tokens), ...nameHits(html, tokens)])];
    return { at, safe: res.ok && hits.length === 0, status: res.status, final_url: final, hits, ...(res.ok ? {} : { error: `HTTP ${res.status}` }) };
  } catch (e: any) {
    return { at, safe: false, status: null, final_url: u.toString(), hits: [], error: e?.name === 'TimeoutError' ? 'Timed out after 8s' : String(e?.message ?? e).slice(0, 200) };
  }
}
