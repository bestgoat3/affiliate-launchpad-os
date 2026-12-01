/**
 * A post-login `next` target: only a same-origin path. Rejects protocol-relative ("//x"), backslash ("/\x", which browsers
 * treat as "//x"), control characters, and anything that resolves to another origin.
 */
export function safeNextPath(next: unknown): string | null {
  const s = String(next ?? '');
  if (!s.startsWith('/') || s.startsWith('//') || s.length > 500) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(s)) return null;
  try {
    const u = new URL(s, 'http://local.invalid');
    if (u.origin !== 'http://local.invalid') return null;
    return u.pathname + u.search + u.hash;
  } catch { return null; }
}
