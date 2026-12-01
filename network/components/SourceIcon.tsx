import { SOURCE_LABELS, normalizeSource, type SourceKey } from '@/lib/sources';

// Monochrome, simplified brand glyphs (currentColor, 24x24 viewBox). Decorative: the label carries the meaning.
const P: Record<SourceKey, React.ReactNode> = {
  tiktok: <path d="M16.6 3c.4 2.2 1.8 3.7 4 4v3.1a7.4 7.4 0 0 1-4-1.2v6.3a5.8 5.8 0 1 1-5.8-5.8c.3 0 .6 0 .9.1v3.2a2.7 2.7 0 1 0 1.8 2.5V3h3.1Z" fill="currentColor" />,
  instagram: <><rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="17.3" cy="6.7" r="1.2" fill="currentColor" /></>,
  youtube: <><rect x="2.5" y="5.5" width="19" height="13" rx="4" fill="currentColor" /><path d="M10 9v6l5.2-3L10 9Z" fill="var(--icon-cut, #fff)" /></>,
  x: <path d="M4 4h4.6l4 5.6L17.4 4H20l-6.2 7.2L20.5 20h-4.6l-4.3-6-5.1 6H4l6.4-7.5L4 4Z" fill="currentColor" />,
  facebook: <path d="M13.5 21v-7.4H16l.4-3h-2.9V8.8c0-.9.3-1.5 1.5-1.5h1.5V4.6c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.3H8v3h2.6V21h2.9Z" fill="currentColor" />,
  snapchat: <path d="M12 3c3 0 5 2.2 5 5.2v2.3l1.6-.4c.6-.1 1 .6.5 1-.6.5-1.6.9-2.2 1.1.6 1.6 1.9 3 3.6 3.5.4.1.4.7 0 .9-.8.4-1.7.5-2.4.7l-.4 1.2c-1-.1-2-.3-3 .3-.9.6-1.6 1.2-2.7 1.2s-1.8-.6-2.7-1.2c-1-.6-2-.4-3-.3l-.4-1.2c-.7-.2-1.6-.3-2.4-.7-.4-.2-.4-.8 0-.9 1.7-.5 3-1.9 3.6-3.5-.6-.2-1.6-.6-2.2-1.1-.5-.4-.1-1.1.5-1l1.6.4V8.2C7 5.2 9 3 12 3Z" fill="currentColor" />,
  threads: <path d="M16.7 11.3c-.1 0-.2-.1-.3-.1-.2-3-1.9-4.7-4.6-4.7-1.6 0-3 .7-3.8 2l1.5 1c.6-.9 1.5-1.1 2.3-1.1 1 0 1.7.3 2.1.9.3.4.5 1 .6 1.7-.8-.1-1.7-.2-2.6-.1-2.6.2-4.3 1.7-4.2 3.8.1 2 1.9 3.3 4.2 3.2 1.7-.1 3.3-.9 4-3.2.3-.9.4-1.8.4-2.7.8.5 1.3 1.1 1.5 1.9.4 1.4.1 3.1-1.3 4.4-1.3 1.3-2.8 1.8-5 1.8-2.5 0-4.4-.8-5.6-2.4C6.6 16.2 6 14.3 6 12s.6-4.2 1.8-5.7C9 4.8 11 4 13.4 4c2.5 0 4.4.8 5.7 2.4.6.8 1.1 1.7 1.4 2.8l1.8-.5c-.4-1.3-1-2.5-1.8-3.5C18.8 3.1 16.4 2 13.4 2h0C10.4 2 8 3 6.4 5 5 6.8 4.2 9.2 4.2 12s.7 5.2 2.2 7c1.6 2 4 3 7 3h0c2.7 0 4.5-.7 6.1-2.3 2.1-2.1 2-4.6 1.3-6.2-.5-1.1-1.4-2-2.6-2.6l-1.5.4Zm-4.3 5c-1 .1-2.1-.4-2.2-1.4 0-.8.6-1.6 2.3-1.7h.6c.6 0 1.2.1 1.7.2-.2 2.4-1.3 2.8-2.4 2.9Z" fill="currentColor" />,
  linkedin: <path d="M4.5 3A1.5 1.5 0 1 1 4.5 6 1.5 1.5 0 0 1 4.5 3ZM3.2 8h2.6v13H3.2V8Zm5.2 0h2.5v1.8h.1c.4-.7 1.4-2 3.2-2 3.4 0 4 2.2 4 5.1V21h-2.6v-7c0-1.6 0-3.1-2-3.1s-2.4 1.5-2.4 3V21H8.4V8Z" fill="currentColor" />,
  pinterest: <path d="M12 2.5a9.5 9.5 0 0 0-3.5 18.3c-.1-.8-.2-2 0-2.9l1.2-5s-.3-.6-.3-1.5c0-1.4.8-2.4 1.8-2.4.8 0 1.3.6 1.3 1.4 0 .9-.6 2.2-.9 3.4-.2 1 .5 1.9 1.5 1.9 1.9 0 3.3-2 3.3-4.8 0-2.5-1.8-4.3-4.4-4.3-3 0-4.8 2.3-4.8 4.6 0 .9.4 1.9.8 2.4.1.1.1.2.1.3l-.3 1.3c0 .2-.2.3-.4.2-1.3-.6-2.1-2.5-2.1-4.1 0-3.3 2.4-6.4 7-6.4 3.7 0 6.5 2.6 6.5 6.1 0 3.7-2.3 6.6-5.5 6.6-1.1 0-2.1-.6-2.4-1.2l-.7 2.5c-.2.9-.9 2.1-1.3 2.8A9.5 9.5 0 1 0 12 2.5Z" fill="currentColor" />,
  reddit: <><circle cx="12" cy="13.5" r="7" fill="currentColor" /><circle cx="18.5" cy="5" r="1.6" fill="currentColor" /><path d="M12 6.5l1.2-3.2 4.2 1.2" fill="none" stroke="currentColor" strokeWidth="1.3" /><circle cx="9.4" cy="13" r="1.1" fill="var(--icon-cut, #fff)" /><circle cx="14.6" cy="13" r="1.1" fill="var(--icon-cut, #fff)" /><path d="M9.3 16.1c1.6 1.1 3.8 1.1 5.4 0" fill="none" stroke="var(--icon-cut, #fff)" strokeWidth="1.1" strokeLinecap="round" /></>,
  google: <path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3ZM12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Zm-5.6-8a6 6 0 0 1 0-3.9V7.5H3.1a10 10 0 0 0 0 9L6.4 14ZM12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5l3.3 2.6C7.2 7.7 9.4 5.9 12 5.9Z" fill="currentColor" />,
  bing: <path d="M6 3l3.6 1.3v12.6l5-2.9-2.4-1.1-1.5-3.8 7.3 2.6v3.7L9.6 21 6 19V3Z" fill="currentColor" />,
  whatsapp: <path d="M12 2.5a9.4 9.4 0 0 0-8.1 14.2L2.5 21.5l4.9-1.3A9.4 9.4 0 1 0 12 2.5Zm5.4 13.3c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .3-3.4-.7-2.9-1.2-4.7-4.1-4.9-4.3-.1-.2-1.2-1.6-1.2-3s.7-2.2 1-2.5c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.3.5-.5.5c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.8-.1 1.4Z" fill="currentColor" />,
  telegram: <path d="M21.4 4.3 18.3 19c-.2 1-.9 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.3.3-.5.5-1 .5l.3-4.7 8.5-7.7c.4-.3-.1-.5-.6-.2L6.6 13 2.1 11.6c-1-.3-1-1 .2-1.5l17.7-6.8c.8-.3 1.6.2 1.4 1Z" fill="currentColor" />,
  discord: <path d="M19.3 5.5A16.6 16.6 0 0 0 15.2 4l-.5 1a15.4 15.4 0 0 0-5.4 0L8.8 4a16.5 16.5 0 0 0-4.1 1.5C2.1 9.4 1.4 13.2 1.8 17a16.7 16.7 0 0 0 5 2.6l1.1-1.8c-.6-.2-1.2-.5-1.8-.9l.4-.3c3.5 1.6 7.4 1.6 10.9 0l.4.3c-.6.4-1.2.7-1.8.9l1.1 1.8a16.6 16.6 0 0 0 5-2.6c.5-4.4-.7-8.2-2.8-11.5ZM8.7 14.7c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Zm6.6 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Z" fill="currentColor" />,
  email: <><rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></>,
  'link-in-bio': <path d="M10.6 13.4a3.5 3.5 0 0 0 5 0l3.2-3.2a3.5 3.5 0 0 0-5-5l-1.2 1.2M13.4 10.6a3.5 3.5 0 0 0-5 0l-3.2 3.2a3.5 3.5 0 0 0 5 5l1.2-1.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />,
  direct: <path d="M5 12h12m-5-6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  other: <><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M3 12h18M12 3c2.5 2.7 2.5 15.3 0 18M12 3c-2.5 2.7-2.5 15.3 0 18" fill="none" stroke="currentColor" strokeWidth="1.5" /></>,
};

export function SourceIcon({ source, size = 16, className = '' }: { source: string | null | undefined; size?: number; className?: string }) {
  const k = normalizeSource(source);
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" className={className}>{P[k]}</svg>
  );
}

export function sourceLabel(source: string | null | undefined): string {
  return SOURCE_LABELS[normalizeSource(source)];
}

/** Icon + readable name, for tables and feeds. */
export function SourceTag({ source, className = '' }: { source: string | null | undefined; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-ink text-pearl dark:bg-pearl dark:text-ink [--icon-cut:#0E0B1A] dark:[--icon-cut:#F7F5F2]">
        <SourceIcon source={source} size={15} />
      </span>
      <span>{sourceLabel(source)}</span>
    </span>
  );
}
