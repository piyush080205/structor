import { typedDesigns, typologyCatalog } from './typedLayouts.ts';
import { connectGeneratedPlan } from './generatedAccess.ts';
import type { Brief, Opening, Proposal, Room, Wall } from './model.ts';

const legacyCatalog=[
 {id:'side-spine',title:'Side-corridor home',commercialTitle:'Side-corridor workspace',uses:['House','Apartments','Office','Shops'],description:'Rooms arranged beside a continuous side circulation strip.',minWidth:8,minDepth:8,referenceIds:['simple-house']},
 {id:'front-living',title:'Front living / private rear',commercialTitle:'Front reception / private rear',uses:['House','Apartments'],description:'A full-width public room faces the road, with private rooms behind.',minWidth:8,minDepth:9,referenceIds:['sample-home']},
 {id:'courtyard',title:'Courtyard house',commercialTitle:'Courtyard workplace',uses:['House','Apartments','Office','Shops'],description:'Built wings enclose an open central court; the court is excluded from room area.',minWidth:9,minDepth:10,referenceIds:['courtyard-layout']},
 {id:'l-wing',title:'L-wing garden home',commercialTitle:'L-wing workspace',uses:['House','Apartments','Office','Shops'],description:'Two connected wings leave an open garden or forecourt beside the building.',minWidth:8,minDepth:9,referenceIds:['sample-home']},
 {id:'twin-unit',title:'Twin-unit apartments',commercialTitle:'Twin-unit apartments',uses:['House','Apartments'],description:'Two compact dwelling zones share a central circulation reserve.',minWidth:10,minDepth:10,referenceIds:['riverside-apartments']},
 {id:'open-plan',title:'Open-plan workspace',commercialTitle:'Open-plan office',uses:['Office','Shops'],description:'A large flexible work area and reception share a rear service band.',minWidth:8,minDepth:8,referenceIds:['office-landscape']},
 {id:'cellular',title:'Cellular workspace',commercialTitle:'Cellular office',uses:['Office'],description:'Enclosed work rooms open from a cross-circulation band.',minWidth:8,minDepth:9,referenceIds:['office-landscape']},
 {id:'retail-frontage',title:'Retail frontage',commercialTitle:'Retail frontage and stock',uses:['Shops'],description:'Two road-facing retail zones with storage and wet services behind.',minWidth:8,minDepth:8,referenceIds:[]}
] as const;
export const designLibrary=[...legacyCatalog,...typologyCatalog] as const;
export function availableDesigns(brief:Brief){return typologyCatalog.filter(design=>(design.uses as readonly string[]).includes(brief.use));}
type Zone=[name:string,kind:Room['kind'],x:number,y:number,w:number,h:number];

