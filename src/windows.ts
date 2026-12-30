import type { Opening, Proposal, Room, Wall } from './model.ts';
import { isCirculation } from './circulation.ts';

const EPS=1e-6;
const near=(a:number,b:number)=>Math.abs(a-b)<EPS;
// Concept placement assumptions; these are not statutory daylight/ventilation minima.
export const windowAssumptions={roomWidth:1.2,serviceWidth:.6,minWidth:.6,edgeMargin:.1};
export const needsRoomWindow=(room:Room)=>!isCirculation(room)&&!room.stairCore;
type Span={wall:Wall;room:Room;start:number;end:number};

function overlapsOpening(p:Proposal,window:Opening,wall:Wall){
 const start=(wall.vertical?wall.y:wall.x)+window.offset,end=start+window.width;
 return p.openings.some(other=>{
  if(other.id===window.id)return false;
  const host=p.walls.find(w=>w.id===other.wallId);
  if(!host||host.vertical!==wall.vertical||!near(host.vertical?host.x:host.y,wall.vertical?wall.x:wall.y))return false;
  const a=(host.vertical?host.y:host.x)+other.offset;
  return Math.min(end,a+other.width)-Math.max(start,a)>EPS;
 });
}

function adjacency(p:Proposal,wall:Wall,start:number,end:number){
 const edge=wall.vertical?wall.x:wall.y;
 const touching:Room[]=[];let crossing=false;
 for(const room of p.rooms){
  const lo=wall.vertical?room.x:room.y,hi=lo+(wall.vertical?room.w:room.h);
  const a=wall.vertical?room.y:room.x,b=a+(wall.vertical?room.h:room.w);
  if(Math.min(end,b)-Math.max(start,a)<=EPS)continue;
  if(edge>lo+EPS&&edge<hi-EPS)crossing=true;
  if(near(edge,lo)||near(edge,hi))touching.push(room);
 }
 const room=touching.length===1?touching[0]:undefined;
 const a=room?(wall.vertical?room.y:room.x):0,b=room?a+(wall.vertical?room.h:room.w):0;
 return {touching,room:room&&!crossing&&start>=a-EPS&&end<=b+EPS?room:undefined};
}

/** Split at actual neighbours, including partial opposite rooms and T junctions. */
export function exposedWallSpans(p:Proposal):Span[]{
 const spans:Span[]=[];
 for(const wall of p.walls){
  const start=wall.vertical?wall.y:wall.x,end=start+wall.length,edge=wall.vertical?wall.x:wall.y;
  const cuts=[start,end];
  for(const r of p.rooms){
   const lo=wall.vertical?r.x:r.y,hi=lo+(wall.vertical?r.w:r.h);
   if(edge<lo-EPS||edge>hi+EPS)continue;
   for(const v of [wall.vertical?r.y:r.x,wall.vertical?r.y+r.h:r.x+r.w])if(v>start+EPS&&v<end-EPS)cuts.push(v);
  }
  const ordered=cuts.sort((a,b)=>a-b).filter((v,i,a)=>!i||v-a[i-1]>EPS);
  for(let i=1;i<ordered.length;i++){
   const a=ordered[i-1],b=ordered[i],room=adjacency(p,wall,a,b).room;
   if(room)spans.push({wall,room,start:a,end:b});
  }
 }
 return spans;
}

/** Open air includes modelled garden/court gaps, not a glazed partition to another room. */
export function windowConnections(p:Proposal){
 return p.openings.filter(o=>o.kind==='window').map(window=>{
  const wall=p.walls.find(w=>w.id===window.wallId);
  const inHost=!!wall&&window.offset>=0&&window.offset+window.width<=wall.length+EPS;
  const start=wall?(wall.vertical?wall.y:wall.x)+window.offset:0;
  const a=wall&&inHost?adjacency(p,wall,start,start+window.width):{touching:[] as Room[],room:undefined};
  const overlap=wall&&inHost&&overlapsOpening(p,window,wall);
  return {window,wall,room:a.room,touching:a.touching,exposed:!!a.room&&!overlap,
   reason:!inHost?'Missing host or opening outside wall':overlap?'Overlaps another opening':a.room?'Faces modelled open air':a.touching.length>1?'Faces another room or crosses a room junction':'No complete room boundary at this position'};
 });
}

