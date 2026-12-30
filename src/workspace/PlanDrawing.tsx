import type {mepSizing} from '../engineering/services';
import MepOverlay from './MepOverlay';
import type {MepLayout,MepSystem} from '../mepSchema';
import type { buildingAccess } from '../access';
import { stairFor, stairSymbol } from '../stairs';
import { colors, type Brief, type Proposal } from '../model';
import type { KeyboardEvent } from 'react';

function linesFor(name:string,width:number){
 const limit=Math.max(8,Math.floor(width/.24)),words=name.split(/\s+/),lines:string[]=[];
 for(const word of words){const last=lines.at(-1);if(last&&`${last} ${word}`.length<=limit)lines[lines.length-1]+=` ${word}`;else lines.push(word);}
 return lines.length>2?[lines[0],lines.slice(1).join(' ')]:lines;
}
export default function PlanDrawing({drawing,brief,selected=[],pick,zoom=1,floorIndex=0,access,mep,floorId,floorElevation=0,mepSystems=[],sizing}:{drawing:Proposal;brief:Brief;selected?:string[];pick?:(id:string,multiple:boolean)=>void;zoom?:number;floorIndex?:number;access?:ReturnType<typeof buildingAccess>['floors'][number];sizing?:ReturnType<typeof mepSizing>|null;mep?:MepLayout|null;floorId?:string;floorElevation?:number;mepSystems?:MepSystem[]}){
 const stair=brief.floors>1?stairFor(drawing):null,symbol=stair?stairSymbol(stair,floorIndex,brief.floors):null;
 const width=(brief.width+1.2)/zoom,height=(brief.depth+1.2)/zoom;
 const keyPick=(event:KeyboardEvent,id:string)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();pick?.(id,event.shiftKey||event.ctrlKey||event.metaKey);}};
 return <svg className="workspace-plan-svg" viewBox={`${brief.width/2-width/2} ${brief.depth/2-height/2} ${width} ${height}`} role="group" aria-label={pick?'Interactive floor plan':'Floor plan comparison'}>
  <rect width={brief.width} height={brief.depth} rx=".02" fill="#fbfaf5" stroke="#b5bdae" strokeWidth=".045"/>
  <rect x={brief.side} y={brief.rear} width={brief.width-2*brief.side} height={brief.depth-brief.front-brief.rear} fill="none" stroke="#bcc6b3" strokeWidth=".035" strokeDasharray=".16 .14"/>
  {drawing.rooms.map(room=>{
   const active=selected.includes(room.id),vertical=room.w<2.6&&room.h>room.w*2,lines=linesFor(room.name,(vertical?room.h:room.w)-.4),cx=room.x+room.w/2,cy=room.y+room.h/2,fontSize=Math.min(.46,((vertical?room.h:room.w)-.3)/(Math.max(...lines.map(l=>l.length),1)*.55));
   return <g key={room.id} className="workspace-plan-target" role={pick?'button':undefined} tabIndex={pick?0:undefined} aria-label={`${room.name}, ${room.w.toFixed(2)} by ${room.h.toFixed(2)} metres`} aria-pressed={pick?active:undefined} onKeyDown={e=>keyPick(e,room.id)} onClick={e=>pick?.(room.id,e.shiftKey||e.ctrlKey||e.metaKey)}>
    <title>{`${room.name} · ${(room.w*room.h).toFixed(2)} m²`}</title>
    <rect x={room.x} y={room.y} width={room.w} height={room.h} fill={active?'#e3dec2':colors[room.kind]} stroke={active?'#ad8239':'#b7bcae'} strokeWidth={active?.10:.025}/>
    <g visibility={stair?.roomId===room.id?'hidden':undefined} className="workspace-room-label" transform={`translate(${cx},${cy})${vertical?' rotate(-90)':''}`} pointerEvents="none">
     {lines.map((line,i)=><text key={i} y={(i-(lines.length-1)/2)*fontSize*1.2-.12} fontSize={fontSize} fontWeight="500" textAnchor="middle" fill="#354838">{line}</text>)}
     <text y={(lines.length-1)/2*fontSize*1.2+.40} fontSize=".30" textAnchor="middle" fill="#61705d">{room.w.toFixed(2)} × {room.h.toFixed(2)} m</text>
    </g>
   </g>;
  })}
  {stair&&<g pointerEvents="none" aria-label="Concept staircase with two flights and landings">
   <rect x={stair.x} y={stair.y} width={stair.w} height={stair.h} fill="#f7f1df" stroke="#79694b" strokeWidth=".04"/>
   {stair.steps.map((step,i)=><rect key={i} x={step.x} y={step.y} width={step.w} height={step.h} fill="none" stroke="#79694b" strokeWidth=".025"/>)}
   <rect x={stair.approach.x} y={stair.approach.y} width={stair.approach.w} height={stair.approach.h} fill={access?.landingClear===false?'#e8b58d':'#d9e7d8'} opacity=".6"/>
   {symbol&&[symbol.points,symbol.arrow].map((points,i)=><polyline key={i} points={points.map(p=>`${p.x},${p.y}`).join(' ')} fill="none" stroke="#79694b" strokeWidth=".045"/>)}
   <text {...stair.point(1.1,.35)} fontSize=".22" textAnchor="middle" fill="#57482f">{floorIndex===brief.floors-1?'DN':floorIndex===0?'UP':'UP / DN'}</text>
  </g>}
  {access?.disconnected.map(room=>{const r=drawing.rooms.find(r=>r.id===room.id);return r?<rect key={room.id} x={r.x+.08} y={r.y+.08} width={r.w-.16} height={r.h-.16} fill="none" stroke="#b45f42" strokeWidth=".055" strokeDasharray=".18 .12" pointerEvents="none"><title>{room.name+': no modelled route to a ground-floor exit'}</title></rect>:null;})}
  {drawing.walls.map(wall=><g key={wall.id} className="workspace-plan-target" role={pick?'button':undefined} tabIndex={pick?0:undefined} aria-label={`${wall.vertical?'Vertical':'Horizontal'} wall, ${wall.length.toFixed(2)} metres`} aria-pressed={pick?selected.includes(wall.id):undefined} onKeyDown={e=>keyPick(e,wall.id)} onClick={e=>pick?.(wall.id,e.shiftKey||e.ctrlKey||e.metaKey)}>
   <line x1={wall.x} y1={wall.y} x2={wall.x+(wall.vertical?0:wall.length)} y2={wall.y+(wall.vertical?wall.length:0)} stroke={selected.includes(wall.id)?'#ad8239':'#59634f'} strokeWidth={selected.includes(wall.id)?.15:.105}/>
   {pick&&<line x1={wall.x} y1={wall.y} x2={wall.x+(wall.vertical?0:wall.length)} y2={wall.y+(wall.vertical?wall.length:0)} stroke="transparent" strokeWidth=".42"/>}
  </g>)}
  {drawing.openings.map(opening=>{const wall=drawing.walls.find(w=>w.id===opening.wallId);if(!wall)return null;const x=wall.x+(wall.vertical?0:opening.offset),y=wall.y+(wall.vertical?opening.offset:0),x2=x+(wall.vertical?0:opening.width),y2=y+(wall.vertical?opening.width:0);return <g key={opening.id} className="workspace-plan-target" role={pick?'button':undefined} tabIndex={pick?0:undefined} aria-label={`${opening.kind}, ${opening.width.toFixed(2)} metres wide`} aria-pressed={pick?selected.includes(opening.id):undefined} onKeyDown={e=>keyPick(e,opening.id)} onClick={e=>pick?.(opening.id,e.shiftKey||e.ctrlKey||e.metaKey)}>
   <line x1={x} y1={y} x2={x2} y2={y2} stroke={selected.includes(opening.id)?'#aa772d':opening.kind==='door'?'#bd9761':'#6b9da2'} strokeWidth=".20"/>
   {pick&&<line x1={x} y1={y} x2={x2} y2={y2} stroke="transparent" strokeWidth=".50"/>}
  </g>;})}
  {mep&&floorId&&<MepOverlay sizing={sizing} layout={mep} floorId={floorId} elevation={floorElevation} systems={mepSystems}/>}
 </svg>;
}
