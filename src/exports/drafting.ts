import type {Proposal} from '../model.ts';
import {stairFor} from '../stairs.ts';
import {doorConnections} from '../doorGraph.ts';
import type {ExportData} from './data.ts';
import {escapeXml,frame,planLayer} from './sheets.ts';
import {roofCells} from '../finishedGeometry.ts';

export type Sheet={title:string;svg:string;code?:string};
type Floor=ExportData['floors'][number];
const ink='#18383b',teal='#196b70',faint='#8da4a3';
export const txt=(x:number,y:number,t:string,n=3,anchor='start',color=ink,bold=false)=>
 `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${n}" fill="${color}" font-weight="${bold?'bold':'normal'}">${escapeXml(t)}</text>`;
export const line=(x:number,y:number,u:number,v:number,color=ink,weight=.2,dash='')=>
 `<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${color}" stroke-width="${weight}" ${dash?'stroke-dasharray="'+dash+'"':''}/>`;
export const box=(x:number,y:number,w:number,h:number,fill='white',stroke='none')=>
 `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width=".22"/>`;
export const bubble=(x:number,y:number,t:string,r=3.2)=>
 `<circle cx="${x}" cy="${y}" r="${r}" fill="white" stroke="${teal}" stroke-width=".3"/>`+txt(x,y+.95,t,2.65,'middle',teal,true);
const mm=(v:number)=>String(Math.round(v*1000));
const pad=(v:number)=>String(v).padStart(2,'0');

export function openingMarks(p:Proposal){
 const counters={door:0,window:0};
 const doors=doorConnections(p);
 const marks=p.openings.map(o=>{
  const wall=p.walls.find(w=>w.id===o.wallId)!;
  const x=wall.x+(wall.vertical?0:o.offset),y=wall.y+(wall.vertical?o.offset:0);
  const adjacent=doors.find(d=>d.door.id===o.id)?.adjacent??[];
  // Prefer the private room over the corridor for indicative handing.
  const side=(adjacent.find(a=>!a.room.circulation)??adjacent[0])?.side??1;
  return {o,x,y,side,vertical:wall.vertical};
 }).sort((a,b)=>a.y-b.y||a.x-b.x||Number(a.vertical)-Number(b.vertical));
 return marks.map(m=>({...m,mark:(m.o.kind==='door'?'D':'W')+pad(++counters[m.o.kind])}));
}

export function cuts(plan:Proposal,control?:{sectionX?:number|null}){
 const rooms=plan.rooms;
 const wet=rooms.find(r=>/bath|toilet|wc/i.test(r.name))??rooms.find(r=>r.kind==='wet');
 const main=rooms.find(r=>r.kind==='living')??rooms[0];

 return {x:control?.sectionX??(main?main.x+main.w/2:0),
  y:wet?wet.y+wet.h/2:main?main.y+main.h/2:0};
}

// Paper coordinates in millimetres. Keep text and line weights independent of scale.
export function dimensions(values:number[],origin:number,s:number,ordinate:number,vertical=false){
 const ticks=[...new Set(values.map(v=>Math.round(v*1000)/1000))].sort((a,b)=>a-b);
 if(ticks.length<2)return '';
 const pos=(v:number)=>(origin+s*v)*(vertical?-1:1);
 const start=pos(ticks[0]),end=pos(ticks.at(-1)!);
 let body=line(start,0,end,0,teal)+line(start,-7,end,-7,teal);
 for(const [i,t] of ticks.entries()){
  const x=pos(t),outer=!i||i===ticks.length-1;
  body+=line(x,4,x,outer?-9:-2,faint,.14)+line(x-1,1,x+1,-1,ink,.35);
  if(outer)body+=line(x-1,-6,x+1,-8,ink,.35);
  if(i){
   const delta=t-ticks[i-1],span=delta*s*(vertical?-1:1);
   if(Math.abs(span)>=5)body+=txt(x-span/2,-1.1,mm(delta),Math.min(2.65,Math.abs(span)/3),'middle');
  }
 }
 body+=txt((start+end)/2,-8.2,mm(ticks.at(-1)!-ticks[0]),2.9,'middle',ink,true);
 return `<g transform="${vertical?'matrix(0 -1 1 0 '+ordinate+' 0)':'translate(0 '+ordinate+')'}">${body}</g>`;
}

