import type { Config } from 'tailwindcss';
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        pearl: '#F7F5F2', ink: '#0E0B1A', uv: '#5B2EFF', iris: '#C9B8FF', peach: '#FFD2B0', aqua: '#B8F0E6',
        muted: 'rgb(var(--muted) / <alpha-value>)', line: 'rgb(var(--line) / <alpha-value>)',
        bg: 'rgb(var(--bg) / <alpha-value>)', fg: 'rgb(var(--fg) / <alpha-value>)', card: 'rgb(var(--card) / <alpha-value>)',
        good: '#0F7B5F', warn: '#A15C00', bad: '#B42318',
      },
      fontFamily: {
        sans: ['var(--font-geist)', 'ui-sans-serif', 'system-ui'],
        mono: ['var(--font-geist-mono)', 'ui-monospace'],
        serif: ['var(--font-serif)', 'Georgia', 'serif'],
      },
      borderRadius: { xl2: '1.25rem', xl3: '1.75rem' },
      letterSpacing: { label: '0.14em' },
      boxShadow: { glass: '0 1px 0 rgba(255,255,255,.6) inset, 0 20px 60px -24px rgba(14,11,26,.18)', lift: '0 30px 80px -30px rgba(91,46,255,.35)' },
      keyframes: {
        drift: { '0%,100%': { transform: 'translate3d(0,0,0) scale(1)' }, '50%': { transform: 'translate3d(4%,-3%,0) scale(1.08)' } },
        rise: { from: { opacity: '0', transform: 'translateY(14px)' }, to: { opacity: '1', transform: 'none' } },
      },
      animation: { drift: 'drift 22s ease-in-out infinite', rise: 'rise .7s cubic-bezier(.2,.7,.2,1) both' },
    },
  },
  plugins: [],
} satisfies Config;
