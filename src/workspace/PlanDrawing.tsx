import { colors, type Brief, type Proposal } from '../model';
import type { KeyboardEvent } from 'react';

function linesFor(name:string,width:number){
 const limit=Math.max(8,Math.floor(width/.24)),words=name.split(/\s+/),lines:string[]=[];
 for(const word of words){const last=lines.at(-1);if(last&&`${last} ${word}`.length<=limit)lines[lines.length-1]+=` ${word}`;else lines.push(word);}
 return lines.length>2?[lines[0],lines.slice(1).join(' ')]:lines;
}
export default function PlanDrawing({drawing,brief,selected=[],pick,zoom=1}:{drawing:Proposal;brief:Brief;selected?:string[];pick?:(id:string,multiple:boolean)=>void;zoom?:number}){
 const width=(brief.width+1.2)/zoom,height=(brief.depth+1.2)/zoom;
 const keyPick=(event:KeyboardEvent,id:string)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();pick?.(id,event.shiftKey||event.ctrlKey||event.metaKey);}};
 return <svg className="workspace-plan-svg" viewBox={`${brief.width/2-width/2} ${brief.depth/2-height/2} ${width} ${height}`} role="group" aria-label={pick?'Interactive floor plan':'Floor plan comparison'}>
  <rect width={brief.width} height={brief.depth} rx=".02" fill="#fbfaf5" stroke="#b5bdae" strokeWidth=".045"/>
  <rect x={brief.side} y={brief.rear} width={brief.width-2*brief.side} height={brief.depth-brief.front-brief.rear} fill="none" stroke="#bcc6b3" strokeWidth=".035" strokeDasharray=".16 .14"/>
  {drawing.rooms.map(room=>{
   const active=selected.includes(room.id),vertical=room.w<1.8&&room.h>3,lines=linesFor(room.name,(vertical?room.h:room.w)-.4),cx=room.x+room.w/2,cy=room.y+room.h/2;
   return <g key={room.id} role={pick?'button':undefined} tabIndex={pick?0:undefined} aria-label={`${room.name}, ${room.w.toFixed(2)} by ${room.h.toFixed(2)} metres`} aria-pressed={pick?active:undefined} onKeyDown={e=>keyPick(e,room.id)} onClick={e=>pick?.(room.id,e.shiftKey||e.ctrlKey||e.metaKey)}>
    <title>{`${room.name} · ${(room.w*room.h).toFixed(2)} m²`}</title>
    <rect x={room.x} y={room.y} width={room.w} height={room.h} fill={active?'#e3dec2':colors[room.kind]} stroke={active?'#ad8239':'#b7bcae'} strokeWidth={active?.10:.025}/>
    <g className="workspace-room-label" transform={`translate(${cx},${cy})${vertical?' rotate(-90)':''}`} pointerEvents="none">
     {lines.map((line,i)=><text key={i} y={(i-(lines.length-1)/2)*.53-.12} fontSize=".46" fontWeight="500" textAnchor="middle" fill="#354838">{line}</text>)}
     <text y={(lines.length-1)/2*.53+.48} fontSize=".30" textAnchor="middle" fill="#61705d">{room.w.toFixed(2)} × {room.h.toFixed(2)} m</text>
    </g>
   </g>;
  })}
  {drawing.walls.map(wall=><g key={wall.id} role={pick?'button':undefined} tabIndex={pick?0:undefined} aria-label={`${wall.vertical?'Vertical':'Horizontal'} wall, ${wall.length.toFixed(2)} metres`} aria-pressed={pick?selected.includes(wall.id):undefined} onKeyDown={e=>keyPick(e,wall.id)} onClick={e=>pick?.(wall.id,e.shiftKey||e.ctrlKey||e.metaKey)}>
   <line x1={wall.x} y1={wall.y} x2={wall.x+(wall.vertical?0:wall.length)} y2={wall.y+(wall.vertical?wall.length:0)} stroke={selected.includes(wall.id)?'#ad8239':'#59634f'} strokeWidth={selected.includes(wall.id)?.15:.105}/>
   {pick&&<line x1={wall.x} y1={wall.y} x2={wall.x+(wall.vertical?0:wall.length)} y2={wall.y+(wall.vertical?wall.length:0)} stroke="transparent" strokeWidth=".42"/>}
  </g>)}
  {drawing.openings.map(opening=>{const wall=drawing.walls.find(w=>w.id===opening.wallId);if(!wall)return null;const x=wall.x+(wall.vertical?0:opening.offset),y=wall.y+(wall.vertical?opening.offset:0),x2=x+(wall.vertical?0:opening.width),y2=y+(wall.vertical?opening.width:0);return <g key={opening.id} role={pick?'button':undefined} tabIndex={pick?0:undefined} aria-label={`${opening.kind}, ${opening.width.toFixed(2)} metres wide`} aria-pressed={pick?selected.includes(opening.id):undefined} onKeyDown={e=>keyPick(e,opening.id)} onClick={e=>pick?.(opening.id,e.shiftKey||e.ctrlKey||e.metaKey)}>
   <line x1={x} y1={y} x2={x2} y2={y2} stroke={selected.includes(opening.id)?'#aa772d':opening.kind==='door'?'#bd9761':'#6b9da2'} strokeWidth=".20"/>
   {pick&&<line x1={x} y1={y} x2={x2} y2={y2} stroke="transparent" strokeWidth=".50"/>}
  </g>;})}
 </svg>;
}
