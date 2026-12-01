// One consistent icon set for the creator flows: 24px grid, 1.6px stroke, round caps.
type P = { className?: string; size?: number };
const base = (size = 20) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true });

export const IconClock = ({ className, size }: P) => <svg {...base(size)} className={className}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>;
export const IconPerson = ({ className, size }: P) => <svg {...base(size)} className={className}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 19.5c1.2-3.3 3.8-5 7-5s5.8 1.7 7 5" /></svg>;
export const IconShield = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="M12 3.5 5 6.2v5.3c0 4.3 2.9 7.6 7 9 4.1-1.4 7-4.7 7-9V6.2L12 3.5Z" /><path d="m9 12 2.2 2.2L15.5 10" /></svg>;
export const IconLock = ({ className, size }: P) => <svg {...base(size)} className={className}><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></svg>;
export const IconTag = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="M3.5 12.2V5a1.5 1.5 0 0 1 1.5-1.5h7.2l8.3 8.3a1.5 1.5 0 0 1 0 2.1l-6.1 6.1a1.5 1.5 0 0 1-2.1 0l-8.8-7.8Z" /><circle cx="8" cy="8" r="1.3" /></svg>;
export const IconCalendar = ({ className, size }: P) => <svg {...base(size)} className={className}><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>;
export const IconVideo = ({ className, size }: P) => <svg {...base(size)} className={className}><rect x="3" y="6.5" width="12.5" height="11" rx="2.5" /><path d="m15.5 10.5 5-3v9l-5-3" /></svg>;
export const IconCheck = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
export const IconArrow = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
export const IconAlert = ({ className, size }: P) => <svg {...base(size)} className={className}><circle cx="12" cy="12" r="8.5" /><path d="M12 8v4.5M12 15.8v.2" /></svg>;
export const IconLink = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>;
export const IconSpark = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4M6 6l2.6 2.6M15.4 15.4 18 18M18 6l-2.6 2.6M8.6 15.4 6 18" /></svg>;
export const IconInfo = ({ className, size }: P) => <svg {...base(size)} className={className}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8v.2" /></svg>;