export function assessWindows(p:Proposal){
 const connections=windowConnections(p),spans=exposedWallSpans(p);
 const required=p.rooms.filter(needsRoomWindow),served=new Set(connections.filter(c=>c.exposed).map(c=>c.room!.id));
 const missing=required.filter(r=>!served.has(r.id)).map(room=>({id:room.id,name:room.name,hasExposedWall:spans.some(s=>s.room.id===room.id)}));
 const invalid=connections.filter(c=>!c.exposed);
 return {roomCount:required.length,covered:required.length-missing.length,missing,invalid,connections,
  issues:[...missing.map(r=>`${r.name}: no window facing modelled open air.${r.hasExposedWall?'':' A layout change or a separately designed ventilation solution is needed.'}`),...invalid.map(c=>`Window ${c.window.id}: ${c.reason}.`)]};
}

/** Add only missing windows. Existing openings, IDs and customized geometry stay intact. */
export function addMissingWindows(p:Proposal,blockedWalls:ReadonlySet<string>=new Set()):Proposal{
 const openings=[...p.openings],spans=exposedWallSpans(p);
 const served=new Set(windowConnections(p).filter(c=>c.exposed).map(c=>c.room!.id));
 const a=windowAssumptions;
 for(const room of p.rooms.filter(needsRoomWindow)){
  if(served.has(room.id))continue;
  const candidates:{wall:Wall;start:number;end:number}[]=[];
  for(const span of spans.filter(s=>s.room.id===room.id&&!blockedWalls.has(s.wall.id))){
   let intervals:[number,number][]=[[span.start+a.edgeMargin,span.end-a.edgeMargin]];
   for(const opening of openings){
    const host=p.walls.find(w=>w.id===opening.wallId);
    if(!host||host.vertical!==span.wall.vertical||!near(host.vertical?host.x:host.y,span.wall.vertical?span.wall.x:span.wall.y))continue;
    const lo=(host.vertical?host.y:host.x)+opening.offset-a.edgeMargin,hi=lo+opening.width+2*a.edgeMargin;
    intervals=intervals.flatMap(([x,y])=>hi<=x||lo>=y?[[x,y] as [number,number]]:[...(lo>x?[[x,lo] as [number,number]]:[]),...(hi<y?[[hi,y] as [number,number]]:[])]);
   }
   candidates.push(...intervals.filter(([x,y])=>y-x>=a.minWidth-EPS).map(([start,end])=>({wall:span.wall,start,end})));
  }
  const slot=candidates.sort((x,y)=>(y.end-y.start)-(x.end-x.start))[0];if(!slot)continue;
  const width=Math.min(room.kind==='wet'||room.kind==='service'?a.serviceWidth:a.roomWidth,slot.end-slot.start);
  let index=openings.length,id=`${p.id}-window-${index}`;while([...p.rooms,...p.walls,...openings].some(e=>e.id===id))id=`${p.id}-window-${++index}`;
  openings.push({id,wallId:slot.wall.id,offset:(slot.start+slot.end-width)/2-(slot.wall.vertical?slot.wall.y:slot.wall.x),width,kind:'window',windowGenerated:true});served.add(room.id);
 }
 return {...p,openings};
}

export function buildingWindows(drawings:Proposal[],blockedWalls:ReadonlySet<string>=new Set()){
 const floors=drawings.map((p,index)=>({...assessWindows(p),index,repairable:addMissingWindows(p,blockedWalls).openings.length-p.openings.length}));
 return {floors,roomCount:floors.reduce((s,f)=>s+f.roomCount,0),covered:floors.reduce((s,f)=>s+f.covered,0),repairable:floors.reduce((s,f)=>s+f.repairable,0),
  issues:floors.flatMap(f=>f.issues.map(issue=>`${f.index===0?'Ground floor':`Floor ${f.index}`}: ${issue}`))};
}