export function detailPlan(data:ExportData,f:Floor,s:number,ox:number,oy:number){
 const p=f.drawing,X=(v:number)=>ox+s*v,Y=(v:number)=>oy+s*v;
 const xs=p.rooms.flatMap(r=>[r.x,r.x+r.w]),ys=p.rooms.flatMap(r=>[r.y,r.y+r.h]);
 if(!xs.length)return txt(40,70,'No occupied rooms on this floor.');
 const l=X(Math.min(...xs)),r=X(Math.max(...xs)),t=Y(Math.min(...ys)),b=Y(Math.max(...ys));
 const cut=cuts(data.floors[0].drawing,data.model.submission?.controls.find(c=>c.designId===data.designId));
 let out=planLayer(data,f,s,ox,oy,true);
 out+=dimensions(xs,ox,s,t-7)+dimensions(ys,oy,s,l-7,true);
 const marks=openingMarks(p);
 let tags='';
 const used:{x:number;y:number}[]=[];
 const clearances:{x:number;y:number;w:number;h:number}[]=[];
 const stair=data.floors.length>1?stairFor(p):null;
 for(const {o,x,y,vertical,side,mark} of marks){
  const w=s*o.width;
  const point=(a:number,n:number)=>[X(x)+(vertical?n:a),Y(y)+(vertical?a:n)] as const;
  const seg=(a:number,n:number,c:number,d:number,color=ink,weight=.25)=>line(...point(a,n),...point(c,d),color,weight);
  out+=seg(0,0,w,0,'white',.16*s);
  if(o.kind==='window'){
   for(const k of [-.06,0,.06])out+=seg(0,k*s,w,k*s,teal,.25);
   for(const a of [0,w,w/2])out+=seg(a,-.08*s,a,.08*s,teal);
  }else{
   const leaves=o.width>1.25?2:1;
   const [cx,cy]=point(w/2,side*w/leaves/2);
   clearances.push({x:cx,y:cy,w:vertical?w/leaves:w,h:vertical?w:w/leaves});
   for(let i=0;i<leaves;i++){
    const hinge=i?w:0,radius=w/leaves;
    const [u,v]=point(hinge,side*radius),[a,c]=point(i?w-radius:radius,0);
    const sweep=(vertical?-1:1)*side*(i?-1:1)>0?1:0;
    out+=seg(hinge,0,hinge,side*radius,ink,.42);
    out+=`<path d="M${a} ${c} A${radius} ${radius} 0 0 ${sweep} ${u} ${v}" fill="none" stroke="${teal}" stroke-width=".2"/>`;
   }
  }
  const offsets=[-side*3.5,side*3.5,-side*7,side*7];
  const [u,v]=offsets.map(k=>point(w/2,k)).find(([a,b])=>!used.some(q=>Math.abs(q.x-a)<8&&Math.abs(q.y-b)<4))??point(w/2,3.5);
  used.push({x:u,y:v});
  tags+=box(u-3.7,v-1.85,7.4,3.7,'white',teal)+txt(u,v+.78,mark,2.15,'middle',teal,true);
 }
 if(X(cut.x)>=l&&X(cut.x)<=r){
  out+=line(X(cut.x),t-1,X(cut.x),b+8,teal,.18,'4 1 1 1');
  out+=bubble(X(cut.x),b+9,'A')+txt(X(cut.x),b+15,'A-301',2.4,'middle');
 }
 if(Y(cut.y)>=t&&Y(cut.y)<=b){
  out+=line(l-1,Y(cut.y),r+8,Y(cut.y),teal,.18,'4 1 1 1');
  out+=bubble(r+9,Y(cut.y),'B')+txt(r+9,Y(cut.y)+6,'A-302',2.4,'middle');
 }
 for(const room of p.rooms){
  if(room.id===stair?.roomId)continue;
  const width=room.w*s,height=room.h*s,middle=X(room.x+room.w/2);
  const desc=room.w.toFixed(2)+' × '+room.h.toFixed(2);
  const font=Math.min(2.9,(width-2)/Math.max(1,room.name.length*.59));
  const size=Math.min(2.25,(width-2)/(desc.length*.53));
  const half=Math.max(font*room.name.length*.29,size*desc.length*.25);
  const center=Y(room.y+room.h/2);
  let best=center,cost=Infinity;
  for(let dy=-(height/2-4);dy<=height/2-4;dy+=.5){
   const y=center+dy;
   const score=Math.abs(dy)+(Math.abs(y-Y(cut.y))<3.8?40:0)
    +used.filter(q=>Math.abs(q.x-middle)<half+4&&Math.abs(q.y-y)<5).length*100
    +clearances.filter(q=>Math.abs(q.x-middle)<half+q.w/2&&Math.abs(q.y-y)<3+q.h/2).length*60;
   if(score<cost){cost=score;best=y;}
  }
  tags+=box(middle-half-.3,best-3.2,2*half+.6,6.5,'#fbfcfa')+
   txt(middle,best-.4,room.name,font,'middle',ink,true)+txt(middle,best+2.5,desc,size,'middle');
 }
 return out+tags;
}

