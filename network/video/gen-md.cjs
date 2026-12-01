#!/usr/bin/env node
// Regenerates the human-readable script docs (scripts/<id>.md) from the scene JSON.
// Usage: node video/gen-md.cjs   (edit the JSON, never the .md)
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, 'scripts');
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
  const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const words = s.scenes.map((x) => x.narration || '').join(' ').split(/\s+/).filter(Boolean).length;
  let md = `# ${s.title} (\`${s.id}\`)\n\n_Generated from ${f} by gen-md.cjs. Edit the JSON._\n\n`;
  md += `Viewports: ${s.viewports.map((v) => `${v.name} ${v.width}x${v.height} → public/media/${v.out}.mp4`).join('; ')}. `;
  md += `~${words} words ≈ ${Math.round(words / 2.9)}s of narration at the default voice rate.\n\n`;
  s.scenes.forEach((x, i) => {
    md += `## ${i + 1}. ${x.id} (${x.type}${x.route ? ` \`${x.route}\`` : ''}, min ${x.minDuration}s)\n\n`;
    md += `**Narration:** ${x.narration}\n\n**On-screen caption:** ${x.caption}\n\n`;
    if (x.type === 'card') md += `**Card:** ${x.eyebrow}: "${x.headline} *${x.pop}*"${x.bullets ? '\n' + x.bullets.map((b) => `- ${b}`).join('\n') : ''}\n\n`;
    if (x.type === 'rule') md += `**Rule (${x.kind}):** ${x.label}: ${x.title}. ${x.body}\n\n`;
    if (x.actions) md += `**Actions:** ${x.actions.map((a) => a.type + (a.selectors ? ` ${a.selectors[0]}` : '') + (a.y != null ? ` y=${a.y}` : '') + (a.ms ? ` ${a.ms}ms` : '') + (a.text ? ` "${a.text}"` : '')).join(' → ')}\n\n`;
  });
  fs.writeFileSync(path.join(dir, f.replace(/\.json$/, '.md')), md);
  console.log(`${s.id}: ${words} words`);
}
