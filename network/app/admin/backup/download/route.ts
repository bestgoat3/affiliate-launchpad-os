import { NextResponse, type NextRequest } from 'next/server';
import { one } from '@/lib/db';
import { adminForRoute, audit } from '@/lib/auth';
import { buildCreatorLedger, creatorsCsv, totalsCsv, type CreatorLedger } from '@/lib/backup';

export const dynamic = 'force-dynamic';

const FILES = { creators: 'creators.csv', totals: 'totals.csv', json: 'backup.json' } as const;

// GET /admin/backup/download?file=creators|totals|json[&id=<backup id>]  (no id = a fresh snapshot right now)
// Owner/admin with two-factor only; every download is written to the audit log.
export async function GET(req: NextRequest) {
  const u = await adminForRoute();
  if (!u) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const file = req.nextUrl.searchParams.get('file') ?? 'json';
  if (!(file in FILES)) return NextResponse.json({ error: 'bad file' }, { status: 400 });
  const id = req.nextUrl.searchParams.get('id');
  let l: CreatorLedger;
  if (id) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'bad id' }, { status: 400 });
    const row = await one<{ data: CreatorLedger }>(`select data from backups where id=$1`, [id]);
    if (!row) return NextResponse.json({ error: 'not found' }, { status: 404 });
    l = row.data;
  } else l = await buildCreatorLedger(new Date());
  await audit(u, 'backup.download', id ?? 'live', { file, creators: l.creators?.length ?? 0 });
  const name = `noblevant-${l.date}-${FILES[file as keyof typeof FILES]}`;
  const body = file === 'creators' ? creatorsCsv(l) : file === 'totals' ? totalsCsv(l) : JSON.stringify(l, null, 2);
  const type = file === 'json' ? 'application/json; charset=utf-8' : 'text/csv; charset=utf-8';
  return new NextResponse(body, { headers: { 'content-type': type, 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'no-store' } });
}
