import { addMissingWindows, assessWindows } from './windows.ts';
import type { Brief, Opening, Proposal, Room, Wall } from './model.ts';
import { connectGeneratedPlan } from './generatedAccess.ts';
import { generatedFloorDrawings } from './floorOpenings.ts';
import { buildingAccess } from './access.ts';
import { doorConnections, near } from './doorGraph.ts';

export const typologyCatalog=[
 {id:'house-court',title:'Courtyard family home',commercialTitle:'Courtyard family home',uses:['House'],description:'Living rooms face the entry; private bedrooms open from circulation around an open court.',minWidth:10,minDepth:15,referenceIds:['research-house-court']},
 {id:'house-garden',title:'L-shaped garden home',commercialTitle:'L-shaped garden home',uses:['House'],description:'A bedroom wing meets a living wing around an unbuilt garden. Upper floors have their own family program.',minWidth:10,minDepth:15,referenceIds:['research-house-court']},
 {id:'house-side',title:'Side-gallery family home',commercialTitle:'Side-gallery family home',uses:['House'],description:'Rooms open from a side gallery; the private stair has a clear landing and upper rooms have a separate program.',minWidth:8,minDepth:14,referenceIds:['research-house-court']},
 {id:'apartments-paired',title:'Paired one-bedroom apartments',commercialTitle:'Paired one-bedroom apartments',uses:['Apartments'],description:'Two self-contained apartments, each with its own foyer, living room, bedroom, kitchen and bath, share a stair lobby.',minWidth:8,minDepth:12,referenceIds:['research-apartment-core']},
 {id:'apartments-family',title:'Two family apartments',commercialTitle:'Two family apartments',uses:['Apartments'],description:'Two-bedroom flats have private circulation and an open-air light court between units.',minWidth:10,minDepth:14,referenceIds:['research-apartment-core']},
 {id:'apartments-mix',title:'Three-unit apartment mix',commercialTitle:'Three-unit apartment mix',uses:['Apartments'],description:'A compact rear unit and two deeper units have individual foyers off one shared stair lobby.',minWidth:10,minDepth:14,referenceIds:['research-apartment-core']},
 {id:'office-studio',title:'Open studio office',commercialTitle:'Open studio office',uses:['Office'],description:'A large work studio and reception use a side gallery; meeting and support rooms sit behind a cross corridor.',minWidth:9,minDepth:13,referenceIds:['research-office-zones']},
 {id:'office-suite',title:'Cellular office suite',commercialTitle:'Cellular office suite',uses:['Office'],description:'Enclosed offices and reception open from a central corridor with a separate rear meeting and services band.',minWidth:9,minDepth:13,referenceIds:['research-office-zones']},
 {id:'office-court',title:'Courtyard collaboration office',commercialTitle:'Courtyard collaboration office',uses:['Office'],description:'Team studios and breakout rooms surround a real open court; meeting and support rooms remain separate.',minWidth:10,minDepth:15,referenceIds:['research-office-zones','research-house-court']},
 {id:'restaurant-bistro',title:'Dining room with rear kitchen',commercialTitle:'Dining room with rear kitchen',uses:['Restaurant'],description:'Guest dining and toilets use public circulation; cooking, prep and dry storage use a rear staff passage and service entrance.',minWidth:9,minDepth:14,referenceIds:['research-restaurant-service']},
 {id:'restaurant-cafe',title:'Cafe and takeaway',commercialTitle:'Cafe and takeaway',uses:['Restaurant'],description:'A side kitchen and staff gallery serve cafe seating and a front takeaway counter, with a distinct service entry.',minWidth:11,minDepth:14,referenceIds:['research-restaurant-service']},
 {id:'retail-pair',title:'Independent shopfronts',commercialTitle:'Independent shopfronts',uses:['Shops'],description:'Two retail units have private access galleries and separate stock/service rooms off a common entrance lobby.',minWidth:8,minDepth:12,referenceIds:[]},
 {id:'retail-showroom',title:'Showroom and rear stock',commercialTitle:'Showroom and rear stock',uses:['Shops'],description:'A generous display floor uses guest circulation; stock, packing and staff support sit on a rear service passage.',minWidth:9,minDepth:14,referenceIds:[]},
 {id:'retail-court',title:'Courtyard retail gallery',commercialTitle:'Courtyard retail gallery',uses:['Shops'],description:'Display and consultation rooms face an open central court with shared circulation and separate support rooms.',minWidth:10,minDepth:15,referenceIds:[]},
] as const;

