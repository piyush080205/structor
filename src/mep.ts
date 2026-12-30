import type {BuildingModelV2} from './buildingModel.ts';
import type {Proposal,Room} from './model.ts';
import {canCrossAccessBoundary,canWalkThrough,isCirculation} from './circulation.ts';
import {doorConnections} from './doorGraph.ts';
import {exposedWallSpans} from './windows.ts';
import {stairFor} from './stairs.ts';
import {defaultMepSettings,mepSettingsSchema,type MepLayout,type MepNode,type MepRoute,type MepSettings,type ServicePoint,type MepSystem} from './mepSchema.ts';
const EPS=1e-6,FFL=.12;
const near=(a:number,b:number)=>Math.abs(a-b)<EPS;
const same=(a:ServicePoint,b:ServicePoint)=>near(a.x,b.x)&&near(a.y,b.y)&&near(a.z,b.z);
const stable=(v:unknown):unknown=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,stable(x)])):v;
export function mepBasis(model:BuildingModelV2,designId:string){return JSON.stringify(stable({design:model.designs.find(d=>d.id===designId),brief:{use:model.brief.use,width:model.brief.width,depth:model.brief.depth,front:model.brief.front,rear:model.brief.rear,side:model.brief.side},elements:model.elements.filter(e=>e.designId===designId&&['room','wall','door','window'].includes(e.type)).map(({locked,legacyId,...e})=>e).sort((a,b)=>a.id.localeCompare(b.id))}));}
export const currentMep=(model:BuildingModelV2,designId:string)=>{const layout=model.mepLayouts?.find(m=>m.designId===designId);return layout&&layout.basis===mepBasis(model,designId)?layout:null;};
export function mepDrawing(model:BuildingModelV2,designId:string,floorId:string):Proposal{
 const elements=model.elements.filter(e=>e.designId===designId&&e.floorId===floorId);
 return {id:designId,title:'Service routing',priority:'comfort',revision:1,rooms:elements.filter(e=>e.type==='room').map(e=>({...e})),walls:elements.filter(e=>e.type==='wall').map(e=>({...e})),openings:elements.flatMap(e=>e.type==='door'||e.type==='window'?[{id:e.id,wallId:e.wallId,width:e.width,offset:e.offset,kind:e.type}]:[])};
}
const inside=(p:{x:number;y:number},r:{x:number;y:number;w:number;h:number},margin=0)=>p.x>=r.x+margin-EPS&&p.x<=r.x+r.w-margin+EPS&&p.y>=r.y+margin-EPS&&p.y<=r.y+r.h-margin+EPS;
const length=(a:ServicePoint,b:ServicePoint)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const routeLength=(route:MepRoute)=>route.points.slice(1).reduce((s,p,i)=>s+length(p,route.points[i]),0);
function clean(points:ServicePoint[]){return points.filter((p,i)=>!i||!same(p,points[i-1]));}
/** Rectilinear visibility graph inside one room, with the stair flights/void reserved. */
function localPath(room:Room,start:ServicePoint,end:ServicePoint,blocked:{x:number;y:number;w:number;h:number}|null):ServicePoint[]|null{
 if(!inside(start,room)||!inside(end,room))return null;
 const xs=[start.x,end.x,room.x+.12,room.x+room.w-.12,...(blocked?[blocked.x-.12,blocked.x+blocked.w+.12]:[])].filter(x=>x>=room.x-EPS&&x<=room.x+room.w+EPS),ys=[start.y,end.y,room.y+.12,room.y+room.h-.12,...(blocked?[blocked.y-.12,blocked.y+blocked.h+.12]:[])].filter(y=>y>=room.y-EPS&&y<=room.y+room.h+EPS);
 const points=[...new Set(xs)].flatMap(x=>[...new Set(ys)].map(y=>({x,y,z:start.z}))).filter(p=>!blocked||!inside(p,blocked,.001));
 const a=points.findIndex(p=>near(p.x,start.x)&&near(p.y,start.y)),b=points.findIndex(p=>near(p.x,end.x)&&near(p.y,end.y));if(a<0||b<0)return null;
 const clear=(p:ServicePoint,q:ServicePoint)=>!blocked||(near(p.x,q.x)?!(p.x>blocked.x-EPS&&p.x<blocked.x+blocked.w+EPS&&Math.min(p.y,q.y)<blocked.y+blocked.h+EPS&&Math.max(p.y,q.y)>blocked.y-EPS):!(p.y>blocked.y-EPS&&p.y<blocked.y+blocked.h+EPS&&Math.min(p.x,q.x)<blocked.x+blocked.w+EPS&&Math.max(p.x,q.x)>blocked.x-EPS));
 const dist=points.map(()=>Infinity),prev=points.map(()=>-1),done=new Set<number>();dist[a]=0;
 for(let n=0;n<points.length;n++){let u=-1;for(let i=0;i<points.length;i++)if(!done.has(i)&&(u<0||dist[i]<dist[u]))u=i;if(u<0||!Number.isFinite(dist[u]))break;if(u===b)break;done.add(u);for(let v=0;v<points.length;v++)if(v!==u&&(near(points[u].x,points[v].x)||near(points[u].y,points[v].y))&&clear(points[u],points[v])){const next=dist[u]+length(points[u],points[v]);if(next<dist[v]-EPS){dist[v]=next;prev[v]=u;}}}
 if(!Number.isFinite(dist[b]))return null;const result:ServicePoint[]=[];for(let i=b;i>=0;i=prev[i]){result.unshift(points[i]);if(i===a)break;}return result;
}
/** A branch can traverse circulation/public spaces, but cannot use a private room as a corridor. */
export function electricalPath(p:Proposal,startRoom:Room,endRoom:Room,start:ServicePoint,end:ServicePoint,height:number){
 const connections=doorConnections(p).filter(c=>c.internal&&canCrossAccessBoundary(c.adjacent[0].room,c.adjacent[1].room)),stair=stairFor(p);
 const candidates=[{room:startRoom,point:{...start,z:height},path:[{...start,z:height}],cost:0}],best=new Map<string,number>();
 while(candidates.length){candidates.sort((a,b)=>a.cost-b.cost);const item=candidates.shift()!,key=`${item.room.id}:${item.point.x}:${item.point.y}`;if((best.get(key)??Infinity)<=item.cost+EPS)continue;best.set(key,item.cost);
  const obstacle=stair&&item.room.id===stair.roomId?stair.blocked:null;
  if(item.room.id===endRoom.id){const final=localPath(item.room,item.point,{...end,z:height},obstacle);if(final)return clean([start,...item.path,...final,end]);}
  if(item.room.id!==startRoom.id&&!canWalkThrough(item.room))continue;
  for(const c of connections.filter(c=>c.adjacent.some(a=>a.room.id===item.room.id))){const next=c.adjacent.find(a=>a.room.id!==item.room.id)!.room;
   if(next.unitId&&next.unitId!==(endRoom.unitId??startRoom.unitId))continue;
   const port={...c.point,z:height},part=localPath(item.room,item.point,port,obstacle);if(!part)continue;
   candidates.push({room:next,point:port,path:[...item.path,...part],cost:item.cost+part.slice(1).reduce((s,p,i)=>s+length(p,part[i]),0)+.01});
  }
 }
 return null;
}

