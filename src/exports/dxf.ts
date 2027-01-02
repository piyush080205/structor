import {openingMarks,cuts} from './drafting.ts';
import {mepPrimitives,mepLayers} from './mep.ts';
import { conceptNote, exportData, type ExportInput } from './data.ts';
import { planGeometry, type Layer } from './geometry.ts';
const layers:Record<Layer,number>={SITE:8,ROOMS:8,WALLS:7,DOORS:30,WINDOWS:4,STAIRS:2,DIMENSIONS:3,ANNOTATIONS:7,ACCESS:1,MEP_ELECTRICAL:30,MEP_WATER:5,MEP_DRAINAGE:32,MEP_COOLING:6,MEP_CONDENSATE:4,MEP_EXHAUST:3,MEP_VENT:8};
const cadText=(s:string)=>s.replace(/[\r\n\x00-\x1f]/g,' ').replace(/[^\x20-\x7e]/g,c=>'\\U+'+c.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0'));
export function drawingDxf(input:ExportInput){
 const data=exportData(input),out:(number|string)[]=[],put=(...values:(number|string)[])=>out.push(...values);
 put(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,9,'$MEASUREMENT',70,1,9,'$DWGCODEPAGE',3,'ANSI_1252',0,'ENDSEC');
 put(0,'SECTION',2,'TABLES',0,'TABLE',2,'LAYER',70,Object.keys(layers).length);
 for(const [name,color] of Object.entries(layers))put(0,'LAYER',2,name,70,0,62,color,6,'CONTINUOUS');
 put(0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'ENTITIES');
 for(const f of data.floors){const offset=f.index*(data.model.brief.width+8),x=(v:number)=>(offset+v)*1000,y=(v:number)=>-v*1000;
  const line=(a:number,b:number,c:number,d:number,layer:Layer)=>put(0,'LINE',8,layer,10,x(a),20,y(b),30,0,11,x(c),21,y(d),31,0);
  const text=(a:number,b:number,s:string,h=.25,layer:Layer='ANNOTATIONS')=>put(0,'TEXT',8,layer,10,x(a),20,y(b),30,0,40,h*1000,1,cadText(s),72,1,11,x(a),21,y(b),31,0);
  text(data.model.brief.width/2,-3,`${data.model.brief.name} | ${data.design.title} | ${f.name}`,.35);text(data.model.brief.width/2,-2.4,`${conceptNote} Revision ${data.revisionId}`,.20);
  const marks=openingMarks(f.drawing);
  for(const {x:a,y:b,vertical,side,o,mark} of marks){
   const w=o.width;
   text(a+(vertical?-.34*side:w/2),b+(vertical?w/2:-.34*side),mark,.18);
   if(o.kind==='window'){
    for(const k of [-.06,.06]){
     const u=a+(vertical?k:0),v=b+(vertical?0:k);
     line(u,v,u+(vertical?0:w),v+(vertical?w:0),'WINDOWS');
    }
   }else{
    const leaves=w>1.25?2:1,r=w/leaves;
    for(let j=0;j<leaves;j++){
     const hx=a+(vertical?0:j*w),hy=b+(vertical?j*w:0);
     line(hx,hy,hx+(vertical?side*r:0),hy+(vertical?0:side*r),'DOORS');
     const closed=vertical?(j?90:270):(j?180:0),opened=vertical?(side===1?0:180):(side===1?270:90);
     const start=(opened-closed+360)%360===90?closed:opened;
     put(0,'ARC',8,'DOORS',10,x(hx),20,y(hy),30,0,40,r*1000,50,start,51,(start+90)%360);
    }
   }
  }
  const controls=input.model.submission?.controls.find(c=>c.designId===input.designId);
  const cut=cuts(data.floors[0].drawing,controls),half=(controls?.wallThickness??.15)/2;
  text(cut.x,data.model.brief.depth+.6,'A / A-301');
  text(data.model.brief.width+1.3,cut.y,'B / A-302');
  for(const vertical of [false,true]){
   const coords=[...new Set(f.drawing.rooms.flatMap(r=>vertical?[r.y,r.y+r.h]:[r.x,r.x+r.w]))].sort((a,b)=>a-b);
   for(let i=1;i<coords.length;i++){
    const a=coords[i-1],b=coords[i],mid=(a+b)/2;
    if(b-a<.01)continue;
    const chain=(t:number,n:number)=>vertical?[n,t] as const:[t,n] as const;
    line(...chain(a,-.35),...chain(b,-.35),'DIMENSIONS');
    for(const t of [a,b])line(...chain(t-.05,-.4),...chain(t+.05,-.3),'DIMENSIONS');
    text(...chain(mid,vertical?-.35:-.48),String(Math.round((b-a)*1000)),.125,'DIMENSIONS');
   }
  }
  for(const p of [...planGeometry(f.drawing,data.model.brief,f.index,new Set(data.access.floors[f.index].disconnected.map(r=>r.id))),...(data.mep?mepPrimitives(data.mep,f.id,f.elevation,data.sizing):[])]){
   if(p.kind==='line'){
    if(p.layer==='WALLS'){
     const dx=p.x===p.x2?half:0,dy=p.y===p.y2?half:0;
     for(const sign of [-1,1])line(p.x+sign*dx,p.y+sign*dy,p.x2+sign*dx,p.y2+sign*dy,p.layer);
    }else line(p.x,p.y,p.x2,p.y2,p.layer);
   }
   else if(p.kind==='text')text(p.x,p.y,p.text,p.height,p.layer);
   else{line(p.x,p.y,p.x+p.w,p.y,p.layer);line(p.x+p.w,p.y,p.x+p.w,p.y+p.h,p.layer);line(p.x+p.w,p.y+p.h,p.x,p.y+p.h,p.layer);line(p.x,p.y+p.h,p.x,p.y,p.layer);}
  }
 }
 put(0,'ENDSEC',0,'EOF');return out.join('\r\n')+'\r\n';
}
