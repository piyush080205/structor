import {zipSync} from 'fflate';
import {PDFDocument} from 'pdf-lib';
import {currentEngineering} from './currentEngineering.ts';
import {columnConflicts,frameGrid,proposeColumns} from '../engineering/placement.ts';
import {exportData,safeName,type ExportInput,type ExportData} from './data.ts';
import {drawingSheets,estimateSheets,escapeXml,frame,planLayer,serviceSheet} from './sheets.ts';
import {submissionDrawingSheets,reinforcementDetailSheets} from './submissionPackage.ts';
import {appendSheet} from './vector.ts';
import {issueSet} from './setLayout.ts';
import {box,bubble,line,dimensions,detailPlan,openingSheets,roofSheet,txt,type Sheet} from './drafting.ts';


type Floor=ExportData['floors'][number];
const label=(x:number,y:number,value:string,size=3.4)=>
 `<text x="${x}" y="${y}" font-size="${size}">${escapeXml(value)}</text>`;

function details(data:ExportData){
 const {model,design,floors}=data;
 const {structure,staleFrame}=currentEngineering(model,design.id);
 const saved=structure?.input;
 const thickness=model.submission?.controls.find(c=>c.designId===design.id)?.wallThickness;
 const depth=saved?.columnDepth??.3,width=saved?.columnWidth??.3;
 const placement=proposeColumns(model,design.id,depth,width);
 const grid=saved??placement.options[0];
 const rooms=floors.flatMap(f=>f.drawing.rooms);
 if(!rooms.length)throw Error('Add rooms before generating detailed sheets.');
 // Preserve a common origin and scale across floors and structural overlays.
 const xs=grid?.gridX??[],ys=grid?.gridY??[];
 const left=Math.min(...xs,...rooms.map(r=>r.x)),top=Math.min(...ys,...rooms.map(r=>r.y));
 const w=Math.max(...xs,...rooms.map(r=>r.x+r.w))-left;
 const h=Math.max(...ys,...rooms.map(r=>r.y+r.h))-top;
 const scale=[50,75,100,125,150,200,250,300,500].find(n=>w*1000/n<=232&&h*1000/n<=182)??500;
 const s=1000/scale,ox=151-(left+w/2)*s,oy=151-(top+h/2)*s;
 const mesh=frameGrid(xs,ys,floors.map(f=>f.drawing));
 function sheet(f:Floor,structural:boolean):Sheet{
  const title=(structural?'Column and beam layout':'Detailed plan')+' - '+f.name;
  let body=structural?planLayer(data,f,s,ox,oy,true):detailPlan(data,f,s,ox,oy);
  const notes=[`Scale 1:${scale} at A3 (100%)`,'Room sizes and grid locations in m','Blue lines mark windows.',thickness?'Wall thickness '+Math.round(1000*thickness)+' mm (input)':'Wall thickness 150 mm assumed.'];
  if(structural&&grid){
   let beams=0,conflicts=0;
   let lines='',points='',marks='';
   for(const [i,x] of xs.entries())for(const [j,y] of ys.entries()){
    if(!mesh.column(i,j))continue;
    const issues=columnConflicts(placement.floors[f.index],x,y,depth,width);
    conflicts+=issues.length;
    const level=f.index+1;
    const tag=(a:number,b:number,id:string)=>box(a-5,b-1.6,10,3.2)+txt(a,b+.7,id,2.05,'middle','#66441e',true);
    marks+=tag(ox+x*s+5,oy+y*s+2.8,`C${level}-${i}-${j}`);
    if(mesh.beamX(i,j)){marks+=tag(ox+(x+xs[i+1])*s/2,oy+y*s,`BX${level}-${i}-${j}`);lines+=`M${x} ${y}H${xs[i+1]}`;beams++;}
    if(mesh.beamY(i,j)){marks+=tag(ox+x*s,oy+(y+ys[j+1])*s/2,`BY${level}-${i}-${j}`);lines+=`M${x} ${y}V${ys[j+1]}`;beams++;}
    points+=`<rect x="${x-depth/2}" y="${y-width/2}" width="${depth}" height="${width}" fill="${issues.length?'#cf2020':'#994719'}"/>`;
   }
   body+=`<g transform="translate(${ox} ${oy}) scale(${s})"><path d="${lines}" stroke="#70421c" stroke-width=".07" stroke-dasharray=".24 .12" fill="none"/>${points}</g>`;
   for(const x of xs)body+=line(ox+x*s,53,ox+x*s,251,'#85938f',.15,'4 1 1 1');
   for(const y of ys)body+=line(21,oy+y*s,285,oy+y*s,'#85938f',.15,'4 1 1 1');
   body+=marks+dimensions(xs,ox,s,259)+dimensions(ys,oy,s,285,true);

   xs.forEach((x,i)=>body+=bubble(ox+x*s,46,String.fromCharCode(65+i))+txt(ox+x*s,52,String(+x.toFixed(3)),2.5,'middle'));
   ys.forEach((y,j)=>body+=bubble(16,oy+y*s,String(j+1))+txt(16,oy+y*s+6,String(+y.toFixed(3)),2.5,'middle'));
   notes.push(saved?'Saved structural grid':'Automatic proposal for review',
    `${mesh.count} columns / ${beams} beams`,`Column X × Y: ${depth} × ${width} m`,
    'Plot coordinates in m. Chains in mm.','Dashed lines indicate beam axes.',
    `${conflicts} placement conflicts on this floor.`,'Red columns require review.',
    `${mesh.partial} partial bays across all floors.`,
    'Verify spans, loads and foundations.');
   if(staleFrame)notes.push('Previous grid is stale and excluded.');
  }else if(structural){
   notes.push('No feasible automatic grid.','Review the footprint and solver limits.');
  }else{
   notes.push(`${f.drawing.rooms.length} spaces`,`Room area: ${f.drawing.rooms.reduce((a,r)=>a+r.w*r.h,0).toFixed(2)} m²`,
    'Dimensions on chains in mm.',
    'Door swings are indicative.',
    'Confirm hinge side and clearances.',
    'D = door    W = window',
    'Opening schedule A-4'+String(f.index+1).padStart(2,'0'),
    'Sections A-301 and A-302',
    'Red outlines indicate access issues.');
  }
  if(structural&&saved)notes.push('Beam width × depth: '+saved.beamWidth+' × '+saved.beamDepth+' m');
  body+=label(297,54,structural?'FRAME STUDY':'PLAN KEY',5);
  notes.forEach((note,i)=>body+=label(297,67+i*9,note));
  return {title,svg:frame(data,title,1,1,body)};
 }
 function foundation():Sheet|undefined{
  if(!saved)return;
  const title='Footing layout and typical section';
  const {footingWidth:w,footingDepth:h,footingThickness:d}=saved;
  const k=Math.min(240/data.model.brief.width,190/data.model.brief.depth);
  const X=(x:number)=>22+x*k,Y=(y:number)=>51+y*k;
  let body=box(X(0),Y(0),k*data.model.brief.width,k*data.model.brief.depth,'white','#78938b');
  xs.forEach((x,i)=>ys.forEach((y,j)=>{
   if(!mesh.column(i,j))return;
   body+=box(X(x-w/2),Y(y-h/2),w*k,h*k,'#dbe9e5','#18383b')+
    box(X(x-depth/2),Y(y-width/2),depth*k,width*k,'#18383b')+
    txt(X(x),Y(y)+h*k/2+3,'F-0:'+i+':'+j,2.4,'middle');
  }));
  const a=Math.min(85/w,35/d);
  body+=txt(296,60,'TYPICAL PAD   /   SCHEMATIC',4)+box(345-w*a/2,109,w*a,d*a,'#dbe9e5','#18383b')+
   box(345-depth*a/2,78,depth*a,31,'#b9caca','#18383b')+
   txt(296,159,'Pad X × Y: '+w+' × '+h+' m')+txt(296,168,'Thickness: '+d+' m')+
   txt(296,177,'Soil reference: '+saved.soilReference.slice(0,34))+
   txt(296,198,'Review pressure, uplift and overlap.')+txt(296,207,'Confirm founding depth and steel.')+
   txt(296,216,'See engineering report for checks.');
  return {title,code:'S-201',svg:frame(data,title,1,1,body)};
 }
 return {saved,sheet,foundation};
}