type Face={room:Room;x:number;y:number;nx:number;ny:number;tx:number;ty:number};
function serviceFace(p:Proposal,room:Room,existing:Face[]=[],site?:{width:number;depth:number},avoid:Face[]=[],wet=false):Face|null{
 const spans=exposedWallSpans(p).filter(s=>s.room.id===room.id).sort((a,b)=>(b.end-b.start)-(a.end-a.start));
 for(const span of spans){const wall=span.wall,edge=wall.vertical?wall.x:wall.y,normal=wall.vertical?(near(edge,room.x)?-1:1):(near(edge,room.y)?-1:1);
  const positions=[...existing.filter(f=>wall.vertical?near(f.x,edge):near(f.y,edge)).map(f=>wall.vertical?f.y:f.x),span.start+.4,span.end-.4,span.start+.3,span.end-.3,(span.start+span.end)/2,span.start+.8,span.end-.8,span.start+1.2,span.end-1.2];
  for(const v of positions){if(v<span.start+.3||v>span.end-.3)continue;
   if(p.openings.some(o=>{const host=p.walls.find(w=>w.id===o.wallId);if(!host||host.vertical!==wall.vertical||!near(host.vertical?host.x:host.y,edge))return false;const a=(host.vertical?host.y:host.x)+o.offset;return (wet?[-.2,0,.16]:[0]).some(t=>v+t>a-(wet?.08:.35)&&v+t<a+o.width+(wet?.08:.35));}))continue;
   const face={room,x:wall.vertical?edge:v,y:wall.vertical?v:edge,nx:wall.vertical?normal:0,ny:wall.vertical?0:normal,tx:wall.vertical?0:1,ty:wall.vertical?1:0},external={x:face.x+face.nx*.55,y:face.y+face.ny*.55};if(avoid.some(f=>Math.hypot(f.x-face.x,f.y-face.y)<.7))continue;if(site&&(external.x<.08||external.y<.08||external.x>site.width-.08||external.y>site.depth-.08||p.rooms.some(r=>inside(external,r,.001))))continue;return face;
  }
 }
 return null;
}

export const conditionableRoom=(room:Room)=>(room.kind==='bed'||room.kind==='living'||room.kind==='work')&&!/stock|packing|store|toilet|service|kitchen|prep/i.test(room.name);

