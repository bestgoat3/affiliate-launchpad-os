// Injected into every page during recording (page.addInitScript). Draws a smooth cursor that follows
// real mouse events, a click ripple, and a branded caption lower-third. Pure DOM, no dependencies.
// Exposes window.__nv.caption(text) and window.__nv.hideCaption().
(() => {
  // Guard on the DOM, not window: page.setContent/document.open keep window globals but wipe the DOM
  // (and its listeners), so the overlay must re-install whenever its elements are gone.
  if (document.getElementById('__nv_cursor')) return;
  const css = `
  #__nv_cursor{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483646;pointer-events:none;
    transform:translate(-100px,-100px);transition:transform 90ms cubic-bezier(.2,.7,.2,1);filter:drop-shadow(0 4px 10px rgba(14,11,26,.35))}
  .__nv_ripple{position:fixed;z-index:2147483645;pointer-events:none;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:999px;
    border:2px solid #5B2EFF;background:rgba(91,46,255,.18);animation:__nvr 620ms cubic-bezier(.2,.7,.2,1) forwards}
  @keyframes __nvr{from{transform:scale(1);opacity:1}to{transform:scale(5.2);opacity:0}}
  #__nv_cap{position:fixed;left:50%;bottom:28px;z-index:2147483644;pointer-events:none;max-width:min(900px,calc(100vw - 32px));
    transform:translate(-50%,16px);opacity:0;transition:opacity .35s ease,transform .35s cubic-bezier(.2,.7,.2,1);
    display:flex;gap:12px;align-items:center;padding:12px 18px 12px 12px;border-radius:999px;
    background:rgba(14,11,26,.82);color:#F7F5F2;backdrop-filter:blur(14px) saturate(140%);-webkit-backdrop-filter:blur(14px) saturate(140%);
    box-shadow:0 18px 50px -12px rgba(14,11,26,.55),inset 0 1px 0 rgba(255,255,255,.12);
    font:600 clamp(14px,1.6vw,19px)/1.35 var(--nv-font,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif);letter-spacing:-.01em}
  #__nv_cap.on{opacity:1;transform:translate(-50%,0)}
  #__nv_cap i{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:9px;background:#F7F5F2;color:#0E0B1A;
    font:700 15px/1 var(--nv-font,ui-sans-serif,system-ui,sans-serif);font-style:normal;position:relative}
  #__nv_cap i:after{content:"";position:absolute;right:-2px;top:-2px;width:7px;height:7px;border-radius:9px;background:#C9B8FF}
  html{scroll-behavior:smooth}`;
  const mount = () => {
    if (!document.body || document.getElementById('__nv_cursor')) return;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const cur = document.createElement('div'); cur.id = '__nv_cursor';
    cur.innerHTML = '<svg viewBox="0 0 26 26" width="26" height="26"><path d="M5 3l15 9.2-6.6 1.5L10 20z" fill="#0E0B1A" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(cur);
    const cap = document.createElement('div'); cap.id = '__nv_cap'; cap.innerHTML = '<i>N</i><span></span>';
    document.body.appendChild(cap);
    const pos = window.__nvLastPos || { x: -100, y: -100 };
    cur.style.transform = `translate(${pos.x - 4}px,${pos.y - 3}px)`;
    if (window.__nvPendingCaption) window.__nv.caption(window.__nvPendingCaption);
  };
  window.__nv = {
    caption(text) {
      window.__nvPendingCaption = text;
      const cap = document.getElementById('__nv_cap'); if (!cap) return;
      cap.querySelector('span').textContent = text;
      requestAnimationFrame(() => cap.classList.add('on'));
    },
    hideCaption() { window.__nvPendingCaption = ''; const cap = document.getElementById('__nv_cap'); if (cap) cap.classList.remove('on'); },
  };
  addEventListener('mousemove', (e) => {
    window.__nvLastPos = { x: e.clientX, y: e.clientY };
    const c = document.getElementById('__nv_cursor'); if (c) c.style.transform = `translate(${e.clientX - 4}px,${e.clientY - 3}px)`;
  }, true);
  addEventListener('mousedown', (e) => {
    const r = document.createElement('div'); r.className = '__nv_ripple'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
    document.body.appendChild(r); setTimeout(() => r.remove(), 700);
  }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  new MutationObserver(() => { if (!document.getElementById('__nv_cursor')) mount(); }).observe(document.documentElement, { childList: true, subtree: false });
})();
