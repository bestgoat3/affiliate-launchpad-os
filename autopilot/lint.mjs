// Compliance gate. Usage: node autopilot/lint.mjs <post.json> [...]
// Exits 1 if any post breaks a rule, so nothing unchecked reaches the render or publish step.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const rules = JSON.parse(readFileSync(join(here, 'rules.json'), 'utf8'));

export function lintPost(post) {
  const problems = [];
  const need = ['id', 'hook', 'slides', 'caption', 'cta_keyword', 'dm_text'];
  for (const k of need) if (!post[k] || post[k].length === 0) problems.push(`missing "${k}"`);
  if (problems.length) return problems;

  const slideText = post.slides.map((s) => `${s.title ?? ''}. ${s.body ?? ''} ${s.foot ?? ''}`);
  const fields = { hook: post.hook, caption: post.caption, dm_text: post.dm_text };
  slideText.forEach((t, i) => (fields[`slide ${i + 1}`] = t));

  for (const [name, text] of Object.entries(fields)) {
    for (const b of rules.banned) {
      if (new RegExp(b.pattern, 'i').test(text)) problems.push(`${name}: matches /${b.pattern}/ — ${b.why}`);
    }
  }

  const disclosed = (t) => rules.disclosure_markers.some((m) => t.toLowerCase().includes(m));
  if (!disclosed(post.caption.slice(0, 200))) problems.push('caption: disclosure must be in the first 200 characters');
  if (!disclosed(post.dm_text)) problems.push('dm_text: needs a disclosure next to the link');
  if (!disclosed(slideText.join(' '))) problems.push('slides: disclosure must appear on screen');

  const L = rules.limits;
  if (post.slides.length > L.max_slides) problems.push(`too many slides (${post.slides.length} > ${L.max_slides})`);
  post.slides.forEach((s, i) => {
    if ((s.title ?? '').length > L.max_title_chars) problems.push(`slide ${i + 1}: title too long`);
    if ((s.body ?? '').length > L.max_body_chars) problems.push(`slide ${i + 1}: body too long`);
  });
  if (post.caption.length > L.max_caption_chars) problems.push('caption too long');
  if (!new RegExp(`\\b${post.cta_keyword}\\b`, 'i').test(post.caption)) problems.push('caption: must name the comment keyword');
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let failed = 0;
  for (const file of process.argv.slice(2)) {
    const problems = lintPost(JSON.parse(readFileSync(file, 'utf8')));
    if (problems.length) {
      failed++;
      console.log(`FAIL ${file}`);
      problems.forEach((p) => console.log(`  - ${p}`));
    } else console.log(`ok   ${file}`);
  }
  process.exit(failed ? 1 : 0);
}
