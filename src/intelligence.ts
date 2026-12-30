import { generatedFloorDrawings } from './floorOpenings.ts';
import { canWalkThrough, canCrossAccessBoundary } from './circulation.ts';
import { doorConnections } from './doorGraph.ts';
import { isCommercialUse, type Brief, type Project, type Proposal, type Room } from './model.ts';
import { calculate, checks, round } from './engine.ts';

export const disciplines=['Overview','Structure','MEP','Fire','Cost','Schedule','Planning'] as const;
export type Discipline=typeof disciplines[number];
export type Point={x:number;y:number};
const center=(r:Room):Point=>({x:r.x+r.w/2,y:r.y+r.h/2});

export function deriveIntelligence(proposal:Proposal,brief:Brief){
 const metrics=calculate(proposal,brief),validation=checks(proposal,brief);
 const rooms=proposal.rooms;
 const bounds=rooms.length?{
  x:Math.min(...rooms.map(r=>r.x)),y:Math.min(...rooms.map(r=>r.y)),
  right:Math.max(...rooms.map(r=>r.x+r.w)),bottom:Math.max(...rooms.map(r=>r.y+r.h))
 }:null;
 const footprint=bounds?{x:bounds.x,y:bounds.y,w:bounds.right-bounds.x,h:bounds.bottom-bounds.y}:null;
 // Reference geometry only: these points are not designed columns or supports.
 const grid=footprint?[0,1,2].flatMap(ix=>[0,1,2].map(iy=>({x:footprint.x+ix*footprint.w/2,y:footprint.y+iy*footprint.h/2}))):[];
 const commercial=isCommercialUse(brief.use);
 const roomLoads=proposal.floorLayouts?generatedFloorDrawings(proposal,brief.floors).flatMap((f,i)=>f.rooms.map(r=>({id:`${r.id}:floor${i}`,sourceId:r.id,name:`${i===0?'Ground floor':`Floor ${i}`} · ${r.name}`,kind:r.kind,area:round(r.w*r.h),totalArea:round(r.w*r.h),load:round(r.w*r.h*(commercial?80:45)/1000)}))):rooms.map(r=>({id:r.id,sourceId:r.id,name:r.name,kind:r.kind,area:round(r.w*r.h),totalArea:round(r.w*r.h*brief.floors),load:round(r.w*r.h*brief.floors*(commercial?80:45)/1000)}));
 const wetZones=rooms.filter(r=>r.kind==='wet').map(r=>({id:r.id,name:r.name,...center(r),area:round(r.w*r.h)}));
 const circulation=rooms.filter(r=>r.kind==='service');
 const spine=circulation[0]?{x:center(circulation[0]).x,y:circulation[0].y,h:circulation[0].h}:null;
 const branches=spine?wetZones.map(r=>({id:r.id,points:[{x:spine.x,y:r.y},{x:r.x,y:r.y}]})):[];
 const graph=new Map(rooms.map(r=>[r.id,[] as {id:string;point:Point}[]]));
 const exits:{id:string;roomId:string;point:Point;width:number}[]=[],unattachedDoors:string[]=[];
 let internalDoors=0;
 for(const d of doorConnections(proposal)){
  if(d.internal){internalDoors++;const [a,b]=d.adjacent;if(!canCrossAccessBoundary(a.room,b.room))continue;graph.get(a.room.id)!.push({id:b.room.id,point:d.point});graph.get(b.room.id)!.push({id:a.room.id,point:d.point});}
  else if(d.exterior)exits.push({id:d.door.id,roomId:d.adjacent[0].room.id,point:d.point,width:d.door.width});
  else unattachedDoors.push(d.door.id);
 }
 // Traverse actual modelled door connections; never draw an invented escape arrow.
 const paths=new Map<string,Point[]>(),queue:string[]=[];
 for(const exit of exits){if(paths.has(exit.roomId))continue;paths.set(exit.roomId,[center(rooms.find(r=>r.id===exit.roomId)!),exit.point]);queue.push(exit.roomId);}
 for(let index=0;index<queue.length;index++){
  const id=queue[index];if(!canWalkThrough(rooms.find(r=>r.id===id)!))continue;for(const next of graph.get(id)??[]){
   if(paths.has(next.id))continue;
   paths.set(next.id,[center(rooms.find(r=>r.id===next.id)!),next.point,...paths.get(id)!]);queue.push(next.id);
  }
 }
 const disconnected=rooms.filter(r=>!paths.has(r.id)).map(r=>({id:r.id,name:r.name,x:r.x,y:r.y,w:r.w,h:r.h}));
 return {
  proposalId:proposal.id,title:proposal.title,revision:proposal.revision,metrics,validation,
  overview:{roomCount:rooms.length,circulationArea:round(circulation.reduce((sum,r)=>sum+r.w*r.h,0)),wetArea:round(wetZones.reduce((sum,r)=>sum+r.area,0))},
  structure:{footprint,grid,height:brief.floors*3.2,spacingX:footprint?round(footprint.w/2):0,spacingY:footprint?round(footprint.h/2):0},
  mep:{roomLoads,wetZones,spine,branches},
  fire:{exits,internalDoors,unattachedDoors,disconnected,connected:paths.size,paths:[...paths].map(([roomId,points])=>({roomId,points})),upperFloorsVerified:false},
  cost:{budget:brief.budget,balance:round(brief.budget-metrics.cost),perArea:metrics.total?round(metrics.cost/metrics.total):0},
  planning:{geometry:validation.find(c=>c.label==='Geometry integrity')!,unverified:validation.filter(c=>c.status==='unverified').length}
 };
}
export type Intelligence=ReturnType<typeof deriveIntelligence>;
export function projectIntelligence(project:Project){return project.proposals.map(p=>deriveIntelligence(p,project.brief));}