export function generateMep(model:BuildingModelV2,designId:string,rawSettings:MepSettings=defaultMepSettings,newId:()=>string=()=>crypto.randomUUID()):MepLayout{
 const settings=mepSettingsSchema.parse(rawSettings),design=model.designs.find(d=>d.id===designId);if(!design)throw Error('Choose a design for service routing.');
 const result:MepLayout={id:newId(),designId,engineVersion:'coordination-v1',basis:mepBasis(model,designId),settings,nodes:[],routes:[],penetrations:[],issues:[],assumptions:[
  'Concept coordination only. Fixture and utility positions are assumptions; all services are unsized.',
  'Electrical circuits follow modelled circulation. Protection, earthing, cable selection, voltage drop and wet-area zones require design.',
  'Water and waste use external service faces and assumed underground utility connections. Pressure, demand, venting, traps and outfall levels require design.',
  'Wall and slab penetrations are recorded for review; architecture and structural geometry are not cut.',
  'Drainage slope and service elevations are user-configurable assumptions, not statutory minima.',
  'No beams, foundations, furniture, equipment clearances or neighbouring structures are available for a complete clash check.',
  'Split AC recirculates room air; fresh-air provision, vent/extract terminal separation, unit mounting and utility metering need design.',
  'Kitchen exhaust is a local extract concept; commercial grease ducts, make-up air and fire protection require specialist design.'
 ]};
 const issue=(s:string)=>{if(!result.issues.includes(s))result.issues.push(s);};
 const node=(floorId:string,room:Room|null,system:MepSystem,kind:MepNode['kind'],name:string,position:ServicePoint,source=false,equipmentId?:string)=>{const n:MepNode={id:newId(),floorId,roomId:room?.id??null,system,kind,name,position,source,...(room?.unitId?{unitId:room.unitId}:{}),...(equipmentId?{equipmentId}:{})};result.nodes.push(n);return n;};
 const route=(system:MepSystem,kind:MepRoute['kind'],from:MepNode,to:MepNode,points:ServicePoint[],equipmentId?:string)=>{const pts=clean(points);if(['water','drainage','condensate','vent'].includes(system))for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];if(near(a.x,b.x)&&near(a.y,b.y)&&model.elements.some(e=>e.type==='room'&&e.designId===designId&&inside(a,e,.001)&&design.floors.some(f=>f.id===e.floorId&&Math.min(a.z,b.z)<f.elevation+3.2-EPS&&Math.max(a.z,b.z)>f.elevation+EPS))){issue(`${to.name}: external vertical route crosses occupied space on another floor; shaft/stack location needs review.`);return null;}}if(pts.length<2){issue(`${from.name}: coincident service points need review.`);return null;}const r:MepRoute={id:newId(),floorId:from.floorId,system,from:from.id,to:to.id,kind,points:pts,sizeMm:null,...((to.unitId??from.unitId)?{unitId:to.unitId??from.unitId}:{}),...(equipmentId?{equipmentId}:{})};result.routes.push(r);return r;};
 const drawings=design.floors.map(f=>mepDrawing(model,designId,f.id)),ground=design.floors[0],base=drawings[0],faces:Face[]=[];
 // Prefer a clear wall coordinate that can serve the most actual floors, rather than
 // picking the ground-floor room corner and assuming upper wet zones repeat it.
 const wetRooms=drawings.flatMap(p=>p.rooms.filter(r=>r.kind==='wet').map(room=>({p,room}))),pool=wetRooms.flatMap(({p,room})=>{const f=serviceFace(p,room,[],model.brief,[],true);return f?[f]:[];});
 const score=(f:Face)=>wetRooms.filter(({p,room})=>{const choice=serviceFace(p,room,[f],model.brief,[],true);return choice&&near(choice.x,f.x)&&near(choice.y,f.y)&&choice.nx===f.nx&&choice.ny===f.ny;}).length;
 const preferred=pool.map(face=>({face,score:score(face)})).sort((a,b)=>b.score-a.score).map(p=>p.face);
 const wetFaces=new Map<string,Face>();for(const {p,room} of wetRooms){const face=serviceFace(p,room,[...preferred,...faces],model.brief,[],true);if(face){wetFaces.set(room.id,face);faces.push(face);}}
 const candidates=base.rooms.filter(isCirculation).filter(r=>!r.unitId).flatMap(r=>[{x:r.x+r.w/2,y:r.y+r.h-.35},{x:r.x+.35,y:r.y+.35},{x:r.x+r.w-.35,y:r.y+.35},{x:r.x+r.w/2,y:r.y+r.h/2}]);
 const shared=candidates.find(p=>drawings.every(d=>d.rooms.some(r=>isCirculation(r)&&!r.unitId&&inside(p,r,.08))&&!(stairFor(d)&&inside(p,stairFor(d)!.blocked,-.1))));
 if(!shared)issue('No clear aligned common location for the electrical riser; floor feeders need a service shaft decision.');
 const boards:MepNode[]=[],stacks:{face:Face;water:MepNode;drain:MepNode;floor:number}[]=[];
 for(const [fi,floor] of design.floors.entries()){
  const p=drawings[fi],datum=floor.elevation+FFL,height=datum+settings.ceilingHeight,stair=stairFor(p);
  const safe=(r:Room)=>{const choices=[{x:r.x+r.w/2,y:r.y+r.h/2},{x:r.x+r.w/2,y:r.y+r.h-.3},{x:r.x+.3,y:r.y+.3}];return choices.find(q=>!stair||!inside(q,stair.blocked,-.08))??null;};
  const mainRoom=shared?p.rooms.find(r=>isCirculation(r)&&!r.unitId&&inside(shared,r,.08)):p.rooms.find(r=>isCirculation(r)&&!r.unitId&&safe(r));
  const mainPoint=shared??(mainRoom?safe(mainRoom):null),main=mainRoom&&mainPoint?node(floor.id,mainRoom,'electrical','board',`${floor.name} distribution board`,{...mainPoint,z:datum+1.5},fi===0):null;
  if(main)boards.push(main);else issue(`${floor.name}: no accessible distribution-board location; electrical branches withheld.`);
  const unitBoards=new Map<string,MepNode>();
  const connectElectrical=(from:MepNode,to:MepNode,kind:MepRoute['kind'])=>{const a=p.rooms.find(r=>r.id===from.roomId),b=p.rooms.find(r=>r.id===to.roomId);if(!a||!b)return;const points=electricalPath(p,a,b,from.position,to.position,height);if(points)route('electrical',kind,from,to,points,to.equipmentId);else issue(`${floor.name} · ${to.name}: no route through allowed circulation; connection withheld.`);};
  if(main)for(const unitId of [...new Set(p.rooms.map(r=>r.unitId).filter((v):v is string=>!!v))]){const foyer=p.rooms.find(r=>r.unitId===unitId&&isCirculation(r)),point=foyer?safe(foyer):null;if(!foyer||!point){issue(`${floor.name} · ${unitId}: private foyer needed for its distribution board.`);continue;}const panel=node(floor.id,foyer,'electrical','board',`${unitId} distribution board`,{...point,z:datum+1.5});unitBoards.set(unitId,panel);connectElectrical(main,panel,'feeder');}
  for(const room of p.rooms){
   const source=room.unitId?unitBoards.get(room.unitId):main;
   const point=safe(room);if(source&&point){const light=node(floor.id,room,'electrical','light',`${room.name} light`,{...point,z:height});
    const c=doorConnections(p).find(c=>c.internal&&c.adjacent.some(a=>a.room.id===room.id)),switchPoint=c?.wall?{x:c.point.x+(c.wall.vertical?(near(c.wall.x,room.x)?.22:-.22):.22),y:c.point.y+(c.wall.vertical?.22:near(c.wall.y,room.y)?.22:-.22)}:point;
    const safeSwitch=inside(switchPoint,room,.05)&&(!stair||!inside(switchPoint,stair.blocked,-.08))?switchPoint:point;
    const control=node(floor.id,room,'electrical','switch',`${room.name} light switch`,{...safeSwitch,z:datum+1.2});connectElectrical(source,control,'lighting');connectElectrical(control,light,'lighting');
    if(!isCirculation(room)&&room.kind!=='wet'){const socket=node(floor.id,room,'electrical','socket',`${room.name} socket point`,{x:room.x+.3,y:room.y+room.h-.3,z:datum+.45});connectElectrical(source,socket,'power');}
   }
   if(isCirculation(room))continue;
   const wet=room.kind==='wet',face=wet?(wetFaces.get(room.id)??null):serviceFace(p,room,[],model.brief,faces);
   if(wet&&!face){issue(`${floor.name} · ${room.name}: no clear exposed service wall; plumbing/exhaust need a shaft or layout decision.`);continue;}
   if(face){const outside=(offset:number,z:number,tangent=0)=>({x:face.x+face.nx*offset+face.tx*tangent,y:face.y+face.ny*offset+face.ty*tangent,z});
    const exterior=outside(.55,datum);if(p.rooms.some(r=>inside(exterior,r,.001))||exterior.x<.08||exterior.y<.08||exterior.x>model.brief.width-.08||exterior.y>model.brief.depth-.08){issue(`${floor.name} · ${room.name}: external service clearance outside this plot is unresolved.`);continue;}
    if(wet){const kitchen=/kitchen|pantry|prep|cook|wash-up/i.test(room.name),water=node(floor.id,null,'water','stack',`${room.name} water riser port`,outside(.48,datum+settings.waterHeight,.16)),drain=node(floor.id,null,'drainage','stack',`${room.name} soil/waste port`,outside(.32,datum+settings.drainHeight));stacks.push({face,water,drain,floor:fi});
     const fixtures=/bath|toilet|washroom|\bwc\b/i.test(room.name)?['basin','wc'] as const:['sink'] as const;
     for(const [i,kind] of fixtures.entries()){const tangent=i*.42-.2,fixture=outside(-.4,datum+settings.waterHeight,tangent),tap=node(floor.id,room,'water',kind,`${room.name} ${kind} water`,fixture);
      route('water','cold-water',water,tap,[water.position,{...water.position,x:fixture.x},{...fixture,z:water.position.z},fixture]);
      const start={...fixture,z:datum+settings.drainHeight},distance=Math.abs(start.x-drain.position.x)+Math.abs(start.y-drain.position.y),endZ=start.z-distance*settings.drainSlope,port=node(floor.id,null,'drainage','stack',`${room.name} ${kind} branch connection`,{...drain.position,z:endZ}),waste=node(floor.id,room,'drainage',kind,`${room.name} ${kind} waste`,start);
      const corner={x:port.position.x,y:start.y,z:start.z-Math.abs(port.position.x-start.x)*settings.drainSlope};route('drainage','soil-waste',waste,port,[start,corner,port.position]);
      
     }
     const equip=newId(),fan=node(floor.id,room,'exhaust','extract',`${room.name} extract fan`,outside(-.18,datum+2.45,-.2),true,equip),terminal=node(floor.id,null,'exhaust','terminal',`${room.name} outside exhaust terminal`,outside(.38,datum+2.45,-.2));route('exhaust','extract',fan,terminal,[fan.position,terminal.position],equip);
     if(source){const power=node(floor.id,room,'electrical','equipment-power',`${room.name} fan supply`,fan.position,false,equip);connectElectrical(source,power,'equipment');}
    }else if(conditionableRoom(room)){
     const equip=newId();if(settings.cooling==='split-ac'){
      const indoor=node(floor.id,room,'cooling','ac-indoor',`${room.name} indoor AC`,outside(-.22,datum+2.45),false,equip),outdoor=node(floor.id,null,'cooling','ac-outdoor',`${room.name} outdoor AC`,outside(.4,datum+1.05),true,equip);
      route('cooling','refrigerant',outdoor,indoor,[outdoor.position,outside(.4,indoor.position.z),indoor.position],equip);
      const condensate=node(floor.id,room,'condensate','ac-indoor',`${room.name} condensate connection`,{...indoor.position,z:indoor.position.z-.12},true,equip),outlet=node(floor.id,null,'condensate','condensate-outlet',`${room.name} separate condensate discharge`,outside(.4,ground.elevation-.15,.16));
      const end=outside(.4,condensate.position.z-.02,.16);route('condensate','condensate',condensate,outlet,[condensate.position,{...end,y:condensate.position.y,z:condensate.position.z-.01},end,outlet.position],equip);
      if(source){const power=node(floor.id,room,'electrical','equipment-power',`${room.name} AC supply`,indoor.position,false,equip);connectElectrical(source,power,'equipment');const outdoorPower=node(floor.id,null,'electrical','equipment-power',`${room.name} outdoor AC interconnect`,outdoor.position,false,equip);route('electrical','equipment',power,outdoorPower,[power.position,outside(.4,power.position.z),outdoorPower.position],equip);}
     }else if(point){const fan=node(floor.id,room,'cooling','fan',`${room.name} ceiling fan`,{...point,z:height-.15},false,equip);if(source){const power=node(floor.id,room,'electrical','equipment-power',`${room.name} fan supply`,fan.position,false,equip);connectElectrical(source,power,'equipment');}}
    }
   }else if(conditionableRoom(room))issue(`${floor.name} · ${room.name}: no clear exposed location for cooling equipment; mechanical layout unresolved.`);
  }
 }
 if(boards.length===design.floors.length&&shared)for(let i=1;i<boards.length;i++)route('electrical','riser',boards[i-1],boards[i],[boards[i-1].position,boards[i].position]);
 const siteY=model.brief.depth-Math.max(.2,model.brief.front/2),waterSource=node(ground.id,null,'water','water-source','Assumed site water connection',{x:Math.max(.12,model.brief.side/2),y:siteY,z:ground.elevation-settings.undergroundDepth},true),sewer=node(ground.id,null,'drainage','sewer-outlet','Assumed site sewer outfall',{x:model.brief.width-Math.max(.12,model.brief.side/2),y:siteY,z:ground.elevation-settings.undergroundDepth-.3},true);
 const groups=new Map<string,typeof stacks>();for(const stack of stacks){const k=[stack.face.x.toFixed(5),stack.face.y.toFixed(5),stack.face.nx,stack.face.ny].join(':');groups.set(k,[...(groups.get(k)??[]),stack]);}
 for(const list of groups.values()){
  list.sort((a,b)=>a.floor-b.floor);const first=list[0],last=list.at(-1)!;const wb=node(ground.id,null,'water','stack','Water riser base',{...first.water.position,z:waterSource.position.z});
  route('water','cold-water',waterSource,wb,[waterSource.position,{...waterSource.position,x:wb.position.x},wb.position]);
  let prev=wb;for(const stack of list){route('water','riser',prev,stack.water,[prev.position,stack.water.position]);prev=stack.water;}
  const horizontal=Math.abs(first.drain.position.x-sewer.position.x)+Math.abs(first.drain.position.y-sewer.position.y),baseZ=sewer.position.z+horizontal*settings.drainSlope;
  const drainagePorts=result.nodes.filter(n=>n.system==='drainage'&&n.kind==='stack'&&near(n.position.x,first.drain.position.x)&&near(n.position.y,first.drain.position.y)).sort((a,b)=>b.position.z-a.position.z);
  if(baseZ>=Math.min(...drainagePorts.map(p=>p.position.z))-.1){issue('Assumed sewer depth cannot accommodate the selected fall; outfall/gradient decision needed.');continue;}
  const db=node(ground.id,null,'drainage','stack','Soil/waste stack base',{...first.drain.position,z:baseZ});
  for(let i=1;i<drainagePorts.length;i++)route('drainage','riser',drainagePorts[i-1],drainagePorts[i],[drainagePorts[i-1].position,drainagePorts[i].position]);
  const lowest=drainagePorts.at(-1)!;route('drainage','riser',lowest,db,[lowest.position,db.position]);
  const corner={x:db.position.x,y:sewer.position.y,z:db.position.z-Math.abs(sewer.position.y-db.position.y)*settings.drainSlope};route('drainage','soil-waste',db,sewer,[db.position,corner,sewer.position]);
  const ventBase=node(last.water.floorId,null,'vent','stack','Soil stack vent connection',{...drainagePorts[0].position},true),ventTop=node(last.water.floorId,null,'vent','terminal','Vent terminal above assumed roof',{...ventBase.position,z:design.floors.at(-1)!.elevation+3.2+.6});route('vent','vent',ventBase,ventTop,[ventBase.position,ventTop.position]);
  if(first.floor>0)issue(`${first.face.room.name}: independent external stack extends to ground; lower-floor wet zones are not aligned.`);
 }
 recordPenetrations(model,result,newId);
 return result;
}

