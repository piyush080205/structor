import {floorDrawing,type BuildingModelV2} from '../buildingModel.ts';
import {stairFor} from '../stairs.ts';

type Plan=ReturnType<typeof floorDrawing>;
export type Grid={gridX:number[];gridY:number[]};
const eps=1e-6;
const round=(v:number)=>Math.round(v*1e6)/1e6;

export function placementFloor(plan:Plan){
 const stair=stairFor(plan)?.blocked;
 const openings=plan.openings.map(o=>{
  const wall=plan.walls.find(w=>w.id===o.wallId)!;
  return wall.vertical
   ? {x:wall.x,y:wall.y+o.offset,w:0,h:o.width,kind:o.kind}
   : {x:wall.x+o.offset,y:wall.y,w:o.width,h:0,kind:o.kind};
 });
 return {plan,stair,openings};
}
type Floor=ReturnType<typeof placementFloor>;

export function columnConflicts({plan,stair,openings}:Floor,x:number,y:number,depth:number,width:number){
 const hits=(r:{x:number;y:number;w:number;h:number})=>
  x+depth/2>=r.x-eps&&x-depth/2<=r.x+r.w+eps&&y+width/2>=r.y-eps&&y-width/2<=r.y+r.h+eps;
 const issues:string[]=[];
 if(!plan.rooms.some(r=>x>=r.x-eps&&x<=r.x+r.w+eps&&y>=r.y-eps&&y<=r.y+r.h+eps))
  issues.push('lies outside the room footprint; a supporting frame/overhang decision is required.');
 if(stair&&hits(stair))issues.push('intersects the stair opening.');
 for(const o of openings)if(hits(o))issues.push(`overlaps a ${o.kind}; revise the structural grid or opening.`);
 return issues;
}

// Geometric preferences only. Keep balanced alternatives even where no wall is nearby.
function axes(lo:number,hi:number,walls:number[]){
 const span=hi-lo,choices:number[][]=[];
 for(let bays=1;bays<=6&&bays<=span+eps;bays++){
  const pitch=span/bays;
  let paths=[{lines:[lo],cost:0}];
  for(let i=1;i<bays;i++){
   const target=lo+i*pitch;
   const nearby=walls.filter(v=>Math.abs(v-target)<=pitch*.45)
    .sort((a,b)=>Math.abs(a-target)-Math.abs(b-target)).slice(0,4);
   const options=new Set([...nearby,round(target),round(target-.35),round(target+.35)]);
   paths=paths.flatMap(({lines,cost})=>Array.from(options)
    .filter(v=>v-lines.at(-1)!>=1&&hi-v>=bays-i)
    .map(v=>({lines:[...lines,v],cost:cost+(v-target)**2+(nearby.includes(v)?0:.5)})))
    .sort((a,b)=>a.cost-b.cost).slice(0,10);
  }
  for(const p of paths)choices.push([...p.lines,hi]);
  // Try snapping each equal division independently, including re-entrant corners.
  for(const offset of [0,-.65,.65]){
   const line=[lo];
   for(let i=1;i<bays;i++){
    const t=lo+i*pitch;
    const nearest=walls.filter(v=>v>lo&&v<hi).sort((a,b)=>Math.abs(a-t)-Math.abs(b-t))[0];
    line.push(Math.abs(nearest-t)<=pitch*.4?nearest:round(t+offset));
   }
   line.push(hi);
   if(line.every((v,i)=>!i||v-line[i-1]>=1)&&!choices.some(a=>String(a)===String(line)))choices.push(line);
  }
 }
 return choices;
}

