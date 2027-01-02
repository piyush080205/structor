import {mepPrimitives,mepLayerColors} from './mep.ts';
import {mepStyle,mepSystems} from '../mepSchema.ts';
import { measuredItems } from '../professional.ts';
import { conceptNote, exportData, type ExportInput, type ExportData } from './data.ts';
import { planGeometry } from './geometry.ts';
export const escapeXml=(s:unknown)=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'�').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
const amount=(n:number)=>n.toLocaleString('en-IN',{maximumFractionDigits:2});
function text(x:number,y:number,value:unknown,size=3.2,extra=''){return `<text x="${x}" y="${y}" font-size="${size}" ${extra}>${escapeXml(value)}</text>`;}
function lines(value:string,max=48){const rows:string[]=[];for(const word of value.split(/\s+/)){if(rows.length&&`${rows.at(-1)} ${word}`.length<=max)rows[rows.length-1]+=' '+word;else rows.push(word);}return rows;}
export function frame(data:ExportData,title:string,page:number,total:number,body:string){
 return `<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 420 297"><rect width="420" height="297" fill="white"/><g font-family="Arial, sans-serif" fill="#263d31"><rect x="10" y="10" width="400" height="277" fill="none" stroke="#425b49" stroke-width=".3"/>
 ${text(17,20,'STRUCTOR | '+title,5,'font-weight="bold"')}${lines(data.model.brief.name+' | '+data.design.title,100).slice(0,2).map((s,i)=>text(17,27+i*4,s,3.5)).join('')}
 <path d="M 10 36 H 410 M 10 264 H 410" stroke="#425b49" stroke-width=".3"/>
 ${body}${text(17,271,conceptNote,3.3,'font-weight="bold"')}${text(17,277,'Revision: '+data.revisionId,2.8)}${text(17,283,'Generated: '+new Date().toISOString().slice(0,10)+' | Geometry in metres; costs in INR.',2.8)}${text(400,281,`${page} / ${total}`,3,'text-anchor="end"')}</g></svg>`;
}
export function planLayer(data:ExportData,f:ExportData['floors'][number],s:number,ox:number,oy:number,detail=false){
 const b=data.model.brief;
 const thickness=data.model.submission?.controls.find(c=>c.designId===data.design.id)?.wallThickness??.15;
  const palette:Record<string,string>={SITE:'#8c9687',ROOMS:'#a4ae9d',WALLS:'#33483a',DOORS:'#a57439',WINDOWS:'#327d95',STAIRS:'#79694b',DIMENSIONS:'#61705d',ANNOTATIONS:'#263d31',ACCESS:'#b45f42'};
  let body=`<g transform="translate(${ox} ${oy}) scale(${s})">`;
  for(const p of planGeometry(f.drawing,b,f.index,new Set(data.access.floors[f.index].disconnected.map(r=>r.id)))){
   if(detail&&(p.layer==='ANNOTATIONS'||p.layer==='SITE'||p.layer==='DIMENSIONS'))continue;
   const stroke=palette[p.layer];
   if(detail&&p.kind==='line'&&p.layer==='WALLS'){
    const coords=`x1="${p.x}" y1="${p.y}" x2="${p.x2}" y2="${p.y2}"`;
    body+=`<line ${coords} stroke="#152d33" stroke-width="${thickness}"/><line ${coords} stroke="#bac8c6" stroke-width="${.6*thickness}" stroke-dasharray=".09 .045"/>`;
    continue;
   }
   if(p.kind==='line')body+=`<line x1="${p.x}" y1="${p.y}" x2="${p.x2}" y2="${p.y2}" stroke="${stroke}" stroke-width="${p.layer==='WALLS'?.065:.025}"/>`;
   else if(p.kind==='rect')body+=`<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${detail&&p.layer==='ROOMS'?'#fbfcfa':p.fill??'none'}" stroke="${stroke}" stroke-width=".02"/>`;
   else{const room=f.drawing.rooms.find(r=>Math.abs(r.x+r.w/2-p.x)<1e-6&&p.y>=r.y&&p.y<=r.y+r.h),desired=(p.layer==='DIMENSIONS'?2.5:1.9)/s,height=room?Math.min(Math.max(p.height,desired),room.w*.9/Math.max(p.text.length*.5,1)):Math.max(p.height,desired);body+=text(p.x,p.y,p.text,height,'text-anchor="middle"');}
  }
  return body+'</g>';
}
export function drawingSheets(input:ExportInput){
 const data=exportData(input),b=data.model.brief;
 const architecture=data.floors.map(f=>{
  const denominator=[50,75,100,150,200,250,300,500].find(n=>(b.width+4)*1000/n<=270&&(b.depth+4)*1000/n<=210)??500,s=1000/denominator;
  const ox=18+(270-b.width*s)/2,oy=44+(210-b.depth*s)/2;
  let body=planLayer(data,f,s,ox,oy);

  body+=text(302,45,f.name,4,'font-weight="bold"')+text(302,52,`Elevation: ${f.elevation.toFixed(2)} m`)+text(302,59,`Scale 1:${denominator} at A3 (100%)`)+text(302,66,data.model.submission?.controls.find(c=>c.designId===data.designId)?`North bearing: ${data.model.submission.controls.find(c=>c.designId===data.designId)!.northDegrees}°`:'North orientation: not supplied',2.9)+text(302,73,`Plot: ${b.width} x ${b.depth} m`)+text(302,80,'ROOM AREAS (m²)',3.2,'font-weight="bold"');
  f.drawing.rooms.slice(0,13).forEach((r,i)=>{body+=text(302,87+i*8,r.name.length>35?r.name.slice(0,32)+'…':r.name,2.9)+text(398,87+i*8,(r.w*r.h).toFixed(2),2.9,'text-anchor="end"');});
  let y=198;const notes=[...(f.drawing.rooms.length>13?['Full room schedule: estimate export.']:[]),'Assumed setbacks; independent wall lines.','Room zones exclude wall thickness.',`Modelled room access: ${data.access.floors[f.index].connected}/${f.drawing.rooms.length}.`,'Red outlines: rooms without a route.','Stair access and headroom need review.',...data.warnings.filter(w=>w.startsWith(f.index===0?'Ground floor':`Floor ${f.index}`))];
  for(const note of notes)for(const row of lines(note,48)){if(y<=252){body+=text(302,y,row,2.7);y+=4;}}
  return frame(data,`FLOOR PLAN - ${f.name}`,f.index+1,data.floors.length*(data.mep?2:1),body);
 });
 if(!data.mep)return architecture;
 return [...architecture,...data.floors.map(f=>serviceSheet(data,f))];
}
export function serviceSheet(data:ExportData,f:ExportData['floors'][number],systems:readonly typeof mepSystems[number][]=mepSystems,title='MEP COORDINATION'){
  const b=data.model.brief;
  const s=Math.min(260/(b.width+2),205/(b.depth+2)),ox=18,oy=43;
  let body=`<g transform="translate(${ox} ${oy}) scale(${s})">`;
  for(const p of planGeometry(f.drawing,b,f.index)){if(p.kind==='line')body+=`<line x1="${p.x}" y1="${p.y}" x2="${p.x2}" y2="${p.y2}" stroke="#bdc6b9" stroke-width=".025"/>`;}
  for(const p of mepPrimitives(data.mep!,f.id,f.elevation,data.sizing)){if(!systems.some(system=>p.layer==="MEP_"+system.toUpperCase()))continue;const color=mepLayerColors[p.layer]??'#435347';if(p.kind==='line')body+=`<line x1="${p.x}" y1="${p.y}" x2="${p.x2}" y2="${p.y2}" stroke="${color}" stroke-width=".04"/>`;else if(p.kind==='rect')body+=`<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="white" stroke="${color}" stroke-width=".025"/>`;else body+=text(p.x,p.y,p.text,p.height,`fill="${color}"`);}
  body+='</g>'+text(302,45,f.name,4,'font-weight="bold"')+text(302,52,title,3.4,'font-weight="bold"');
  systems.forEach((system,i)=>{body+=text(302,65+i*8,mepStyle[system].label,3.2,`fill="${mepStyle[system].color}"`);});
  body+=text(302,130,'DB board | L light | S switch',2.8)+text(302,137,'SO socket | R riser | EF extract',2.8)+text(302,144,'AC indoor | ODU outdoor',2.8)+text(302,151,'SK sink | B basin | WC toilet',2.8);
  let y=166;for(const note of [data.sizing?'Calculated size schedule linked; unreviewed.':'All pipes, cables and ducts are unsized.',`${data.mep!.penetrations.length} service penetrations need review.`,`${data.mepReview!.disconnected.length} unconnected points; ${data.mepReview!.clashes.length} clearance conflicts.`,'Fixture positions and utility/outfall levels are assumed.','Slopes/elevations are in the saved Excel data.','Structural, electrical, hydraulic and ventilation design remain unverified.'])for(const row of lines(note,43)){body+=text(302,y,row,2.7);y+=4;}
  return frame(data,title+' - '+f.name,data.floors.length+f.index+1,data.floors.length*2,body);

}
export function estimateSheets(input:ExportInput){
 const data=exportData(input),e=data.estimate,rows=data.floors.flatMap(f=>f.drawing.rooms.map(r=>[f.name,r.name,r.w.toFixed(3),r.h.toFixed(3),(r.w*r.h).toFixed(2)]));
 const chunks=Array.from({length:Math.max(1,Math.ceil(rows.length/30))},(_,i)=>rows.slice(i*30,(i+1)*30)),pages:string[]=[];
 let body=text(20,47,'INDICATIVE AREA-BASED ESTIMATE',4,'font-weight="bold"');
 const summary=[['Modelled room-zone area',amount(data.totals.area)+' m²'],['User rate',amount(data.model.brief.rate)+' INR/m²'],['Base estimate',amount(e.base)+' INR'],...e.costs.map(c=>[c.label,amount(c.value)+' INR']),['Contingency (10%)',amount(e.base*.1)+' INR'],['Total estimate',amount(e.cost)+' INR'],['User budget',amount(data.model.brief.budget)+' INR'],['Budget balance',amount(data.model.brief.budget-e.cost)+' INR']];
 summary.forEach((row,i)=>{body+=text(20,57+i*9,row[0],3.4)+text(270,57+i*9,row[1],3.4,'text-anchor="end"');});
 const notes=['This is an area-based concept estimate, not a measured item-wise BOQ.','Discipline allocations are illustrative shares of the base estimate.','Land, taxes, fees, financing and exceptional ground works are excluded.','Costs use full-precision area; displayed room areas are rounded.','Additional measured work and beam calculations are in the Excel workbook.','Stair openings and wall thickness are not certified net/gross area deductions.',...data.warnings];
 let y=198;for(const note of notes)for(const row of lines(note,112)){if(y<=256){body+=text(20,y,row,3);y+=5;}}
 pages.push(frame(data,'ESTIMATE',1,chunks.length+1+(data.model.professional?.takeoffs.some(t=>t.designId===data.design.id)?1:0),body));
 chunks.forEach((chunk,index)=>{let b=text(20,47,'ROOM AREA SCHEDULE',4,'font-weight="bold"');const xs=[20,90,265,310,360];['Floor','Room','Width (m)','Depth (m)','Area (m²)'].forEach((s,i)=>b+=text(xs[i],57,s,3.2,'font-weight="bold"'));chunk.forEach((row,j)=>row.forEach((s,i)=>b+=text(xs[i],65+j*6,s.length>65?s.slice(0,62)+'…':s,2.9)));pages.push(frame(data,'AREA SCHEDULE',index+2,chunks.length+1+(data.model.professional?.takeoffs.some(t=>t.designId===data.design.id)?1:0),b));});
 const settings=data.model.professional?.takeoffs.find(t=>t.designId===data.design.id);
 if(settings){const bill=measuredItems(data.model,data.design.id,settings);let body=text(20,47,'MEASURED ITEMS - PARTIAL BILL',4,'font-weight="bold"');bill.items.forEach((r,i)=>{body+=text(20,60+i*15,r.name,3.3)+text(20,65+i*15,`${r.quantity.toFixed(3)} ${r.unit} | rate ${r.rate===null?'unpriced':amount(r.rate)+' INR'} | amount ${r.amount===null?'unpriced':amount(r.amount)+' INR'}`,3);});body+=text(20,132,`Priced subtotal only: ${amount(bill.pricedSubtotal)} INR; ${bill.unpriced} unpriced item(s).`,4);let y=145;for(const note of [bill.basis,'Rate source: '+bill.rateSource,...bill.missing,'Full measurement details and any saved beam calculations are in the Excel workbook.'])for(const row of lines(note,115)){body+=text(20,y,row,3);y+=5;}pages.push(frame(data,'MEASURED BILL',pages.length+1,pages.length+1,body));}
 return pages;
}