function recordPenetrations(model:BuildingModelV2,layout:MepLayout,newId:()=>string){
 const design=model.designs.find(d=>d.id===layout.designId)!;
 for(const r of layout.routes)for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i];
  for(const floor of design.floors){const bottom=floor.elevation,top=bottom+FFL+2.7;
   if(Math.min(a.z,b.z)>top||Math.max(a.z,b.z)<bottom)continue;
   if(near(a.x,b.x)&&near(a.y,b.y)&&Math.min(a.z,b.z)<bottom-EPS&&Math.max(a.z,b.z)>bottom+EPS&&model.elements.some(e=>e.type==='room'&&e.designId===layout.designId&&e.floorId===floor.id&&inside(a,e)))layout.penetrations.push({id:newId(),routeId:r.id,floorId:floor.id,hostId:floor.id,kind:'slab',position:{x:a.x,y:a.y,z:bottom},status:'Review required'});
   for(const w of model.elements.filter(e=>e.type==='wall'&&e.designId===layout.designId&&e.floorId===floor.id)){
    if(w.type!=='wall')continue;const delta=w.vertical?b.x-a.x:b.y-a.y;if(Math.abs(delta)<EPS)continue;
    const t=((w.vertical?w.x:w.y)-(w.vertical?a.x:a.y))/delta;if(t<=EPS||t>=1-EPS)continue;
    const point={x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),z:a.z+t*(b.z-a.z)},along=w.vertical?point.y:point.x,start=w.vertical?w.y:w.x;
    if(along<start-EPS||along>start+w.length+EPS||point.z<bottom||point.z>top)continue;
    layout.penetrations.push({id:newId(),routeId:r.id,floorId:floor.id,hostId:w.id,kind:'wall',position:point,status:'Review required'});
   }
  }
 }
}

