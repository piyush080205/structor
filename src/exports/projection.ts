import {roofCells} from '../finishedGeometry.ts';
import type {Proposal} from '../model.ts';
import {stairFor} from '../stairs.ts';

type Side='front'|'rear'|'left'|'right';
type Span={start:number;end:number};
const eps=1e-6;

// Between successive room endpoints the nearest visible face is constant.
export function visibleFaces(plan:Proposal,side:Side){
 const vertical=side==='left'||side==='right';
 const positive=side==='front'||side==='right';
 const faces=plan.rooms.map(r=>({
  start:vertical?r.y:r.x,end:vertical?r.y+r.h:r.x+r.w,
  depth:vertical?(positive?r.x+r.w:r.x):(positive?r.y+r.h:r.y)
 }));
 const cuts=[...new Set(faces.flatMap(f=>[f.start,f.end]))].sort((a,b)=>a-b);
 const spans:typeof faces=[];
 for(let i=1;i<cuts.length;i++){
  const start=cuts[i-1],end=cuts[i];
  if(end-start<=eps)continue;
  const candidates=faces.filter(f=>f.start<end&&f.end>start);
  if(!candidates.length)continue;
  const depth=(positive?Math.max:Math.min)(...candidates.map(f=>f.depth));
  const last=spans.at(-1);
  if(last&&Math.abs(last.depth-depth)<eps&&Math.abs(start-last.end)<eps)last.end=end;
  else spans.push({start,end,depth});
 }
 const walls=new Map(plan.walls.map(w=>[w.id,w]));
 return spans.map(face=>{
  const openings=plan.openings.flatMap(o=>{
   const wall=walls.get(o.wallId);
   if(!wall||wall.vertical!==vertical||Math.abs((vertical?wall.x:wall.y)-face.depth)>eps)return [];
   const a=(vertical?wall.y:wall.x)+o.offset;
   const start=Math.max(face.start,a),end=Math.min(face.end,a+o.width);
   return end-start>eps?[{start,end,kind:o.kind}]:[];
  });
  return {...face,openings};
 });
}

function fit(left:number,right:number,levels:number){
 // Drawing space is 350 x 190 mm above the notes, separated from the title.
 const scale=Math.min(350/Math.max(right-left,1),190/(levels*3.2+.12));
 return {scale,x:210-scale*(left+right)/2};
}

export function elevation(plans:Proposal[],side:Side){
 const levels=plans.map(plan=>visibleFaces(plan,side));
 const all=levels.flat();
 if(!all.length)return '';
 const positive=side==='front'||side==='right';
 const front=(positive?Math.max:Math.min)(...all.map(f=>f.depth));
 const {scale,x}=fit(Math.min(...all.map(f=>f.start)),Math.max(...all.map(f=>f.end)),plans.length);
 const direction=side==='rear'||side==='right'?-1:1;
 const body:string[]=[];
 for(const [i,faces] of levels.entries())for(const face of faces){
  const fill=Math.abs(face.depth-front)<eps?'#f0ede4':'#d3dbd1';
  body.push(`<rect x="${face.start}" y="${-(i+1)*3.2}" width="${face.end-face.start}" height="3.2" fill="${fill}" stroke="#4c6350" stroke-width=".025"/>`);
  body.push(`<rect x="${face.start}" y="${-(i+1)*3.2-.12}" width="${face.end-face.start}" height=".12" fill="#364b50"/>`);
  for(const o of face.openings){
   const window=o.kind==='window',low=i*3.2+.12+(window?.9:0),height=window?1.2:2.1;
   body.push(`<rect x="${o.start}" y="${-low-height}" width="${o.end-o.start}" height="${height}" fill="${window?'#d0e0e1':'#c4ac8c'}" stroke="#46616c" stroke-width=".025"/>`);
   const mid=(o.start+o.end)/2;
   const detail=window?`M${mid} ${-low-height}v${height} M${o.start} ${-low-.85}h${o.end-o.start}`:
    `M${o.start} ${-low} L${o.end} ${-low-height/2} L${o.start} ${-low-height}`;
   body.push(`<path d="${detail}" fill="none" stroke="#506b71" stroke-width=".02"/>`);
  }
 }
 const datums=Array.from({length:plans.length+1},(_,i)=>{
  const y=236-i*3.2*scale;
  return `<path d="M14 ${y}H406" stroke="#567578" stroke-width=".2" stroke-dasharray="4 1 1 1"/><text x="12" y="${y-1.4}" font-size="3">+${(i*3.2).toFixed(2)} m</text>`;
 }).join('');
 return `<g transform="translate(${direction===1?x:420-x} 236) scale(${direction*scale} ${scale})">${body.join('')}</g>${datums}`;
}

export function sectionAt(plans:Proposal[],cut:number,crosswise=false,wallThickness=.15){
 const body:string[]=[];
 let left=Infinity,right=-Infinity;
 function draw(span:Span,y:number,h:number,fill:string){
  if(span.end-span.start<=eps)return;
  left=Math.min(left,span.start);
  right=Math.max(right,span.end);
  body.push(`<rect x="${span.start}" y="${y}" width="${span.end-span.start}" height="${h}" fill="${fill}"/>`);
 }
 for(const [i,p] of plans.entries()){
  const swap=(r:{x:number;y:number;w:number;h:number})=>crosswise?{x:r.y,y:r.x,w:r.h,h:r.w}:r;
  const stair=i>0?stairFor(p)?.blocked:null;
  const hole=stair?swap(stair):null;
  for(const r of p.rooms.map(swap)){
   if(cut<r.x||cut>r.x+r.w)continue;
   const start=r.y,end=r.y+r.h;
   const slab=(a:number,b:number)=>draw({start:a,end:b},-i*3.2-.12,.12,'#687b66');
   if(hole&&cut>hole.x&&cut<hole.x+hole.w){
    slab(start,Math.min(end,hole.y));
    slab(Math.max(start,hole.y+hole.h),end);
   }else slab(start,end);
  }
  for(const w of p.walls){
   const start=crosswise?w.y:w.x,axis=crosswise?w.x:w.y;
   if(w.vertical!==crosswise||cut<start||cut>start+w.length)continue;
   const opening=p.openings.find(o=>o.wallId===w.id&&cut>start+o.offset&&cut<start+o.offset+o.width);
   const jamb={start:axis-wallThickness/2,end:axis+wallThickness/2};
   const bottom=-i*3.2-.12,top=-(i+1)*3.2;
   if(opening?.kind==='window')draw(jamb,bottom-.9,.9,'#354d50');
   draw(jamb,top,opening?bottom-top-2.1:3.08,'#354d50');
  }
  // Roof over the exposed portion only. Upper floors carry their own slabs.
  const above=plans[i+1]?.rooms??[];
  for(const c of roofCells(p.rooms,above,i).map(swap)){
   if(cut>=c.x&&cut<=c.x+c.w)draw({start:c.y,end:c.y+c.h},-(i+1)*3.2-.12,.12,'#687b66');
  }
 }
 if(!body.length)return null;
 const {scale,x}=fit(left,right,plans.length);
 const levels=Array.from({length:plans.length+1},(_,i)=>{
  const y=236-i*3.2*scale;
  return `<path d="M14 ${y} H405" fill="none" stroke="#668583" stroke-width=".15" stroke-dasharray="4 1 1 1"/><text x="12" y="${y-1}" font-size="3">+${(i*3.2).toFixed(2)} m</text>`;
 }).join('');
 return {left,right,scale,x,svg:`<g transform="translate(${x} 236) scale(${scale})">${body.join('')}</g>${levels}`};
}
