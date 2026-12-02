import { absUrl } from '@/lib/abs-url';
import { NextResponse, type NextRequest } from 'next/server';
import { destroySession } from '@/lib/auth';
export async function POST(req: NextRequest) {
  await destroySession();
  return NextResponse.redirect(absUrl('/login', req), { status: 303 });
}