/** Closest distance between two finite 3D segments, independent of route topology. */
export function segmentDistance(p:ServicePoint,q:ServicePoint,a:ServicePoint,b:ServicePoint){
 const sub=(x:ServicePoint,y:ServicePoint)=>[x.x-y.x,x.y-y.y,x.z-y.z],dot=(x:number[],y:number[])=>x.reduce((s,v,i)=>s+v*y[i],0),u=sub(q,p),v=sub(b,a),w=sub(p,a),A=dot(u,u),B=dot(u,v),C=dot(v,v),D=dot(u,w),E=dot(v,w),den=A*C-B*B;
 let s=den>1e-12?Math.max(0,Math.min(1,(B*E-C*D)/den)):0,t=C>1e-12?(B*s+E)/C:0;
 if(t<0){t=0;s=A>1e-12?Math.max(0,Math.min(1,-D/A)):0;}else if(t>1){t=1;s=A>1e-12?Math.max(0,Math.min(1,(B-D)/A)):0;}
 return Math.hypot(...w.map((x,i)=>x+s*u[i]-t*v[i]));
}
export function mepAssessment(model:BuildingModelV2,layout:MepLayout){
 const issues=[...layout.issues],byId=new Map(layout.nodes.map(n=>[n.id,n])),adj=new Map(layout.nodes.map(n=>[n.id,new Set<string>()]));
 for(const r of layout.routes){if(adj.has(r.from)&&adj.has(r.to)){adj.get(r.from)!.add(r.to);adj.get(r.to)!.add(r.from);}}
 const connected=new Set(layout.nodes.filter(n=>n.source).map(n=>n.id)),queue=[...connected];for(let i=0;i<queue.length;i++)for(const id of adj.get(queue[i])??[])if(!connected.has(id)){connected.add(id);queue.push(id);}
 const disconnected=layout.nodes.filter(n=>!connected.has(n.id)&&n.kind!=='fan');for(const n of disconnected)issues.push(`${n.name}: no connected service source/outfall.`);
 const clashes:{a:string;b:string;distance:number}[]=[];
 for(let i=0;i<layout.routes.length;i++)for(let j=i+1;j<layout.routes.length;j++){
  const a=layout.routes[i],b=layout.routes[j];if(a.system===b.system||a.equipmentId&&a.equipmentId===b.equipmentId)continue;if([a.system,b.system].includes('vent')&&[a.system,b.system].includes('drainage')&&(()=>{const vent=a.system==='vent'?a:b,drain=a.system==='drainage'?a:b,base=vent.points[0];return [drain.points[0],drain.points.at(-1)!].some(p=>near(p.x,base.x)&&near(p.y,base.y)&&Math.abs(p.z-base.z)<.08)})())continue;
  let distance=Infinity;
  for(let x=1;x<a.points.length;x++)for(let y=1;y<b.points.length;y++)distance=Math.min(distance,segmentDistance(a.points[x-1],a.points[x],b.points[y-1],b.points[y]));
  if(distance<.08-1e-6)clashes.push({a:a.id,b:b.id,distance});
 }
 if(clashes.length)issues.push(`${clashes.length} inter-system centreline clearance conflicts below the assumed 80 mm coordination tolerance require review. Services are unsized.`);
 const stale=layout.basis!==mepBasis(model,layout.designId);
 if(stale)issues.unshift('Drawing geometry changed. Regenerate service routing before using this layout.');
 return {stale,clashes,disconnected,connected:layout.nodes.length-disconnected.length,nodeCount:layout.nodes.length,routeCount:layout.routes.length,penetrations:layout.penetrations.length,totalLength:layout.routes.reduce((s,r)=>s+routeLength(r),0),issues:[...new Set(issues)]};
}

