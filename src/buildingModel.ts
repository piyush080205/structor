import {engineeringSchema} from './engineering/schema.ts';
import {interiorSchema} from './interior.ts';
import {submissionSchema} from './submission.ts';
import {appearanceSchema} from './appearanceSchema.ts';
import { mepLayoutSchema } from './mepSchema.ts';
import { validateMep, mepAssessment } from './mep.ts';
import { assessWindows } from './windows.ts';
import { designResearch } from './designResearch.ts';
import { generatedEntryOpening, generatedFloorDrawing } from './floorOpenings.ts';
import { professionalSchema } from './professionalSchema.ts';
import { generatedAccessOpening } from './circulation.ts';
import { buildingAccess } from './access.ts';
import { stairIssues } from './stairs.ts';
import { z } from 'zod';
import { briefSchema, type Brief, type Project, type Proposal } from './model.ts';
import { geometryIssues, round } from './engine.ts';
const uuid=z.string().uuid(),n=z.number().finite();
const point=z.object({x:n,y:n}).strict();
const base={id:uuid,designId:uuid,floorId:uuid,locked:z.boolean(),legacyId:z.string().optional()};
const room=z.object({...base,type:z.literal('room'),name:z.string().min(1).max(60),kind:z.enum(['living','wet','bed','service','work']),unitId:z.string().min(1).max(40).optional(),accessZone:z.enum(['shared','guest','staff']).optional(),circulation:z.boolean().optional(),publicAccess:z.boolean().optional(),stairCore:z.boolean().optional(),stairReverse:z.boolean().optional(),x:n,y:n,w:n.min(1),h:n.min(1),boundary:z.array(point).length(5)}).strict();
const wall=z.object({...base,type:z.literal('wall'),x:n,y:n,length:n.min(.05),vertical:z.boolean(),roomIds:z.array(uuid)}).strict();
const opening=z.object({...base,type:z.enum(['door','window']),wallId:uuid,offset:n.min(0),width:n.min(.3).max(5),accessGenerated:z.boolean().optional(),entryGenerated:z.boolean().optional(),entryRole:z.enum(['main','service']).optional(),windowGenerated:z.boolean().optional()}).strict();
const conceptual=z.object({...base,type:z.enum(['structure','service']),name:z.string(),geometry:z.array(point),properties:z.record(z.union([z.string(),n,z.boolean(),z.null()]))}).strict();
export const elementSchema=z.union([room,wall,opening,conceptual]);
export type Element=z.infer<typeof elementSchema>;
const fact=z.object({value:z.union([z.string(),n,z.boolean(),z.null()]),status:z.enum(['supplied','assumed','unknown'])}).strict().refine(v=>v.status!=='unknown'||v.value===null);
export const modelV2Schema=z.object({
 engineering:engineeringSchema.optional(),
 interiors:z.array(interiorSchema).max(12).optional(),
 submission:submissionSchema.optional(),
 appearances:z.array(appearanceSchema).max(12).optional(),
 mepLayouts:z.array(mepLayoutSchema).max(12).optional(),
 professional:professionalSchema.optional(),
 version:z.literal(2),units:z.literal('m'),currency:z.literal('INR'),brief:briefSchema,
 briefValues:z.record(fact),requirements:z.array(z.object({id:uuid,name:z.string().min(1),minArea:n.nonnegative().nullable(),floorId:uuid.nullable()})),constraints:z.array(z.object({id:uuid,text:z.string(),elementIds:z.array(uuid)})),
 designs:z.array(z.object({id:uuid,title:z.string(),priority:z.enum(['economy','space','comfort']),legacyId:z.string().optional(),designFamily:z.string().max(50).optional(),referenceIds:z.array(z.string().max(80)).max(10).optional(),floors:z.array(z.object({id:uuid,name:z.string(),elevation:n})).min(1).max(3)})).min(1).max(12),elements:z.array(elementSchema).max(20000),
 issues:z.array(z.object({id:uuid,elementIds:z.array(uuid),message:z.string(),severity:z.enum(['review','blocking'])})),
 sources:z.array(z.object({id:uuid,title:z.string(),uri:z.string()})),
 results:z.array(z.object({id:uuid,designId:uuid,discipline:z.enum(['Structure','MEP','Fire']),revisionId:uuid,maturity:z.enum(['Concept','Calculated','Checks completed','Reviewed']),reviewPurpose:z.string().nullable(),scope:z.string().optional(),freshness:z.enum(['Current','Reassessment needed']),engineVersion:z.string(),consumes:z.array(z.string()),assumptions:z.array(z.string()),issues:z.array(z.string()),values:z.record(n)})),
}).strict();
export type BuildingModelV2=z.infer<typeof modelV2Schema>;
export const boundary=(r:{x:number;y:number;w:number;h:number})=>[{x:r.x,y:r.y},{x:r.x+r.w,y:r.y},{x:r.x+r.w,y:r.y+r.h},{x:r.x,y:r.y+r.h},{x:r.x,y:r.y}];
const near=(a:number,b:number)=>Math.abs(a-b)<1e-6;
export function wallRooms(model:BuildingModelV2,w:Extract<Element,{type:'wall'}>){
 return model.elements.filter((r):r is Extract<Element,{type:'room'}>=>r.type==='room'&&r.floorId===w.floorId&&r.designId===w.designId).filter(r=>w.vertical
 ?(near(w.x,r.x)||near(w.x,r.x+r.w))&&Math.min(w.y+w.length,r.y+r.h)>Math.max(w.y,r.y)+1e-6
 :(near(w.y,r.y)||near(w.y,r.y+r.h))&&Math.min(w.x+w.length,r.x+r.w)>Math.max(w.x,r.x)+1e-6).map(r=>r.id);
}
export function coordinate(model:BuildingModelV2){for(const r of model.elements)if(r.type==='room')r.boundary=boundary(r);for(const w of model.elements)if(w.type==='wall')w.roomIds=wallRooms(model,w);}
export function floorDrawing(model:BuildingModelV2,designId:string,floorId:string):Proposal{
 const d=model.designs.find(d=>d.id===designId);if(!d||!d.floors.some(f=>f.id===floorId))throw new Error('Choose a floor in this design.');
 const elements=model.elements.filter(e=>e.designId===designId&&e.floorId===floorId);
 return {id:d.id,title:d.title,priority:d.priority,revision:1,...(d.designFamily?{designFamily:d.designFamily}:{}),...(d.referenceIds?{referenceIds:d.referenceIds}:{}),rooms:elements.filter(e=>e.type==='room').map(({id,name,kind,x,y,w,h,unitId,accessZone,circulation,publicAccess,stairCore,stairReverse})=>({id,name,kind,x,y,w,h,...(unitId?{unitId}:{}),...(accessZone?{accessZone}:{}),...(circulation===undefined?{}:{circulation}),...(publicAccess===undefined?{}:{publicAccess}),...(stairCore===undefined?{}:{stairCore}),...(stairReverse===undefined?{}:{stairReverse})})),walls:elements.filter(e=>e.type==='wall').map(({id,x,y,length,vertical})=>({id,x,y,length,vertical})),openings:elements.filter((e):e is Extract<Element,{type:'door'|'window'}>=>e.type==='door'||e.type==='window').map(e=>({id:e.id,wallId:e.wallId,offset:e.offset,width:e.width,kind:e.type,...(e.windowGenerated===undefined?{}:{windowGenerated:e.windowGenerated}),...(e.entryRole?{entryRole:e.entryRole}:{}),...(e.type==='door'?{accessGenerated:generatedAccessOpening(e),entryGenerated:generatedEntryOpening(e)}:{})}))};
}
export function quantities(model:BuildingModelV2,designId:string){
 const elements=model.elements.filter(e=>e.designId===designId),rooms=elements.filter(e=>e.type==='room');
 const rawArea=rooms.reduce((s,r)=>s+r.w*r.h,0),area=round(rawArea);
 return {area,cost:round(rawArea*model.brief.rate*1.1),wallLength:round(elements.filter(e=>e.type==='wall').reduce((s,w)=>s+w.length,0)),openingArea:round(elements.reduce((s,e)=>s+((e.type==='door'||e.type==='window')?e.width*(e.type==='door'?2.1:1.2):0),0)),roomAreas:rooms.map(r=>({id:r.id,name:r.name,floorId:r.floorId,area:round(r.w*r.h)}))};
}
export function validateModel(raw:unknown):BuildingModelV2{
 const model=modelV2Schema.parse(raw),ids=[...model.designs.map(d=>d.id),...model.designs.flatMap(d=>d.floors.map(f=>f.id)),...model.elements.map(e=>e.id)];
 if(new Set(ids).size!==ids.length)throw new Error('Design, floor and element IDs must be unique.');
 for(const kind of ['requirements','constraints','issues','sources','results'] as const)if(new Set(model[kind].map(r=>r.id)).size!==model[kind].length)throw new Error(`Duplicate ${kind} record IDs.`);
 for(const [key,fact] of Object.entries(model.briefValues)){
  if(key in model.brief&&fact.value!==model.brief[key as keyof typeof model.brief])throw new Error('A brief value disagrees with its recorded source value.');
  if(fact.value===null&&fact.status!=='unknown')throw new Error('Unknown brief values must be recorded as unknown.');
 }
 for(const r of model.results){if(!model.designs.some(d=>d.id===r.designId))throw new Error('Calculation result refers to an unknown design.');if(r.maturity==='Reviewed'&&!r.reviewPurpose?.trim())throw new Error('A reviewed result must record its review purpose.');}
 for(const d of model.designs){if(d.floors.length!==model.brief.floors)throw new Error('Floor count does not match the brief.');for(const [index,f] of d.floors.entries()){if(!near(f.elevation,index*3.2))throw new Error('Unsupported floor elevation. This version supports ground at 0 m and 3.2 m storey spacing only.');const issues=geometryIssues(floorDrawing(model,d.id,f.id),model.brief);if(issues.length)throw new Error(issues[0]);}}
 for(const e of model.elements){
  const design=model.designs.find(d=>d.id===e.designId);if(!design?.floors.some(f=>f.id===e.floorId))throw new Error('Element refers to another design or floor.');
  if(e.type==='room'&&JSON.stringify(e.boundary)!==JSON.stringify(boundary(e)))throw new Error('Room boundary and dimensions disagree.');
  if(e.type==='wall'&&JSON.stringify([...e.roomIds].sort())!==JSON.stringify(wallRooms(model,e).sort()))throw new Error('Shared wall references are inconsistent.');
  if(e.type==='door'||e.type==='window'){const host=model.elements.find(h=>h.id===e.wallId);if(!host||host.type!=='wall'||host.floorId!==e.floorId||host.designId!==e.designId)throw new Error('Opening host belongs to another floor or design.');}
 }
 if(model.professional){const p=model.professional;if(new Set(p.planningFacts?.map(f=>f.designId)??[]).size!==(p.planningFacts?.length??0)||new Set(p.takeoffs.map(t=>t.designId)).size!==p.takeoffs.length||new Set(p.beams.map(b=>b.id)).size!==p.beams.length||new Set(p.documents.map(d=>d.id)).size!==p.documents.length||new Set(p.manualItems?.map(r=>r.input.id)??[]).size!==(p.manualItems?.length??0))throw new Error('Duplicate professional record identifiers.');}
 for(const record of [...(model.professional?.planningFacts??[]),...(model.professional?.takeoffs??[]),...(model.professional?.beams??[]),...(model.professional?.documents??[]),...(model.professional?.manualItems??[]).map(r=>r.input)])if(!model.designs.some(d=>d.id===record.designId))throw new Error('Professional record refers to an unknown design.');
 for(const c of model.constraints)if(c.elementIds.some(id=>!model.elements.some(e=>e.id===id)))throw new Error('Constraint refers to an unknown element.');
 for(const r of model.requirements){if(r.floorId&&!model.designs.some(d=>d.floors.some(f=>f.id===r.floorId)))throw new Error('Required floor does not exist.');for(const d of model.designs){if(r.floorId&&!d.floors.some(f=>f.id===r.floorId))continue;const matches=model.elements.filter(e=>e.type==='room'&&e.designId===d.id&&(!r.floorId||e.floorId===r.floorId)&&e.name.toLowerCase()===r.name.toLowerCase());if(!matches.length||matches.some(e=>e.type==='room'&&r.minArea!==null&&e.w*e.h<r.minArea-1e-6))throw new Error(`Required room ${r.name} is missing or too small.`);}}
 if(new Set((model.appearances??[]).map(a=>a.designId)).size!==(model.appearances??[]).length||(model.appearances??[]).some(a=>!model.designs.some(d=>d.id===a.designId)))throw new Error('Appearance must refer to one unique existing design.');
 for(const group of [model.interiors??[],(model.engineering?.structures??[]).map(s=>s.input),(model.engineering?.services??[]).map(s=>s.input),model.submission?.controls??[]]){if(new Set(group.map(s=>s.designId)).size!==group.length||group.some(s=>!model.designs.some(d=>d.id===s.designId)))throw new Error('Design record must refer to one unique existing design.');}
 if(model.submission?.reviews.some(r=>!model.designs.some(d=>d.id===r.designId))||new Set(model.submission?.reviews.map(r=>r.id)??[]).size!==(model.submission?.reviews.length??0))throw new Error('Invalid professional review identifiers.');
 validateMep(model);
 if(model.issues.some(i=>i.severity==='blocking'))throw new Error('Resolve blocking project issues first.');
 return model;
}
export function refreshStairIssues(model:BuildingModelV2,newId:()=>string=()=>crypto.randomUUID()){
 model.issues=model.issues.filter(issue=>!issue.message.startsWith('Stair access: ')&&!issue.message.startsWith('Floor access: ')&&!issue.message.startsWith('Window coverage: ')&&!issue.message.startsWith('MEP coordination: '));
 for(const design of model.designs)for(const message of stairIssues(design.floors.map(f=>floorDrawing(model,design.id,f.id))))model.issues.push({id:newId(),elementIds:[],message:`Stair access: ${design.title}: ${message}`,severity:'review'});
 for(const layout of model.mepLayouts??[])for(const message of mepAssessment(model,layout).issues)model.issues.push({id:newId(),elementIds:[],message:`MEP coordination: ${model.designs.find(d=>d.id===layout.designId)?.title}: ${message}`,severity:'review'});
 for(const design of model.designs)for(const floor of design.floors){const assessment=assessWindows(floorDrawing(model,design.id,floor.id));for(const message of assessment.issues)model.issues.push({id:newId(),elementIds:[],message:`Window coverage: ${design.title} · ${floor.name}: ${message}`,severity:'review'});}
 for(const design of model.designs){const access=buildingAccess(design.floors.map(f=>floorDrawing(model,design.id,f.id)));for(const message of access.issues)if(!message.includes('no stair fits')&&!message.includes('do not align'))model.issues.push({id:newId(),elementIds:[],message:`Floor access: ${design.title}: ${message}`,severity:'review'});}
}
export function importLegacy(project:Project):BuildingModelV2{
 const id=()=>crypto.randomUUID();
 const model:BuildingModelV2={version:2,units:'m',currency:'INR',brief:structuredClone(project.brief),briefValues:Object.fromEntries(Object.entries(project.brief).map(([key,value])=>[key,{value,status:'assumed' as const}])),requirements:[],constraints:[],designs:[],elements:[],issues:[],sources:[],results:[]};
 for(const key of ['orientation','access','roomRequirements','preferences','soilConditions'])model.briefValues[key]={value:null,status:'unknown'};
 for(const p of project.proposals){
  if(p.floorLayouts&&(new Set(p.floorLayouts.map(f=>f.floorIndex)).size!==p.floorLayouts.length||p.floorLayouts.some(f=>f.floorIndex>=project.brief.floors)))throw new Error('Floor-specific layouts must use unique indices within the project floor count.');
  const d={id:id(),title:p.title,priority:p.priority,legacyId:p.id,...(p.designFamily?{designFamily:p.designFamily}:{}),...(p.referenceIds?{referenceIds:p.referenceIds}:{}),floors:Array.from({length:project.brief.floors},(_,i)=>({id:id(),name:i===0?'Ground floor':`Floor ${i}`,elevation:i*3.2}))};model.designs.push(d);
  for(const [floorIndex,floor] of d.floors.entries()){const drawing=generatedFloorDrawing(p,floorIndex);const mapping=new Map([...drawing.rooms,...drawing.walls,...drawing.openings].map(e=>[e.id,id()]));const common=(legacyId:string)=>({id:mapping.get(legacyId)!,designId:d.id,floorId:floor.id,locked:false,legacyId});
   for(const r of drawing.rooms)model.elements.push({...r,...common(r.id),type:'room',boundary:boundary(r)});
   for(const w of drawing.walls)model.elements.push({...w,...common(w.id),type:'wall',roomIds:[]});
   for(const o of drawing.openings)model.elements.push({...common(o.id),type:o.kind,...(o.accessGenerated===undefined?{}:{accessGenerated:o.accessGenerated}),...(o.entryGenerated===undefined?{}:{entryGenerated:o.entryGenerated}),...(o.entryRole?{entryRole:o.entryRole}:{}),...(o.windowGenerated===undefined?{}:{windowGenerated:o.windowGenerated}),wallId:mapping.get(o.wallId)??id(),offset:o.offset,width:o.width});
  }
 }
 for(const source of designResearch.filter(s=>project.proposals.some(p=>p.referenceIds?.includes(s.id))))model.sources.push({id:id(),title:source.title,uri:source.sourceUrl});
 coordinate(model);
 for(const w of model.elements)if(w.type==='wall'&&!w.roomIds.length)model.issues.push({id:id(),elementIds:[w.id],message:'Imported wall has no recognized room boundary. Review the original geometry.',severity:'review'});
 refreshStairIssues(model,id);
 return validateModel(model);
}
