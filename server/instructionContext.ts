import { z } from 'zod';
import { programConstraints } from '../src/designResearch.ts';
import { assessWindows } from '../src/windows.ts';
import { siliguriAIContext } from '../src/siliguriRules.ts';
import { floorDrawing, validateModel, type BuildingModelV2, type Element } from '../src/buildingModel.ts';
export const instructionSchema=z.object({baseRevision:z.string().uuid(),designId:z.string().uuid(),floorId:z.string().uuid().optional(),selectedIds:z.array(z.string().uuid()).max(100),text:z.string().trim().min(1).max(3000)}).strict();
export type InstructionInput=z.infer<typeof instructionSchema>;
export function assembleInstructionContext(raw:BuildingModelV2,input:InstructionInput,conversation:{role:string;text:string}[]=[]){
 const model=validateModel(raw),design=model.designs.find(d=>d.id===input.designId);
 if(!design)throw new Error('Select a design in this project.');
 if(input.floorId&&!design.floors.some(f=>f.id===input.floorId))throw new Error('Choose a floor in the selected design.');
 const all=model.elements.filter(e=>e.designId===design.id),selected=Array.from(new Set(input.selectedIds)).map(id=>{
  const e=all.find(e=>e.id===id);if(!e)throw new Error('Selection contains an element outside this design.');return e;
 });
 const floors=new Set(selected.length?selected.map(e=>e.floorId):input.floorId?[input.floorId]:design.floors.map(f=>f.id));
 const candidates=all.filter(e=>floors.has(e.floorId)),nearby=new Set(selected.map(e=>e.id));
 for(const e of selected){
  if(e.type==='room')for(const wall of all)if(wall.type==='wall'&&wall.roomIds.includes(e.id)){nearby.add(wall.id);wall.roomIds.forEach(id=>nearby.add(id));}
  if(e.type==='wall')e.roomIds.forEach(id=>nearby.add(id));
  if(e.type==='door'||e.type==='window'){nearby.add(e.wallId);const host=all.find(w=>w.id===e.wallId);if(host?.type==='wall')host.roomIds.forEach(id=>nearby.add(id));}
 }
 for(const e of all)if((e.type==='door'||e.type==='window')&&nearby.has(e.wallId))nearby.add(e.id);
 const adjacent=all.filter(e=>nearby.has(e.id)&&!input.selectedIds.includes(e.id));
 return {version:2 as const,baseRevision:input.baseRevision,design:{id:design.id,title:design.title,floors:design.floors},activeFloorId:input.floorId??null,text:input.text,
  selected,adjacent,candidates,brief:model.brief,briefValues:model.briefValues,program:{family:design.designFamily??'legacy',constraints:programConstraints},
  windowCoverage:design.floors.filter(f=>floors.has(f.id)).map(f=>{const a=assessWindows(floorDrawing(model,design.id,f.id));return {floorId:f.id,covered:a.covered,roomCount:a.roomCount,missing:a.missing,invalid:a.invalid.map(c=>({id:c.window.id,reason:c.reason}))};}),planning:siliguriAIContext(model,design.id),
  requirements:model.requirements.filter(r=>!r.floorId||floors.has(r.floorId)),constraints:model.constraints.filter(c=>!c.elementIds.length||c.elementIds.some(id=>all.some(e=>e.id===id))),
  locks:all.filter(e=>e.locked).map(e=>e.id),dependencies:model.results.filter(r=>r.designId===design.id).map(r=>({id:r.id,discipline:r.discipline,consumes:r.consumes,engineVersion:r.engineVersion,freshness:r.freshness})),
  issues:model.issues.filter(i=>!i.elementIds.length||i.elementIds.some(id=>all.some(e=>e.id===id))),conversation:conversation.slice(-12).map(m=>({role:m.role,text:m.text.slice(0,2000)}))};
}
export type InstructionContext=ReturnType<typeof assembleInstructionContext>;
export function clarificationForSelection(context:InstructionContext){
 const types:Record<string,Element['type'][]>= {room:['room'],door:['door'],window:['window'],wall:['wall'],partition:['wall']};
 for(const match of context.text.matchAll(/\b(?:this|that|selected)\s+(room|door|window|wall|partition)\b/gi)){
  const kind=match[1].toLowerCase(),matches=context.selected.filter(e=>types[kind].includes(e.type));
  if(matches.length!==1)return `Which ${kind} should change? Select one ${kind}, then answer here.`;
 }
 return null;
}
