import { floorDrawing, quantities, type BuildingModelV2 } from './buildingModel.ts';
import { deriveIntelligence } from './intelligence.ts';
export const INDICATIVE_ENGINE_VERSION='indicative-v4-programs';
export function indicativeResults(model:BuildingModelV2,designId:string,revisionId:string):BuildingModelV2['results']{
 const design=model.designs.find(d=>d.id===designId)!;
 const floors=design.floors.map(f=>deriveIntelligence(floorDrawing(model,designId,f.id),{...model.brief,floors:1}));
 const elements=model.elements.filter(e=>e.designId===designId),rooms=elements.filter(e=>e.type==='room'),ground=design.floors[0].id;
 const roomGeometry=rooms.flatMap(e=>['x','y','w','h','type','floorId'].map(field=>`${e.id}.${field}`));
 const memberships=[`design.${designId}.floors`,`design.${designId}.rooms`];
 const common={designId,revisionId,maturity:'Concept' as const,reviewPurpose:null,freshness:'Current' as const,engineVersion:INDICATIVE_ENGINE_VERSION,assumptions:['Independent floor geometry; indicative allowances only. No engineering approval.'],issues:['Soil, stability, sizing and upper-floor escape require specialist assessment.']};
 return [
  {...common,id:crypto.randomUUID(),discipline:'Structure',scope:'Area and reference grid across the actual floors; no structural analysis.',consumes:[...roomGeometry,...memberships],values:{area:quantities(model,designId).area,referencePoints:floors.reduce((s,f)=>s+f.structure.grid.length,0)}},
  {...common,id:crypto.randomUUID(),discipline:'MEP',scope:'Area-based occupancy, water, connected-load and cooling allowances across actual floors.',consumes:[...rooms.flatMap(e=>['w','h','type','floorId'].map(field=>`${e.id}.${field}`)),...memberships,'brief.use'],values:{people:floors.reduce((s,f)=>s+f.metrics.people,0),waterLitresPerDay:floors.reduce((s,f)=>s+f.metrics.water,0),connectedLoadKW:floors.reduce((s,f)=>s+f.metrics.load,0),coolingTR:floors.reduce((s,f)=>s+f.metrics.cooling,0)}},
  {...common,id:crypto.randomUUID(),discipline:'Fire',scope:'Ground-floor modelled door graph only; upper-floor escape and compliance are unverified.',consumes:[...elements.filter(e=>e.floorId===ground&&(e.type==='room'||e.type==='wall'||e.type==='door'||e.type==='window')).flatMap(e=>['type','x','y','w','h','length','vertical','wallId','offset','width','floorId','publicAccess','circulation','kind','stairCore','unitId','accessZone'].filter(field=>field in e||(e.type==='room'&&['publicAccess','circulation','stairCore','unitId','accessZone'].includes(field))).map(field=>`${e.id}.${field}`)),`floor.${ground}.rooms`,`floor.${ground}.walls`,`floor.${ground}.openings`,`design.${designId}.floors`],values:{groundFloorConnected: floors[0].fire.connected,groundFloorRooms:floors[0].overview.roomCount,upperFloorsVerified:0}},
 ];
}
