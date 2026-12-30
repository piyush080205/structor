import type { Proposal, Room } from './model.ts';
export const near=(a:number,b:number)=>Math.abs(a-b)<1e-6;
export function doorConnections(p:Proposal){
 const bounds=p.rooms.length?{x:Math.min(...p.rooms.map(r=>r.x)),y:Math.min(...p.rooms.map(r=>r.y)),right:Math.max(...p.rooms.map(r=>r.x+r.w)),bottom:Math.max(...p.rooms.map(r=>r.y+r.h))}:null;
 return p.openings.filter(o=>o.kind==='door').map(door=>{
  const wall=p.walls.find(w=>w.id===door.wallId),adjacent:{room:Room;side:number}[]=[];
  if(wall){const a=(wall.vertical?wall.y:wall.x)+door.offset,z=a+door.width;
   if(door.offset>=0&&door.offset+door.width<=wall.length+1e-6)for(const room of p.rooms){const start=wall.vertical?room.y:room.x,end=start+(wall.vertical?room.h:room.w),edge=wall.vertical?wall.x:wall.y,lo=wall.vertical?room.x:room.y,hi=lo+(wall.vertical?room.w:room.h);if(a<start-1e-6||z>end+1e-6)continue;if(near(edge,lo))adjacent.push({room,side:1});else if(near(edge,hi))adjacent.push({room,side:-1});}
  }
  const point=wall?{x:wall.x+(wall.vertical?0:door.offset+door.width/2),y:wall.y+(wall.vertical?door.offset+door.width/2:0)}:{x:0,y:0};
  const internal=adjacent.length===2&&adjacent[0].side!==adjacent[1].side;
  const exterior=!!(wall&&bounds&&adjacent.length===1&&(wall.vertical?(near(wall.x,bounds.x)||near(wall.x,bounds.right)):(near(wall.y,bounds.y)||near(wall.y,bounds.bottom))));
  return {door,wall,point,adjacent,internal,exterior};
 });
}
