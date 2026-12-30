import type { Room, Proposal } from './model.ts';

// Concept assumptions, not jurisdictional minima. Two equal flights and level landings.
export const stairAssumptions={rise:3.2,risers:18,flightWidth:1,gap:.2,tread:.26,landing:1};
export const isStairCore=(room:Room)=>room.stairCore??(room.kind==='service'&&/circulation|stair/i.test(room.name));
export function stairFor(drawing:Proposal){
 const a=stairAssumptions,width=2*a.flightWidth+a.gap,run=(a.risers/2-1)*a.tread,length=run+2*a.landing;
 for(const room of drawing.rooms.filter(isStairCore)){
  for(const rotated of [false,true])if(room.w+1e-6>=(rotated?length:width)&&room.h+1e-6>=(rotated?width:length)){
   const reverse=room.stairReverse??false;
   const point=(u:number,v:number)=>{v=reverse?length-v:v;return rotated?{x:room.x+v,y:room.y+u}:{x:room.x+u,y:room.y+v};};
   const rect=(u:number,v:number,w:number,h:number)=>{const a=point(u,v),b=point(u+w,v+h);return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(b.x-a.x),h:Math.abs(b.y-a.y)};};
   const steps=Array.from({length:16},(_,i)=>{const flight=i<8?0:1,index=i%8;return {...rect(flight*(a.flightWidth+a.gap),a.landing+index*a.tread,a.flightWidth,a.tread),elevation:(flight===0?index+1:17-index)*a.rise/a.risers};});
   return {roomId:room.id,rotated,reverse,...rect(0,0,width,length),rise:a.rise,risers:a.risers,riser:a.rise/a.risers,tread:a.tread,steps,
    blocked:rect(0,a.landing,width,length-a.landing),approach:rect(0,0,width,a.landing),landing:rect(0,a.landing+run,width,a.landing),point};
  }
 }
 return null;
}
export function stairIssues(drawings:Proposal[]){
 if(drawings.length<2)return [];
 const stairs=drawings.map(stairFor),issues:string[]=[];
 stairs.forEach((stair,i)=>{if(!stair)issues.push(`${i===0?'Ground floor':`Floor ${i}`}: no stair fits the circulation zone. Reserve at least 2.20 × 4.08 m, in either orientation.`);});
 for(let i=1;i<stairs.length;i++){const lower=stairs[i-1],upper=stairs[i];if(lower&&upper&&((['x','y','w','h'] as const).some(k=>Math.abs(lower[k]-upper[k])>1e-6)||lower.rotated!==upper.rotated||lower.reverse!==upper.reverse))issues.push(`Floors ${i-1} and ${i}: stair flights and landings do not align.`);}
 return issues;
}

export function stairSymbol(stair:NonNullable<ReturnType<typeof stairFor>>,floorIndex:number,floorCount:number){
 const points=[stair.point(.5,.5),stair.point(.5,3.5),stair.point(1.7,3.5),stair.point(1.7,.5)];
 if(floorIndex===floorCount-1)points.reverse();
 const tip=points.at(-1)!,previous=points.at(-2)!,dx=tip.x-previous.x,dy=tip.y-previous.y,length=Math.hypot(dx,dy),ux=dx/length,uy=dy/length;
 return {points,arrow:[{x:tip.x-ux*.25-uy*.2,y:tip.y-uy*.25+ux*.2},tip,{x:tip.x-ux*.25+uy*.2,y:tip.y-uy*.25-ux*.2}]};
}
