import type {Brief,Proposal,Room} from './model.ts';
import {exposedWallSpans,windowConnections} from './windows.ts';
import {doorConnections} from './doorGraph.ts';
import {stairFor} from './stairs.ts';
import {defaultAppearance,finishPalettes,type AppearanceSettings} from './appearanceSchema.ts';
export type FinishBox={x:number;y:number;z:number;w:number;h:number;d:number;color:string;material:number;role:string;sourceId?:string};
export type RoofCell={x:number;y:number;w:number;h:number;level:number};
export type Tree={x:number;y:number;radius:number};
const EPS=1e-6;
const near=(a:number,b:number)=>Math.abs(a-b)<EPS;
const contains=(p:{x:number;y:number},r:{x:number;y:number;w:number;h:number})=>p.x>r.x-EPS&&p.x<r.x+r.w+EPS&&p.y>r.y-EPS&&p.y<r.y+r.h+EPS;
/** Exact rectangular union/difference: internal room edges do not create roof seams or fill courts. */
export function roofCells(rooms:Room[],above:Room[],level:number):RoofCell[]{
 if(!rooms.length)return [];
 const xs=[...new Set([...rooms,...above].flatMap(r=>[r.x,r.x+r.w]))].sort((a,b)=>a-b),ys=[...new Set([...rooms,...above].flatMap(r=>[r.y,r.y+r.h]))].sort((a,b)=>a-b),result:RoofCell[]=[];
 for(let x=1;x<xs.length;x++)for(let y=1;y<ys.length;y++){const w=xs[x]-xs[x-1],h=ys[y]-ys[y-1],point={x:(xs[x]+xs[x-1])/2,y:(ys[y]+ys[y-1])/2};if(w>EPS&&h>EPS&&rooms.some(r=>contains(point,r))&&!above.some(r=>contains(point,r)))result.push({x:xs[x-1],y:ys[y-1],w,h,level});}
 return result;
}
export function finishedGeometry(drawings:Proposal[],brief:Brief,settings:AppearanceSettings=defaultAppearance){
 const palette=finishPalettes[settings.palette],boxes:FinishBox[]=[],roofs:RoofCell[]=[],trees:Tree[]=[],issues:string[]=[],openings:{id:string;floor:number;kind:string}[]=[];
 const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:string,material:number,role:string,sourceId?:string)=>{if(w>EPS&&h>EPS&&d>EPS)boxes.push({x,y,z,w,h,d,color,material,role,...(sourceId?{sourceId}:{})});};
 const ground=drawings[0],main=ground?doorConnections(ground).find(c=>c.exterior&&c.door.entryRole!=='service'):null;
 const allRooms=drawings.flatMap(p=>p.rooms),right=Math.max(brief.width,...allRooms.map(r=>r.x+r.w)),bottom=Math.max(brief.depth,...allRooms.map(r=>r.y+r.h));
 box(-.4,-.12,-.4,right+.8,.1,bottom+.8,'#8b9d78',0,'site');
 const path=main?.wall?(()=>{const c=main,normal=-c.adjacent[0].side,w=1.2,wall=c.wall!;return wall.vertical?{x:normal<0?0:c.point.x,y:c.point.y-w/2,w:normal<0?c.point.x:brief.width-c.point.x,h:w}:{x:c.point.x-w/2,y:normal<0?0:c.point.y,w,h:normal<0?c.point.y:brief.depth-c.point.y};})():null;
 if(path&&path.x>=0&&path.y>=0&&path.x+path.w<=brief.width+EPS&&path.y+path.h<=brief.depth+EPS&&!ground.rooms.some(r=>r.x<path.x+path.w-EPS&&r.x+r.w>path.x+EPS&&r.y<path.y+path.h-EPS&&r.y+r.h>path.y+EPS))box(path.x,-.016,path.y,path.w,.035,path.h,palette.paving,6,'entry-path');
 for(const [floor,p] of drawings.entries()){
  const base=floor*3.2,stair=floor>0?stairFor(p):null;
  for(const r of p.rooms){const hole=stair?.roomId===r.id?stair.blocked:null,pieces=hole?[{x:r.x,y:r.y,w:r.w,h:hole.y-r.y},{x:r.x,y:hole.y+hole.h,w:r.w,h:r.y+r.h-hole.y-hole.h},{x:r.x,y:hole.y,w:hole.x-r.x,h:hole.h},{x:hole.x+hole.w,y:hole.y,w:r.x+r.w-hole.x-hole.w,h:hole.h}]:[r];for(const q of pieces)box(q.x,base,q.y,q.w,.12,q.h,palette.base,2,'floor',r.id);}
  const exposed=exposedWallSpans(p),windowById=new Map(windowConnections(p).map(c=>[c.window.id,c])),doorById=new Map(doorConnections(p).map(c=>[c.door.id,c]));
  for(const wall of p.walls){
   const start=wall.vertical?wall.y:wall.x,edge=wall.vertical?wall.x:wall.y,hosted=p.openings.filter(o=>o.wallId===wall.id).sort((a,b)=>a.offset-b.offset);
   const isExternal=(a:number,b:number)=>exposed.some(s=>s.wall.id===wall.id&&a+start>=s.start-EPS&&b+start<=s.end+EPS);
   const wallPart=(a:number,b:number,low=0,high=3.08)=>{
    const cuts=[a,b,...exposed.filter(s=>s.wall.id===wall.id).flatMap(s=>[s.start-start,s.end-start]).filter(t=>t>a+EPS&&t<b-EPS)];
    // A finish accent follows the actual ground entrance bay; it never adds a new opening.
    if(main?.wall&&wall.vertical===main.wall.vertical&&near(edge,wall.vertical?main.wall.x:main.wall.y)){const c=(wall.vertical?main.point.y:main.point.x)-start;for(const t of [c-.9,c+.9])if(t>a+EPS&&t<b-EPS)cuts.push(t);}
    cuts.sort((a,b)=>a-b);for(let i=1;i<cuts.length;i++){const lo=cuts[i-1],hi=cuts[i],outside=isExternal(lo,hi),mid=start+(lo+hi)/2,entryAccent=outside&&main?.wall&&wall.vertical===main.wall.vertical&&near(edge,wall.vertical?main.wall.x:main.wall.y)&&Math.abs(mid-(wall.vertical?main.point.y:main.point.x))<.91;
     const material=entryAccent?palette.accentMaterial:settings.palette==='brick-timber'&&outside?4:1,color=entryAccent?palette.accent:outside?palette.wall:'#e6e2d8';
     box(wall.x+(wall.vertical?-.075:lo),base+.12+low,wall.y+(wall.vertical?lo:-.075),wall.vertical?.15:hi-lo,high-low,wall.vertical?hi-lo:.15,color,material,outside?'exterior-wall':'interior-wall',wall.id);
    }
   };
   let cursor=0;
   for(const o of hosted){if(o.offset<cursor-EPS||o.offset+o.width>wall.length+EPS){issues.push('An invalid or overlapping opening needs review before presenting this building.');continue;}
    wallPart(cursor,o.offset);wallPart(o.offset,o.offset+o.width,2.1,3.08);if(o.kind==='window')wallPart(o.offset,o.offset+o.width,0,.9);
    const exterior=o.kind==='window'?windowById.get(o.id)?.exposed:doorById.get(o.id)?.exterior;
    const low=o.kind==='window'?.9:0,height=o.kind==='window'?1.2:2.1;
    box(wall.x+(wall.vertical?-.025:o.offset),base+.12+low,wall.y+(wall.vertical?o.offset:-.025),wall.vertical?.05:o.width,height,wall.vertical?o.width:.05,o.kind==='window'?'#62838c':palette.door,o.kind==='window'?3:5,o.kind,o.id);
    if(exterior){openings.push({id:o.id,floor,kind:o.kind});const frame=.045,depth=.205;
     for(const at of [o.offset-frame,o.offset+o.width])box(wall.x+(wall.vertical?-depth/2:at),base+.12+low-frame,wall.y+(wall.vertical?at:-depth/2),wall.vertical?depth:frame,height+2*frame,wall.vertical?frame:depth,palette.frame,7,'frame',o.id);
     for(const y of [low-frame,low+height])box(wall.x+(wall.vertical?-depth/2:o.offset-frame),base+.12+y,wall.y+(wall.vertical?o.offset-frame:-depth/2),wall.vertical?depth:o.width+2*frame,frame,wall.vertical?o.width+2*frame:depth,palette.frame,7,'frame',o.id);
     if(o.kind==='window')box(wall.x+(wall.vertical?-.125:o.offset-.055),base+.12+low-.055,wall.y+(wall.vertical?o.offset-.055:-.125),wall.vertical?.25:o.width+.11,.045,wall.vertical?o.width+.11:.25,palette.base,2,'sill',o.id);
     if(o.kind==='door'){const at=o.offset+o.width*.84;for(const normal of [-1,1])box(wall.x+(wall.vertical?normal*.04:at),base+1.04,wall.y+(wall.vertical?at:normal*.04),wall.vertical?.022:.1,.027,wall.vertical?.1:.022,palette.frame,7,'door-handle',o.id);}
     if(o.kind==='window'&&o.width>1){const at=o.offset+o.width/2;box(wall.x+(wall.vertical?-.09:at-.018),base+.12+low,wall.y+(wall.vertical?at-.018:-.09),wall.vertical?.18:.036,height,wall.vertical?.036:.18,palette.frame,7,'mullion',o.id);}
     if(floor>0&&o.kind==='door')issues.push('An upper exterior door has no verified receiving balcony or terrace.');
    }
    cursor=o.offset+o.width;
   }wallPart(cursor,wall.length);
  }
  const cells=roofCells(p.rooms,drawings[floor+1]?.rooms??[],base+3.2);roofs.push(...cells);
  for(const cell of cells){box(cell.x,cell.level,cell.y,cell.w,.16,cell.h,palette.roof,2,'roof');
   const edges=[{vertical:true,edge:cell.x,a:cell.y,b:cell.y+cell.h,n:-1},{vertical:true,edge:cell.x+cell.w,a:cell.y,b:cell.y+cell.h,n:1},{vertical:false,edge:cell.y,a:cell.x,b:cell.x+cell.w,n:-1},{vertical:false,edge:cell.y+cell.h,a:cell.x,b:cell.x+cell.w,n:1}];
   for(const e of edges){const q=e.vertical?{x:e.edge+e.n*.001,y:(e.a+e.b)/2}:{x:(e.a+e.b)/2,y:e.edge+e.n*.001};if(cells.some(c=>contains(q,c))||(drawings[floor+1]?.rooms??[]).some(r=>contains(q,r)))continue;
    box(e.vertical?e.edge-.075:e.a,cell.level+.16,e.vertical?e.a:e.edge-.075,e.vertical?.15:e.b-e.a,settings.parapetHeight,e.vertical?e.b-e.a:.15,palette.wall,1,'parapet');
    box(e.vertical?e.edge-.105:e.a-.015,cell.level+.16+settings.parapetHeight,e.vertical?e.a-.015:e.edge-.105,e.vertical?.21:e.b-e.a+.03,.055,e.vertical?e.b-e.a+.03:.21,palette.frame,7,'coping');
   }
  }
 }
 if(settings.landscaping){for(const q of [{x:.85,y:.85},{x:brief.width-.85,y:.85},{x:.85,y:brief.depth-.85},{x:brief.width-.85,y:brief.depth-.85}]){
  const radius=.65,expanded={x:q.x-radius-.15,y:q.y-radius-.15,w:2*(radius+.15),h:2*(radius+.15)};
  if(q.x-radius<0||q.y-radius<0||q.x+radius>brief.width||q.y+radius>brief.depth||allRooms.some(r=>r.x<expanded.x+expanded.w&&r.x+r.w>expanded.x&&r.y<expanded.y+expanded.h&&r.y+r.h>expanded.y)||path&&path.x<expanded.x+expanded.w&&path.x+path.w>expanded.x&&path.y<expanded.y+expanded.h&&path.y+path.h>expanded.y)continue;
  trees.push({...q,radius});box(q.x-.055,0,q.y-.055,.11,1.25,.11,'#73634d',5,'tree-trunk');
 }}
 const bounds=allRooms.length?{x:Math.min(...allRooms.map(r=>r.x)),y:Math.min(...allRooms.map(r=>r.y)),right:Math.max(...allRooms.map(r=>r.x+r.w)),bottom:Math.max(...allRooms.map(r=>r.y+r.h)),height:drawings.length*3.2+.16+settings.parapetHeight+.055}:{x:0,y:0,right:brief.width,bottom:brief.depth,height:0};
 return {boxes,roofs,trees,openings,issues:[...new Set(issues)],bounds};
}