export function openingSheets(data:ExportData,f:Floor):Sheet[]{
 const marks=openingMarks(f.drawing),sheets:Sheet[]=[];
 for(let start=0;start<marks.length;start+=22){
  const title='Opening schedule - '+f.name;
  let body=box(18,44,382,10,ink);
  const stops=[22,61,112,172,235,294,351];
  ['MARK','TYPE','WIDTH (mm)','WALL AXIS','X START (m)','Y START (m)','PLAN'].forEach((v,i)=>body+=txt(stops[i],50.5,v,3,'start','white',true));
  marks.slice(start,start+22).forEach(({mark,o,vertical,x,y},i)=>{
   const y0=54+i*8.7;
   if(i%2===0)body+=box(18,y0,382,8.7,'#edf3f1');
   [mark,o.kind,mm(o.width),vertical?'Y':'X',x.toFixed(3),y.toFixed(3),'A-1'+pad(f.index+1)].forEach((v,j)=>body+=txt(stops[j],y0+5.8,v,3.3,'start',ink,!j));
  });
  body+=txt(18,256,'Opening starts are measured from the top-left plot corner. Confirm heights, sill levels, frame types and door handing on site.');
  sheets.push({title,code:'A-4'+pad(f.index+1)+(marks.length>22?'-'+(1+start/22):''),svg:frame(data,title,1,1,body)});
 }
 return sheets;
}

export function roofSheet(data:ExportData):Sheet{
 const {width,depth}=data.model.brief;
 const scale=[50,75,100,125,150,200,250,300,500].find(n=>width*1000/n<=255&&depth*1000/n<=195)??500;
 const s=1000/scale,x=151-s*width/2,y=149-s*depth/2;
 const title='Roof and terrace outlines';
 let body=box(x,y,width*s,depth*s,'white',faint)+txt(293,53,'ROOF LEVELS',4.2,'start',ink,true);
 for(const f of data.floors){
  const cells=roofCells(f.drawing.rooms,data.floors[f.index+1]?.drawing.rooms??[],(f.index+1)*3.2);
  const fill=['#dce8e3','#a5c8c2','#649d99'][f.index];
  for(const c of cells)body+=box(x+c.x*s,y+c.y*s,c.w*s,c.h*s,fill,fill);
  const area=cells.reduce((a,c)=>a+c.w*c.h,0);
  body+=box(293,62+f.index*12,6,6,fill)+txt(303,66+f.index*12,`+${((f.index+1)*3.2).toFixed(2)} m    /    ${area.toFixed(2)} m² exposed`);
 }
 body+=txt(293,111,'Scale 1:'+scale+' at A3')+txt(293,123,'Levels relative to ground floor.')+
 txt(293,143,'DRAINAGE PENDING',3.5,'start',ink,true)+txt(293,153,'Confirm roof build-up, falls, outlets,')+txt(293,160,'rainwater pipes and discharge point.');
 return {title,code:'A-150',svg:frame(data,title,1,1,body)};
}

