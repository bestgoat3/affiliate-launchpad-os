import { SOCIAL_PLATFORMS, type Social } from '@/lib/socials';

/** Editable social rows (server-rendered form fields). Used in onboarding, partner Links page, and admin. */
export default function SocialsFields({ socials, rows = 3, avatarUrl }: { socials: Social[]; rows?: number; avatarUrl?: string | null }) {
  const n = Math.max(rows, socials.length);
  return (
    <div className="space-y-2">
      <div className="label">Social profiles (shown on your profile page)</div>
      {avatarUrl !== undefined && (
        <input name="avatar_url" className="input" placeholder="Profile photo link (https://…, optional — we use your Instagram photo otherwise)" defaultValue={avatarUrl ?? ''} aria-label="Profile photo link" />
      )}
      {Array.from({ length: n }).map((_, i) => {
        const s = socials[i];
        return (
          <div key={i} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-2 sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)]">
            <select name={`social_platform_${i}`} className="input" defaultValue={s?.platform ?? SOCIAL_PLATFORMS[i]?.key ?? 'tiktok'} aria-label={`Platform ${i + 1}`}>
              {SOCIAL_PLATFORMS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            </select>
            <input name={`social_handle_${i}`} className="input" placeholder="@handle" defaultValue={s?.handle ? '@' + s.handle : ''} aria-label={`Handle ${i + 1}`} />
            <input name={`social_url_${i}`} className="input col-span-2 sm:col-span-1" placeholder="Profile link (optional)" defaultValue={s?.url ?? ''} aria-label={`Profile link ${i + 1}`} />
          </div>
        );
      })}
    </div>
  );
}
