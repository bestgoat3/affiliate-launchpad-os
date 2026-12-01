import { Aurora, Logo } from '@/components/ui';
import ThemeToggle from '@/components/ThemeToggle';
import { SideNav, MobileNav, type NavGroup } from './AdminNav';
import { Icon } from './icons';

/** Owner command-center shell: glass sidebar on desktop, sticky top bar + icon pills on mobile. */
export function AdminShell({ brandName, user, groups, children }: { brandName: string; user: string; groups: NavGroup[]; children: React.ReactNode }) {
  const initial = (user.trim()[0] ?? 'A').toUpperCase();
  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip" id="shell">
      <Aurora dense />
      <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t}catch(e){}` }} />
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-pearl">Skip to content</a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-white/60 bg-card/55 px-4 pb-5 pt-6 backdrop-blur-2xl lg:flex [[data-theme=dark]_&]:border-white/[.06]">
        <div className="flex items-center justify-between px-2">
          <Logo name={brandName} href="/admin" />
          <span className="rounded-full border border-line/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Admin</span>
        </div>
        <div className="mt-8 flex-1 overflow-y-auto pr-1"><SideNav groups={groups} /></div>
        <div className="mt-4 rounded-2xl border border-line/10 bg-card/70 p-3">
          <div className="flex items-center gap-3">
            <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-uv to-[#8B6BFF] text-sm font-semibold text-white">{initial}</span>
            <div className="min-w-0 flex-1"><div className="truncate text-[13px] font-medium">{user}</div><div className="text-[11px] text-muted">Owner · 2FA on</div></div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <ThemeToggle />
            <form action="/api/auth/logout" method="post" className="flex-1"><button className="btn-ghost btn-sm w-full"><Icon name="logout" size={15} />Log out</button></form>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-30 w-full min-w-0 max-w-full border-b border-line/10 bg-bg/75 backdrop-blur-xl lg:hidden">
        <div className="flex h-14 w-full min-w-0 items-center gap-3 px-4">
          <Logo name={brandName} href="/admin" />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <form action="/api/auth/logout" method="post"><button className="btn-ghost btn-sm" aria-label="Log out"><Icon name="logout" size={15} /></button></form>
          </div>
        </div>
        <div className="w-full min-w-0"><MobileNav groups={groups} /></div>
      </header>

      <main id="admin-main" className="min-w-0 px-4 pb-16 pt-6 sm:px-6 lg:ml-[260px] lg:px-10 lg:pt-10">
        <div className="mx-auto min-w-0 max-w-[1280px]">{children}</div>
      </main>
    </div>
  );
}