export function furnitureSymbol(item:{x:number;y:number;w:number;h:number;kind:string}){
 const {x,y,w,h,kind}=item;
 const base=box(0,0,w,h,'#f2f4f3',ink);
 let symbol='';
 if(kind==='bed'){
  symbol=box(.08,.08,w/2-.12,h*.17,'white',ink)+box(w/2+.04,.08,w/2-.12,h*.17,'white',ink)+line(0,h*.32,w,h*.32);
 }else if(kind==='wc'||kind==='basin'){
  symbol=box(.02,.02,w-.04,h*.18,'white',ink)+`<ellipse cx="${w/2}" cy="${h*.58}" rx="${w*.37}" ry="${h*.31}" stroke="${ink}" stroke-width=".15" fill="white"/>`;
 }else if(kind==='sofa'||kind==='chair'){
  symbol=box(w*.1,h*.2,w*.8,h*.75,'white',ink)+line(w*.5,h*.2,w*.5,h*.95);
 }else if(kind==='wardrobe'||kind==='counter'){
  symbol=line(0,0,w,h)+line(w,0,0,h);
 }
 return `<g transform="translate(${x} ${y})">${(base+symbol).replaceAll('stroke-width=".22"','stroke-width=".025"').replaceAll('stroke-width=".2"','stroke-width=".02"').replaceAll('stroke-width=".15"','stroke-width=".015"')}</g>`;
}

export function siteDiagram(p:Proposal,b:ExportData['model']['brief'],control?:{northDegrees:number;ward:string}){
 const {width,depth}=b;
 const scale=[50,75,100,125,150,200,250,300,500].find(n=>width*1000/n<=232&&depth*1000/n<=176)??500;
 const s=1000/scale,x=150-s*width/2,y=149-s*depth/2;
 const {rooms}=p;
 const xmin=Math.min(...rooms.map(r=>r.x)),xmax=Math.max(...rooms.map(r=>r.x+r.w));
 const ymin=Math.min(...rooms.map(r=>r.y)),ymax=Math.max(...rooms.map(r=>r.y+r.h));
 const area=roofCells(rooms,[],0).reduce((a,c)=>a+c.w*c.h,0);
 let body=box(x,y,width*s,depth*s,'#f4f7f3',ink);
 for(const r of rooms)body+=box(x+s*r.x,y+s*r.y,r.w*s,r.h*s,'#d4e4e2','#647d7b');
 if(rooms.length){
  body+=dimensions([0,xmin,xmax,width],x,s,y-6)+dimensions([0,ymin,ymax,depth],y,s,x-6,true);
  const setbacks=[xmin,width-xmax,ymin,depth-ymax].map(v=>v.toFixed(2));
  body+=txt(291,140,'MODEL CLEARANCES',3.8,'start',ink,true)+
   txt(291,151,'Left / right     '+setbacks.slice(0,2).join(' / ')+' m')+
   txt(291,160,'Rear / front   '+setbacks.slice(2).join(' / ')+' m');
 }
 body+=box(x,y+s*depth+1,width*s,9,'#e6e9e8')+txt(150,y+s*depth+7,'ASSUMED FRONTAGE',2.7,'middle');
 body+=txt(291,55,'PARCEL DATA',4,'start',ink,true);
 const notes=['Scale 1:'+scale+' at A3    /    chains in mm','Plot '+width+' × '+depth+' m    /    '+(width*depth).toFixed(2)+' m²',
  'Ground footprint '+area.toFixed(2)+' m²','Model coverage '+(100*area/(width*depth)).toFixed(1)+'%',
  'Road width input '+b.roadWidth+' m',control?'Ward '+control.ward.slice(0,32):'Ward not supplied',
  control?'North '+control.northDegrees+'°':'North not supplied'];
 notes.forEach((v,i)=>body+=txt(291,68+i*9,v,3.3));
 if(control)body+=`<g transform="translate(374 150) rotate(${control.northDegrees})"><path d="M0 -12 L4 6 L0 3 L-4 6Z" fill="${ink}"/>${txt(0,-15,'N',4,'middle')}</g>`;
 return body+txt(291,187,'SURVEY REVIEW',3.8,'start',ink,true)+txt(291,198,'Verify parcel, orientation, levels,')+
  txt(291,206,'road frontage and service connections.')+txt(291,218,'Room outlines exclude wall thickness.');
}
