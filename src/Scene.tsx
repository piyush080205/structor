import type {mepSizing} from './engineering/services';
import {mepStyle,type MepLayout,type MepSystem,type ServicePoint} from './mepSchema';
import {clipServiceRoute} from './mepDisplay';
import { generatedFloorDrawing } from './floorOpenings';
import { stairFor } from './stairs';
import { useEffect, useRef, useState } from 'react';
import { colors, type Brief, type Proposal } from './model';
import type { Discipline, Intelligence, Point } from './intelligence';
import { deriveIntelligence } from './intelligence';
const multiply=(a:number[],b:number[])=>Array.from({length:16},(_,i)=>{const row=i%4,col=Math.floor(i/4);return a[row]*b[col*4]+a[row+4]*b[col*4+1]+a[row+8]*b[col*4+2]+a[row+12]*b[col*4+3];});
const normalize=(a:number[])=>{const n=Math.hypot(...a);return a.map(v=>v/n);};
const cross=(a:number[],b:number[])=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+v*b[i],0);
export default function Scene({proposal,brief,intelligence,discipline,floorDrawings,activeFloor=0,selectedIds=[],onPick,mep,mepSystems=[],mepFloors=[],sizing}:{sizing?:ReturnType<typeof mepSizing>|null;proposal:Proposal;brief:Brief;intelligence:Intelligence;discipline:Discipline;floorDrawings?:Proposal[];activeFloor?:number;selectedIds?:string[];onPick?:(id:string,multiple:boolean)=>void;mep?:MepLayout|null;mepSystems?:MepSystem[];mepFloors?:{id:string;elevation:number}[]}){
 const ref=useRef<HTMLCanvasElement>(null),[error,setError]=useState(''),[all,setAll]=useState(true);
 const camera=useRef<{yaw:number;pitch:number;distance?:number}>({yaw:.65,pitch:.8});
 useEffect(()=>{
  const canvas=ref.current!;const gl=canvas.getContext('webgl',{antialias:true,alpha:false});if(!gl){setError('The 3D view is unavailable on this device. You can continue in the 2D plan.');return;}
  let yaw=camera.current.yaw,pitch=camera.current.pitch,distance=camera.current.distance??Math.max(brief.width,brief.depth)*1.6,drag=false,px=0,py=0;
  const shader=(type:number,source:string)=>{const s=gl.createShader(type)!;gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error('Shader compilation failed');return s;};
  const vertex=shader(gl.VERTEX_SHADER,'attribute vec3 position; attribute vec3 color; uniform mat4 matrix; varying vec3 vColor; void main(){vColor=color;gl_Position=matrix*vec4(position,1.0);}');
  const fragment=shader(gl.FRAGMENT_SHADER,'precision mediump float; varying vec3 vColor; void main(){gl_FragColor=vec4(vColor,1.0);}');
  const program=gl.createProgram()!;gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);gl.useProgram(program);
  const vertices:number[]=[],tints:number[]=[],picking:number[]=[],pickIds=[''];
  function pickColor(id?:string){if(!id)return [0,0,0];let index=pickIds.indexOf(id);if(index<0){index=pickIds.length;pickIds.push(id);}return [(index&255)/255,((index>>8)&255)/255,((index>>16)&255)/255];}
  function box(x:number,y:number,z:number,w:number,h:number,d:number,hex:string,id?:string){
   if(id&&selectedIds.includes(id))hex='#d3af58';
   const pick=pickColor(id);
   const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
   const v=[[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z],[x,y,z+d],[x+w,y,z+d],[x+w,y+h,z+d],[x,y+h,z+d]];
   const faces=[[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]];
   faces.forEach((f,i)=>{for(const n of [f[0],f[1],f[2],f[0],f[2],f[3]]){vertices.push(...v[n]);tints.push(...rgb.map(c=>c*[.78,.9,.82,.72,1,.65][i]));picking.push(...pick);}});
  }
  const cx=brief.width/2,cz=brief.depth/2;
  function referenceLine(a:Point,b:Point,height:number,hex:string){
   const length=Math.hypot(b.x-a.x,b.y-a.y);if(length<1e-7)return;
   const dx=(b.y-a.y)/length*.045,dz=-(b.x-a.x)/length*.045;
   const points=[[a.x-cx+dx,height,a.y-cz+dz],[a.x-cx-dx,height,a.y-cz-dz],[b.x-cx-dx,height,b.y-cz-dz],[b.x-cx+dx,height,b.y-cz+dz]];
   const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
   for(const index of [0,1,2,0,2,3]){vertices.push(...points[index]);tints.push(...rgb);picking.push(0,0,0);}
  }
  box(-cx,mep?Math.min(-.22,...mep.routes.flatMap(r=>r.points.map(p=>p.z)))-.3:-.22,-cz,brief.width,.2,brief.depth,'#c9d3bc');
  for(let f=0;f<(all?brief.floors:1);f++){
   const drawing=floorDrawings?.[all?f:activeFloor]??generatedFloorDrawing(proposal,all?f:activeFloor);
   const floorIntelligence=floorDrawings?deriveIntelligence(drawing,{...brief,floors:1}):intelligence;
   const level=all?f:activeFloor,stair=brief.floors>1?stairFor(drawing):null;
   for(const r of drawing.rooms){
    if(stair&&level>0&&r.id===stair.roomId){
     // Leave a slab opening over both flights; retain the floor landing.
     const hole=stair.blocked;
     const pieces=[{x:r.x,y:r.y,w:r.w,h:hole.y-r.y},{x:r.x,y:hole.y+hole.h,w:r.w,h:r.y+r.h-hole.y-hole.h},{x:r.x,y:hole.y,w:hole.x-r.x,h:hole.h},{x:hole.x+hole.w,y:hole.y,w:r.x+r.w-hole.x-hole.w,h:hole.h}];
     for(const p of pieces)if(p.w>1e-6&&p.h>1e-6)box(p.x-cx,f*3.2,p.y-cz,p.w,.12,p.h,colors[r.kind],r.id);
    }else box(r.x-cx,f*3.2,r.y-cz,r.w,.12,r.h,colors[r.kind],r.id);
   }
   if(stair&&level<brief.floors-1){
    for(const step of stair.steps){const underside=Math.max(0,step.elevation-stair.riser-.15);box(step.x-cx,f*3.2+.12+underside,step.y-cz,step.w,step.elevation-underside,step.h,'#c4b18a',stair.roomId);}
    const landing=stair.landing;box(landing.x-cx,f*3.2+.12+stair.rise/2-.15,landing.y-cz,landing.w,.15,landing.h,'#c4b18a',stair.roomId);
   }
   for(const w of drawing.walls){
    const openings=drawing.openings.filter(o=>o.wallId===w.id).sort((a,b)=>a.offset-b.offset);
    const segment=(start:number,length:number,bottom=0,height=2.7)=>{if(length<=0)return;box(w.x-cx+(w.vertical?-.075:start),f*3.2+.12+bottom,w.y-cz+(w.vertical?start:-.075),w.vertical?.15:length,height,w.vertical?length:.15,'#f0eee3',w.id);};
    let cursor=0;
    for(const o of openings){if(o.offset<cursor)continue;segment(cursor,o.offset-cursor);segment(o.offset,o.width,2.1,.6);if(o.kind==='window')segment(o.offset,o.width,0,.9);box(w.x-cx+(w.vertical?-.03:o.offset),f*3.2+.12+(o.kind==='window'?.9:0),w.y-cz+(w.vertical?o.offset:-.03),w.vertical?.06:o.width,o.kind==='window'?1.2:2.1,w.vertical?o.width:.06,o.kind==='window'?'#a5c8cd':'#d4bca0',o.id);cursor=o.offset+o.width;}
    segment(cursor,w.length-cursor);
   }
   if(discipline==='Structure')for(const point of floorIntelligence.structure.grid)box(point.x-cx-.1,f*3.2+.13,point.y-cz-.1,.2,.25,.2,'#b56b50');
   if(discipline==='Fire'&&f===0&&(!floorDrawings||all||activeFloor===0)){
    for(const path of floorIntelligence.fire.paths)for(let i=1;i<path.points.length;i++)referenceLine(path.points[i-1],path.points[i],.16,'#c47b45');
    for(const exit of floorIntelligence.fire.exits)box(exit.point.x-cx-.15,.14,exit.point.y-cz-.15,.3,.18,.3,'#70885b');
   }
  }
  if(mep){
   const selectedFloor=mepFloors[activeFloor],low=selectedFloor?.elevation??activeFloor*3.2,shift=all?0:low;
   const point=(p:ServicePoint)=>[p.x-cx,p.z-shift,p.y-cz];
   function tube(a:ServicePoint,b:ServicePoint,hex:string,radius=.035){const start=point(a),end=point(b),v=end.map((n,i)=>n-start[i]),len=Math.hypot(...v);if(len<1e-6)return;const direction=v.map(n=>n/len),side=normalize(cross(direction,Math.abs(direction[1])>.95?[1,0,0]:[0,1,0])),up=cross(direction,side),verts=[start,end].flatMap(p=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([x,y])=>p.map((n,i)=>n+radius*(side[i]*x+up[i]*y)))),rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);for(const f of [[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]])for(const i of [f[0],f[1],f[2],f[0],f[2],f[3]]){vertices.push(...verts[i]);tints.push(...rgb);picking.push(0,0,0);}}
   for(const route of mep.routes.filter(r=>mepSystems.includes(r.system))){const pieces=all?route.points.slice(1).map((b,i)=>[route.points[i],b] as [ServicePoint,ServicePoint]):clipServiceRoute(route,activeFloor===0?-10:low,low+3.2);for(const [a,b] of pieces)tube(a,b,mepStyle[route.system].color,Math.max(.008,(sizing?.routes.find(s=>s.routeId===route.id)?.diameterMM??70)/2000));}
   for(const n of mep.nodes.filter(n=>mepSystems.includes(n.system)&&(all||n.floorId===selectedFloor?.id))){const p=point(n.position),size=n.kind==='board'?.24:n.kind==='ac-indoor'||n.kind==='ac-outdoor'?.22:.12;box(p[0]-size/2,p[1]-size/2,p[2]-size/2,size,size,size,mepStyle[n.system].color);}
   for(const p of mep.penetrations.filter(p=>(all||p.floorId===selectedFloor?.id)&&mep.routes.some(r=>r.id===p.routeId&&mepSystems.includes(r.system)))){const q=point(p.position);box(q[0]-.055,q[1]-.055,q[2]-.055,.11,.11,.11,'#c85d31');}
  }
  const positionBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,positionBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);const pos=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,3,gl.FLOAT,false,0,0);
  const colorBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,colorBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(tints),gl.STATIC_DRAW);const color=gl.getAttribLocation(program,'color');gl.enableVertexAttribArray(color);gl.vertexAttribPointer(color,3,gl.FLOAT,false,0,0);
  const pickingBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,pickingBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(picking),gl.STATIC_DRAW);
  // A separate, single-sample target prevents antialiasing from blending IDs at edges.
  const pickFramebuffer=gl.createFramebuffer(),pickTexture=gl.createTexture(),pickDepth=gl.createRenderbuffer();let pickWidth=0,pickHeight=0;
  function bindPickTarget(){
   gl!.bindFramebuffer(gl!.FRAMEBUFFER,pickFramebuffer);
   if(pickWidth!==canvas.width||pickHeight!==canvas.height){
    pickWidth=canvas.width;pickHeight=canvas.height;gl!.bindTexture(gl!.TEXTURE_2D,pickTexture);gl!.texParameteri(gl!.TEXTURE_2D,gl!.TEXTURE_MIN_FILTER,gl!.NEAREST);gl!.texParameteri(gl!.TEXTURE_2D,gl!.TEXTURE_MAG_FILTER,gl!.NEAREST);gl!.texParameteri(gl!.TEXTURE_2D,gl!.TEXTURE_WRAP_S,gl!.CLAMP_TO_EDGE);gl!.texParameteri(gl!.TEXTURE_2D,gl!.TEXTURE_WRAP_T,gl!.CLAMP_TO_EDGE);gl!.texImage2D(gl!.TEXTURE_2D,0,gl!.RGBA,pickWidth,pickHeight,0,gl!.RGBA,gl!.UNSIGNED_BYTE,null);gl!.framebufferTexture2D(gl!.FRAMEBUFFER,gl!.COLOR_ATTACHMENT0,gl!.TEXTURE_2D,pickTexture,0);
    gl!.bindRenderbuffer(gl!.RENDERBUFFER,pickDepth);gl!.renderbufferStorage(gl!.RENDERBUFFER,gl!.DEPTH_COMPONENT16,pickWidth,pickHeight);gl!.framebufferRenderbuffer(gl!.FRAMEBUFFER,gl!.DEPTH_ATTACHMENT,gl!.RENDERBUFFER,pickDepth);
   }
   return gl!.checkFramebufferStatus(gl!.FRAMEBUFFER)===gl!.FRAMEBUFFER_COMPLETE;
  }
  const location=gl.getUniformLocation(program,'matrix');gl.enable(gl.DEPTH_TEST);
  function draw(pickPass=false){
   const width=canvas.clientWidth,height=canvas.clientHeight,dpr=Math.min(window.devicePixelRatio,2),nextWidth=Math.max(1,Math.round(width*dpr)),nextHeight=Math.max(1,Math.round(height*dpr));if(canvas.width!==nextWidth)canvas.width=nextWidth;if(canvas.height!==nextHeight)canvas.height=nextHeight;gl!.viewport(0,0,canvas.width,canvas.height);gl!.clearColor(pickPass?0:.94,pickPass?0:.95,pickPass?0:.91,1);gl!.clear(gl!.COLOR_BUFFER_BIT|gl!.DEPTH_BUFFER_BIT);
   const f=1/Math.tan(Math.PI/8),aspect=width/Math.max(height,1),near=.1,far=400;
   const perspective=[f/aspect,0,0,0,0,f,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0];
   const target=[0,(all?brief.floors:1)*1.3,0],eye=[distance*Math.cos(pitch)*Math.sin(yaw),distance*Math.sin(pitch),distance*Math.cos(pitch)*Math.cos(yaw)];
   const z=normalize(eye.map((v,i)=>v-target[i])),x=normalize(cross([0,1,0],z)),y=cross(z,x);
   const view=[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];
   gl!.uniformMatrix4fv(location,false,new Float32Array(multiply(perspective,view)));gl!.drawArrays(gl!.TRIANGLES,0,vertices.length/3);
  }
  let travelled=0;
  const down=(ev:PointerEvent)=>{drag=true;travelled=0;px=ev.clientX;py=ev.clientY;canvas.setPointerCapture(ev.pointerId);};
  const move=(ev:PointerEvent)=>{if(!drag)return;travelled+=Math.abs(ev.clientX-px)+Math.abs(ev.clientY-py);yaw-=(ev.clientX-px)*.008;pitch=Math.max(.15,Math.min(1.5,pitch+(ev.clientY-py)*.008));px=ev.clientX;py=ev.clientY;draw();};
  const up=(ev:PointerEvent)=>{drag=false;if(travelled>4||!onPick||ev.type==='pointercancel')return;
   draw();if(!bindPickTarget()){gl.bindFramebuffer(gl.FRAMEBUFFER,null);setError('Select elements in the 2D plan on this device.');return;}
   gl.disable(gl.DITHER);gl.bindBuffer(gl.ARRAY_BUFFER,pickingBuffer);gl.vertexAttribPointer(color,3,gl.FLOAT,false,0,0);draw(true);
   const rect=canvas.getBoundingClientRect(),pixel=new Uint8Array(4),x=Math.max(0,Math.min(canvas.width-1,Math.floor((ev.clientX-rect.left)/rect.width*canvas.width))),y=Math.max(0,Math.min(canvas.height-1,Math.floor((rect.bottom-ev.clientY)/rect.height*canvas.height)));gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindBuffer(gl.ARRAY_BUFFER,colorBuffer);gl.vertexAttribPointer(color,3,gl.FLOAT,false,0,0);gl.enable(gl.DITHER);draw();const id=pickIds[pixel[0]+pixel[1]*256+pixel[2]*65536];if(id)onPick(id,ev.shiftKey||ev.ctrlKey||ev.metaKey);
  };const wheel=(ev:WheelEvent)=>{ev.preventDefault();distance=Math.max(8,Math.min(150,distance+ev.deltaY*.03));draw();};
  canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('wheel',wheel,{passive:false});const observer=new ResizeObserver(()=>draw());observer.observe(canvas);draw();
  return()=>{camera.current={yaw,pitch,distance};observer.disconnect();canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',up);canvas.removeEventListener('wheel',wheel);gl.deleteBuffer(positionBuffer);gl.deleteBuffer(colorBuffer);gl.deleteBuffer(pickingBuffer);gl.deleteFramebuffer(pickFramebuffer);gl.deleteTexture(pickTexture);gl.deleteRenderbuffer(pickDepth);gl.deleteProgram(program);gl.deleteShader(vertex);gl.deleteShader(fragment);};
 },[proposal,brief,all,intelligence,discipline,floorDrawings,activeFloor,selectedIds,onPick,mep,mepSystems,mepFloors,sizing]);
 return <div className="scene"><canvas ref={ref} style={{width:'100%',height:'100%',display:'block',touchAction:'none'}}/><div className="scene-controls"><button onClick={()=>setAll(!all)}>{all?(floorDrawings?'Show selected floor':'Show ground floor'):'Show all floors'}</button><span>{mep?(sizing?'MEP cutaway · calculated bores, unreviewed':'MEP cutaway · unsized coordination routes'):discipline==='Fire'?'Ground-floor door connections only':`${discipline} · ${intelligence.title}`} · drag to orbit / scroll to zoom</span></div>{error&&<div className="scene-error">{error}</div>}</div>;
}

