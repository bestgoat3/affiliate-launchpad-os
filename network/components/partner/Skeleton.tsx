/** Loading placeholders shaped like the real layout (shimmer is disabled for reduced motion). */
export function Bone({ className = '' }: { className?: string }) {
  return <div className={`relative overflow-hidden rounded-[14px] bg-line/[.07] ${className}`}>
    <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 to-transparent motion-safe:animate-[shimmer_1.6s_infinite] [[data-theme=dark]_&]:via-white/5" />
    <style>{`@keyframes shimmer{to{transform:translateX(100%)}}`}</style>
  </div>;
}

export default function PageSkeleton({ hero = true }: { hero?: boolean }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Bone className="mb-3 h-3 w-24" />
      <Bone className="mb-8 h-11 w-72 max-w-full" />
      {hero && <Bone className="mb-4 h-56 w-full !rounded-[26px]" />}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Bone key={i} className="h-28" />)}</div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]"><Bone className="h-72" /><Bone className="h-72" /></div>
    </div>
  );
}
