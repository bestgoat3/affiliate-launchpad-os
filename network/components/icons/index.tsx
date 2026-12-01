// One consistent icon set: 24px grid, 1.5px stroke, round joins. Decorative (aria-hidden); text carries meaning.
const base = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

export const I = {
  apply: (p: { className?: string }) => <svg {...base} {...p}><rect x="5" y="3.5" width="14" height="17" rx="2.5" /><path d="M9 8h6M9 11.5h6M9 15h3.5" /></svg>,
  link: (p: { className?: string }) => <svg {...base} {...p}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>,
  payout: (p: { className?: string }) => <svg {...base} {...p}><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M3 10h18M7 15h3" /></svg>,
  pulse: (p: { className?: string }) => <svg {...base} {...p}><path d="M3 12h4l2.5-6 4 12 2.5-6H21" /></svg>,
  page: (p: { className?: string }) => <svg {...base} {...p}><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><circle cx="12" cy="8" r="2" /><path d="M9.5 13h5M9.5 16h5" /></svg>,
  shield: (p: { className?: string }) => <svg {...base} {...p}><path d="M12 3 5 6v5.5c0 4.3 3 7.6 7 9.5 4-1.9 7-5.2 7-9.5V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>,
  check: (p: { className?: string }) => <svg {...base} {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>,
  minus: (p: { className?: string }) => <svg {...base} {...p}><path d="M6 12h12" /></svg>,
  arrow: (p: { className?: string }) => <svg {...base} {...p}><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
  lock: (p: { className?: string }) => <svg {...base} {...p}><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></svg>,
  calendar: (p: { className?: string }) => <svg {...base} {...p}><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>,
  spark: (p: { className?: string }) => <svg {...base} {...p}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></svg>,
  qr: (p: { className?: string }) => <svg {...base} {...p}><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14h2v2M20 14v6h-6M17 17h.01" /></svg>,
  chart: (p: { className?: string }) => <svg {...base} {...p}><path d="M4 20V4M4 20h16" /><path d="m7 15 4-4 3 3 5-6" /></svg>,
  user: (p: { className?: string }) => <svg {...base} {...p}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c1.2-3.5 3.8-5 7-5s5.8 1.5 7 5" /></svg>,
  users: (p: { className?: string }) => <svg {...base} {...p}><circle cx="9" cy="9" r="3" /><path d="M3.5 19c.9-2.9 3-4.3 5.5-4.3s4.6 1.4 5.5 4.3" /><path d="M15.5 6.2a3 3 0 0 1 0 5.6M17 14.9c1.6.5 2.8 1.8 3.5 4.1" /></svg>,
  bank: (p: { className?: string }) => <svg {...base} {...p}><path d="M3 9.5 12 4l9 5.5H3Z" /><path d="M5 10v7M9.5 10v7M14.5 10v7M19 10v7M3.5 20h17" /></svg>,
  card: (p: { className?: string }) => <svg {...base} {...p}><rect x="3" y="5.5" width="18" height="13" rx="2.5" /><path d="M3 10h18M6.5 15h4" /></svg>,
  building: (p: { className?: string }) => <svg {...base} {...p}><rect x="5" y="3.5" width="14" height="17" rx="1.5" /><path d="M9 7.5h2M13 7.5h2M9 11h2M13 11h2M9 14.5h2M13 14.5h2M10.5 20.5v-3h3v3" /></svg>,
  coin: (p: { className?: string }) => <svg {...base} {...p}><ellipse cx="12" cy="7" rx="7" ry="3" /><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" /></svg>,
  bolt: (p: { className?: string }) => <svg {...base} {...p}><path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z" /></svg>,
  star: (p: { className?: string }) => <svg {...base} {...p}><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z" /></svg>,
  globe: (p: { className?: string }) => <svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5s1.2-6.1 3.5-8.5Z" /></svg>,
  mail: (p: { className?: string }) => <svg {...base} {...p}><rect x="3" y="5.5" width="18" height="13" rx="2.5" /><path d="m4 7.5 8 5.5 8-5.5" /></svg>,
  clock: (p: { className?: string }) => <svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>,
  eye: (p: { className?: string }) => <svg {...base} {...p}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" /></svg>,
  copy: (p: { className?: string }) => <svg {...base} {...p}><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>,
  external: (p: { className?: string }) => <svg {...base} {...p}><path d="M14 4h6v6M20 4l-9 9M18 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4.5" /></svg>,
  download: (p: { className?: string }) => <svg {...base} {...p}><path d="M12 4v11M7 10.5l5 5 5-5M4.5 20h15" /></svg>,
  bell: (p: { className?: string }) => <svg {...base} {...p}><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15l1.5-2Z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>,
  trophy: (p: { className?: string }) => <svg {...base} {...p}><path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" /><path d="M8 6H5v1.5A3 3 0 0 0 8 10.5M16 6h3v1.5a3 3 0 0 1-3 3M12 13v4M8.5 20.5h7M9.5 17h5" /></svg>,
  target: (p: { className?: string }) => <svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r=".8" /></svg>,
  layers: (p: { className?: string }) => <svg {...base} {...p}><path d="m12 4 8.5 4.5L12 13 3.5 8.5 12 4Z" /><path d="m3.5 12.5 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5" /></svg>,
  filter: (p: { className?: string }) => <svg {...base} {...p}><path d="M4 5.5h16l-6 7v5.5l-4 1.5v-7l-6-7Z" /></svg>,
  play: (p: { className?: string }) => <svg {...base} {...p}><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m10.5 9.5 4 2.5-4 2.5v-5Z" /></svg>,
};

export type IconName = keyof typeof I;
/** <Icon name="bank" className="h-5 w-5" /> — same set, addressed by name. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  const C = I[name];
  return <C className={className} />;
}