/** Original normalized typologies, not extracted geometry from reference images. */
function zones(id:string,commercial:boolean,floors:number):Zone[]{
 const hall=floors>1?'Stair / circulation reserve':'Circulation reserve';
 const label=(house:string,work:string)=>commercial?work:house;
 switch(id){
  case 'side-spine':return [
   [label('Living & dining','Reception'),'living',0,.65,.8,.35],
   [label('Bedroom 1','Work area'),'bed',0,.35,.4,.3],
   [label('Bedroom 2','Meeting room'),'bed',.4,.35,.4,.3],
   [label('Bedroom 3','Office'),'bed',0,0,.4,.35],
   [label('Kitchen','Pantry'),'wet',.4,0,.25,.35],
   [label('Bath','Toilet'),'wet',.65,0,.15,.35],
   [hall,'service',.8,0,.2,1]
  ];
  case 'front-living':return [
   ['Living & dining','living',0,.7,1,.3],['Bedroom 1','bed',0,0,.5,.35],['Bedroom 2','bed',.5,0,.5,.35],
   ['Bedroom 3','bed',0,.35,.4,.2],['Kitchen','wet',.4,.35,.35,.2],['Bath','wet',.75,.35,.25,.2],
   [hall,'service',0,.55,1,.15]
  ];
  case 'courtyard':return [
   [label('Living & dining','Reception'),'living',0,.8,.65,.2],
   [label('Kitchen','Pantry'),'wet',.65,.8,.35,.2],
   [label('Bedroom 1','Work area'),'bed',0,.2,.3,.3],
   [label('Bedroom 2','Meeting room'),'bed',0,.5,.3,.3],
   [label('Bedroom 3','Office'),'bed',.7,.2,.3,.4],
   [label('Bath','Toilet'),'wet',.7,.6,.3,.2],
   [hall,'service',0,0,1,.2]
  ];
  case 'l-wing':return [
   [label('Bedroom 1','Office'),'bed',0,0,.4,.25],
   [label('Bedroom 2','Meeting room'),'bed',0,.25,.4,.25],
   [label('Kitchen','Pantry'),'wet',0,.5,.4,.2],
   [label('Living & dining','Work area'),'living',.4,.7,.4,.3],
   [label('Bath','Toilet'),'wet',.8,.7,.2,.3],
   [hall,'service',0,.7,.4,.3]
  ];
  case 'twin-unit':return [
   ['Unit A living','living',0,.6,.4,.4],['Unit A bedroom','bed',0,.25,.4,.35],
   ['Unit A kitchen / bath reserve','wet',0,0,.4,.25],
   ['Unit B living','living',.6,.6,.4,.4],['Unit B bedroom','bed',.6,.25,.4,.35],
   ['Unit B kitchen / bath reserve','wet',.6,0,.4,.25],
   [hall,'service',.4,0,.2,1]
  ];
  case 'open-plan':return [
   ['Open work area','work',0,.25,.8,.55],['Reception','work',0,.8,1,.2],
   ['Meeting room','work',0,0,.4,.25],['Pantry','wet',.4,0,.35,.25],
   ['Toilet','wet',.75,0,.25,.25],[hall,'service',.8,.25,.2,.55]
  ];
  case 'cellular':return [
   ['Office 1','work',0,0,.35,.4],['Office 2','work',.35,0,.35,.4],['Meeting room','work',.7,0,.3,.4],
   ['Reception','work',0,.6,.4,.4],['Office 3','work',.4,.6,.3,.4],
   ['Pantry','wet',.7,.6,.3,.2],['Toilet','wet',.7,.8,.3,.2],[hall,'service',0,.4,1,.2]
  ];
  case 'retail-frontage':return [
   ['Shop A','work',0,.4,.4,.6],['Shop B','work',.6,.4,.4,.6],
   ['Stock room','work',0,0,.6,.4],['Pantry','wet',.6,0,.2,.4],['Toilet','wet',.8,0,.2,.4],
   [hall,'service',.4,.4,.2,.6]
  ];
  default:throw new Error('Unknown design family.');
 }
}