export function allDrawingSheets(input:ExportInput):Sheet[]{
 const data=exportData(input),{model,design,floors,revisionId}=data;
 const [site,...views]=submissionDrawingSheets(model,design.id,revisionId);
 const plans=drawingSheets(input),estimates=estimateSheets(input);
 const {sheet,saved,foundation}=details(data);
 const pages:Sheet[]=[{title:'Site plan',code:'A-001',svg:site}];
 for(const f of floors){
  pages.push({title:'Floor plan - '+f.name,code:'A-00'+(f.index+2),svg:plans[f.index]},
   {...sheet(f,false),code:'A-'+(101+f.index)},
   {title:'Furniture - '+f.name,code:'A-'+(111+f.index),svg:views[5+f.index]});
 }
 pages.push(roofSheet(data));
 const names=['Front elevation','Rear elevation','Left elevation','Right elevation','Section A-A'];
 names.forEach((title,i)=>pages.push({title,code:i===4?'A-301':'A-'+(201+i),svg:views[i]}));
 pages.push({title:'Section B-B',code:'A-302',svg:views.at(-1)!});
 for(const f of floors)pages.push(...openingSheets(data,f));
 for(const f of floors)pages.push({...sheet(f,true),code:'S-'+(101+f.index)});
 const pads=foundation();
 if(pads)pages.push(pads);
 if(saved)reinforcementDetailSheets(model,design.id,revisionId).forEach((svg,i)=>
  pages.push({title:'Reinforcement details '+(i+1),code:'S-'+(301+i),svg}));
 plans.slice(floors.length).forEach((svg,i)=>pages.push({title:'MEP - '+floors[i].name,code:'M-'+(101+i),svg}));
 if(data.mep){
  const groups=[
   ['E','Electrical',['electrical']],
   ['P','Water and drainage',['water','drainage','vent']],
   ['H','Cooling and exhaust',['cooling','condensate','exhaust']]
  ] as const;
  for(const f of floors)for(const [prefix,title,systems] of groups){
   if(!systems.some(s=>data.mep!.nodes.some(n=>n.system===s&&n.floorId===f.id)||
    data.mep!.routes.some(r=>r.system===s&&r.floorId===f.id)))continue;
   pages.push({title:title+' - '+f.name,code:prefix+'-'+(101+f.index),svg:serviceSheet(data,f,systems,title.toUpperCase())});
  }
 }
 estimates.slice(1).forEach((svg,i)=>pages.push({title:svg.includes('MEASURED ITEMS')?'Measured items':'Room area schedule',code:'Q-'+(101+i),svg}));
 pages.push({title:'Cost estimate',code:'Q-201',svg:estimates[0]});
 return issueSet(data,pages);
}

// Render sequentially to bound canvas memory on multi-storey projects.
export async function drawingPackage(input:ExportInput,zip:boolean){
 const sheets=allDrawingSheets(input);
 const combined=await PDFDocument.create();
 combined.setTitle(input.model.brief.name+' - All drawings');
 const files:Record<string,Uint8Array>={};
 for(const [i,{title,svg}] of sheets.entries()){
  const doc=zip?await PDFDocument.create():combined;
  if(zip)doc.setTitle(title);
  await appendSheet(doc,svg);
  if(zip)files[String(i+1).padStart(2,'0')+'-'+sheets[i].code+'-'+safeName(title)+'.pdf']=await doc.save();
 }
 const bytes=zip?zipSync(files,{level:0}):await combined.save();
 return new Blob([new Uint8Array(bytes).buffer],{type:zip?'application/zip':'application/pdf'});
}
