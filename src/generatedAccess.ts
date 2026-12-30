import type { Proposal, Opening } from './model.ts';
import { near, doorConnections } from './doorGraph.ts';
import { stairFor } from './stairs.ts';
import { canGenerateDoorBetween } from './circulation.ts';
/** Add actual shared-wall doors, avoiding stair flights and preserving existing openings. */
export function accessDoors(p:Proposal,withStairs=true):Opening[]{
 const result=[...p.openings],stair=withStairs?stairFor(p):null,width=.9,margin=.04;
 for(const wall of p.walls){
  const start=wall.vertical?wall.y:wall.x,end=start+wall.length,edge=wall.vertical?wall.x:wall.y;
  const boundaryRooms=p.rooms.filter(r=>{const a=wall.vertical?r.y:r.x,b=a+(wall.vertical?r.h:r.w);return b>start+1e-6&&a<end-1e-6&&(near(edge,wall.vertical?r.x:r.y)||near(edge,wall.vertical?r.x+r.w:r.y+r.h));});
  const cuts=[...new Set([start,end,...boundaryRooms.flatMap(r=>[wall.vertical?r.y:r.x,wall.vertical?r.y+r.h:r.x+r.w]).filter(v=>v>start+1e-6&&v<end-1e-6)])].sort((a,b)=>a-b);
  for(let i=1;i<cuts.length;i++){const lo=cuts[i-1],hi=cuts[i],adjacent=boundaryRooms.filter(r=>{const a=wall.vertical?r.y:r.x,b=a+(wall.vertical?r.h:r.w);return lo>=a-1e-6&&hi<=b+1e-6;});
   if(adjacent.length!==2||!canGenerateDoorBetween(adjacent[0],adjacent[1]))continue;
   let intervals:[number,number][]=[[lo+margin,hi-margin]];
   const subtract=(a:number,b:number)=>{intervals=intervals.flatMap(([x,y])=>b<=x||a>=y?[[x,y] as [number,number]]:[...(a>x?[[x,Math.min(a,y)] as [number,number]]:[]),...(b<y?[[Math.max(b,x),y] as [number,number]]:[])]);};
   if(stair&&adjacent.some(r=>r.id===stair.roomId)){const block=stair.blocked;if(wall.vertical?edge>block.x-width+1e-6&&edge<block.x+block.w+width-1e-6:edge>block.y-width+1e-6&&edge<block.y+block.h+width-1e-6)subtract((wall.vertical?block.y:block.x)-margin,(wall.vertical?block.y+block.h:block.x+block.w)+margin);}
   // Existing doors on the same room pair already supply this connection if clear.
   const existing=doorConnections({...p,openings:result}).find(d=>d.internal&&d.door.wallId===wall.id&&d.door.width>=width-1e-6&&adjacent.every(r=>d.adjacent.some(a=>a.room.id===r.id))&&intervals.some(([a,b])=>start+d.door.offset>=a-margin-1e-6&&start+d.door.offset+d.door.width<=b+margin+1e-6));
   if(existing)continue;
   for(const o of result.filter(o=>o.wallId===wall.id))subtract(start+o.offset-margin,start+o.offset+o.width+margin);
   const slot=intervals.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0])).find(([a,b])=>b-a>=width-1e-6);if(!slot)continue;
   result.push({id:`${p.id}-access-${result.length}`,wallId:wall.id,offset:(slot[0]+slot[1]-width)/2-start,width,kind:'door',accessGenerated:true});
  }
 }
 return result;
}
/** Used only for fresh templates; old user doors are retained by the proposal operation. */
export function connectGeneratedPlan(p:Proposal,withStairs=true){
 const internal=new Set(doorConnections(p).filter(d=>d.internal).map(d=>d.door.id));
 return {...p,openings:accessDoors({...p,openings:p.openings.filter(o=>!internal.has(o.id))},withStairs)};
}