type Options=Pick<Room,'unitId'|'accessZone'|'circulation'|'publicAccess'|'stairCore'|'stairReverse'>;
type Entry={roomId:string;side:'left'|'right'|'front'|'rear';role:'main'|'service'};
class LayoutFitError extends Error {}
class Layout {
 rooms:Room[]=[];entries:Entry[]=[];
 id:string;brief:Brief;w:number;h:number;x:number;y:number;floor:number;
 constructor(id:string,brief:Brief,w:number,h:number,x:number,y:number,floor:number){this.id=id;this.brief=brief;this.w=w;this.h=h;this.x=x;this.y=y;this.floor=floor;}
 room(name:string,kind:Room['kind'],x:number,y:number,w:number,h:number,options:Partial<Options>={}){
  const r:Room={id:`${this.id}-room-${this.rooms.length}`,name,kind,x:this.x+x,y:this.y+y,w,h,circulation:false,stairCore:false,publicAccess:kind==='living',...options};this.rooms.push(r);return r;
 }
 hall(name:string,x:number,y:number,w:number,h:number,options:Partial<Options>={}){return this.room(name,'service',x,y,w,h,{circulation:true,...options});}
 core(x:number,y=0){return this.hall(this.brief.floors>1?'Stair / circulation reserve':'Entrance circulation',x,y,2.2,4.08,{stairCore:this.brief.floors>1,stairReverse:true});}
 entry(room:Room,side:Entry['side']='front',role:Entry['role']='main'){this.entries.push({roomId:room.id,side,role});}
}

