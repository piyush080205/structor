import { generatedFloorDrawing } from './floorOpenings.ts';
import { colors, type Brief, type Proposal } from './model.ts';
import { stairFor } from './stairs.ts';
export function homeSceneGeometry(proposal:Proposal,brief:Brief){
 const positions:number[]=[],normals:number[]=[],tints:number[]=[],parts:number[]=[],cx=brief.width/2,cz=brief.depth/2;
 const rgb=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
 const triangle=(a:number[],b:number[],c:number[],normal:number[],color:number[],part:number[])=>{for(const p of [a,b,c]){positions.push(...p);normals.push(...normal);tints.push(...color);parts.push(...part);}};
 function box(x:number,y:number,z:number,w:number,h:number,d:number,color:string,delay=0,lift=0,floor=0){
  if(w<=0||h<=0||d<=0)return;const v=[[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z],[x,y,z+d],[x+w,y,z+d],[x+w,y+h,z+d],[x,y+h,z+d]],faces=[[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]],ns=[[0,0,-1],[0,0,1],[-1,0,0],[1,0,0],[0,1,0],[0,-1,0]],c=rgb(color),part=[delay,lift,floor];
  faces.forEach((f,i)=>{triangle(v[f[0]],v[f[1]],v[f[2]],ns[i],c,part);triangle(v[f[0]],v[f[2]],v[f[3]],ns[i],c,part);});
 }
 function tree(x:number,z:number,index:number){box(x-.08,0,z-.08,.16,1.25,.16,'#8c8068',.2+index*.1,2);const center=[x,1.8,z],radius=.85,point=(lat:number,lon:number)=>[center[0]+Math.sin(lat)*Math.cos(lon)*radius,center[1]+Math.cos(lat)*radius,center[2]+Math.sin(lat)*Math.sin(lon)*radius];
  for(let i=0;i<6;i++)for(let j=0;j<10;j++){const a=point(i*Math.PI/6,j*Math.PI/5),b=point((i+1)*Math.PI/6,j*Math.PI/5),c=point((i+1)*Math.PI/6,(j+1)*Math.PI/5),d=point(i*Math.PI/6,(j+1)*Math.PI/5),middle=a.map((n,k)=>(n+b[k]+c[k]+d[k])/4-center[k]),len=Math.hypot(...middle);if(i!==5)triangle(a,b,c,middle.map(n=>n/len),rgb('#8fae78'),[.2+index*.1,2,0]);if(i!==0)triangle(a,c,d,middle.map(n=>n/len),rgb('#8fae78'),[.2+index*.1,2,0]);}
 }
 box(-cx-.5,-.4,-cz-.5,brief.width+1,.32,brief.depth+1,'#c7d4b5');
 box(-cx,-.07,-cz,brief.width,.07,brief.depth,'#e3ead6');
 for(let x=0;x<=brief.width;x+=2)box(x-cx,-.003,-cz,.018,.01,brief.depth,'#ccd8bc');
 for(let z=0;z<=brief.depth;z+=2)box(-cx,-.003,z-cz,brief.width,.01,.018,'#ccd8bc');
 box(-cx-.5,-.2,cz+.8,brief.width+1,.12,2.2,'#bbc5b5');
 for(let x=1;x<brief.width;x+=2)box(x-cx,-.075,cz+1.85,.9,.013,.05,'#f3f4e9');
 const stair=brief.floors>1?stairFor(proposal):null;
 for(let floor=0;floor<brief.floors;floor++){
  const base=floor*3.2,drawing=generatedFloorDrawing(proposal,floor);
  for(const r of drawing.rooms){const hole=floor>0&&stair?.roomId===r.id?stair.blocked:null;
   const rectangles=hole?[{x:r.x,y:r.y,w:r.w,h:hole.y-r.y},{x:r.x,y:hole.y+hole.h,w:r.w,h:r.y+r.h-hole.y-hole.h},{x:r.x,y:hole.y,w:hole.x-r.x,h:hole.h},{x:hole.x+hole.w,y:hole.y,w:r.x+r.w-hole.x-hole.w,h:hole.h}]:[r];
   for(const rect of rectangles)box(rect.x-cx,base,rect.y-cz,rect.w,.18,rect.h,colors[r.kind],.15+floor*.65,5,floor);
  }
  for(let index=0;index<drawing.walls.length;index++){const w=drawing.walls[index],height=floor===brief.floors-1?2.0:2.55,delay=.45+floor*.65+Math.min(index,18)*.025;
   const segment=(start:number,length:number,bottom=0,top=height)=>{const h=Math.min(height,top)-bottom;box(w.x-cx+(w.vertical?-.10:start),base+.18+bottom,w.y-cz+(w.vertical?start:-.10),w.vertical?.20:length,h,w.vertical?length:.20,'#faf8ed',delay,7,floor);};
   let cursor=0;
   for(const o of drawing.openings.filter(o=>o.wallId===w.id).sort((a,b)=>a.offset-b.offset)){segment(cursor,o.offset-cursor);segment(o.offset,o.width,1.95,height);if(o.kind==='window'){segment(o.offset,o.width,0,.8);box(w.x-cx+(w.vertical?-.025:o.offset),base+.98,w.y-cz+(w.vertical?o.offset:-.025),w.vertical?.05:o.width,Math.max(0,Math.min(height,1.95)-.8),w.vertical?o.width:.05,'#9bbbc0',delay+.15,7,floor);}cursor=o.offset+o.width;}
   segment(cursor,w.length-cursor);
  }
  if(stair&&floor<brief.floors-1){for(const s of stair.steps){const under=Math.max(0,s.elevation-stair.riser-.15);box(s.x-cx,base+.18+under,s.y-cz,s.w,s.elevation-under,s.h,'#b7a17d',1+floor*.65,4,floor);}const l=stair.landing;box(l.x-cx,base+.18+stair.rise/2-.15,l.y-cz,l.w,.15,l.h,'#b7a17d',1+floor*.65,4,floor);}
 }
 tree(-cx+.7,cz-1,0);tree(cx-.7,-cz+1,1);tree(cx-.7,cz-1,2);
 return {positions:new Float32Array(positions),normals:new Float32Array(normals),colors:new Float32Array(tints),parts:new Float32Array(parts),floorCount:brief.floors};
}
