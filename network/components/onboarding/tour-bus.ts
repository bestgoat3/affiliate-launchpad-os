// Tiny event bus so any button can start the product tour without prop drilling.
export const TOUR_KEY = 'nb_tour_v1';
export function startTour(): void {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(TOUR_KEY, JSON.stringify({ active: true, step: 0 })); } catch { /* storage blocked: the event still starts it */ }
  window.dispatchEvent(new CustomEvent('nb:tour:start'));
}
