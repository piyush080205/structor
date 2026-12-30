import {structureInputSchema,mepSizingInputSchema} from '../src/engineering/schema.ts';
import {structureCalculation,architectureBasis} from '../src/engineering/structure.ts';
import {mepSizing,servicesBasis} from '../src/engineering/services.ts';
import {interiorSettingsSchema} from '../src/interior.ts';
import {submissionControlsSchema,reviewInputSchema,submissionBasis} from '../src/submission.ts';
import {appearanceSettingsSchema} from '../src/appearanceSchema.ts';
import { generateMep, mepAssessment } from '../src/mep.ts';
import { mepSettingsSchema } from '../src/mepSchema.ts';
import { takeoffSchema, beamCaseSchema, measuredLineSchema, documentCategories, emptyProfessional } from '../src/professionalSchema.ts';
import { canonicalDesign } from '../src/professional.ts';
import { planningFactsSchema } from '../src/siliguriSchema.ts';
import { planningAssessment } from '../src/siliguriRules.ts';
import { buildingAccess } from '../src/access.ts';
import { accessDoors } from '../src/generatedAccess.ts';
import { addMissingWindows, buildingWindows, windowConnections } from '../src/windows.ts';
import { canCrossAccessBoundary, canGenerateDoorBetween, canWalkThrough, generatedAccessOpening, isCirculation } from '../src/circulation.ts';
import { doorConnections } from '../src/doorGraph.ts';
import { generatedEntryOpening } from '../src/floorOpenings.ts';
import { isStairCore } from '../src/stairs.ts';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { coordinate, floorDrawing, refreshStairIssues, quantities, validateModel, type BuildingModelV2, type Element } from '../src/buildingModel.ts';
import { indicativeResults, INDICATIVE_ENGINE_VERSION } from '../src/disciplineModules.ts';
import { changedCalculationInputs, consumesChangedInputs } from '../src/calculationDependencies.ts';
const uuid=z.string().uuid(),number=z.number().finite();
export const operationSchema=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('rename_room'),id:uuid,name:z.string().trim().min(1).max(60)}).strict(),
 z.object({kind:z.literal('resize_room'),id:uuid,axis:z.enum(['width','depth']),size:number.min(1).max(60)}).strict(),
 z.object({kind:z.literal('set_room_area'),id:uuid,area:number.min(1).max(2400)}).strict(),
 z.object({kind:z.literal('move_partition'),id:uuid,position:number}).strict(),
 z.object({kind:z.literal('opening'),id:uuid.optional(),wallId:uuid,type:z.enum(['door','window']),offset:number.min(0),width:number.min(.3).max(5)}).strict(),
 z.object({kind:z.literal('remove_opening'),id:uuid}).strict(),
 z.object({kind:z.literal('lock'),ids:z.array(uuid).min(1),locked:z.boolean()}).strict(),
 z.object({kind:z.literal('preserve'),id:uuid,fields:z.array(z.enum(['name','width','depth','position','geometry','host'])).min(1)}).strict(),
 z.object({kind:z.literal('brief'),values:z.record(z.union([z.string().max(3000),number,z.boolean(),z.null()])).refine(v=>Object.keys(v).length<=30)}).strict(),
 z.object({kind:z.literal('requirement'),id:uuid.optional(),name:z.string().min(1).max(60),minArea:number.nonnegative().nullable(),floorId:uuid.nullable()}).strict(),
 z.object({kind:z.literal('remove_requirement'),id:uuid}).strict(),
 z.object({kind:z.literal('constraint'),id:uuid.optional(),text:z.string().min(1).max(1000),elementIds:z.array(uuid)}).strict(),
 z.object({kind:z.literal('remove_constraint'),id:uuid}).strict(),
 z.object({kind:z.literal('recalculate')}).strict(),
 z.object({kind:z.literal('connect_access')}).strict(),
 z.object({kind:z.literal('repair_windows')}).strict(),
 z.object({kind:z.literal('design_structure'),input:structureInputSchema}).strict(),
 z.object({kind:z.literal('size_services'),input:mepSizingInputSchema}).strict(),
 z.object({kind:z.literal('set_interiors'),settings:interiorSettingsSchema}).strict(),
 z.object({kind:z.literal('submission_controls'),input:submissionControlsSchema}).strict(),
 z.object({kind:z.literal('link_submission_item'),designId:uuid,itemId:z.enum(['deed','mutation','revenue','tax','lucc','survey','plans','soil','structure','services','online']),documentId:uuid}).strict(),
 z.object({kind:z.literal('professional_review'),input:reviewInputSchema}).strict(),
 z.object({kind:z.literal('set_appearance'),settings:appearanceSettingsSchema}).strict(),
 z.object({kind:z.literal('route_mep'),settings:mepSettingsSchema}).strict(),
 z.object({kind:z.literal('takeoff_settings'),settings:takeoffSchema}).strict(),
 z.object({kind:z.literal('planning_facts'),facts:planningFactsSchema}).strict(),
 z.object({kind:z.literal('measured_item'),input:measuredLineSchema}).strict(),
 z.object({kind:z.literal('beam_case'),input:beamCaseSchema}).strict(),
 z.object({kind:z.literal('professional_document'),category:z.enum(documentCategories),assetId:uuid,title:z.string().min(1).max(150),reference:z.string().min(3).max(500),recordedBy:z.string().min(2).max(100)}).strict(),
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
 const records:{label:string;before:string;after:string}[]=[];
 let sequence=0;const newId=()=>{const h=createHash('sha256').update(JSON.stringify([base,designId,operations,sequence++])).digest('hex');return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-8${h.slice(17,20)}-${h.slice(20,32)}`;};
 if(!model.designs.some(d=>d.id===designId))throw new Error('Choose a design in this project.');
 const get=(id:string)=>{const e=model.elements.find(e=>e.id===id&&e.designId===designId);if(!e)throw new Error('The selected element is not in this project design.');return e;};
 for(const op of operations){
  if(op.kind==='planning_facts'||op.kind==='takeoff_settings'||op.kind==='beam_case'||op.kind==='measured_item'||op.kind==='professional_document'){
   const professional=model.professional??=emptyProfessional(),basisSignature=createHash('sha256').update(canonicalDesign(model,designId)).digest('hex');
   if(op.kind==='planning_facts'){if(op.facts.designId!==designId)throw new Error('Choose the current design.');professional.planningFacts=[...(professional.planningFacts??[]).filter(f=>f.designId!==designId),op.facts];}
   if(op.kind==='takeoff_settings'){if(op.settings.designId!==designId)throw new Error('Choose the current design.');professional.takeoffs=[...professional.takeoffs.filter(p=>p.designId!==designId),op.settings];}
   if(op.kind==='measured_item'){if(op.input.designId!==designId||(professional.manualItems??[]).some(r=>r.input.id===op.input.id&&r.input.designId!==designId))throw new Error('Choose an item in the current design.');professional.manualItems=[...(professional.manualItems??[]).filter(r=>r.input.id!==op.input.id),{input:op.input,basisSignature}];}
   if(op.kind==='beam_case'){if(op.input.designId!==designId||professional.beams.some(b=>b.id===op.input.id&&b.designId!==designId))throw new Error('Choose a beam case in the current design.');professional.beams=[...professional.beams.filter(b=>b.id!==op.input.id),{...op.input,basisSignature}];}
   if(op.kind==='professional_document'){professional.documents.push({id:newId(),designId,category:op.category,assetId:op.assetId,title:op.title,reference:op.reference,recordedBy:op.recordedBy,basisSignature});}
  }
  if(op.kind==='connect_access'){
   const design=model.designs.find(d=>d.id===designId)!;
   for(const [floorIndex,floor] of design.floors.entries()){
    for(const room of model.elements)if(design.floors.length>1&&room.type==='room'&&room.designId===designId&&room.floorId===floor.id&&isStairCore(room)){room.stairCore=true;room.stairReverse=true;}
    const current=floorDrawing(model,designId,floor.id);
    for(const connection of doorConnections(current)){const opening=get(connection.door.id),interRoom=connection.internal&&!canGenerateDoorBetween(connection.adjacent[0].room,connection.adjacent[1].room),copiedEntry=floorIndex>0&&connection.exterior&&generatedEntryOpening(opening);if(!copiedEntry&&!(interRoom&&generatedAccessOpening(opening)))continue;
     const host=get(connection.door.wallId);if(host.locked||base.constraints.some(c=>c.elementIds.includes(host.id)))throw new Error('A generated door is on a protected wall. Remove its protection in a separate accepted change first.');
     model.elements=model.elements.filter(e=>e.id!==opening.id);
    }
    const drawing=floorDrawing(model,designId,floor.id),ids=new Set(drawing.openings.map(o=>o.id));
    for(const opening of accessDoors(drawing,design.floors.length>1).filter(o=>!ids.has(o.id))){const host=model.elements.find(e=>e.id===opening.wallId)!;
     if(host.locked||base.constraints.some(c=>c.elementIds.includes(host.id)))throw new Error('An access door would change a protected wall. Unlock it in a separate accepted change first.');
     model.elements.push({id:newId(),designId,floorId:floor.id,locked:false,type:'door',wallId:opening.wallId,offset:opening.offset,width:opening.width,accessGenerated:true});
    }
   }
  }
  if(op.kind==='set_interiors'){if(op.settings.roomFinishes.some(r=>!model.elements.some(e=>e.id===r.roomId&&e.designId===designId&&e.type==='room'))||new Set(op.settings.roomFinishes.map(r=>r.roomId)).size!==op.settings.roomFinishes.length)throw Error('Choose unique rooms within this design.');model.interiors=[...(model.interiors??[]).filter(r=>r.designId!==designId),{designId,settings:op.settings}];records.push({label:'Interior finishes',before:base.interiors?.find(r=>r.designId===designId)?.settings.palette??'Not configured',after:op.settings.palette});}
  if(op.kind==='design_structure'||op.kind==='size_services'){if(op.input.designId!==designId)throw Error('Engineering inputs belong to another design.');model.engineering??={structures:[],services:[]};if(op.kind==='design_structure'){const result=structureCalculation(model,op.input);model.engineering.structures=[...model.engineering.structures.filter(r=>r.input.designId!==designId),{input:op.input,basis:architectureBasis(model,designId)}];records.push({label:'3D frame members / foundations',before:'Previous engineering inputs',after:`${result.members.length} members / ${result.foundations.length} pads; professional review required`});}else{const result=mepSizing(model,op.input);model.engineering.services=[...model.engineering.services.filter(r=>r.input.designId!==designId),{input:op.input,basis:servicesBasis(model,designId)}];records.push({label:'MEP sizing schedule',before:'Previous sizing inputs',after:`${result.routes.length} routes / ${result.issues.length} unresolved checks`});}}
  if(op.kind==='submission_controls'){if(op.input.designId!==designId||!op.input.surveyAssetId||!op.input.controlAssetId)throw Error('Attach the survey and control-schedule evidence for this design.');if(op.input.farExclusions.length!==model.designs.find(d=>d.id===designId)!.floors.length||op.input.sectionX>model.brief.width)throw Error('Supply one FAR exclusion per floor and a section cut inside the plot.');model.submission??={controls:[],reviews:[]};model.submission.controls=[...model.submission.controls.filter(c=>c.designId!==designId),op.input];records.push({label:'Submission controls',before:'Previous parcel controls',after:op.input.controlReference});}
  if(op.kind==='link_submission_item'){if(op.designId!==designId||!model.professional?.documents.some(d=>d.id===op.documentId&&d.designId===designId&&d.assetId))throw Error('Choose an attached professional document for this design.');model.submission??={controls:[],reviews:[]};model.submission.evidence=[...(model.submission.evidence??[]).filter(e=>e.designId!==designId||e.itemId!==op.itemId),{designId,itemId:op.itemId,documentId:op.documentId}];records.push({label:'Submission evidence item',before:'Previous evidence link',after:op.itemId});}
  if(op.kind==='professional_review'){if(op.input.designId!==designId||!op.input.assetId)throw Error('Link a signed review file for this design.');model.submission??={controls:[],reviews:[]};model.submission.reviews=[...model.submission.reviews.filter(r=>r.id!==op.input.id),{...op.input,basis:submissionBasis(model,designId)}];records.push({label:'Professional review record',before:'Previous review records',after:`${op.input.scope}: ${op.input.outcome} — reported registration ${op.input.registration}`});}
  if(op.kind==='set_appearance')model.appearances=[...(model.appearances??[]).filter(a=>a.designId!==designId),{designId,settings:op.settings}];
  if(op.kind==='route_mep'){if(operations.length!==1)throw new Error('Accept architecture changes before generating the MEP coordination layer.');model.mepLayouts=[...(model.mepLayouts??[]).filter(m=>m.designId!==designId),generateMep(model,designId,op.settings,newId)];}
  if(op.kind==='repair_windows'){
   const design=model.designs.find(d=>d.id===designId)!;
   const blocked=new Set(base.elements.filter(e=>e.type==='wall'&&(e.locked||base.constraints.some(c=>c.elementIds.includes(e.id)))).map(e=>e.id));
   for(const floor of design.floors){
    const drawing=floorDrawing(model,designId,floor.id),existingIds=new Set(drawing.openings.map(o=>o.id));
    for(const window of addMissingWindows(drawing,blocked).openings.filter(o=>!existingIds.has(o.id)))model.elements.push({id:newId(),designId,floorId:floor.id,locked:false,type:'window',wallId:window.wallId,offset:window.offset,width:window.width,windowGenerated:true});
   }
  }
  if(op.kind==='rename_room'){const e=get(op.id);if(e.type!=='room')throw new Error('Select a room.');if(e.stairCore===undefined&&isStairCore(e))e.stairCore=true;if(e.publicAccess===undefined)e.publicAccess=canWalkThrough(e)&&!isCirculation(e);if(e.circulation===undefined&&isCirculation(e))e.circulation=true;e.name=op.name;}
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
   if(existing)Object.assign(existing,{wallId:host.id,floorId:host.floorId,type:op.type,offset:op.offset,width:op.width,accessGenerated:false,entryGenerated:false,...(op.type==='window'?{windowGenerated:false}:{})});
   else model.elements.push({id:newId(),designId,floorId:host.floorId,locked:false,type:op.type,wallId:host.id,offset:op.offset,width:op.width,accessGenerated:false,entryGenerated:false,...(op.type==='window'?{windowGenerated:false}:{})});
   if(op.type==='window'){
    const connection=windowConnections(floorDrawing(model,designId,host.floorId)).find(c=>c.window.wallId===host.id&&near(c.window.offset,op.offset));
    if(connection?.reason==='Overlaps another opening')throw new Error('The window overlaps another door or window. Choose a clear wall segment.');
    if(!connection?.exposed)throw new Error('Place the window on a complete room boundary facing open air. This position faces another room, crosses a room junction or has no room boundary.');
   }
   if(op.type==='door'){
    const connection=doorConnections(floorDrawing(model,designId,host.floorId)).find(d=>d.door.wallId===host.id&&near(d.door.offset,op.offset));
    if(connection?.internal&&!canCrossAccessBoundary(connection.adjacent[0].room,connection.adjacent[1].room))throw new Error('This door would cross a private unit boundary or guest/staff access zone. Connect it through the appropriate foyer or staff circulation.');
   }
  }
  if(op.kind==='remove_opening'){const opening=get(op.id);if(opening.type!=='door'&&opening.type!=='window')throw new Error('Select a door or window.');const host=get(opening.wallId);if(host.locked||base.constraints.some(c=>c.elementIds.includes(host.id)))throw new Error('The opening is on a protected wall. Remove its protection in a separate accepted change first.');model.elements=model.elements.filter(e=>e.id!==opening.id);}
  if(op.kind==='brief')for(const [key,value] of Object.entries(op.values)){
   if(key==='use'&&value!==model.brief.use)throw new Error('A different building use needs a new project with matching layouts. Existing rooms will not be relabelled as another building type.');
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
  if(field==='geometry')return e.type==='room'?{x:e.x,y:e.y,w:e.w,h:e.h,circulation:e.circulation,publicAccess:e.publicAccess,unitId:e.unitId,accessZone:e.accessZone,stairCore:e.stairCore,stairReverse:e.stairReverse}:e.type==='wall'?{x:e.x,y:e.y,length:e.length,vertical:e.vertical}:(e.type==='door'||e.type==='window')?{type:e.type,wallId:e.wallId,offset:e.offset,width:e.width,floorId:e.floorId}:'geometry' in e?e.geometry:null;
  throw new Error('This preserved condition does not apply to the selected element.');
 };
 for(const op of operations)if(op.kind==='preserve'){
  const old=base.elements.find(e=>e.id===op.id&&e.designId===designId),next=model.elements.find(e=>e.id===op.id&&e.designId===designId);if(!old)throw new Error('A preserved element was not found.');if(!next)throw new Error('The change would remove a preserved element. Request another option.');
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
 // Persist stair coordination warnings so proposal review and JSON exports share them.
 refreshStairIssues(model,newId);
 validateModel(model);
 const display=(v:unknown)=>v===undefined||v===null?'Unknown':String(v);
 for(const key of new Set([...Object.keys(base.brief),...Object.keys(model.brief)])){
  const before=base.brief[key as keyof typeof base.brief],after=model.brief[key as keyof typeof model.brief];if(before!==after)records.push({label:`Brief: ${key}`,before:display(before),after:display(after)});
 }
 for(const key of new Set([...Object.keys(base.briefValues),...Object.keys(model.briefValues)]))if(!(key in model.brief)&&base.briefValues[key]?.value!==model.briefValues[key]?.value)records.push({label:`Brief: ${key}`,before:display(base.briefValues[key]?.value),after:display(model.briefValues[key]?.value)});
 for(const kind of ['requirements','constraints'] as const){
  const oldRecords=new Map(base[kind].map(r=>[r.id,r])),newRecords=new Map(model[kind].map(r=>[r.id,r]));
  const describe=(r:typeof base.requirements[number]|typeof base.constraints[number]|undefined)=>!r?'Not set':'name' in r?`${r.name}; ${r.minArea===null?'area unspecified':`minimum ${r.minArea} m²`}; ${r.floorId?model.designs.flatMap(d=>d.floors).find(f=>f.id===r.floorId)?.name??'selected floor':'all designs'}`:`${r.text}; ${r.elementIds.length} protected elements`;
  for(const id of new Set([...oldRecords.keys(),...newRecords.keys()]))if(JSON.stringify(oldRecords.get(id))!==JSON.stringify(newRecords.get(id)))records.push({label:kind==='requirements'?'Room requirement':'Constraint',before:describe(oldRecords.get(id)),after:describe(newRecords.get(id))});
 }
 if(JSON.stringify(base.professional)!==JSON.stringify(model.professional))records.push({label:'Professional inputs and document references',before:`${base.professional?.takeoffs.length??0} takeoff sets; ${base.professional?.beams.length??0} beam cases; ${base.professional?.documents.length??0} documents`,after:`${model.professional?.takeoffs.length??0} takeoff sets; ${model.professional?.beams.length??0} beam cases; ${model.professional?.documents.length??0} documents`});
 for(const op of operations){
  if(op.kind==='planning_facts')records.push({label:'Reported planning and survey facts',before:JSON.stringify(base.professional?.planningFacts?.find(f=>f.designId===designId)??'Not supplied'),after:JSON.stringify(op.facts)});
  if(op.kind==='takeoff_settings')records.push({label:'Measured dimensions and rates',before:JSON.stringify(base.professional?.takeoffs.find(t=>t.designId===designId)??'Not supplied'),after:`Wall height ${op.settings.wallHeight} m; thickness ${op.settings.wallThickness*1000} mm; doors ${op.settings.doorHeight} m; windows ${op.settings.windowHeight} m above ${op.settings.windowSill} m sill. Rates: ${JSON.stringify(op.settings.rates)}. Source: ${op.settings.rateSource}`});
  if(op.kind==='measured_item')records.push({label:'Measured bill item (supplied dimensions)',before:JSON.stringify(base.professional?.manualItems?.find(r=>r.input.id===op.input.id)?.input??'Not supplied'),after:JSON.stringify(op.input)});
  if(op.kind==='beam_case')records.push({label:`Beam worksheet: ${op.input.name}`,before:'Existing case replaced by ID, or new calculation',after:JSON.stringify(op.input)});
  if(op.kind==='professional_document')records.push({label:'Reported document reference (not verified)',before:'Not recorded',after:`${op.category}: ${op.title}; file ${op.assetId}; ${op.reference}; recorded by ${op.recordedBy}`});
 }
 for(const op of operations){if(op.kind==='design_structure'||op.kind==='size_services'){const old=op.kind==='design_structure'?base.engineering?.structures.find(s=>s.input.designId===designId)?.input:base.engineering?.services.find(s=>s.input.designId===designId)?.input;for(const [field,value] of Object.entries(op.input).filter(([k])=>k!=='designId'))records.push({label:`${op.kind==='design_structure'?'RCC':'MEP'} input: ${field}`,before:old?JSON.stringify((old as unknown as Record<string,unknown>)[field])??'Not supplied':'Not supplied',after:JSON.stringify(value)});}if(op.kind==='set_interiors'){const old=base.interiors?.find(s=>s.designId===designId)?.settings;for(const [field,value] of Object.entries(op.settings))records.push({label:`Interior: ${field}`,before:old?JSON.stringify(old[field as keyof typeof old]):'Default illustration',after:JSON.stringify(value)});}if(op.kind==='submission_controls'||op.kind==='professional_review')for(const [field,value] of Object.entries(op.input).filter(([k])=>!['designId','id'].includes(k)))records.push({label:`${op.kind==='submission_controls'?'Submission control':'Professional review'}: ${field}`,before:'Previous record',after:JSON.stringify(value)});}
 const accessFor=(m:BuildingModelV2)=>{const d=m.designs.find(d=>d.id===designId)!;return buildingAccess(d.floors.map(f=>floorDrawing(m,d.id,f.id)));},oldAccess=accessFor(base),newAccess=accessFor(model);
 if(operations.some(o=>o.kind==='connect_access')&&(newAccess.stairLinks<oldAccess.stairLinks||newAccess.floors.some((floor,i)=>floor.connected<oldAccess.floors[i].connected)))throw new Error('This layout needs a shared-circulation geometry change before inter-room doors can be removed without losing access. Existing geometry and doors were preserved.');
 if(operations.some(o=>o.kind==='planning_facts')){const before=planningAssessment(base,designId),after=planningAssessment(model,designId);for(const check of after.checks.filter(c=>c.ruleId==='SMC-FRONTAGE'||c.ruleId==='SMC-ACCESS'))records.push({label:`Siliguri published baseline: ${check.ruleId}`,before:before.checks.find(c=>c.ruleId===check.ruleId)!.detail,after:check.detail});}
 if(operations.some(o=>o.kind==='connect_access'||o.kind==='remove_opening'))records.push({label:'Door connections violating circulation or access zones (review required)',before:String(oldAccess.interRoomDoorCount),after:String(newAccess.interRoomDoorCount)});
 if(operations.some(o=>o.kind==='connect_access'||o.kind==='remove_opening'))records.push({label:'Upper-floor exterior doors without a modelled receiving space',before:String(oldAccess.unsupportedExteriorDoorCount),after:String(newAccess.unsupportedExteriorDoorCount)});
 if(operations.some(o=>o.kind==='set_appearance')){const before=base.appearances?.find(a=>a.designId===designId)?.settings,after=model.appearances!.find(a=>a.designId===designId)!.settings;for(const field of ['palette','lighting','landscaping','parapetHeight'] as const)records.push({label:`Exterior concept: ${field}`,before:before?String(before[field]):'Not saved',after:String(after[field])});}
 if(operations.some(o=>o.kind==='route_mep')){const old=base.mepLayouts?.find(m=>m.designId===designId),layout=model.mepLayouts!.find(m=>m.designId===designId)!,check=mepAssessment(model,layout);records.push({label:'Saved MEP devices / connections',before:`${old?.nodes.length??0} / ${old?.routes.length??0}`,after:`${layout.nodes.length} / ${layout.routes.length}`},{label:'MEP unresolved coordination checks',before:old?String(mepAssessment(base,old).issues.length):'No MEP layout',after:String(check.issues.length)},{label:'Wall / slab penetrations needing review',before:String(old?.penetrations.length??0),after:String(layout.penetrations.length)});}
 if(operations.some(o=>o.kind==='repair_windows')){const windowsFor=(m:BuildingModelV2)=>{const d=m.designs.find(d=>d.id===designId)!;return buildingWindows(d.floors.map(f=>floorDrawing(m,d.id,f.id)));},before=windowsFor(base),after=windowsFor(model);records.push({label:'Rooms with windows facing modelled open air',before:`${before.covered} / ${before.roomCount}`,after:`${after.covered} / ${after.roomCount}`},{label:'Window placement issues',before:String(before.issues.length),after:String(after.issues.length)});}
 if(operations.some(o=>o.kind==='connect_access'))records.push({label:'Modelled access: room centres connected',before:`${oldAccess.connected} / ${oldAccess.roomCount}`,after:`${newAccess.connected} / ${newAccess.roomCount}`},{label:'Aligned stair connections',before:`${oldAccess.stairLinks} / ${oldAccess.requiredStairLinks}`,after:`${newAccess.stairLinks} / ${newAccess.requiredStairLinks}`});
 return {model,effects:{added:model.elements.filter(e=>!base.elements.some(b=>b.id===e.id)).map(e=>e.id),removed:base.elements.filter(e=>!model.elements.some(b=>b.id===e.id)).map(e=>e.id),modified:modified.filter(e=>model.elements.some(n=>n.id===e.id)).map(e=>e.id),records,before:quantities(base,designId),after:quantities(model,designId),affectedSystems:[...new Set(model.results.filter(r=>r.freshness==='Reassessment needed'&&(base.results.find(b=>b.id===r.id)?.freshness!=='Reassessment needed'||consumesChangedInputs(r.consumes,changedInputs))).map(r=>r.discipline))],checks:['Dimensions, containment and overlaps','Opening hosts and positions','Shared boundaries and locks','Required rooms','Modelled door and stair access assessed (concept only)','Room window coverage assessed (concept only)'],issues:model.issues}};
}
