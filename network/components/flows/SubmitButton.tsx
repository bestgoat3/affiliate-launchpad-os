'use client';
import { useFormStatus } from 'react-dom';
import { IconArrow } from './Icons';

/** Form submit with a pending state (spinner, disabled) so taps never double-submit. Label text stays stable. */
export default function SubmitButton({ children, className = 'btn-primary', arrow = true, pendingText }: {
  children: React.ReactNode; className?: string; arrow?: boolean; pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={`group ${className}`}>
      {pending ? (
        <>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" aria-hidden />
          <span>{pendingText ?? children}</span>
        </>
      ) : (
        <>
          <span>{children}</span>
          {arrow && <IconArrow size={17} className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />}
        </>
      )}
    </button>
  );
}
