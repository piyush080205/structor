import { z } from 'zod';
import { createHash } from 'node:crypto';
import { coordinate, quantities, validateModel, type BuildingModelV2, type Element } from '../src/buildingModel.ts';
import { indicativeResults, INDICATIVE_ENGINE_VERSION } from '../src/disciplineModules.ts';
import { changedCalculationInputs, consumesChangedInputs } from '../src/calculationDependencies.ts';
const uuid=z.string().uuid(),number=z.number().finite();
export const operationSchema=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('rename_room'),id:uuid,name:z.string().trim().min(1).max(60)}).strict(),
 z.object({kind:z.literal('resize_room'),id:uuid,axis:z.enum(['width','depth']),size:number.min(1).max(60)}).strict(),
 z.object({kind:z.literal('set_room_area'),id:uuid,area:number.min(1).max(2400)}).strict(),
 z.object({kind:z.literal('move_partition'),id:uuid,position:number}).strict(),
 z.object({kind:z.literal('opening'),id:uuid.optional(),wallId:uuid,type:z.enum(['door','window']),offset:number.min(0),width:number.min(.3).max(5)}).strict(),
 z.object({kind:z.literal('lock'),ids:z.array(uuid).min(1),locked:z.boolean()}).strict(),
 z.object({kind:z.literal('preserve'),id:uuid,fields:z.array(z.enum(['name','width','depth','position','geometry','host'])).min(1)}).strict(),
 z.object({kind:z.literal('brief'),values:z.record(z.union([z.string().max(3000),number,z.boolean(),z.null()])).refine(v=>Object.keys(v).length<=30)}).strict(),
 z.object({kind:z.literal('requirement'),id:uuid.optional(),name:z.string().min(1).max(60),minArea:number.nonnegative().nullable(),floorId:uuid.nullable()}).strict(),
 z.object({kind:z.literal('remove_requirement'),id:uuid}).strict(),
 z.object({kind:z.literal('constraint'),id:uuid.optional(),text:z.string().min(1).max(1000),elementIds:z.array(uuid)}).strict(),
 z.object({kind:z.literal('remove_constraint'),id:uuid}).strict(),
 z.object({kind:z.literal('recalculate')}).strict(),
]);
export type Operation=z.infer<typeof operationSchema>;
const near=(a:number,b:number)=>Math.abs(a-b)<1e-6;
function partition(model:BuildingModelV2,id:string,position:number){
 const wall=model.elements.find(e=>e.id===id);if(wall?.type!=='wall')throw new Error('Select an internal partition.');
 const old=wall.vertical?wall.x:wall.y,delta=position-old;
 if(near(delta,0))throw new Error('Choose a different partition position.');
 const rooms=model.elements.filter((e):e is Extract<Element,{type:'room'}>=>e.type==='room'&&wall.roomIds.includes(e.id));
 // Move only a fully represented shared edge. Partial/ambiguous walls need a decision.
 if(rooms.length<2||!rooms.some(r=>near(wall.vertical?r.x:r.y,old))||!rooms.some(r=>near(wall.vertical?r.x+r.w:r.y+r.h,old)))throw new Error('This wall is not a supported shared internal partition.');
 for(const r of rooms){const start=wall.vertical?r.y:r.x,end=start+(wall.vertical?r.h:r.w),ws=wall.vertical?wall.y:wall.x;
  if(start<ws-1e-6||end>ws+wall.length+1e-6)throw new Error('The partition only covers part of a room edge. Review this relationship first.');
  if(wall.vertical){if(near(r.x,old)){r.x+=delta;r.w-=delta;}else r.w+=delta;}
  else if(near(r.y,old)){r.y+=delta;r.h-=delta;}else r.h+=delta;
 }
 // Adjust perpendicular walls ending on the partition and preserve opening positions.
 for(const w of model.elements)if(w.type==='wall'&&w.id!==wall.id&&w.floorId===wall.floorId&&w.designId===wall.designId&&w.vertical!==wall.vertical){
  const cross=wall.vertical?w.y:w.x,low=wall.vertical?wall.y:wall.x;
  if(cross<low-1e-6||cross>low+wall.length+1e-6)continue;
  const start=w.vertical?w.y:w.x,end=start+w.length;
  if(near(start,old)){if(w.vertical)w.y+=delta;else w.x+=delta;w.length-=delta;for(const o of model.elements)if((o.type==='door'||o.type==='window')&&o.wallId===w.id)o.offset-=delta;}
  else if(near(end,old))w.length+=delta;
 }
 if(wall.vertical)wall.x=position;else wall.y=position;
}
export function applyOperations(base:BuildingModelV2,designId:string,raw:unknown,baseRevision?:string){
 const operations=z.array(operationSchema).min(1).max(20).parse(raw),model=structuredClone(base);
 let sequence=0;const newId=()=>{const h=createHash('sha256').update(JSON.stringify([base,designId,operations,sequence++])).digest('hex');return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-8${h.slice(17,20)}-${h.slice(20,32)}`;};
 if(!model.designs.some(d=>d.id===designId))throw new Error('Choose a design in this project.');
 const get=(id:string)=>{const e=model.elements.find(e=>e.id===id&&e.designId===designId);if(!e)throw new Error('The selected element is not in this project design.');return e;};
 for(const op of operations){
  if(op.kind==='rename_room'){const e=get(op.id);if(e.type!=='room')throw new Error('Select a room.');e.name=op.name;}
  if(op.kind==='lock')for(const id of op.ids)get(id).locked=op.locked;
  if(op.kind==='move_partition'){get(op.id);partition(model,op.id,op.position);}
  if(op.kind==='resize_room'){
   const r=get(op.id);if(r.type!=='room')throw new Error('Select a room.');
   const vertical=op.axis==='width',edge=vertical?r.x+r.w:r.y+r.h;
   const walls=model.elements.filter(w=>w.type==='wall'&&w.designId===r.designId&&w.floorId===r.floorId&&w.vertical===vertical&&near(vertical?w.x:w.y,edge)&&w.roomIds.includes(r.id));
   if(walls.length!==1)throw new Error('Choose the shared partition to move; this room edge is ambiguous.');
   partition(model,walls[0].id,(vertical?r.x:r.y)+op.size);
  }
  if(op.kind==='set_room_area'){
   const r=get(op.id);if(r.type!=='room')throw new Error('Select a room.');
   let fitted=false;
   for(const axis of ['width','depth'] as const){
    try{const next=applyOperations(model,designId,[{kind:'resize_room',id:r.id,axis,size:op.area/(axis==='width'?r.h:r.w)}],baseRevision);Object.assign(model,next.model);fitted=true;break;}
    catch{/* Try the other supported shared edge without changing accepted geometry. */}
   }
   if(!fitted)throw new Error(`The requested ${r.name} area cannot fit using an editable shared partition. Choose a dimension or partition to move.`);
  }
  if(op.kind==='opening'){
   const host=get(op.wallId);if(host.type!=='wall')throw new Error('Choose a wall for this opening.');
   const existing=op.id?get(op.id):undefined;if(existing&&existing.type!=='door'&&existing.type!=='window')throw new Error('Choose a door or window.');
   if(existing&&existing.floorId!==host.floorId)throw new Error('An opening cannot move between floors.');
   const protectedHosts=[host.id,...(existing&&(existing.type==='door'||existing.type==='window')?[existing.wallId]:[])];
   if(protectedHosts.some(id=>base.elements.find(e=>e.id===id)?.locked||base.constraints.some(c=>c.elementIds.includes(id))))throw new Error('The opening would change a protected wall. Unlock it in a separate accepted change first.');
   if(existing)Object.assign(existing,{wallId:host.id,floorId:host.floorId,type:op.type,offset:op.offset,width:op.width});
   else model.elements.push({id:newId(),designId,floorId:host.floorId,locked:false,type:op.type,wallId:host.id,offset:op.offset,width:op.width});
  }
  if(op.kind==='brief')for(const [key,value] of Object.entries(op.values)){
   if(key==='floors')throw new Error('Adding or removing floors requires a new design alternative. Edit the existing floors independently.');
   if(key in model.brief){(model.brief as unknown as Record<string,unknown>)[key]=value;}
   model.briefValues[key]={value,status:value===null?'unknown':'supplied'};
  }
  if(op.kind==='requirement'){
   const record={id:op.id??newId(),name:op.name,minArea:op.minArea,floorId:op.floorId};
   if(op.id){const index=model.requirements.findIndex(r=>r.id===op.id);if(index<0)throw new Error('Required-room record not found in this project.');model.requirements[index]=record;}else model.requirements.push(record);
  }
  if(op.kind==='remove_requirement'){const index=model.requirements.findIndex(r=>r.id===op.id);if(index<0)throw new Error('Required-room record not found in this project.');model.requirements.splice(index,1);}
  if(op.kind==='constraint'){
   op.elementIds.forEach(get);const record={id:op.id??newId(),text:op.text,elementIds:op.elementIds};
   if(op.id){const index=model.constraints.findIndex(c=>c.id===op.id);if(index<0)throw new Error('Constraint not found in this project.');model.constraints[index]=record;}else model.constraints.push(record);
  }
  if(op.kind==='remove_constraint'){const index=model.constraints.findIndex(c=>c.id===op.id);if(index<0)throw new Error('Constraint not found in this project.');model.constraints.splice(index,1);}
 }
 coordinate(model);
 const preservedField=(e:Element,field:string):unknown=>{
  if(field==='name'&&'name' in e)return e.name;
  if(field==='width'&&(e.type==='room'||e.type==='door'||e.type==='window'))return e.type==='room'?e.w:e.width;
  if(field==='depth'&&e.type==='room')return e.h;
  if(field==='position')return e.type==='room'||e.type==='wall'?{x:e.x,y:e.y,floorId:e.floorId}:(e.type==='door'||e.type==='window')?{offset:e.offset,floorId:e.floorId}:'geometry' in e?e.geometry:null;
  if(field==='host'&&(e.type==='door'||e.type==='window'))return e.wallId;
  if(field==='geometry')return e.type==='room'?{x:e.x,y:e.y,w:e.w,h:e.h}:e.type==='wall'?{x:e.x,y:e.y,length:e.length,vertical:e.vertical}:(e.type==='door'||e.type==='window')?{type:e.type,wallId:e.wallId,offset:e.offset,width:e.width,floorId:e.floorId}:'geometry' in e?e.geometry:null;
  throw new Error('This preserved condition does not apply to the selected element.');
 };
 for(const op of operations)if(op.kind==='preserve'){
  const old=base.elements.find(e=>e.id===op.id&&e.designId===designId),next=get(op.id);if(!old)throw new Error('A preserved element was not found.');
  for(const field of op.fields)if(JSON.stringify(preservedField(old,field))!==JSON.stringify(preservedField(next,field)))throw new Error(`The change would alter the preserved ${field}. Request another option.`);
 }
 const lockIds=new Set(operations.filter(o=>o.kind==='lock').flatMap(o=>o.ids));
 const protectedIds=new Set(base.constraints.flatMap(c=>c.elementIds));
 const modified=base.elements.filter(e=>JSON.stringify(e)!==JSON.stringify(model.elements.find(n=>n.id===e.id)));
 for(const old of modified){const next=model.elements.find(n=>n.id===old.id);const geometryChanged=JSON.stringify({...old,locked:false})!==JSON.stringify({...next,locked:false});
  if(geometryChanged&&(old.locked||protectedIds.has(old.id)))throw new Error('A protected element would change. Unlock it in a separate accepted change first.');
  if(!geometryChanged&&old.locked!==next?.locked&&!lockIds.has(old.id))throw new Error('Unexpected lock change.');
 }
 const changedInputs=changedCalculationInputs(base,model);
 for(const result of model.results)if(result.engineVersion!==INDICATIVE_ENGINE_VERSION||consumesChangedInputs(result.consumes,changedInputs))result.freshness='Reassessment needed';
 if(operations.some(o=>o.kind==='recalculate')){
  if(operations.length!==1)throw new Error('Accept geometry changes before recalculating indicative estimates.');
  const results=indicativeResults(model,designId,baseRevision??model.results[0]?.revisionId??newId());for(const r of results)r.id=newId();
  model.results=[...model.results.filter(r=>r.designId!==designId),...results];
 }
 validateModel(model);
 const records:{label:string;before:string;after:string}[]=[],display=(v:unknown)=>v===undefined||v===null?'Unknown':String(v);
 for(const key of new Set([...Object.keys(base.brief),...Object.keys(model.brief)])){
  const before=base.brief[key as keyof typeof base.brief],after=model.brief[key as keyof typeof model.brief];if(before!==after)records.push({label:`Brief: ${key}`,before:display(before),after:display(after)});
 }
 for(const key of new Set([...Object.keys(base.briefValues),...Object.keys(model.briefValues)]))if(!(key in model.brief)&&base.briefValues[key]?.value!==model.briefValues[key]?.value)records.push({label:`Brief: ${key}`,before:display(base.briefValues[key]?.value),after:display(model.briefValues[key]?.value)});
 for(const kind of ['requirements','constraints'] as const){
  const oldRecords=new Map(base[kind].map(r=>[r.id,r])),newRecords=new Map(model[kind].map(r=>[r.id,r]));
  const describe=(r:typeof base.requirements[number]|typeof base.constraints[number]|undefined)=>!r?'Not set':'name' in r?`${r.name}; ${r.minArea===null?'area unspecified':`minimum ${r.minArea} m²`}; ${r.floorId?model.designs.flatMap(d=>d.floors).find(f=>f.id===r.floorId)?.name??'selected floor':'all designs'}`:`${r.text}; ${r.elementIds.length} protected elements`;
  for(const id of new Set([...oldRecords.keys(),...newRecords.keys()]))if(JSON.stringify(oldRecords.get(id))!==JSON.stringify(newRecords.get(id)))records.push({label:kind==='requirements'?'Room requirement':'Constraint',before:describe(oldRecords.get(id)),after:describe(newRecords.get(id))});
 }
 return {model,effects:{added:model.elements.filter(e=>!base.elements.some(b=>b.id===e.id)).map(e=>e.id),removed:base.elements.filter(e=>!model.elements.some(b=>b.id===e.id)).map(e=>e.id),modified:modified.map(e=>e.id),records,before:quantities(base,designId),after:quantities(model,designId),affectedSystems:[...new Set(model.results.filter(r=>r.freshness==='Reassessment needed'&&(base.results.find(b=>b.id===r.id)?.freshness!=='Reassessment needed'||consumesChangedInputs(r.consumes,changedInputs))).map(r=>r.discipline))],checks:['Dimensions, containment and overlaps','Opening hosts and positions','Shared boundaries and locks','Required rooms'],issues:model.issues}};
}
