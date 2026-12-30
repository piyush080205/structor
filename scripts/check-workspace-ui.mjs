import { build, transform } from 'esbuild';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const stylesheet=await readFile(new URL('../src/workspace.css',import.meta.url),'utf8'),cssResult=await transform(stylesheet,{loader:'css',minify:true,logLevel:'silent'});assert.equal(cssResult.warnings.length,0,'Workspace CSS must parse without syntax warnings');assert.ok(cssResult.code.includes('.project-workspace'));
const finishedCss=await transform(await readFile(new URL('../src/finished.css',import.meta.url),'utf8'),{loader:'css',minify:true,logLevel:'silent'});assert.equal(finishedCss.warnings.length,0);
for(const path of ['../src/workspace/delivery-engineering.css'])assert.equal((await transform(await readFile(new URL(path,import.meta.url),'utf8'),{loader:'css',minify:true,logLevel:'silent'})).warnings.length,0);
const bundled=await build({stdin:{resolveDir:root,loader:'tsx',contents:`
 import React from 'react';
 import { renderToStaticMarkup } from 'react-dom/server';
 import assert from 'node:assert/strict';
 import { defaults,buildingTypes } from './src/model.ts';
 import { generate } from './src/engine.ts';
 import { floorDrawing,importLegacy } from './src/buildingModel.ts';
 import EngineeringWorkbench from './src/workspace/EngineeringWorkbench.tsx';
 import SubmissionPanel from './src/workspace/SubmissionPanel.tsx';
 import InteriorView from './src/workspace/InteriorView.tsx';
 import FinishedBuilding from './src/FinishedBuilding.tsx';
 import PlanDrawing from './src/workspace/PlanDrawing.tsx';
 import { IntelligenceContent } from './src/BuildingIntelligence.tsx';
 import WindowCoverage from './src/workspace/WindowCoverage.tsx';
 import {buildingWindows} from './src/windows.ts';
 import MepPanel from './src/workspace/MepPanel.tsx';
 import {generateMep} from './src/mep.ts';
 import {mepSystems} from './src/mepSchema.ts';
 import FloorAccess from './src/workspace/FloorAccess.tsx';
 import { modelIntelligence } from './src/modelIntelligence.ts';
 import InspectorPanel,{dimensionInput} from './src/workspace/InspectorPanel.tsx';
 import ProjectBriefEditor from './src/ProjectBriefEditor.tsx';
 console.error=(...values)=>{throw new Error(values.map(String).join(' '));};
 let rendered=0;
 const auditModel=importLegacy({version:1,brief:defaults,proposals:[generate(defaults)[0]],selected:0}),auditDesign=auditModel.designs[0];
 const auditData=modelIntelligence(auditModel,auditDesign.id,auditDesign.floors[1].id),auditScope={floorName:'Floor 1',floorCount:2,groundRoomCount:auditData.groundRoomCount};
 const overview=renderToStaticMarkup(<IntelligenceContent data={auditData} brief={defaults} scope={auditScope} tab="Overview" onTab={()=>{}}/>);
 assert.ok(overview.includes('all 2 independent floors'));
 const exterior=renderToStaticMarkup(<FinishedBuilding drawings={auditDesign.floors.map(f=>floorDrawing(auditModel,auditDesign.id,f.id))} brief={defaults} caption="Fixture" busy={false} onSave={()=>{}}/>);assert.ok(exterior.includes('Download image'));assert.ok(exterior.includes('Exterior finish'));
 const engineeringHtml=renderToStaticMarkup(<EngineeringWorkbench model={auditModel} designId={auditDesign.id} busy={false} propose={()=>{}}/>);assert.ok(engineeringHtml.includes('Calculate and review RCC design'));const submissionHtml=renderToStaticMarkup(<SubmissionPanel model={auditModel} designId={auditDesign.id} revisionId="fixture" projectId="fixture" busy={false} propose={()=>{}} assets={[]} upload={()=>{}}/>);assert.ok(submissionHtml.includes('Download submission review package'));const interiorHtml=renderToStaticMarkup(<InteriorView model={auditModel} designId={auditDesign.id} floorId={auditDesign.floors[0].id} busy={false} propose={()=>{}}/>);assert.ok(interiorHtml.includes('Whole floor cutaway'));
 const upperPlan=renderToStaticMarkup(<PlanDrawing drawing={floorDrawing(auditModel,auditDesign.id,auditDesign.floors[1].id)} brief={defaults} floorIndex={1}/>);
 assert.ok(upperPlan.includes('>DN</text>'));
 const accessPanel=renderToStaticMarkup(<FloorAccess access={auditData.access} busy={false} preview={()=>{}}/>);
 assert.ok(accessPanel.includes('14 / 14 room centres connected'));assert.ok(!accessPanel.includes('Preview access improvements'));assert.ok(accessPanel.includes('Unverified'));
 const windowPanel=renderToStaticMarkup(<WindowCoverage coverage={buildingWindows(auditDesign.floors.map(f=>floorDrawing(auditModel,auditDesign.id,f.id)))} busy={false} preview={()=>{}}/>);assert.ok(windowPanel.includes('12 / 12 rooms have windows'));assert.ok(!windowPanel.includes('Preview missing windows'));
 const missingWindowModel=structuredClone(auditModel);missingWindowModel.elements=missingWindowModel.elements.filter(e=>e.type!=='window');const missingWindowPanel=renderToStaticMarkup(<WindowCoverage coverage={buildingWindows(auditDesign.floors.map(f=>floorDrawing(missingWindowModel,auditDesign.id,f.id)))} busy={false} preview={()=>{}}/>);assert.ok(missingWindowPanel.includes('0 / 12 rooms have windows'));assert.ok(missingWindowPanel.includes('Preview missing windows'));rendered+=2;
 const serviceModel=structuredClone(auditModel);serviceModel.mepLayouts=[generateMep(serviceModel,auditDesign.id)];
 const servicePanel=renderToStaticMarkup(<MepPanel model={serviceModel} designId={auditDesign.id} systems={[...mepSystems]} setSystems={()=>{}} busy={false} preview={()=>{}}/>);assert.ok(servicePanel.includes('Saved concept'));assert.ok(servicePanel.includes('0 unconnected points'));assert.ok(servicePanel.includes('0 inter-system clearance conflicts'));
 const servicePlan=renderToStaticMarkup(<PlanDrawing drawing={floorDrawing(serviceModel,auditDesign.id,auditDesign.floors[0].id)} brief={defaults} mep={serviceModel.mepLayouts[0]} floorId={auditDesign.floors[0].id} mepSystems={[...mepSystems]}/>);assert.ok(servicePlan.includes('Saved MEP coordination routes'));assert.ok(servicePlan.includes('distribution board'));rendered+=2;
 const blockedModel=structuredClone(auditModel);blockedModel.elements=blockedModel.elements.filter(e=>e.type!=='door');
 const blockedData=modelIntelligence(blockedModel,auditDesign.id,auditDesign.floors[1].id);
 const blockedPanel=renderToStaticMarkup(<FloorAccess access={blockedData.access} busy={false} preview={()=>{}}/>);
 assert.ok(blockedPanel.includes('Preview access improvements'));assert.ok(blockedPanel.includes('0 / 14 room centres connected'));
 const blockedPlan=renderToStaticMarkup(<PlanDrawing drawing={floorDrawing(blockedModel,auditDesign.id,auditDesign.floors[1].id)} brief={defaults} floorIndex={1} access={blockedData.access.floors[1]}/>);
 assert.ok(blockedPlan.includes('no modelled route to a ground-floor exit'));assert.match(blockedPlan,/width="[0-9.]+" height="1" fill="#d9e7d8"/);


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
`},bundle:true,write:false,loader:{'.css':'empty'},platform:'node',format:'cjs',jsx:'automatic',external:['react','react/*','react-dom/server','zod'],logLevel:'silent'});
process.stdout.write(execFileSync(process.execPath,['--input-type=commonjs'],{cwd:root,input:bundled.outputFiles[0].text,encoding:'utf8'}));