/** Original room-boundary arrangement. Each wall is stored once and split at junctions. */
function boundaries(rooms:Room[],id:string):Wall[]{
 const lines=new Map<string,{vertical:boolean;edge:number;spans:[number,number][]}>();const key=(v:number)=>v.toFixed(7);
 for(const r of rooms)for(const [vertical,edge,a,b] of [[true,r.x,r.y,r.y+r.h],[true,r.x+r.w,r.y,r.y+r.h],[false,r.y,r.x,r.x+r.w],[false,r.y+r.h,r.x,r.x+r.w]] as [boolean,number,number,number][]){const k=`${vertical}:${key(edge)}`,line=lines.get(k)??{vertical,edge,spans:[]};line.spans.push([a,b]);lines.set(k,line);}
 const walls:Wall[]=[];for(const line of lines.values()){const cuts=[...new Set(line.spans.flat().map(key))].map(Number).sort((a,b)=>a-b);for(let i=1;i<cuts.length;i++){const a=cuts[i-1],b=cuts[i];if(b-a<.05||!line.spans.some(([lo,hi])=>lo<a+1e-6&&hi>b-1e-6))continue;walls.push({id:`${id}-wall-${walls.length}`,vertical:line.vertical,x:line.vertical?line.edge:a,y:line.vertical?a:line.edge,length:b-a});}}
 return walls;
}
function finish(layout:Layout,title:string,references:readonly string[]):Proposal{
 const p:Proposal={id:layout.id,title,priority:'comfort',revision:1,designFamily:layout.id,referenceIds:[...references],rooms:layout.rooms,walls:boundaries(layout.rooms,layout.id),openings:[]};
 for(const [index,entry] of layout.entries.entries()){
  const r=p.rooms.find(r=>r.id===entry.roomId)!,vertical=entry.side==='left'||entry.side==='right',edge=entry.side==='left'?r.x:entry.side==='right'?r.x+r.w:entry.side==='rear'?r.y:r.y+r.h;
  const candidates=p.walls.filter(w=>w.vertical===vertical&&near(vertical?w.x:w.y,edge)&&w.length>=1.08).sort((a,b)=>b.length-a.length);
  let found=false;for(const wall of candidates){const o:Opening={id:`${p.id}-entry-${index}`,wallId:wall.id,offset:(wall.length-1)/2,width:1,kind:'door',entryGenerated:true,entryRole:entry.role};const c=doorConnections({...p,openings:[o]})[0];if(c?.exterior&&c.adjacent[0].room.id===r.id){p.openings.push(o);found=true;break;}}
  if(!found)throw new LayoutFitError('This layout has no supported entrance segment.');
 }
 return addMissingWindows(connectGeneratedPlan(p,layout.brief.floors>1));
}
function publicProgram(l:Layout){const {w,h}=l,side=2.2,body=w-side,cross=1.2,cut=4.08,restaurant=l.brief.use==='Restaurant',retail=l.brief.use==='Shops',front=restaurant?3.5:retail?3:2.8,guestEnd=h-front-cross;
 l.core(body);const main=l.hall('Entry and stair gallery',body,cut,side,h-cut,{accessZone:'shared'});l.entry(main);
 const staff=l.hall(restaurant?'Staff service passage':'Rear support corridor',0,cut,body,cross,{accessZone:restaurant||retail?'staff':'shared'});if(restaurant||retail)l.entry(staff,'left','service');
 const names=restaurant?(l.floor===0?['Main kitchen','Food preparation','Dry store']:['Service pantry','Wash-up','Staff store']):retail?['Stock room','Packing room','Staff toilet']:['Meeting room','Pantry','Toilet'];
 const fractions=restaurant?[.5,.28,.22]:retail?[.62,.2,.18]:[.48,.26,.26];let x=0;for(let i=0;i<3;i++){l.room(names[i],i===2&&restaurant||retail&&i===1?'service':i===0&&!restaurant?'work':'wet',x,0,body*fractions[i],cut,{accessZone:restaurant||retail?'staff':'shared'});x+=body*fractions[i];}
 l.room(restaurant?(l.floor===0?'Main dining room':'Upper dining and events'):retail?'Showroom':'Open work studio',restaurant?'living':'work',0,cut+cross,body,guestEnd-cut-cross,{publicAccess:true,accessZone:restaurant||retail?'guest':'shared'});
 l.hall(restaurant?'Guest foyer':'Front cross corridor',0,guestEnd,body,cross,{accessZone:restaurant||retail?'guest':'shared'});
 l.room(restaurant?'Reception and waiting':retail?'Sales consultation':'Reception','work',0,h-front,body*.62,front,{publicAccess:true,accessZone:restaurant||retail?'guest':'shared'});
 l.room(restaurant?'Guest toilets':retail?'Customer support':'Quiet meeting room',restaurant?'wet':'work',body*.62,h-front,body*.38,front,{accessZone:restaurant||retail?'guest':'shared'});
}
function cellularOffice(l:Layout){const {w,h}=l,cw=2.2,left=(w-cw)/2,right=left+cw,cut=4.08,cross=1.2,start=cut+cross,height=(h-start)/2;
 l.core(left);const main=l.hall('Central office corridor',left,cut,cw,h-cut);l.entry(main);
 l.hall('Meeting cross corridor',0,cut,left,cross);l.hall('Support cross corridor',right,cut,w-right,cross);
 l.room('Conference room','work',0,0,left,cut);l.room('Pantry','wet',right,0,(w-right)/2,cut);l.room('Toilet','wet',right+(w-right)/2,0,(w-right)/2,cut);
 l.room('Office 1','work',0,start,left,height);l.room('Office 2','work',0,start+height,left,height);l.room('Office 3','work',right,start,w-right,height);l.room('Reception and waiting','work',right,start+height,w-right,height,{publicAccess:true});
}
function courtyard(l:Layout){const {w,h}=l,office=l.brief.use==='Office',retail=l.brief.use==='Shops',band=office?3:retail?3.3:3.6,c=1.2,wing=(w-Math.max(2.4,w*(office?.3:retail?.26:.23))-2*c)/2,top=4.08,mid=top+c,end=h-band-c,mh=end-mid;
 l.core(0);const topNames=office?['Conference room','Pantry','Toilet']:retail?['Stock room','Packing','Staff toilet']:['Kitchen','Utility','Bath'];let x=2.2;for(let i=0;i<3;i++){const width=(w-2.2)*[.5,.25,.25][i];l.room(topNames[i],i===0&&(office||retail)?'work':'wet',x,0,width,top);x+=width;}
 l.hall('Rear circulation',0,top,w,c);l.hall('Left courtyard gallery',wing,mid,c,mh);l.hall('Right courtyard gallery',w-wing-c,mid,c,mh);l.hall('Front courtyard gallery',0,end,w,c);
 const names=office?['Team studio A','Quiet studio','Team studio B','Project room']:retail?['Display gallery A','Consultation A','Display gallery B','Consultation B']:l.floor===0?['Bedroom 1','Study','Bedroom 2','Family room']:['Bedroom 3','Study','Bedroom 4','Family lounge'];
 for(let side=0;side<2;side++)for(let row=0;row<2;row++)l.room(names[side*2+row],office||retail?'work':/Bedroom/.test(names[side*2+row])?'bed':'living',side?w-wing:0,mid+row*mh/2,wing,mh/2,{publicAccess:office||retail});
 const lobby=l.hall('Entrance lobby',(w-2.2)/2,h-band,2.2,band);l.entry(lobby);
 l.room(office?'Reception':retail?'Welcome display':l.floor===0?'Living room':'Family lounge',office||retail?'work':'living',0,h-band,(w-2.2)/2,band,{publicAccess:true});
 l.room(office?'Breakout room':retail?'Customer lounge':l.floor===0?'Dining room':'Hobby room',office||retail?'work':'living',(w+2.2)/2,h-band,(w-2.2)/2,band,{publicAccess:true});
}
function gardenHouse(l:Layout){const {w,h}=l,wing=w*.47,c=1.2,front=4.2,end=h-front-c,mid=5.28,mh=end-mid;l.core(0);l.room('Bath','wet',2.2,0,wing-2.2,4.08);l.hall('Rear landing corridor',0,4.08,wing,c);l.hall('Bedroom gallery',wing-c,mid,c,mh);l.hall('Front distribution hall',0,end,w,c);
 l.room(l.floor===0?'Bedroom 1':'Bedroom 2','bed',0,mid,wing-c,mh/2);l.room(l.floor===0?'Study':'Bedroom 3',l.floor===0?'work':'bed',0,mid+mh/2,wing-c,mh/2);
 const lobby=l.hall('Entrance lobby',wing-c,h-front,c,front);l.entry(lobby);l.room(l.floor===0?'Living room':'Family lounge','living',0,h-front,wing-c,front);l.room(l.floor===0?'Kitchen and dining':'Study and hobby room',l.floor===0?'wet':'work',wing,h-front,w-wing,front);
}
function sideHouse(l:Layout){const {w,h}=l,body=w-2.2;l.core(body);const hall=l.hall('Side circulation gallery',body,4.08,2.2,h-4.08);l.entry(hall);const names=l.floor===0?['Bedroom 1','Bath','Kitchen','Living and dining']:['Bedroom 2','Bath','Bedroom 3','Family lounge'];const heights=[5.2,2.4,3.4,h-11];let y=0;for(let i=0;i<names.length;i++){l.room(names[i],/Bedroom/.test(names[i])?'bed':/Bath|Kitchen/.test(names[i])?'wet':'living',0,y,body,heights[i]);y+=heights[i];}
}
function verticalUnit(l:Layout,id:string,x:number,y:number,w:number,h:number,foyerAtRight:boolean,shop=false){const c=1.1,body=w-c,rx=foyerAtRight?x:x+c,fx=foyerAtRight?x+body:x;const options={unitId:id};l.hall(`${id} private foyer`,fx,y,c,h,options);const names=shop?[`${id} stock`,`${id} staff toilet`,`${id} sales floor`]:[`${id} bath`,`${id} kitchen`,`${id} bedroom`,`${id} living`],weights=shop?[.3,.2,.5]:[.15,.2,.3,.35];let cy=y;for(let i=0;i<names.length;i++){const kind:Room['kind']=shop?i===1?'wet':'work':i<2?'wet':i===2?'bed':'living';l.room(names[i],kind,rx,cy,body,h*weights[i],{...options,publicAccess:shop?i===2:i===3});cy+=h*weights[i];}}
function pairedUnits(l:Layout){const {w,h}=l,c=2.2,left=(w-c)/2;l.core(left);const hall=l.hall(l.brief.use==='Shops'?'Shared retail lobby':'Shared apartment lobby',left,4.08,c,h-4.08);l.entry(hall);verticalUnit(l,l.brief.use==='Shops'?'Shop A':'Unit A',0,0,left,h,true,l.brief.use==='Shops');verticalUnit(l,l.brief.use==='Shops'?'Shop B':'Unit B',left+c,0,left,h,false,l.brief.use==='Shops');}
function familyUnit(l:Layout,id:string,x:number,y:number,w:number,h:number){const c=1.1,body=w-c,row=(h-c)/2,options={unitId:id};l.hall(`${id} entrance foyer`,x+body,y,c,h,options);l.hall(`${id} private distribution`,x,y+row,body,c,options);const names=[`${id} living`,`${id} bedroom 1`,`${id} bedroom 2`,`${id} kitchen`,`${id} bath`,`${id} utility`];for(let r=0;r<2;r++)for(let col=0;col<3;col++){const i=r*3+col;l.room(names[i],i===0?'living':i<3?'bed':i===5?'service':'wet',x+col*body/3,y+r*(row+c),body/3,row,options);}}
function familyApartments(l:Layout){const {w,h}=l,body=w-2.2;l.core(body);const hall=l.hall('Shared access gallery',body,4.08,2.2,h-4.08);l.entry(hall);const court=1.8,unitH=(h-court)/2;familyUnit(l,'Unit A',0,0,body,unitH);familyUnit(l,'Unit B',0,unitH+court,body,unitH);}
function mixedApartments(l:Layout){const {w,h}=l,cut=4.08,c=1.2;l.core(0);const common=l.hall('Shared stair lobby',0,cut,w,c);l.entry(common,'left');const a={unitId:'Unit A'},body=w-2.2;l.hall('Unit A private foyer',2.2,cut-1.1,body,1.1,a);let x=2.2;const names=['Unit A living','Unit A bedroom','Unit A kitchen','Unit A bath'];for(let i=0;i<4;i++){const width=body*[.3,.3,.2,.2][i];l.room(names[i],i===0?'living':i===1?'bed':'wet',x,0,width,cut-1.1,a);x+=width;}verticalUnit(l,'Unit B',0,cut+c,w/2,h-cut-c,true);verticalUnit(l,'Unit C',w/2,cut+c,w/2,h-cut-c,false);}
function cafe(l:Layout){const {w,h}=l,staffW=3.2,c=1.1,galleryX=staffW+c,guestX=galleryX+2.2,guestW=w-guestX;l.core(galleryX);const main=l.hall('Guest stair gallery',galleryX,4.08,2.2,h-4.08,{accessZone:'shared'});l.entry(main);const staff=l.hall('Staff circulation',staffW,0,c,h,{accessZone:'staff'});l.entry(staff,'front','service');l.hall('Guest washroom lobby',guestX,4.08,guestW,1.2,{accessZone:'guest'});
 const backNames=l.floor===0?['Cook line and prep','Dry store','Wash-up','Staff changing']:['Service pantry','Staff store','Wash-up','Staff changing'];let y=0;for(let i=0;i<4;i++){const depth=h*[.36,.2,.22,.22][i];l.room(backNames[i],i===1||i===3?'service':'wet',0,y,staffW,depth,{accessZone:'staff'});y+=depth;}
 l.room('Guest toilets','wet',guestX,0,guestW,4.08,{accessZone:'guest'});const front=3.6;l.room(l.floor===0?'Cafe seating':'Upper lounge seating','living',guestX,5.28,guestW,h-front-5.28,{accessZone:'guest',publicAccess:true});l.room('Takeaway and welcome counter','work',guestX,h-front,guestW,front,{accessZone:'guest',publicAccess:true});
}
function arrange(l:Layout,id:string){if(id==='house-court'||id==='office-court'||id==='retail-court')courtyard(l);else if(id==='house-garden')gardenHouse(l);else if(id==='house-side')sideHouse(l);else if(id==='apartments-paired'||id==='retail-pair')pairedUnits(l);else if(id==='apartments-family')familyApartments(l);else if(id==='apartments-mix')mixedApartments(l);else if(id==='office-suite')cellularOffice(l);else if(id==='restaurant-cafe')cafe(l);else publicProgram(l);}

