import { addMissingWindows, assessWindows } from './windows.ts';
import { generatedFloorDrawings } from './floorOpenings.ts';
import { buildingAccess } from './access.ts';
import { connectGeneratedPlan } from './generatedAccess.ts';
import { stairFor } from './stairs.ts';
import { proposalSchema, briefSchema, isCommercialUse, type Brief, type Proposal, type Room, type Check } from './model.ts';
import { generateLibraryDesigns } from './designLibrary.ts';
export const round = (n:number) => Math.round(n*100)/100;
export const money = (n:number) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n);
export const envelope = (b:Brief) => ({x:b.side,y:b.rear,w:b.width-2*b.side,h:b.depth-b.front-b.rear});
export function geometryIssues(p:Proposal,b:Brief):string[] {
  const schema=proposalSchema.safeParse(p);if(!schema.success)return ['Invalid geometry: '+schema.error.issues[0].message];
  const e=envelope(b),issues:string[]=[];
  if(p.floorLayouts?.some(f=>f.floorIndex>=b.floors))issues.push('A floor layout lies outside the requested floor count.');
  const ids=[...p.rooms,...p.walls,...p.openings].map(o=>o.id);if(new Set(ids).size!==ids.length)issues.push('Object IDs must be unique.');
  if(e.w<4||e.h<6) issues.push('The assumed setbacks leave insufficient space for supported layouts.');
  for(const r of p.rooms){
    if(r.x<e.x-1e-7||r.y<e.y-1e-7||r.x+r.w>e.x+e.w+1e-7||r.y+r.h>e.y+e.h+1e-7)issues.push(`${r.name} is outside the assumed envelope.`);
    for(const s of p.rooms)if(s.id>r.id&&r.x<s.x+s.w-1e-7&&r.x+r.w>s.x+1e-7&&r.y<s.y+s.h-1e-7&&r.y+r.h>s.y+1e-7)issues.push(`${r.name} overlaps ${s.name}.`);
  }
  for(const w of p.walls){const ex=w.x+(w.vertical?0:w.length),ey=w.y+(w.vertical?w.length:0);if(Math.min(w.x,ex)<e.x-1e-7||Math.min(w.y,ey)<e.y-1e-7||Math.max(w.x,ex)>e.x+e.w+1e-7||Math.max(w.y,ey)>e.y+e.h+1e-7)issues.push('A wall is outside the assumed envelope.');}
  for(const o of p.openings){const w=p.walls.find(w=>w.id===o.wallId);if(!w||o.offset+o.width>w.length+1e-7)issues.push('An opening is detached or extends beyond its wall.');}
  for(let i=0;i<p.openings.length;i++)for(let j=i+1;j<p.openings.length;j++){const a=p.openings[i],c=p.openings[j];if(a.wallId===c.wallId&&a.offset<c.offset+c.width-1e-7&&a.offset+a.width>c.offset+1e-7)issues.push('Two openings overlap on the same wall.');}
  return [...new Set(issues)];
}
export function generate(b:Brief):Proposal[]{
 b=briefSchema.parse(b);const e=envelope(b);if(e.w<4||e.h<6)throw new Error('Reduce the assumed setbacks or increase the plot dimensions.');
 const classic:Proposal[]=(['economy','space','comfort'] as const).map((priority,i)=>{
   const w=e.w*[.82,1,.91][i],h=e.h*[.8,.95,.86][i], x=e.x+(e.w-w)/2,y=e.y;
   const cw=round(Math.min(b.floors>1?2.2:1.5,Math.max(b.floors>1&&w>=6?2.2:1,w*.17))), left=round((w-cw)*[.55,.6,.5][i]),right=w-left-cw, row=round(h/3);
   const commercial=isCommercialUse(b.use);
   const names=commercial?['Reception','Work area','Meeting room','Office','Pantry','Toilet']:['Living & dining','Bedroom 1','Bedroom 2','Bedroom 3','Kitchen','Bath'];
   const rooms:Room[]=[];
   for(let j=0;j<3;j++)for(let col=0;col<2;col++)rooms.push({id:`${priority}-room-${j*2+col}`,name:names[j*2+col],publicAccess:j===0&&col===0,kind:j===2?'wet':commercial?'work':j===0?'living':'bed',x:x+(col?left+cw:0),y:y+j*row,w:col?right:left,h:j===2?h-2*row:row});
   rooms.push({id:`${priority}-hall`,name:b.floors>1?'Stair / circulation reserve':'Circulation reserve',kind:'service',circulation:true,...(b.floors>1?{stairCore:true,stairReverse:true}:{}),x:x+left,y,w:cw,h});
   const walls=[{id:`${priority}-south`,x,y,length:w,vertical:false},{id:`${priority}-north`,x,y:y+h,length:w,vertical:false},{id:`${priority}-west`,x,y,length:h,vertical:true},{id:`${priority}-east`,x:x+w,y,length:h,vertical:true},{id:`${priority}-hall-l`,x:x+left,y,length:h,vertical:true},{id:`${priority}-hall-r`,x:x+left+cw,y,length:h,vertical:true}];
   for(let j=1;j<3;j++){walls.push({id:`${priority}-partition-l${j}`,x,y:y+j*row,length:left,vertical:false},{id:`${priority}-partition-r${j}`,x:x+left+cw,y:y+j*row,length:right,vertical:false});}
   return {id:priority,title:['Essential','Space maximizer','Balanced living'][i],priority,revision:1,rooms,walls,openings:[{id:`${priority}-entry`,wallId:`${priority}-north`,offset:round(left),width:Math.min(cw,1.2),kind:'door',entryGenerated:true},{id:`${priority}-window`,wallId:`${priority}-west`,offset:1,width:1.5,kind:'window'}]};
 });
 const proposals=[...(b.use==='House'?classic:[]).map(p=>addMissingWindows(connectGeneratedPlan(p,b.floors>1))),...generateLibraryDesigns(b)].filter(p=>{
  const access=buildingAccess(generatedFloorDrawings(p,b.floors));
  return access.connected===access.roomCount&&access.stairLinks===access.requiredStairLinks&&!access.issues.length&&generatedFloorDrawings(p,b.floors).every(f=>!assessWindows(f).issues.length);
 });
 if(!proposals.length)throw new Error('No supported layout can fit this use with shared circulation and stair access. Review the plot constraints or floor count.');
 for(const proposal of proposals)for(const drawing of generatedFloorDrawings(proposal,b.floors)){const issues=geometryIssues(drawing,b);if(issues.length)throw new Error(`Design ${proposal.title} could not be generated: ${issues[0]}`);}
 return proposals;
}
export function calculate(p:Proposal,b:Brief){
 const actual=generatedFloorDrawings(p,b.floors),rawArea=p.rooms.reduce((s,r)=>s+r.w*r.h,0),area=round(rawArea),rawTotal=actual.reduce((sum,f)=>sum+f.rooms.reduce((s,r)=>s+r.w*r.h,0),0),total=round(rawTotal),wet=actual.flatMap(f=>f.rooms).filter(r=>r.kind==='wet').length;
 const commercial=isCommercialUse(b.use);const people=Math.ceil(rawTotal/(commercial?10:25));
 const base=rawTotal*b.rate;
 const costs=[['Civil & structure',.52],['Finishes',.22],['Electrical allowance',.09],['Plumbing allowance',.07],['Mechanical allowance',.06],['Fire provision allowance',.04]].map(([label,part])=>({label:String(label),value:round(base*Number(part))}));
 const weeks=Math.ceil(12+rawTotal/35), stages=[['Site preparation',.08],['Foundation',.18],['Structure',.3],['Envelope & services',.22],['Finishes & commissioning',.22]] as const;
 let start=0; const schedule=stages.map(([label,f])=>{const duration=Math.max(1,Math.round(weeks*f)); const result={label,start,duration};start+=duration;return result;});
 return {area,total,coverage:round(rawArea/(b.width*b.depth)*100),far:round(rawTotal/(b.width*b.depth)),people,wet,water:people*(commercial?45:135),load:round(rawTotal*(commercial?80:45)/1000),cooling:round(rawTotal*.6/18),base,cost:round(base*1.1),costs,schedule,weeks:start,wallLength:round(actual.flatMap(f=>f.walls).reduce((s,w)=>s+w.length,0)),openingArea:round(actual.flatMap(f=>f.openings).reduce((s,o)=>s+o.width*(o.kind==='door'?2.1:1.2),0))};
}
export function checks(p:Proposal,b:Brief):Check[]{
 const issues=geometryIssues(p,b); return [
 {label:'Geometry integrity',status:issues.length?'fail':'pass',detail:issues.join(' ')||'No room overlap or envelope/opening violations in the supported geometry checks.'},
 {label:'Assumed setbacks',status:'unverified',detail:`Front ${b.front} m, rear ${b.rear} m, sides ${b.side} m are user assumptions, not verified legal minima.`},
 {label:'Land use & SJDA compatibility',status:'unverified',detail:'Parcel identity and applicable land-use status have not been verified.',source:'https://www.sjda.org/Lucc'},
 {label:'SMC jurisdiction & building rules',status:'unverified',detail:'Coordinates are user supplied. Current applicable FAR, coverage, height, parking and access rules require verification.',source:'https://www.siligurismc.in/building-department.php'},
 {label:'Structural safety',status:'unverified',detail:'Concept grid only. No soil data, seismic analysis, member design or stability certification.'},
 {label:'Fire & accessibility',status:'unverified',detail:'Schematic paths only. Exit widths, travel distance, accessibility and occupancy classification require professional review.'},
 {label:'Room connectivity & stair design',status:b.floors>1&&!stairFor(p)?'fail':'unverified',detail:b.floors>1?(stairFor(p)?'Concept stair fits: two 1 m flights, 18 risers over an assumed 3.2 m storey, 260 mm treads and 1 m landings. Floor alignment, room access, headroom, guarding and escape require review.':'No stair fits the circulation zone. Reserve at least 2.20 × 4.08 m, in either orientation. Upper-floor access is unresolved.'):'Single-storey plan. Door connectivity and access require review.'},
 {label:'Commercial feasibility',status:'unverified',detail:'Requirements, local rates, services and construction productivity are illustrative and unreviewed.'}
 ];
}