export function proposeColumns(model:BuildingModelV2,id:string,depth=.3,width=.3){
 const design=model.designs.find(d=>d.id===id)!;
 const floors=design.floors.map(f=>placementFloor(floorDrawing(model,id,f.id)));
 const rooms=floors.flatMap(f=>f.plan.rooms);
 const walls=floors.flatMap(f=>f.plan.walls);
 const lines=(vertical:boolean)=>Array.from(new Set(walls.filter(w=>w.vertical===vertical).map(w=>round(vertical?w.x:w.y))));
 const xs=axes(Math.max(0,round(Math.min(...rooms.map(r=>r.x)))),Math.min(100,model.brief.width,round(Math.max(...rooms.map(r=>r.x+r.w)))),lines(true));
 const ys=axes(Math.max(0,round(Math.min(...rooms.map(r=>r.y)))),Math.min(100,model.brief.depth,round(Math.max(...rooms.map(r=>r.y+r.h)))),lines(false));
 const costs=new Map<string,{clashes:number;penalty:number}>();
 function point(x:number,y:number){
  const key=x+','+y;
  const cached=costs.get(key);
  if(cached)return cached;
  let clashes=0,penalty=0;
  for(const floor of floors){
   clashes+=columnConflicts(floor,x,y,depth,width).length;
   const aligned=(vertical:boolean)=>floor.plan.walls.some(w=>{
    const along=vertical?y-w.y:x-w.x;
    return w.vertical===vertical&&Math.abs(vertical?x-w.x:y-w.y)<eps&&along>=-eps&&along<=w.length+eps;
   });
   const count=Number(aligned(true))+Number(aligned(false));
   penalty+=[6,1,0][count];
  }
  const result={clashes,penalty};
  costs.set(key,result);
  return result;
 }
 const plans=floors.map(f=>f.plan);
 const options:(Grid & {clashes:number;score:number;longest:number;count:number;partial:number})[]=[];
 const seen=new Set<string>();
 function evaluate(gridX:number[],gridY:number[]){
  const key=gridX+'|'+gridY;
  if(seen.has(key))return;
  seen.add(key);
  const mesh=frameGrid(gridX,gridY,plans),n=mesh.count;
  if(!n||n*floors.length>60)return;
  const spans=[gridX,gridY].flatMap(a=>a.slice(1).map((v,i)=>v-a[i]));
  const longest=Math.max(...spans);
  let clashes=0,score=mesh.partial*100+n*.6+spans.reduce((s,v)=>s+(v-4)**2+20*Math.max(0,v-5)**2,0);
  for(let i=0;i<gridX.length;i++)for(let j=0;j<gridY.length;j++){
   if(!mesh.column(i,j))continue;
   const p=point(gridX[i],gridY[j]);
   clashes+=p.clashes;
   score+=p.penalty/floors.length;
  }
  options.push({gridX,gridY,clashes,score,longest,count:n,partial:mesh.partial});
 }
 if(floors.length&&floors.every(f=>f.plan.rooms.length))for(const x of xs)for(const y of ys)evaluate(x,y);
 const rank=(a:typeof options[number],b:typeof options[number])=>
  (a.score+80*a.clashes)-(b.score+80*b.clashes);
 // Refine promising layouts at the boundaries of forbidden centre intervals.
 // Allow 50 mm extra geometric clearance, without moving the outer envelope.
 const obstacles=floors.flatMap(f=>[...f.openings,...(f.stair?[f.stair]:[])]);
 for(let pass=0;pass<2;pass++){
  const best=options.sort(rank).slice(0,8);
  if(best.every(g=>!g.clashes))break;
  for(const g of best)for(const axis of ['gridX','gridY'] as const){
   const lines=g[axis],horizontal=axis==='gridX';
   const margin=(horizontal?depth:width)/2+.05;
   for(let i=1;i<lines.length-1;i++)for(const r of obstacles){
    const start=horizontal?r.x:r.y,end=start+(horizontal?r.w:r.h);
    if(lines[i]<start-margin||lines[i]>end+margin)continue;
    for(const v of [round(start-margin),round(end+margin)]){
     if(v-lines[i-1]<1||lines[i+1]-v<1)continue;
     const next=lines.slice();
     next[i]=v;
     if(horizontal)evaluate(next,g.gridY);
     else evaluate(g.gridX,next);
    }
   }
  }
 }
 options.sort(rank);
 return {floors,options:options.slice(0,3)};
}

// A bay contributes its four corners and edges once, even when shared.
// Stack the union through the height so an upper storey never loses support.
export function frameGrid(gridX:number[],gridY:number[],plans:Plan[]){
 const cells:boolean[][]=[];
 let partial=0;
 for(let i=0;i<gridX.length-1;i++){
  cells[i]=[];
  for(let j=0;j<gridY.length-1;j++){
   const x=gridX[i],y=gridY[j],right=gridX[i+1],bottom=gridY[j+1];
   let used=false;
   for(const plan of plans){
    let area=0;
    for(const r of plan.rooms){
     const w=Math.min(right,r.x+r.w)-Math.max(x,r.x);
     const h=Math.min(bottom,r.y+r.h)-Math.max(y,r.y);
     if(w>eps&&h>eps)area+=w*h;
    }
    if(area>eps){
     used=true;
     if(Math.abs(area-(right-x)*(bottom-y))>.001)partial++;
    }
   }
   cells[i][j]=used;
  }
 }
 const cell=(i:number,j:number)=>!!cells[i]?.[j];
 const beamX=(i:number,j:number)=>cell(i,j)||cell(i,j-1);
 const beamY=(i:number,j:number)=>cell(i,j)||cell(i-1,j);
 const column=(i:number,j:number)=>beamX(i,j)||beamX(i-1,j);
 let count=0;
 for(let i=0;i<gridX.length;i++)for(let j=0;j<gridY.length;j++)if(column(i,j))count++;
 return {column,beamX,beamY,count,partial};
}
