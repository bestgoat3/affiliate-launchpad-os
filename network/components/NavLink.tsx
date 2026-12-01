'use client';
import Link from '@/components/AppLink';
import { usePathname } from 'next/navigation';
export default function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const p = usePathname();
  const active = href === '/app' || href === '/admin' ? p === href : p.startsWith(href);
  return <Link href={href} aria-current={active ? 'page' : undefined} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition ${active ? 'bg-ink text-pearl [[data-theme=dark]_&]:bg-pearl [[data-theme=dark]_&]:text-ink' : 'text-muted hover:text-fg'}`}>{children}</Link>;
}
