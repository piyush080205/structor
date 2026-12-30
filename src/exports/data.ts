import {currentMepSizing} from '../engineering/services.ts';
import {mepAssessment,currentMep} from '../mep.ts';
import { buildingAccess } from '../access.ts';
import type { BuildingModelV2 } from '../buildingModel.ts';
import { floorDrawing, quantities } from '../buildingModel.ts';
import { calculate } from '../engine.ts';
import { stairIssues } from '../stairs.ts';
import { buildingWindows } from '../windows.ts';
export type ExportInput={model:BuildingModelV2;designId:string;revisionId:string;floorId:string;includeMep?:boolean};
export const conceptNote='CONCEPT ONLY - Not a sanction or construction drawing.';
export function exportData(input:ExportInput){
 const {model,designId}=input,design=model.designs.find(d=>d.id===designId);
 if(!design||!design.floors.some(f=>f.id===input.floorId))throw new Error('Choose a saved design and floor to export.');
 const floors=design.floors.map((f,index)=>({...f,index,drawing:floorDrawing(model,designId,f.id)}));
 const combined={...floors[0].drawing,rooms:floors.flatMap(f=>f.drawing.rooms),walls:floors.flatMap(f=>f.drawing.walls),openings:floors.flatMap(f=>f.drawing.openings)};
 const savedMep=model.mepLayouts?.find(m=>m.designId===designId),mep=currentMep(model,designId),mepReview=savedMep?mepAssessment(model,savedMep):null;
 const sizing=currentMepSizing(model,designId);
 const access=buildingAccess(floors.map(f=>f.drawing)),windows=buildingWindows(floors.map(f=>f.drawing));
 return {...input,sizing,design,floors,access,windows,mep,savedMep,mepReview,totals:quantities(model,designId),estimate:calculate(combined,{...model.brief,floors:1}),warnings:[...new Set([...stairIssues(floors.map(f=>f.drawing)),...access.issues,...windows.issues,...(mepReview?.issues??[]),...(mep?[`${mep.penetrations.length} service penetrations require professional review. ${sizing?'Calculated size schedule linked; review required.':'All services are unsized.'}`]:[])])]};
}
export type ExportData=ReturnType<typeof exportData>;
export const safeName=(value:string)=>value.normalize('NFKC').replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').replace(/[. ]+$/g,'').slice(0,90)||'structor';
