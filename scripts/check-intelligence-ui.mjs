// Exercise the real React panels without opening a browser or listening on a port.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const result=await build({stdin:{resolveDir:root,loader:'tsx',contents:`
 import React from 'react';
 import { renderToStaticMarkup } from 'react-dom/server';
 import assert from 'node:assert/strict';
 import SuggestionPicker from './src/SuggestionPicker.tsx';
 import { defaults, buildingTypes } from './src/model.ts';
 import { generate, money } from './src/engine.ts';
 import { disciplines, projectIntelligence } from './src/intelligence.ts';
 import { IntelligenceContent, ProposalComparison, DisciplineOverlay } from './src/BuildingIntelligence.tsx';
 console.error=(...values)=>{throw new Error(values.map(String).join(' '));};
 let count=0;
 for(const use of buildingTypes){
 const brief={...defaults,use};
 const project={version:1,brief,proposals:generate(brief),selected:0};
 const designs=projectIntelligence(project);
 for(const busy of [false,true]){
  const picker=renderToStaticMarkup(<SuggestionPicker brief={brief} proposal={project.proposals[0]} busy={busy} onRequest={()=>{}} onPromptRequest={()=>{}} onInvalidate={()=>{}}/>);
  assert.ok(!/(?:^|[^a-z])(?:groq|unverified|API key|harness|schema)(?:$|[^a-z])/i.test(picker.replace(/<[^>]*>/g,'')));
  assert.ok(picker.includes(busy?'Preparing your suggestion':'Preview change'));
 }

 for(let selected=0;selected<designs.length;selected++)for(const tab of disciplines){
  const data=designs[selected];
  const content=renderToStaticMarkup(<IntelligenceContent data={data} brief={brief} tab={tab} onTab={()=>{}}/>);
  const comparison=renderToStaticMarkup(<ProposalComparison designs={designs} selected={selected} tab={tab} onSelect={()=>{}}/>);
  assert.ok(!/(?:^|[^a-z])(?:groq|unverified|API key|harness|schema)(?:$|[^a-z])/i.test(content.replace(/<[^>]*>/g,'')));
  const overlay=renderToStaticMarkup(<svg><DisciplineOverlay data={data} tab={tab}/></svg>);
  assert.equal((comparison.match(/aria-pressed="true"/g)||[]).length,1);
  assert.equal((comparison.match(/<button/g)||[]).length,designs.length);
  for(const d of designs)assert.ok(comparison.includes(d.title));
  if(tab==='Overview'||tab==='Structure'||tab==='Cost'||tab==='Schedule'||tab==='Planning')assert.ok(content.includes(data.title));
  if(tab==='MEP'){assert.ok(content.includes(data.metrics.load+' kW'));assert.ok(content.includes(data.mep.roomLoads[0].name.replaceAll('&','&amp;')));assert.ok(!overlay.includes('polyline'),'MEP must not invent service routes from room centres');}
  if(tab==='Fire'){assert.ok(content.includes(data.fire.connected+' / '+data.overview.roomCount));assert.ok(overlay.includes('polyline'));}
  if(tab==='Structure')assert.equal((overlay.match(/<rect/g)||[]).length,9);
  if(tab==='Cost')assert.ok(content.includes(money(data.cost.budget)));
  if(tab==='Schedule')assert.ok(content.includes(data.metrics.weeks+' indicative weeks'));
  if(tab==='Planning')assert.ok(content.includes('Confirm the applicable limits'));
  count++;
 }
 }
 console.log(count+' real React panel/comparison/overlay combinations passed. No browser or server used.');
`},bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',external:['react','react/*','react-dom/server','zod'],logLevel:'silent'});
process.stdout.write(execFileSync(process.execPath,['--input-type=commonjs'],{cwd:root,input:result.outputFiles[0].text,encoding:'utf8'}));
