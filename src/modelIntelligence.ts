import { buildingAccess } from './access.ts';
import { stairIssues } from './stairs.ts';
import { floorDrawing, type BuildingModelV2 } from './buildingModel.ts';
import { calculate, checks, round } from './engine.ts';
import { deriveIntelligence } from './intelligence.ts';

/** Building totals use every actual floor; geometry overlays follow the selected floor. */
export function modelIntelligence(model:BuildingModelV2,designId:string,floorId:string){
 const design=model.designs.find(d=>d.id===designId);
 if(!design||!design.floors.some(f=>f.id===floorId))throw new Error('Choose a floor in this design.');
 const drawings=design.floors.map(f=>floorDrawing(model,designId,f.id)),brief={...model.brief,floors:1};
 const floors=drawings.map(p=>deriveIntelligence(p,brief)),index=design.floors.findIndex(f=>f.id===floorId),selected=floors[index];
 const combined={...drawings[0],rooms:drawings.flatMap(p=>p.rooms),walls:drawings.flatMap(p=>p.walls),openings:drawings.flatMap(p=>p.openings)};
 const totals=calculate(combined,brief),ground=floors[0],metrics={...totals,area:ground.metrics.area,coverage:ground.metrics.coverage,people:floors.reduce((sum,f)=>sum+f.metrics.people,0),water:floors.reduce((sum,f)=>sum+f.metrics.water,0)};
 const stairWarnings=stairIssues(drawings),validation=checks(drawings[index],model.brief).map(check=>check.label==='Room connectivity & stair design'&&stairWarnings.length?{...check,status:'fail' as const,detail:stairWarnings.join(' ')}:check);
 return {...selected,metrics,validation,access:buildingAccess(drawings),fire:ground.fire,
  cost:{budget:model.brief.budget,balance:round(model.brief.budget-metrics.cost),perArea:metrics.total?round(metrics.cost/metrics.total):0},
  structure:{...selected.structure,height:design.floors.at(-1)!.elevation-design.floors[0].elevation+3.2},
  mep:{...selected.mep,roomLoads:floors.flatMap((f,i)=>f.mep.roomLoads.map(r=>({...r,name:`${design.floors[i].name} · ${r.name}`})))},
  groundRoomCount:ground.overview.roomCount,
 };
}
