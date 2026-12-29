import type { Brief, Proposal, Room } from './model.ts';
import { envelope, geometryIssues } from './engine.ts';

export class AreaEditError extends Error {}
/** Fit explicit area targets while preserving positions and all untargeted rooms. */
export function applyRoomAreas(proposal:Proposal,brief:Brief,targets:{id:string;area:number}[]):Proposal{
 const result=structuredClone(proposal),bounds=envelope(brief);
 const ids=new Set(targets.map(t=>t.id));
 if(ids.size!==targets.length)throw new AreaEditError('Specify one area target per room. Nothing was changed.');
 const options=targets.map(target=>{
  const room=result.rooms.find(r=>r.id===target.id);
  if(!room)throw new AreaEditError('An area target refers to a room that no longer exists.');
  if(!Number.isFinite(target.area)||target.area<1||target.area>bounds.w*bounds.h+.000001)throw new AreaEditError('A requested area cannot fit inside the supported building envelope. Nothing was changed.');
  const scale=Math.sqrt(target.area/(room.w*room.h));
  // Feasible rectangles can be bounded by neighbouring anchors or the envelope.
  // Trying only the original width/depth/aspect misses fits requiring both to change.
  const widths=[target.area/room.h,room.w,room.w*scale,1,target.area,
   bounds.x+bounds.w-room.x,target.area/(bounds.y+bounds.h-room.y)];
  for(const other of result.rooms){if(other.id===room.id)continue;
   if(other.x>room.x)widths.push(other.x-room.x);
   if(other.y>room.y)widths.push(target.area/(other.y-room.y));
  }
  return [...new Set(widths)].map(w=>({...room,w,h:target.area/w}))
   .filter(r=>r.w>=1&&r.h>=1&&Number.isFinite(r.w)&&Number.isFinite(r.h));
 });
 let attempts=0;
 function fit(index:number,rooms:Room[]):Room[]|null{
  if(++attempts>3000)return null;
  if(index===targets.length)return geometryIssues({...result,rooms},brief).length?null:rooms;
  const unresolved=new Set(targets.slice(index+1).map(t=>t.id));
  for(const candidate of options[index]){
   const next=rooms.map(r=>r.id===targets[index].id?candidate:r);
   // Later targets can shrink to release space, so test those together at completion.
   if(geometryIssues({...result,rooms:next.filter(r=>!unresolved.has(r.id))},brief).length)continue;
   const solved=fit(index+1,next);if(solved)return solved;
  }
  return null;
 }
 const rooms=fit(0,result.rooms);
 if(!rooms)throw new AreaEditError(attempts>3000?'The layout search reached its limit. A fit could not be verified; try fewer area edits in one request. Nothing was changed.':`The requested areas for ${targets.map(t=>result.rooms.find(r=>r.id===t.id)!.name).join(', ')} do not fit with the current room positions and other room sizes. Nothing was changed. Adjust the targets or edit the layout first.`);
 result.rooms=rooms;return result;
}