export function validateMep(model:BuildingModelV2){
 if(!model.mepLayouts)return;
 const ids=new Set([...model.designs.map(d=>d.id),...model.designs.flatMap(d=>d.floors.map(f=>f.id)),...model.elements.map(e=>e.id)]),designs=new Set<string>();
 for(const layout of model.mepLayouts){
  const design=model.designs.find(d=>d.id===layout.designId);if(!design||designs.has(layout.designId))throw Error('MEP layout must belong to one existing design.');designs.add(layout.designId);
  const fresh=layout.basis===mepBasis(model,layout.designId);
  const nodes=new Map(layout.nodes.map(n=>[n.id,n])),routes=new Map(layout.routes.map(r=>[r.id,r]));
  for(const e of [layout,...layout.nodes,...layout.routes,...layout.penetrations]){if(ids.has(e.id))throw Error('Duplicate MEP or architectural IDs.');ids.add(e.id);}
  const sources:Record<MepSystem,string[]>={electrical:['board'],water:['water-source'],drainage:['sewer-outlet'],cooling:['ac-outdoor'],condensate:['ac-indoor'],exhaust:['extract'],vent:['stack']};
  const kinds:Record<MepSystem,string[]>={electrical:['lighting','power','equipment','feeder','riser'],water:['cold-water','riser'],drainage:['soil-waste','riser'],cooling:['refrigerant'],condensate:['condensate'],exhaust:['extract'],vent:['vent']};
  for(const node of layout.nodes){
   if(node.source&&!sources[node.system].includes(node.kind))throw Error('MEP source type is incompatible with its system.');
   if(!design.floors.some(f=>f.id===node.floorId))throw Error('MEP node belongs to another floor or design.');
   if(node.roomId){const room=model.elements.find(r=>r.id===node.roomId);if(!room||room.type!=='room'||room.designId!==design.id||room.floorId!==node.floorId)throw Error('MEP fixture room belongs to another floor or design.');if(fresh&&node.unitId!==room.unitId)throw Error('MEP fixture unit disagrees with its assigned room.');if(fresh&&!inside(node.position,room))throw Error('MEP fixture lies outside its assigned room.');if(fresh){const stair=stairFor(mepDrawing(model,design.id,node.floorId));if(stair&&inside(node.position,stair.blocked,.001))throw Error('MEP fixture occupies reserved stair flights.');}}
   if(fresh&&(node.position.x<0||node.position.y<0||node.position.x>model.brief.width||node.position.y>model.brief.depth))throw Error('MEP node lies outside the site.');
  }
  for(const route of layout.routes){
   const from=nodes.get(route.from),to=nodes.get(route.to);if(!from||!to||from.system!==route.system||to.system!==route.system)throw Error('MEP route has a missing or incompatible endpoint.');
   if(!kinds[route.system].includes(route.kind))throw Error('MEP route function is incompatible with its system.');
   if(route.floorId!==from.floorId||!same(route.points[0],from.position)||!same(route.points.at(-1)!,to.position))throw Error('MEP route endpoints disagree with its saved nodes.');
   for(const p of route.points)if(fresh&&(p.x<0||p.y<0||p.x>model.brief.width||p.y>model.brief.depth))throw Error('MEP route lies outside the site.');
   if(route.system==='drainage'||route.system==='condensate')for(let i=1;i<route.points.length;i++)if(route.points[i].z>route.points[i-1].z+EPS)throw Error('Gravity drainage cannot run uphill.');
  }
  if(fresh){
   const expected={...layout,penetrations:[] as MepLayout['penetrations']};recordPenetrations(model,expected,()=> 'review-location');
   const key=(p:MepLayout['penetrations'][number])=>[p.routeId,p.floorId,p.hostId,p.kind,p.position.x.toFixed(5),p.position.y.toFixed(5),p.position.z.toFixed(5)].join(':');
   if(JSON.stringify(expected.penetrations.map(key).sort())!==JSON.stringify(layout.penetrations.map(key).sort()))throw Error('MEP penetration records do not match the routed geometry.');
   for(const penetration of layout.penetrations.filter(p=>p.kind==='wall')){const wall=model.elements.find(w=>w.id===penetration.hostId)!;if(wall.type!=='wall')continue;const floor=design.floors.find(f=>f.id===penetration.floorId)!,along=(wall.vertical?penetration.position.y-wall.y:penetration.position.x-wall.x),height=penetration.position.z-floor.elevation-FFL;
    if(model.elements.some(o=>(o.type==='door'||o.type==='window')&&o.wallId===wall.id&&along>o.offset+EPS&&along<o.offset+o.width-EPS&&height>(o.type==='door'?0:.9)+EPS&&height<2.1-EPS))throw Error('MEP route intersects a door or window opening.');
   }
   for(const r of layout.routes){
    if(r.system==='drainage'&&r.kind==='soil-waste')for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i],horizontal=Math.abs(b.x-a.x)+Math.abs(b.y-a.y);if(horizontal>EPS&&Math.abs((a.z-b.z)/horizontal-layout.settings.drainSlope)>1e-5)throw Error('Waste branch fall disagrees with its saved routing assumption.');}
    if(r.system!=='electrical')continue;
    const floor=design.floors.find(f=>f.id===r.floorId)!,drawing=mepDrawing(model,design.id,floor.id),stair=stairFor(drawing),from=nodes.get(r.from)!,to=nodes.get(r.to)!;
    if(r.kind==='riser'){if(!r.points.every(p=>near(p.x,r.points[0].x)&&near(p.y,r.points[0].y)))throw Error('Electrical riser must align vertically.');const low=Math.min(...r.points.map(p=>p.z)),high=Math.max(...r.points.map(p=>p.z));for(const level of design.floors.filter(f=>f.elevation<high&&f.elevation+3.2>low)){const plan=mepDrawing(model,design.id,level.id),stair=stairFor(plan);if(!plan.rooms.some(room=>isCirculation(room)&&!room.unitId&&inside(r.points[0],room,.001))||stair&&inside(r.points[0],stair.blocked,.001))throw Error('Electrical riser needs a clear common circulation/shaft location.');}continue;}
    const outsideLeaf=r.kind==='equipment'&&!to.roomId;
    for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i],dx=b.x-a.x,dy=b.y-a.y;if(Math.abs(dx)>EPS&&Math.abs(dy)>EPS)throw Error('Electrical routes must use rectilinear branches.');
     const cuts=[0,1];for(const room of drawing.rooms)for(const [delta,start,edges] of [[dx,a.x,[room.x,room.x+room.w]],[dy,a.y,[room.y,room.y+room.h]]] as [number,number,number[]][]){if(Math.abs(delta)<EPS)continue;for(const edge of edges){const t=(edge-start)/delta;if(t>0&&t<1)cuts.push(t);}}
     cuts.sort((a,b)=>a-b);const samples=[...cuts,...cuts.slice(1).map((t,i)=>(t+cuts[i])/2)];
     for(const t of samples){const q={x:a.x+dx*t,y:a.y+dy*t,z:a.z+(b.z-a.z)*t};if(q.z<floor.elevation||q.z>floor.elevation+3.2)throw Error('Electrical branch leaves its assigned storey.');if(stair&&inside(q,stair.blocked,.001))throw Error('Electrical branch crosses the reserved stair flights.');
      if(!outsideLeaf&&!drawing.rooms.some(room=>inside(q,room)))throw Error('Electrical branch crosses unmodelled open space.');
      for(const room of drawing.rooms.filter(room=>inside(q,room,.001))){if(room.unitId&&room.unitId!==r.unitId)throw Error('Electrical branch crosses another private unit.');if(outsideLeaf&&room.id!==from.roomId)throw Error('Outdoor equipment feed crosses another room.');}
     }
    }
   }
  }
  for(const p of layout.penetrations){if(!routes.has(p.routeId)||!design.floors.some(f=>f.id===p.floorId))throw Error('MEP penetration references another route or floor.');const host=p.kind==='slab'?design.floors.find(f=>f.id===p.hostId):model.elements.find(e=>e.type==='wall'&&e.id===p.hostId&&e.designId===design.id&&e.floorId===p.floorId);if(!host)throw Error('MEP penetration has an invalid host.');}
 }
}
