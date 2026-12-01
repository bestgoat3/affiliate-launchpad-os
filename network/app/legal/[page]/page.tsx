import { notFound } from 'next/navigation';
import { brand, getSetting } from '@/lib/settings';
import { LegalLayout } from '@/components/legal/LegalLayout';
import { getLegalDoc, LEGAL_PAGES, type LegalCtx } from '@/components/legal/content';

export const dynamic = 'force-dynamic';

async function ctx(): Promise<LegalCtx> {
  const b = await brand();
  const entity = (await getSetting<string>('legal_entity')) || `${b.name} Partners`;
  const address = (await getSetting<string>('legal_address')) || '';
  return { brand: b.name, entity, address, email: b.support_email, domain: b.domain };
}

export async function generateMetadata({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const p = LEGAL_PAGES.find((x) => x.slug === page);
  return p ? { title: p.title, description: p.description } : { title: 'Legal' };
}

export default async function LegalPage({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const c = await ctx();
  const doc = getLegalDoc(page, c);
  if (!doc) notFound();
  return <LegalLayout doc={doc} page={page} brandName={c.brand} />;
}
