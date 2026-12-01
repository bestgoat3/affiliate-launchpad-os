'use client';
import Link from '@/components/AppLink';
import { usePathname } from 'next/navigation';
import { Icon } from './icons';
import ActiveTabScroller from '@/components/ActiveTabScroller';

export type NavItem = { href: string; label: string; icon: string; badge?: number };
export type NavGroup = { title: string; items: NavItem[] };

const isActive = (p: string, href: string) => (href === '/admin' ? p === href : p === href || p.startsWith(href + '/'));

/** Desktop sidebar navigation (grouped, icon + label, count badges). */
export function SideNav({ groups }: { groups: NavGroup[] }) {
  const p = usePathname() ?? '';
  return (
    <nav aria-label="Admin" className="space-y-6">
      {groups.map((g) => (
        <div key={g.title}>
          <div className="px-3 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted/80">{g.title}</div>
          <ul className="space-y-0.5">
            {g.items.map((it) => {
              const a = isActive(p, it.href);
              return (
                <li key={it.href}>
                  <Link href={it.href} aria-current={a ? 'page' : undefined}
                    className={`group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-uv/40 ${a ? 'bg-ink text-pearl shadow-[0_10px_30px_-12px_rgba(14,11,26,.45)] [[data-theme=dark]_&]:bg-pearl [[data-theme=dark]_&]:text-ink' : 'text-fg/70 hover:bg-card/80 hover:text-fg'}`}>
                    <Icon name={it.icon} className={a ? '' : 'text-muted group-hover:text-fg'} />
                    <span className="flex-1">{it.label}</span>
                    {!!it.badge && <span className={`num rounded-full px-1.5 text-[11px] font-semibold ${a ? 'bg-pearl/20' : 'bg-uv text-white'}`}>{it.badge}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Mobile: horizontally scrolling icon pills under the top bar. */
export function MobileNav({ groups }: { groups: NavGroup[] }) {
  const p = usePathname() ?? '';
  const items = groups.flatMap((g) => g.items);
  return (
    <ActiveTabScroller label="Admin mobile" className="flex w-full min-w-0 max-w-full gap-1.5 overflow-x-auto overscroll-x-contain px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden">
      {items.map((it) => {
        const a = isActive(p, it.href);
        return (
          <Link key={it.href} href={it.href} aria-current={a ? 'page' : undefined}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors ${a ? 'border-transparent bg-ink text-pearl [[data-theme=dark]_&]:bg-pearl [[data-theme=dark]_&]:text-ink' : 'border-line/10 bg-card/60 text-fg/75'}`}>
            <Icon name={it.icon} size={15} />{it.label}
            {!!it.badge && <span className="num rounded-full bg-uv px-1.5 text-[10.5px] font-semibold text-white">{it.badge}</span>}
          </Link>
        );
      })}
    </ActiveTabScroller>
  );
}
