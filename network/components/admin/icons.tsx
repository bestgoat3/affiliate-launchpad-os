// One consistent 1.5px-stroke icon set for the admin (24px grid, currentColor). No emoji, no icon fonts.
const P: Record<string, React.ReactNode> = {
  overview: <><rect x="3.5" y="3.5" width="7" height="9" rx="2" /><rect x="13.5" y="3.5" width="7" height="5" rx="2" /><rect x="13.5" y="11.5" width="7" height="9" rx="2" /><rect x="3.5" y="15.5" width="7" height="5" rx="2" /></>,
  applications: <><path d="M4 7.5 6.5 4h11L20 7.5v10a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z" /><path d="M4 8h4.5l1 2.5h5L15.5 8H20" /></>,
  partners: <><circle cx="9" cy="8.5" r="3.5" /><path d="M2.75 19.5c.9-3.2 3.3-5 6.25-5s5.35 1.8 6.25 5" /><path d="M15.5 5.2a3.5 3.5 0 0 1 0 6.6M18 14.9c1.6.7 2.7 2.3 3.25 4.6" /></>,
  offers: <><path d="M3.5 12.6V4.75c0-.7.55-1.25 1.25-1.25h7.85c.33 0 .65.13.88.37l7.4 7.4a1.25 1.25 0 0 1 0 1.77l-7.85 7.85a1.25 1.25 0 0 1-1.77 0l-7.4-7.4a1.25 1.25 0 0 1-.36-.89z" /><circle cx="8.5" cy="8.5" r="1.5" /></>,
  payouts: <><rect x="2.75" y="6" width="18.5" height="13" rx="2.5" /><path d="M2.75 10h18.5M16.5 14.5h1.5" /><path d="M6 6V5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 5v1" /></>,
  sync: <><path d="M3 12h3.5l2.5-6 4 12 2.5-6H21" /></>,
  emails: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m3.5 6.5 8.5 6.5 8.5-6.5" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2.75v2.5M12 18.75v2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M2.75 12h2.5M18.75 12h2.5M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8" /></>,
  audit: <><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z" /><path d="m9 12 2 2 4-4" /></>,
  backup: <><ellipse cx="12" cy="6" rx="7.5" ry="2.75" /><path d="M4.5 6v6c0 1.5 3.4 2.75 7.5 2.75s7.5-1.25 7.5-2.75V6" /><path d="M4.5 12v6c0 1.5 3.4 2.75 7.5 2.75s7.5-1.25 7.5-2.75v-6" /></>,
  broadcast: <><path d="M4 10.5v3a1 1 0 0 0 1 1h2.5l6 4V5.5l-6 4H5a1 1 0 0 0-1 1z" /><path d="M17 9a4 4 0 0 1 0 6M19.5 6.5a7.5 7.5 0 0 1 0 11" /></>,
  answers: <><rect x="4.5" y="3.5" width="15" height="17" rx="2.5" /><path d="M8.5 8h7M8.5 12h7M8.5 16h4" /></>,
  arrowUp: <path d="M12 19V5m0 0-6 6m6-6 6 6" />,
  arrowDown: <path d="M12 5v14m0 0 6-6m-6 6-6-6" />,
  arrowRight: <path d="M5 12h14m0 0-6-6m6 6-6 6" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  alert: <><path d="M12 3.5 2.5 20h19z" /><path d="M12 10v4.5M12 17.25v.25" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.4-4.4" /></>,
  bolt: <path d="M13 2.75 4.75 13.5H12l-1 7.75 8.25-10.75H12z" />,
  logout: <><path d="M14.5 8V5.5A2 2 0 0 0 12.5 3.5h-6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V16" /><path d="M10 12h10.5m0 0-3-3m3 3-3 3" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" /><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" /></>,
  chart: <><path d="M4 20V4M4 20h16" /><path d="M8 16l3.5-4 3 2.5L20 8" /><circle cx="20" cy="8" r="1.2" /></>,
  spark: <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />,
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 18, className = '', title }: { name: IconName | string; size?: number; className?: string; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"
      className={`shrink-0 ${className}`} aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title && <title>{title}</title>}
      {P[name] ?? P.spark}
    </svg>
  );
}
