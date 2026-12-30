import type { Proposal, Room } from './model.ts';
import { doorConnections, near } from './doorGraph.ts';
import { stairFor, stairIssues } from './stairs.ts';
import { canGenerateDoorBetween, canWalkThrough, canCrossAccessBoundary } from './circulation.ts';
type Point={x:number;y:number};type Rect=Point&{w:number;h:number};
export const accessAssumptions={clearWidth:.9};
const inside=(p:Point,r:Rect)=>p.x>r.x+1e-7&&p.x<r.x+r.w-1e-7&&p.y>r.y+1e-7&&p.y<r.y+r.h-1e-7;
export function wallObstacles(p:Proposal){const rects:Rect[]=[];
 for(const w of p.walls){let cursor=0;const add=(start:number,end:number)=>{if(end-start>1e-7)rects.push({x:w.x+(w.vertical?0:start),y:w.y+(w.vertical?start:0),w:w.vertical?0:end-start,h:w.vertical?end-start:0});};
  for(const o of p.openings.filter(o=>o.wallId===w.id&&o.kind==='door'&&o.offset>=0&&o.offset+o.width<=w.length+1e-6).sort((a,b)=>a.offset-b.offset)){add(cursor,o.offset);cursor=Math.max(cursor,o.offset+o.width);}add(cursor,w.length);
 }return rects;
}
/** Exact axis-aligned visibility grid, with clearance erosion rather than a coarse raster. */
function components(room:Room,obstacles:Rect[],points:Point[]){
 const radius=accessAssumptions.clearWidth/2,bounds={x:room.x+radius,y:room.y+radius,w:room.w-2*radius,h:room.h-2*radius};
 const blocked=obstacles.filter(r=>r.x<=room.x+room.w&&r.x+r.w>=room.x&&r.y<=room.y+room.h&&r.y+r.h>=room.y).map(r=>({x:r.x-radius,y:r.y-radius,w:r.w+2*radius,h:r.h+2*radius}));
 const xs=[...new Set([bounds.x,bounds.x+bounds.w,...points.map(p=>p.x),...blocked.flatMap(r=>[r.x,r.x+r.w])].map(n=>Number(n.toFixed(8))))].filter(x=>x>=bounds.x-1e-6&&x<=bounds.x+bounds.w+1e-6).sort((a,b)=>a-b);
 const ys=[...new Set([bounds.y,bounds.y+bounds.h,...points.map(p=>p.y),...blocked.flatMap(r=>[r.y,r.y+r.h])].map(n=>Number(n.toFixed(8))))].filter(y=>y>=bounds.y-1e-6&&y<=bounds.y+bounds.h+1e-6).sort((a,b)=>a-b);
 const valid=(p:Point)=>p.x>=bounds.x-1e-6&&p.x<=bounds.x+bounds.w+1e-6&&p.y>=bounds.y-1e-6&&p.y<=bounds.y+bounds.h+1e-6&&!blocked.some(r=>inside(p,r));
 const parents=new Map<number,number>(),find=(n:number):number=>{const parent=parents.get(n)!;if(parent===n)return n;const result=find(parent);parents.set(n,result);return result;};
 const clear=(a:Point,b:Point)=>!blocked.some(r=>near(a.x,b.x)?a.x>r.x+1e-7&&a.x<r.x+r.w-1e-7&&Math.min(a.y,b.y)<r.y+r.h-1e-7&&Math.max(a.y,b.y)>r.y+1e-7:a.y>r.y+1e-7&&a.y<r.y+r.h-1e-7&&Math.min(a.x,b.x)<r.x+r.w-1e-7&&Math.max(a.x,b.x)>r.x+1e-7);
 for(let yi=0;yi<ys.length;yi++)for(let xi=0;xi<xs.length;xi++){const n=yi*xs.length+xi,p={x:xs[xi],y:ys[yi]};if(!valid(p))continue;parents.set(n,n);for(const [nx,ny] of [[xi-1,yi],[xi,yi-1]])if(nx>=0&&ny>=0){const old=ny*xs.length+nx;if(parents.has(old)&&clear(p,{x:xs[nx],y:ys[ny]}))parents.set(find(n),find(old));}}
 return points.map(p=>{if(!valid(p))return null;const xi=xs.findIndex(x=>near(x,p.x)),yi=ys.findIndex(y=>near(y,p.y)),n=yi*xs.length+xi;return parents.has(n)?find(n):null;});
}
export function buildingAccess(drawings:Proposal[]){
 const graph=new Map<string,Set<string>>(),physicalGraph=new Map<string,Set<string>>(),privateGoals=new Set<string>();
 const link=(a:string,b:string,functional=true)=>{for(const g of functional?[physicalGraph,graph]:[physicalGraph]){if(!g.has(a))g.set(a,new Set());if(!g.has(b))g.set(b,new Set());g.get(a)!.add(b);g.get(b)!.add(a);}};
 const issues:string[]=[],stairs=drawings.map(p=>drawings.length>1?stairFor(p):null),floors=drawings.map((drawing,index)=>{
  const stair=stairs[index],doors=doorConnections(drawing),obstacles=wallObstacles(drawing);if(stair)obstacles.push(stair.blocked);
  const ports=new Map<string,{id:string;point:Point}[]>(),goal=(id:string)=>`${index}:room:${id}`;
  for(const room of drawing.rooms){const target=room.id===stair?.roomId?{x:stair.approach.x+stair.approach.w/2,y:stair.approach.y+stair.approach.h/2}:{x:room.x+room.w/2,y:room.y+room.h/2};ports.set(room.id,[{id:goal(room.id),point:target}]);if(!canWalkThrough(room))privateGoals.add(goal(room.id));}
  const validDoors=new Set<string>();
  for(const door of doors){if(!door.wall||(!door.internal&&!door.exterior)||door.door.width<accessAssumptions.clearWidth-1e-6)continue;validDoors.add(door.door.id);
   for(const adjacent of door.adjacent){const point={x:door.point.x+(door.wall.vertical?adjacent.side*accessAssumptions.clearWidth/2:0),y:door.point.y+(door.wall.vertical?0:adjacent.side*accessAssumptions.clearWidth/2)};ports.get(adjacent.room.id)!.push({id:`${index}:door:${door.door.id}:${adjacent.room.id}`,point});}
  }
  const usable=new Set<string>();
  for(const room of drawing.rooms){const roomPorts=ports.get(room.id)!,groups=components(room,obstacles,roomPorts.map(p=>p.point));for(let i=0;i<roomPorts.length;i++){if(groups[i]===null)continue;usable.add(roomPorts[i].id);for(let j=0;j<i;j++)if(groups[i]===groups[j])link(roomPorts[i].id,roomPorts[j].id,canWalkThrough(room)||j===0);}}
  const blockedDoors:string[]=[];
  for(const d of doors){const ids=d.adjacent.map(a=>`${index}:door:${d.door.id}:${a.room.id}`);if(!validDoors.has(d.door.id)||!ids.every(id=>usable.has(id))){blockedDoors.push(d.door.id);continue;}if(d.internal)link(ids[0],ids[1],canCrossAccessBoundary(d.adjacent[0].room,d.adjacent[1].room));else if(index===0&&d.exterior)link('outside',ids[0]);}
  const landingClear=!!stair&&usable.has(goal(stair.roomId))&&!wallObstacles(drawing).some(r=>{const a=stair.approach;return r.w===0?r.x>a.x+1e-6&&r.x<a.x+a.w-1e-6&&r.y<a.y+a.h-1e-6&&r.y+r.h>a.y+1e-6:r.h===0?r.y>a.y+1e-6&&r.y<a.y+a.h-1e-6&&r.x<a.x+a.w-1e-6&&r.x+r.w>a.x+1e-6:r.x<a.x+a.w-1e-6&&r.x+r.w>a.x+1e-6&&r.y<a.y+a.h-1e-6&&r.y+r.h>a.y+1e-6;});
  const interRoomDoors=doors.filter(d=>d.internal&&!canGenerateDoorBetween(d.adjacent[0].room,d.adjacent[1].room)).map(d=>({id:d.door.id,rooms:d.adjacent.map(a=>a.room.name),generated:!!d.door.accessGenerated}));
  const unsupportedExteriorDoors=index>0?doors.filter(d=>d.exterior).map(d=>d.door.id):[];
  return {index,rooms:drawing.rooms,goal,blockedDoors,landingClear,stair,interRoomDoors,unsupportedExteriorDoors};
 });
 let stairLinks=0;
 for(let i=1;i<floors.length;i++){const a=floors[i-1],b=floors[i],lower=a.stair,upper=b.stair;if(lower&&upper&&a.landingClear&&b.landingClear&&lower.rotated===upper.rotated&&lower.reverse===upper.reverse&&(['x','y','w','h'] as const).every(k=>near(lower[k],upper[k]))){link(a.goal(lower.roomId),b.goal(upper.roomId));stairLinks++;}}
 const walk=(g:Map<string,Set<string>>,respectPrivateRooms:boolean)=>{const visited=new Set(['outside']),queue=['outside'];for(let i=0;i<queue.length;i++){if(respectPrivateRooms&&privateGoals.has(queue[i]))continue;for(const next of g.get(queue[i])??[])if(!visited.has(next)){visited.add(next);queue.push(next);}}return visited;};
 const visited=walk(graph,true),physical=walk(physicalGraph,false);
 const summaries=floors.map(f=>{const name=f.index===0?'Ground floor':`Floor ${f.index}`,disconnected=f.rooms.filter(r=>!visited.has(f.goal(r.id))).map(r=>({id:r.id,name:r.name}));
  if(disconnected.length)issues.push(`${name}: no modelled clear route to a ground-floor exit from ${disconnected.map(r=>r.name).join(', ')}.`);
  if(f.stair&&!f.landingClear)issues.push(`${name}: the stair landing has a modelled obstruction or insufficient clear approach.`);
  if(f.blockedDoors.length)issues.push(`${name}: ${f.blockedDoors.length} door(s) are unmatched, narrower than the assumed 0.90 m route, or open into blocked space.`);
  if(f.interRoomDoors.length)issues.push(`${name}: ${f.interRoomDoors.length} door(s) violate shared circulation, unit privacy or guest/staff zoning. Confirm intentional connections or remove them.`);
  if(f.unsupportedExteriorDoors.length)issues.push(`${name}: ${f.unsupportedExteriorDoors.length} exterior door(s) have no modelled receiving balcony, terrace or external landing. They are not ground-level exits; review or remove these openings.`);
  const privateTraversal=disconnected.filter(r=>physical.has(f.goal(r.id)));if(privateTraversal.length)issues.push(`${name}: access to ${privateTraversal.map(r=>r.name).join(', ')} depends on passing through another private room. Provide shared circulation.`);
  return {index:f.index,roomCount:f.rooms.length,connected:f.rooms.length-disconnected.length,physicalConnected:f.rooms.filter(r=>physical.has(f.goal(r.id))).length,disconnected,privateTraversal,interRoomDoors:f.interRoomDoors,unsupportedExteriorDoors:f.unsupportedExteriorDoors,blockedDoors:f.blockedDoors,landingClear:f.landingClear,stair:f.stair};
 });
 issues.push(...stairIssues(drawings));
 return {floors:summaries,roomCount:summaries.reduce((s,f)=>s+f.roomCount,0),connected:summaries.reduce((s,f)=>s+f.connected,0),physicalConnected:summaries.reduce((s,f)=>s+f.physicalConnected,0),interRoomDoorCount:summaries.reduce((s,f)=>s+f.interRoomDoors.length,0),unsupportedExteriorDoorCount:summaries.reduce((s,f)=>s+f.unsupportedExteriorDoors.length,0),stairLinks,requiredStairLinks:Math.max(0,drawings.length-1),clearWidth:accessAssumptions.clearWidth,issues:[...new Set(issues)],headroom:'Unverified: roof, soffit, guarding and door-swing geometry are not fully modelled.'};
}
