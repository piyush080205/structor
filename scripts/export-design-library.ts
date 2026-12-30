import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildingTypes, colors, defaults } from '../src/model.ts';
import { calculate, checks, generate, geometryIssues } from '../src/engine.ts';
import { typologyCatalog } from '../src/typedLayouts.ts';
const root=fileURLToPath(new URL('../references/designs/',import.meta.url));
const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
await mkdir(root,{recursive:true});
const manifest=JSON.parse(await readFile(resolve(root,'sources.json'),'utf8'));
await writeFile(resolve(root,'library.json'),JSON.stringify({schemaVersion:1,sourceType:'original-parameterized-templates',units:'metres',catalog:typologyCatalog,sourceManifests:['sources.json','typology-research.json'],note:'Original layouts in src/typedLayouts.ts; classic house variants in src/engine.ts. Published drawings are not traced.'},null,2)+'\n');
const sections:string[]=[];let count=0;
for(const use of buildingTypes){
 const brief={...defaults,use},directory=use.toLowerCase(),folder=resolve(root,'generated',directory);await mkdir(folder,{recursive:true});const cards:string[]=[];
 for(const proposal of generate(brief)){
  const issues=geometryIssues(proposal,brief);if(issues.length)throw new Error(issues.join(' '));
  const record={sourceType:'original-parameterized-template',brief,proposal,derived:calculate(proposal,brief),checks:checks(proposal,brief)};
  await writeFile(resolve(folder,`${proposal.id}.json`),JSON.stringify(record,null,2)+'\n');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${brief.width} ${brief.depth}" role="img"><title>${esc(proposal.title)} — original Structor template</title><rect width="${brief.width}" height="${brief.depth}" fill="#edf1e6"/>${proposal.rooms.map(r=>`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${colors[r.kind]}" stroke="#647768" stroke-width=".03"/><text x="${r.x+r.w/2}" y="${r.y+r.h/2}" text-anchor="middle" font-family="sans-serif" font-size="${Math.min(.28,r.w/Math.max(r.name.length,8)*1.5)}" fill="#263c33">${esc(r.name)}</text>`).join('')}${proposal.walls.map(w=>`<line x1="${w.x}" y1="${w.y}" x2="${w.x+(w.vertical?0:w.length)}" y2="${w.y+(w.vertical?w.length:0)}" stroke="#344d3c" stroke-width=".07"/>`).join('')}${proposal.openings.map(o=>{const w=proposal.walls.find(w=>w.id===o.wallId)!;const x=w.x+(w.vertical?0:o.offset),y=w.y+(w.vertical?o.offset:0);return `<line x1="${x}" y1="${y}" x2="${x+(w.vertical?0:o.width)}" y2="${y+(w.vertical?o.width:0)}" stroke="${o.kind==='door'?'#f6f7ed':'#6f9daa'}" stroke-width=".11"/>`;}).join('')}</svg>`;
  await writeFile(resolve(folder,`${proposal.id}.svg`),svg);
  cards.push(`<article><img src="generated/${directory}/${proposal.id}.svg" alt="${esc(proposal.title)}"/><h3>${esc(proposal.title)}</h3><p>${esc(proposal.designFamily??'central-spine')} · ${record.derived.total} m² over ${brief.floors} repeated floors</p><a href="generated/${directory}/${proposal.id}.json">Editable geometry and calculations JSON</a></article>`);count++;
 }
 sections.push(`<section><h2>${use}</h2><div class="grid">${cards.join('')}</div></section>`);
}
const researched=JSON.parse(await readFile(resolve(root,'typology-research.json'),'utf8'));
const sources=[...manifest.sources,...researched.sources.map((s:{title:string;sourceUrl:string;rights:string})=>({...s,licenseObserved:s.rights}))].map((source:{sourceUrl:string;title:string;licenseObserved:string})=>`<li><a href="${esc(source.sourceUrl)}">${esc(source.title)}</a> — ${esc(source.licenseObserved)}</li>`).join('');
await writeFile(resolve(root,'index.html'),`<!doctype html><html lang="en"><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>Structor design reference library</title><style>body{margin:40px auto;max-width:1200px;padding:0 24px;font:15px/1.6 system-ui;background:#f5f5ee;color:#263c33}h1,h2{font-family:Georgia,serif}a{color:#496d4b}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px}article{background:#fffef8;padding:18px;border:1px solid #d9dfd0;border-radius:10px}article img{width:100%;height:240px}article h3{font-size:16px}article p{font-size:12px}.note{padding:18px;background:#e8eddf;border-radius:8px}</style><h1>Structor · design reference library</h1><p class="note">${count} editable sample proposals across five building uses. These are original parameterized layouts, not scraped or traced drawings. External-source research metadata is in sources.json and typology-research.json. Original image-download status is in download-report.json. All layouts are preliminary and require professional design and local-rule review.</p>${sections.join('')}<h2>Researched external references</h2><ul>${sources}</ul><p>Open courts and gardens are excluded from room-area totals. Dimensions are demonstration assumptions, not sourced requirements.</p></html>`);
console.log(`Exported ${count} JSON records, ${count} SVG previews, library.json and an offline gallery to references/designs.`);