/** Split coincident boundaries so shared walls have one ID and one geometry. */
function buildWalls(rooms:Room[],id:string):{walls:Wall[];openings:Opening[]}{
 const lines=new Map<string,{vertical:boolean;coordinate:number;intervals:[number,number][]}>();
 const key=(n:number)=>n.toFixed(7);
 for(const r of rooms)for(const [vertical,coordinate,start,end] of [
  [true,r.x,r.y,r.y+r.h],[true,r.x+r.w,r.y,r.y+r.h],
  [false,r.y,r.x,r.x+r.w],[false,r.y+r.h,r.x,r.x+r.w]
 ] as [boolean,number,number,number][]){
  const k=`${vertical}:${key(coordinate)}`,line=lines.get(k)??{vertical,coordinate,intervals:[]};
  line.intervals.push([start,end]);lines.set(k,line);
 }
 const walls:Wall[]=[],openings:Opening[]=[];
 const bottom=Math.max(...rooms.map(r=>r.y+r.h));let hasEntry=false;
 for(const line of lines.values()){
  const cuts=[...new Set(line.intervals.flat().map(key))].map(Number).sort((a,b)=>a-b);
  for(let i=1;i<cuts.length;i++){
   const start=cuts[i-1],end=cuts[i],length=end-start;
   if(length<.05-1e-6||!line.intervals.some(([a,b])=>a<=start+1e-6&&b>=end-1e-6))continue;
   const wall:Wall={id:`${id}-wall-${walls.length}`,x:line.vertical?line.coordinate:start,y:line.vertical?start:line.coordinate,length,vertical:line.vertical};walls.push(wall);
   const near=(a:number,b:number)=>Math.abs(a-b)<1e-6;
   const adjacent=rooms.filter(r=>line.vertical?(near(line.coordinate,r.x)||near(line.coordinate,r.x+r.w))&&start>=r.y-1e-6&&end<=r.y+r.h+1e-6:(near(line.coordinate,r.y)||near(line.coordinate,r.y+r.h))&&start>=r.x-1e-6&&end<=r.x+r.w+1e-6);
   if(length>=1.2&&(adjacent.length===2||(!hasEntry&&!line.vertical&&near(line.coordinate,bottom)))){
    openings.push({id:`${id}-door-${openings.length}`,wallId:wall.id,offset:(length-.9)/2,width:.9,kind:'door',...(adjacent.length===1?{entryGenerated:true}:{})});
    if(adjacent.length===1)hasEntry=true;
   }else if(adjacent.length===1&&line.vertical&&length>=1.5){
    openings.push({id:`${id}-window-${openings.length}`,wallId:wall.id,offset:(length-1)/2,width:1,kind:'window'});
   }
  }
 }
 return {walls,openings};
}

export function libraryCandidates(brief:Brief):Proposal[]{
 const width=brief.width-2*brief.side,depth=brief.depth-brief.front-brief.rear,commercial=brief.use==='Office'||brief.use==='Shops';
 return legacyCatalog.filter(d=>(d.uses as readonly string[]).includes(brief.use)).filter(d=>width>=d.minWidth&&depth>=d.minDepth).map(design=>{
  const scales:Record<string,[number,number]>={'side-spine':[.88,.9],'front-living':[.96,.88],courtyard:[.96,.96],'l-wing':[.96,.9],'twin-unit':[.98,.93],'open-plan':[.98,.92],cellular:[.93,.93],'retail-frontage':[1,.9]};
  const [sx,sy]=scales[design.id],w=width*sx,h=depth*sy,x=brief.side+(width-w)/2,y=brief.rear;
  const rooms=zones(design.id,commercial,brief.floors).map(([name,kind,rx,ry,rw,rh],index):Room=>({id:`${design.id}-room-${index}`,name,publicAccess:kind==='living'||name==='Reception'||name==='Open work area',...(kind==='service'?{circulation:true}:{}),...(brief.floors>1&&kind==='service'?{stairCore:true,stairReverse:true}:{}),kind:commercial&&(kind==='living'||kind==='bed')?'work':kind,x:x+rx*w,y:y+ry*h,w:rw*w,h:rh*h}));
  if(brief.floors>1&&design.id==='side-spine'){const core=rooms.find(r=>r.kind==='service')!,needed=2.2;if(core.w<needed){const factor=(w-needed)/(w-core.w);if(rooms.filter(r=>r!==core).every(r=>r.w*factor>=1)){for(const r of rooms.filter(r=>r!==core)){r.x=x+(r.x-x)*factor;r.w*=factor;}core.x=x+w-needed;core.w=needed;}}}
  return connectGeneratedPlan({id:design.id,title:commercial?design.commercialTitle:design.title,priority:'comfort',revision:1,designFamily:design.id,referenceIds:[...design.referenceIds],rooms,...buildWalls(rooms,design.id)},brief.floors>1);
 });
}

/** Do not offer layouts that need a private room to act as a corridor. */
export function generateLibraryDesigns(brief:Brief):Proposal[]{return typedDesigns(brief);}
