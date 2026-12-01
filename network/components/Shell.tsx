import Link from '@/components/AppLink';
import { Aurora, Logo } from './ui';
import ThemeToggle from './ThemeToggle';
import NavLink from './NavLink';
import ActiveTabScroller from '@/components/ActiveTabScroller';

export function Shell({ brandName, nav, user, children, home }: { brandName: string; nav: [string, string][]; user: string; children: React.ReactNode; home: string }) {
  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip" id="shell">
      <Aurora dense />
      <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t}catch(e){}` }} />
      <header className="sticky top-0 z-30 w-full min-w-0 max-w-full border-b border-line/10 bg-bg/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full min-w-0 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Logo name={brandName} href={home} />
          <nav className="ml-4 hidden gap-1 md:flex" aria-label="Main">{nav.map(([href, label]) => <NavLink key={href} href={href}>{label}</NavLink>)}</nav>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <span className="hidden text-sm text-muted lg:inline">{user}</span>
            <ThemeToggle />
            <form action="/api/auth/logout" method="post"><button className="btn-ghost btn-sm">Log out</button></form>
          </div>
        </div>
        <ActiveTabScroller label="Main mobile" className="flex w-full min-w-0 max-w-full gap-1 overflow-x-auto overscroll-x-contain px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:hidden">{nav.map(([href, label]) => <NavLink key={href} href={href}>{label}</NavLink>)}</ActiveTabScroller>
      </header>
      <main className="mx-auto w-full min-w-0 max-w-7xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

export function Tabs({ items, current }: { items: [string, string][]; current: string }) {
  return (
    <div className="mb-4 flex flex-wrap gap-1" role="tablist">
      {items.map(([v, l]) => <Link key={v} href={`?${new URLSearchParams({ tab: v })}`} role="tab" aria-selected={current === v} className={`rounded-full px-3 py-1.5 text-sm ${current === v ? 'bg-ink text-pearl [[data-theme=dark]_&]:bg-pearl [[data-theme=dark]_&]:text-ink' : 'text-muted hover:text-fg'}`}>{l}</Link>)}
    </div>
  );
}
