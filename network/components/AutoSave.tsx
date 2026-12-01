'use client';
import { useEffect, useRef, useState } from 'react';

/** Saves the surrounding form's answers as the creator types (debounced), so they can leave and resume. */
export default function AutoSave({ formId, token, step }: { formId: string; token: string; step: string }) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    const save = async () => {
      const fd = new FormData(form);
      fd.delete('photo');
      fd.set('token', token);
      fd.set('step', step);
      setState('saving');
      try { await fetch('/api/invite/draft', { method: 'POST', body: fd, keepalive: true }); setState('saved'); } catch { setState('idle'); }
    };
    const onChange = () => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(save, 900); };
    form.addEventListener('input', onChange);
    form.addEventListener('change', onChange);
    return () => { form.removeEventListener('input', onChange); form.removeEventListener('change', onChange); if (timer.current) clearTimeout(timer.current); };
  }, [formId, token, step]);
  return <span aria-live="polite" className="text-xs text-muted">{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved. You can finish later from the same link.' : 'Your answers save automatically.'}</span>;
}
