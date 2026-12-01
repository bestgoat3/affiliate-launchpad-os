import crypto from 'node:crypto';
import { q, one } from './db';

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/** Detect the real image type from magic bytes (never trust the browser-supplied type or file name). */
export function sniffImage(buf: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

export type AvatarError = 'empty' | 'too_big' | 'not_image';
export async function saveAvatar(key: string, file: File | null): Promise<AvatarError | null> {
  if (!file || typeof file === 'string' || file.size === 0) return 'empty';
  if (file.size > AVATAR_MAX_BYTES) return 'too_big';
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.length > AVATAR_MAX_BYTES) return 'too_big';
  const mime = sniffImage(buf);
  if (!mime) return 'not_image';
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  await q(`insert into avatars(key, mime, data, sha) values ($1,$2,$3,$4)
    on conflict (key) do update set mime=excluded.mime, data=excluded.data, sha=excluded.sha, updated_at=now()`, [key, mime, buf, sha]);
  return null;
}

export async function moveAvatar(fromKey: string, toKey: string): Promise<boolean> {
  const r = await q(`update avatars set key=$2, updated_at=now() where key=$1 returning key`, [fromKey, toKey]);
  if (r.length) return true;
  return false;
}

export async function getAvatar(key: string): Promise<{ mime: string; data: Buffer; sha: string } | null> {
  const r = await one<{ mime: string; data: Uint8Array; sha: string }>(`select mime, data, sha from avatars where key=$1`, [key]);
  return r ? { mime: r.mime, data: Buffer.from(r.data), sha: r.sha } : null;
}
