import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const bundled=await build({stdin:{resolveDir:root,loader:'tsx',contents:`
 import React from 'react';
 import { renderToStaticMarkup } from 'react-dom/server';
 import assert from 'node:assert/strict';
 import { defaults,buildingTypes } from './src/model.ts';
 import { generate } from './src/engine.ts';
 import { floorDrawing,importLegacy } from './src/buildingModel.ts';
 import PlanDrawing from './src/workspace/PlanDrawing.tsx';
 import InspectorPanel,{dimensionInput} from './src/workspace/InspectorPanel.tsx';
 import ProjectBriefEditor from './src/ProjectBriefEditor.tsx';
 console.error=(...values)=>{throw new Error(values.map(String).join(' '));};
 let rendered=0;
 assert.equal(dimensionInput(1.3239999999999998),'1.324');
 assert.equal(dimensionInput(0.30000000000000004),'0.3');
 for(const use of buildingTypes){
  const brief={...defaults,use},model=importLegacy({version:1,brief,proposals:generate(brief),selected:0});
  for(const d of model.designs)for(const floor of d.floors){
   const drawing=floorDrawing(model,d.id,floor.id),room=model.elements.find(e=>e.type==='room'&&e.floorId===floor.id),opening=model.elements.find(e=>(e.type==='door'||e.type==='window')&&e.floorId===floor.id),wall=model.elements.find(e=>e.type==='wall'&&e.floorId===floor.id);
   const interactive=renderToStaticMarkup(<PlanDrawing drawing={drawing} brief={brief} pick={()=>{}} selected={[room.id]}/>);
   assert.ok(interactive.includes('Interactive floor plan'));assert.ok(interactive.includes('aria-pressed="true"'));assert.ok(interactive.includes('tabindex="0"'));
   const readonly=renderToStaticMarkup(<PlanDrawing drawing={drawing} brief={brief}/>);assert.ok(!readonly.includes('role="button"'));assert.ok(!readonly.includes('tabindex'));
   for(const selected of [[],[room.id],[wall.id],[opening.id],[room.id,opening.id]]){
    const inspector=renderToStaticMarkup(<InspectorPanel model={model} selectedIds={selected} busy={false} propose={()=>{}}/>);
    assert.ok(!inspector.includes('NaN'));assert.ok(!/value="\\d+\\.\\d{5}/.test(inspector));
    if(!selected.length)assert.ok(inspector.includes('Make a selection'));
    if(selected.length===1&&selected[0]===room.id)assert.ok(inspector.includes('Preview resize'));
    rendered++;
   }
   rendered+=2;
  }
  const briefEditor=renderToStaticMarkup(<ProjectBriefEditor model={model} floorId={model.designs[0].floors[0].id} selectedIds={[]} propose={()=>{}} expanded/>);
  assert.ok(briefEditor.includes('<details open=""'));assert.ok(briefEditor.includes('brief-field-grid'));rendered++;
 }
 console.log(rendered+' workspace plan, inspector and brief states passed. Browser layout and pointer interaction are not exercised.');
`},bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',external:['react','react/*','react-dom/server','zod'],logLevel:'silent'});
process.stdout.write(execFileSync(process.execPath,['--input-type=commonjs'],{cwd:root,input:bundled.outputFiles[0].text,encoding:'utf8'}));
