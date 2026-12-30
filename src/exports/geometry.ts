import { colors, type Brief, type Proposal } from '../model.ts';
import { stairFor, stairSymbol } from '../stairs.ts';
export type Layer='SITE'|'ROOMS'|'WALLS'|'DOORS'|'WINDOWS'|'STAIRS'|'DIMENSIONS'|'ANNOTATIONS'|'ACCESS'|'MEP_ELECTRICAL'|'MEP_WATER'|'MEP_DRAINAGE'|'MEP_COOLING'|'MEP_CONDENSATE'|'MEP_EXHAUST'|'MEP_VENT';
export type Primitive={kind:'line';x:number;y:number;x2:number;y2:number;layer:Layer}|{kind:'rect';x:number;y:number;w:number;h:number;fill?:string;layer:Layer}|{kind:'text';x:number;y:number;text:string;height:number;layer:Layer};
export function planGeometry(p:Proposal,b:Brief,index:number,disconnected=new Set<string>()):Primitive[]{
 const result:Primitive[]=[],line=(x:number,y:number,x2:number,y2:number,layer:Layer)=>result.push({kind:'line',x,y,x2,y2,layer}),text=(x:number,y:number,value:string,height=.22,layer:Layer='ANNOTATIONS')=>result.push({kind:'text',x,y,text:value,height,layer});
 const stair=b.floors>1?stairFor(p):null;
 result.push({kind:'rect',x:0,y:0,w:b.width,h:b.depth,layer:'SITE'});
 result.push({kind:'rect',x:b.side,y:b.rear,w:b.width-2*b.side,h:b.depth-b.front-b.rear,layer:'SITE'});
 for(const r of p.rooms){result.push({kind:'rect',x:r.x,y:r.y,w:r.w,h:r.h,fill:colors[r.kind],layer:'ROOMS'});
  if(r.id!==stair?.roomId){const h=Math.min(.25,r.w/Math.max(r.name.length,1)*1.5);text(r.x+r.w/2,r.y+r.h/2-.12,r.name,Math.max(.10,h));text(r.x+r.w/2,r.y+r.h/2+.24,`${r.w.toFixed(2)} x ${r.h.toFixed(2)} m`,.18);}
 }
 for(const room of p.rooms)if(disconnected.has(room.id))result.push({kind:'rect',x:room.x+.08,y:room.y+.08,w:room.w-.16,h:room.h-.16,layer:'ACCESS'});
 for(const w of p.walls){let cursor=0;const segment=(a:number,z:number)=>{if(z>a)line(w.x+(w.vertical?0:a),w.y+(w.vertical?a:0),w.x+(w.vertical?0:z),w.y+(w.vertical?z:0),'WALLS');};
  for(const o of p.openings.filter(o=>o.wallId===w.id).sort((a,b)=>a.offset-b.offset)){segment(cursor,o.offset);line(w.x+(w.vertical?0:o.offset),w.y+(w.vertical?o.offset:0),w.x+(w.vertical?0:o.offset+o.width),w.y+(w.vertical?o.offset+o.width:0),o.kind==='door'?'DOORS':'WINDOWS');cursor=o.offset+o.width;}segment(cursor,w.length);
 }
 if(stair){for(const r of [stair,stair.landing,...stair.steps])result.push({kind:'rect',x:r.x,y:r.y,w:r.w,h:r.h,layer:'STAIRS'});
  const symbol=stairSymbol(stair,index,b.floors);
  for(const pts of [symbol.points,symbol.arrow])for(let i=1;i<pts.length;i++)line(pts[i-1].x,pts[i-1].y,pts[i].x,pts[i].y,'STAIRS');
  const label=stair.point(1.1,.3);text(label.x,label.y,index===b.floors-1?'DN':index===0?'UP':'UP / DN',.20,'STAIRS');
 }
 line(0,-.8,b.width,-.8,'DIMENSIONS');line(-.8,0,-.8,b.depth,'DIMENSIONS');
 for(const x of [0,b.width])line(x,-1.05,x,-.2,'DIMENSIONS');for(const y of [0,b.depth])line(-1.05,y,-.2,y,'DIMENSIONS');
 text(b.width/2,-1.15,`${b.width.toFixed(2)} m`,.25,'DIMENSIONS');text(-.8,b.depth/2,`${b.depth.toFixed(2)} m`,.25,'DIMENSIONS');
 return result;
}