/** Distinct original programs and topologies, screened before being offered. */
export function typedCandidates(brief:Brief):Proposal[]{
 const ew=brief.width-2*brief.side,eh=brief.depth-brief.front-brief.rear,result:Proposal[]=[];
 for(const meta of typologyCatalog.filter(d=>(d.uses as readonly string[]).includes(brief.use))){if(ew<meta.minWidth||eh<meta.minDepth)continue;const scale=meta.id.includes('court')?.96:meta.id.includes('garden')?.94:.98,w=ew*scale,h=eh*scale,x=brief.side+(ew-w)/2,y=brief.rear;
  try{const floors=Array.from({length:brief.floors},(_,floor)=>{const l=new Layout(meta.id,brief,w,h,x,y,floor);arrange(l,meta.id);if(l.rooms.some(r=>r.w<1||r.h<1||![r.x,r.y,r.w,r.h].every(Number.isFinite)))throw new LayoutFitError('Rooms cannot fit this site.');return finish(l,meta.title,meta.referenceIds);});
   const p:Proposal={...floors[0],...(floors.length>1?{floorLayouts:floors.slice(1).map((f,i)=>({floorIndex:i+1,rooms:f.rooms,walls:f.walls,openings:f.openings}))}:{})};
   result.push(p);
  }catch(error){if(!(error instanceof LayoutFitError))throw error;/* Only a known fit failure withholds a typology. Programming errors stay visible. */}
 }
 return result;
}

export function typedDesigns(brief:Brief):Proposal[]{return typedCandidates(brief).filter(p=>{const access=buildingAccess(generatedFloorDrawings(p,brief.floors));return access.connected===access.roomCount&&access.stairLinks===access.requiredStairLinks&&!access.issues.length&&generatedFloorDrawings(p,brief.floors).every(f=>!assessWindows(f).issues.length);});}
