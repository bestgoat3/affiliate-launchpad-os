import type { NextRequest } from 'next/server';
import { resolveCode } from '@/lib/tracking';
import { handleRedirect } from '@/lib/redirect';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const link = /^[a-z0-9]{4,16}$/.test(code) ? await resolveCode(code) : null;
  return handleRedirect(req, link);
}
