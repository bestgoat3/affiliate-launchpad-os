// Abstract glass/aurora composition: concentric orbit rings, a frosted lens and orbiting nodes.
// Pure SVG (no raster), decorative. `tone` switches between pearl (light sections) and ink (dark cards).
export function GlassOrbit({ className = '', tone = 'light' }: { className?: string; tone?: 'light' | 'dark' }) {
  const id = `go-${tone}`;
  const ring = tone === 'dark' ? 'rgba(247,245,242,.14)' : 'rgba(14,11,26,.09)';
  return (
    <svg viewBox="0 0 520 520" className={className} aria-hidden fill="none">
      <defs>
        <linearGradient id={`${id}-arc`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5B2EFF" />
          <stop offset=".55" stopColor="#C9B8FF" />
          <stop offset="1" stopColor="#B8F0E6" />
        </linearGradient>
        <radialGradient id={`${id}-lens`} cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity={tone === 'dark' ? '.28' : '.95'} />
          <stop offset=".6" stopColor="#C9B8FF" stopOpacity={tone === 'dark' ? '.16' : '.45'} />
          <stop offset="1" stopColor="#FFD2B0" stopOpacity={tone === 'dark' ? '.08' : '.35'} />
        </radialGradient>
        <filter id={`${id}-soft`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="18" /></filter>
      </defs>
      <circle cx="260" cy="260" r="150" fill={`url(#${id}-arc)`} opacity=".22" filter={`url(#${id}-soft)`} />
      {[230, 190, 150, 110].map((r) => <circle key={r} cx="260" cy="260" r={r} stroke={ring} />)}
      <circle cx="260" cy="260" r="230" stroke={`url(#${id}-arc)`} strokeWidth="1.5" strokeDasharray="120 1325" strokeLinecap="round" className="origin-center animate-[spin_38s_linear_infinite]" style={{ transformBox: 'fill-box' }} />
      <circle cx="260" cy="260" r="150" stroke={`url(#${id}-arc)`} strokeWidth="1.5" strokeDasharray="70 872" strokeLinecap="round" className="origin-center animate-[spin_26s_linear_infinite_reverse]" style={{ transformBox: 'fill-box' }} />
      <circle cx="260" cy="260" r="86" fill={`url(#${id}-lens)`} stroke={tone === 'dark' ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.95)'} />
      <path d="M205 238c10-26 34-44 63-46" stroke="#fff" strokeOpacity={tone === 'dark' ? '.35' : '.9'} strokeWidth="3" strokeLinecap="round" />
      {[[490, 260, '#5B2EFF'], [260, 30, '#C9B8FF'], [109, 157, '#B8F0E6'], [366, 366, '#FFD2B0']].map(([x, y, c], i) => (
        <g key={i}>
          <circle cx={x as number} cy={y as number} r="9" fill={c as string} opacity=".25" />
          <circle cx={x as number} cy={y as number} r="4" fill={c as string} />
        </g>
      ))}
    </svg>
  );
}
