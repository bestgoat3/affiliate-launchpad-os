// Branded full-screen "card" scenes (intro/outro/tips) and rule cards, rendered with page.setContent.
// Fonts: reuses the running app's stylesheets + font families (next/font) so cards match the product exactly.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function shell({ styles = [], sans, serif, mono, body }) {
  const links = styles.map((h) => `<link rel="stylesheet" href="${esc(h)}">`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${links}
<style>
:root{--pearl:#F7F5F2;--ink:#0E0B1A;--uv:#5B2EFF;--iris:#C9B8FF;--peach:#FFD2B0;--aqua:#B8F0E6;--muted:#5d5870;
  --nv-font:${sans || 'ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif'};--nv-serif:${serif || '"Instrument Serif",Georgia,serif'};--nv-mono:${mono || 'ui-monospace,SFMono-Regular,Menlo,monospace'}}
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%}
body{background:var(--pearl);color:var(--ink);font-family:var(--nv-font);-webkit-font-smoothing:antialiased;overflow:hidden}
.stage{position:relative;height:100vh;width:100vw;display:grid;place-items:center;padding:clamp(24px,6vw,96px);isolation:isolate}
.aurora{position:absolute;inset:-20%;z-index:-2;filter:blur(70px) saturate(120%);opacity:.9}
.aurora b{position:absolute;border-radius:50%;animation:drift 14s ease-in-out infinite alternate}
.aurora b:nth-child(1){width:46vw;height:46vw;left:6%;top:4%;background:radial-gradient(circle,var(--iris),transparent 65%)}
.aurora b:nth-child(2){width:40vw;height:40vw;right:4%;top:22%;background:radial-gradient(circle,var(--peach),transparent 65%);animation-duration:17s}
.aurora b:nth-child(3){width:38vw;height:38vw;left:28%;bottom:-6%;background:radial-gradient(circle,var(--aqua),transparent 65%);animation-duration:19s}
@keyframes drift{to{transform:translate3d(4vw,-3vh,0) scale(1.08)}}
.grain{position:absolute;inset:0;z-index:-1;opacity:.06;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")}
.brand{position:absolute;left:clamp(20px,4vw,56px);top:clamp(20px,4vw,48px);display:flex;align-items:center;gap:12px;font-weight:650;font-size:clamp(16px,1.6vw,22px);letter-spacing:-.02em}
.mono{width:clamp(34px,3vw,44px);height:clamp(34px,3vw,44px);border-radius:12px;background:var(--ink);color:var(--pearl);display:grid;place-items:center;font-weight:700;position:relative;box-shadow:0 10px 30px -10px rgba(14,11,26,.5)}
.mono:after{content:"";position:absolute;right:5px;top:5px;width:7px;height:7px;border-radius:9px;background:var(--iris)}
.card{width:min(1080px,100%);padding:clamp(28px,5vw,72px);border-radius:clamp(24px,3vw,40px);background:rgba(255,255,255,.55);
  border:1px solid rgba(255,255,255,.8);box-shadow:0 40px 120px -40px rgba(14,11,26,.35),inset 0 1px 0 rgba(255,255,255,.9);
  backdrop-filter:blur(24px) saturate(140%);-webkit-backdrop-filter:blur(24px) saturate(140%);animation:rise .9s cubic-bezier(.2,.7,.2,1) both}
@keyframes rise{from{opacity:0;transform:translateY(28px) scale(.985)}to{opacity:1;transform:none}}
.eyebrow{text-transform:uppercase;letter-spacing:.22em;font-size:clamp(11px,1vw,14px);font-weight:600;color:var(--muted);animation:fade .8s .15s both}
h1{margin-top:clamp(12px,1.4vw,20px);font-size:clamp(38px,6.2vw,96px);line-height:.98;letter-spacing:-.045em;font-weight:650}
h1 em{font-family:var(--nv-serif);font-style:italic;font-weight:400;color:var(--uv);letter-spacing:-.02em;display:inline-block;animation:fade 1s .45s both}
@keyframes fade{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
ul{margin-top:clamp(18px,2.4vw,34px);display:grid;gap:clamp(8px,1vw,14px);list-style:none}
li{display:flex;gap:14px;align-items:flex-start;font-size:clamp(16px,1.8vw,24px);line-height:1.35;color:#2a2638;opacity:0;animation:fade .6s both}
li:before{content:"";flex:none;margin-top:.45em;width:10px;height:10px;border-radius:3px;background:var(--uv);box-shadow:0 0 0 4px rgba(91,46,255,.14)}
.rule{display:grid;grid-template-columns:auto 1fr;gap:clamp(18px,3vw,40px);align-items:center}
.badge{width:clamp(84px,10vw,150px);height:clamp(84px,10vw,150px);border-radius:clamp(22px,2.6vw,36px);display:grid;place-items:center;animation:pop .7s cubic-bezier(.2,1.3,.4,1) .1s both}
.badge.do{background:var(--aqua);color:#0b5a49}.badge.dont{background:var(--peach);color:#8a3a12}
.badge svg{width:46%;height:46%}
@keyframes pop{from{opacity:0;transform:scale(.6) rotate(-8deg)}to{opacity:1;transform:none}}
.label{display:inline-block;padding:6px 12px;border-radius:999px;font-weight:650;font-size:clamp(12px,1.1vw,15px);letter-spacing:.06em;text-transform:uppercase}
.label.do{background:rgba(184,240,230,.6);color:#0b5a49}.label.dont{background:rgba(255,210,176,.6);color:#8a3a12}
.rule h2{margin-top:12px;font-size:clamp(30px,4.6vw,68px);line-height:1;letter-spacing:-.04em;font-weight:650;animation:fade .7s .2s both}
.rule p{margin-top:clamp(10px,1.4vw,18px);max-width:34ch;font-size:clamp(16px,1.9vw,26px);line-height:1.4;color:var(--muted);animation:fade .7s .35s both}
.step{position:absolute;right:clamp(20px,4vw,56px);top:clamp(24px,4vw,52px);font-family:var(--nv-mono);font-size:clamp(13px,1.2vw,16px);color:var(--muted)}
@media (max-width:600px){.rule{grid-template-columns:1fr}.card{padding:28px 22px}}
</style></head><body><div class="stage"><div class="aurora"><b></b><b></b><b></b></div><div class="grain"></div>
<div class="brand"><span class="mono">N</span>Noblevant</div>${body}</div></body></html>`;
}

const ICON = {
  do: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg>',
  dont: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

function cardHtml(scene, fonts, index, total) {
  if (scene.type === 'rule') {
    const kind = scene.kind === 'do' ? 'do' : 'dont';
    const body = `<span class="step">${String(index).padStart(2, '0')} / ${String(total).padStart(2, '0')}</span>
<div class="card"><div class="rule"><div class="badge ${kind}">${ICON[kind]}</div><div>
<span class="label ${kind}">${esc(scene.label)}</span><h2>${esc(scene.title)}</h2><p>${esc(scene.body)}</p></div></div></div>`;
    return shell({ ...fonts, body });
  }
  const bullets = (scene.bullets || []).map((b, i) => `<li style="animation-delay:${0.6 + i * 0.45}s">${esc(b)}</li>`).join('');
  const body = `<div class="card"><div class="eyebrow">${esc(scene.eyebrow)}</div>
<h1>${esc(scene.headline)} <em>${esc(scene.pop)}</em></h1>${bullets ? `<ul>${bullets}</ul>` : ''}</div>`;
  return shell({ ...fonts, body });
}

module.exports = { cardHtml };
