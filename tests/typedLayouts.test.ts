import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildingTypes, defaults, proposalSchema, type Proposal } from '../src/model.ts';
import { generate, geometryIssues, calculate } from '../src/engine.ts';
import { typedCandidates, typologyCatalog } from '../src/typedLayouts.ts';
import { generatedFloorDrawings } from '../src/floorOpenings.ts';
import { buildingAccess } from '../src/access.ts';
import { doorConnections } from '../src/doorGraph.ts';
import { isCirculation, canCrossAccessBoundary } from '../src/circulation.ts';
import { accessDoors } from '../src/generatedAccess.ts';
import { floorDrawing, importLegacy, validateModel } from '../src/buildingModel.ts';
import { parseProject } from '../src/projectEdits.ts';
import { stairFor } from '../src/stairs.ts';
import { applyOperations } from '../server/changes.ts';
import { assembleInstructionContext } from '../server/instructionContext.ts';
import { estimateWorkbook } from '../src/exports/excel.ts';
import { deriveIntelligence } from '../src/intelligence.ts';
import { designResearch } from '../src/designResearch.ts';
import { unzipSync, strFromU8 } from 'fflate';

for(const use of buildingTypes)for(const floors of [1,2,3])test(`${use}, ${floors}: all matching default programs fit, with actual per-floor access`,()=>{
 const brief={...defaults,use,floors},candidates=typedCandidates(brief),plans=generate(brief);
 assert.deepEqual(candidates.map(p=>p.id),typologyCatalog.filter(p=>(p.uses as readonly string[]).includes(use)).map(p=>p.id));
 assert.deepEqual(plans.filter(p=>p.designFamily).map(p=>p.id),candidates.map(p=>p.id));
 for(const p of plans){
  proposalSchema.parse(p);const drawings=generatedFloorDrawings(p,floors),a=buildingAccess(drawings);
  assert.equal(a.connected,a.roomCount,p.id);assert.equal(a.stairLinks,floors-1,p.id);assert.deepEqual(a.issues,[],p.id);
  for(const [i,drawing] of drawings.entries()){
   assert.deepEqual(geometryIssues(drawing,brief),[]);assert.ok(drawing.rooms.every(r=>r.w>=1&&r.h>=1));
   assert.equal(doorConnections(drawing).filter(d=>d.exterior).length,i===0?(use==='Restaurant'||p.id==='retail-showroom'?2:1):0,p.id);
   for(const c of doorConnections(drawing).filter(c=>c.internal))assert.ok(c.adjacent.some(r=>isCirculation(r.room))&&canCrossAccessBoundary(c.adjacent[0].room,c.adjacent[1].room));
  }
  const handTotal=drawings.flatMap(p=>p.rooms).reduce((s,r)=>s+r.w*r.h,0);
  assert.equal(calculate(p,brief).total,Math.round(handTotal*100)/100);
 }
});

test('different uses and alternatives have distinct normalized room arrangements, not name substitutions',()=>{
 const shapes=new Map<string,string>();
 for(const use of buildingTypes)for(const p of typedCandidates({...defaults,use})){
  const x=Math.min(...p.rooms.map(r=>r.x)),y=Math.min(...p.rooms.map(r=>r.y)),w=Math.max(...p.rooms.map(r=>r.x+r.w))-x,h=Math.max(...p.rooms.map(r=>r.y+r.h))-y;
  const signature=p.rooms.map(r=>[(r.x-x)/w,(r.y-y)/h,r.w/w,r.h/h].map(n=>n.toFixed(4)).join(',')).sort().join(';');
  assert.ok(!shapes.has(signature),`${p.id} duplicates ${shapes.get(signature)}`);shapes.set(signature,p.id);
 }
});

test('each apartment has its own complete program and exactly one shared entry per floor',()=>{
 for(const p of generate({...defaults,use:'Apartments',floors:3}))for(const drawing of generatedFloorDrawings(p,3)){
  const units=[...new Set(drawing.rooms.map(r=>r.unitId).filter(Boolean))];assert.equal(units.length,p.id==='apartments-mix'?3:2);
  for(const id of units){
   const rooms=drawing.rooms.filter(r=>r.unitId===id);for(const word of ['living','bedroom','kitchen','bath'])assert.ok(rooms.some(r=>r.name.includes(word)),`${p.id}: ${id} lacks ${word}`);
   const entries=doorConnections(drawing).filter(d=>d.internal&&d.adjacent.some(a=>a.room.unitId===id)&&d.adjacent.some(a=>!a.room.unitId));
   assert.equal(entries.length,1,`${p.id}: ${id}`);
   assert.ok(entries[0].adjacent.every(a=>isCirculation(a.room)&&!a.room.stairCore));
  }
  for(const c of doorConnections(drawing).filter(d=>d.internal)){
   const [a,b]=c.adjacent.map(a=>a.room);assert.ok(!a.unitId||!b.unitId||a.unitId===b.unitId);
  }
 }
});

test('restaurant staff rooms have staff access and cooking is not repeated on upper floors',()=>{
 for(const p of generate({...defaults,use:'Restaurant'})){
  const [ground,upper]=generatedFloorDrawings(p,2);
  assert.ok(ground.rooms.some(r=>/kitchen|Cook line/.test(r.name)));assert.ok(upper.rooms.some(r=>r.name==='Service pantry'));
  assert.ok(!upper.rooms.some(r=>/Main kitchen|Cook line/.test(r.name)));
  assert.deepEqual(doorConnections(ground).filter(c=>c.exterior).map(c=>c.door.entryRole).sort(),['main','service']);
  for(const drawing of [ground,upper]){
   assert.ok(!drawing.rooms.some(r=>r.kind==='bed'));
   for(const room of drawing.rooms.filter(r=>r.accessZone==='staff'&&!r.circulation)){
    const doors=doorConnections(drawing).filter(c=>c.internal&&c.adjacent.some(a=>a.room.id===room.id));assert.ok(doors.length>0);
    for(const c of doors){const other=c.adjacent.find(a=>a.room.id!==room.id)!.room;assert.equal(other.circulation,true);assert.equal(other.accessZone,'staff');}
   }
  }
 }
});

test('unrelated projected room edges cannot fragment a valid 1.1 m unit entrance',()=>{
 const p:Proposal={id:'projection',title:'Projection regression',priority:'comfort',revision:1,rooms:[
  {id:'hall',name:'Shared hall',kind:'service',circulation:true,x:0,y:0,w:2,h:1.1},
  {id:'foyer',name:'Private foyer',kind:'service',unitId:'A',circulation:true,x:2,y:0,w:2,h:1.1},
  {id:'irrelevant1',name:'Elsewhere 1',kind:'bed',x:10,y:.4,w:1,h:1},
  {id:'irrelevant2',name:'Elsewhere 2',kind:'bed',x:12,y:.8,w:1,h:1}],walls:[{id:'host',x:2,y:0,vertical:true,length:1.1}],openings:[]};
 const doors=accessDoors(p,false);assert.equal(doors.length,1);assert.equal(doors[0].width,.9);assert.equal(doorConnections({...p,openings:doors})[0].internal,true);
});

test('saved models preserve distinct floor programs, unit roles, references and aligned stair geometry',()=>{
 for(const use of buildingTypes)for(const p of typedCandidates({...defaults,use,floors:3})){
  const model=importLegacy({version:1,brief:{...defaults,use,floors:3},proposals:[p],selected:0}),saved=validateModel(JSON.parse(JSON.stringify(model))),d=saved.designs[0];
  assert.equal(d.designFamily,p.designFamily);assert.deepEqual(d.referenceIds,p.referenceIds);
  for(const ref of p.referenceIds??[]){const source=designResearch.find(s=>s.id===ref)!;assert.ok(saved.sources.some(s=>s.uri===source.sourceUrl&&s.title===source.title),ref);}
  const seen=new Set<string>();
  d.floors.forEach((floor,i)=>{const drawing=floorDrawing(saved,d.id,floor.id),source=generatedFloorDrawings(p,3)[i];
   assert.deepEqual(drawing.rooms.map(r=>[r.name,r.x,r.y,r.w,r.h,r.unitId,r.accessZone]),source.rooms.map(r=>[r.name,r.x,r.y,r.w,r.h,r.unitId,r.accessZone]));
   drawing.rooms.forEach(r=>{assert.ok(!seen.has(r.id));seen.add(r.id);});
   const a=stairFor(drawing)!,b=stairFor(floorDrawing(saved,d.id,d.floors[0].id))!;for(const key of ['x','y','w','h'] as const)assert.equal(a[key],b[key]);
  });
 }
 const p=typedCandidates(defaults).find(p=>p.id==='house-garden')!;assert.ok(p.rooms.some(r=>r.name==='Kitchen and dining'));assert.ok(p.floorLayouts![0].rooms.some(r=>r.name==='Study and hobby room'));
});

test('upper-floor quantities and room allowances use changed geometry rather than ground area times floors',()=>{
 const p=structuredClone(typedCandidates(defaults).find(p=>p.id==='house-garden')!),upper=p.floorLayouts![0],room=upper.rooms.find(r=>r.kind==='bed')!;
 const original=calculate(p,defaults),removedArea=.3*room.h;room.w-=.3;
 const wall=upper.walls[0];wall.length-=.2;
 const removedOpening=upper.openings.find(o=>o.kind==='window')!;upper.openings=upper.openings.filter(o=>o.id!==removedOpening.id);
 const after=calculate(p,defaults),data=deriveIntelligence(p,defaults);
 assert.equal(after.total,Math.round((original.total-removedArea)*100)/100);
 assert.ok(Math.abs(after.wallLength-(original.wallLength-.2))<1e-6);
 assert.ok(Math.abs(after.openingArea-(original.openingArea-removedOpening.width*1.2))<.011);
 const upperAllowance=data.mep.roomLoads.find(r=>r.sourceId===room.id&&r.name.startsWith('Floor 1'))!;
 assert.equal(upperAllowance.totalArea,Math.round(room.w*room.h*100)/100);assert.ok(data.mep.roomLoads.some(r=>r.name.includes('Study and hobby room')));
});

test('restaurant opening edits cannot bypass staff circulation to reach a kitchen directly',()=>{
 const brief={...defaults,use:'Restaurant' as const},p=generate(brief)[0],model=importLegacy({version:1,brief,proposals:[p],selected:0}),d=model.designs[0];
 const store=model.elements.find(e=>e.type==='room'&&e.name==='Dry store'&&e.floorId===d.floors[0].id)!;
 const stair=model.elements.find(e=>e.type==='room'&&e.stairCore&&e.floorId===d.floors[0].id)!;
 const host=model.elements.find(e=>e.type==='wall'&&e.roomIds.includes(store.id)&&e.roomIds.includes(stair.id))!;assert.ok(host);
 assert.throws(()=>applyOperations(model,d.id,[{kind:'opening',wallId:host.id,type:'door',offset:.1,width:.9}]),/guest\/staff access zone/);
});

test('malformed upper floors cannot hide behind a valid ground-floor import',()=>{
 const base={version:1 as const,brief:defaults,proposals:[typedCandidates(defaults)[0]],selected:0};
 const outside=structuredClone(base);outside.proposals[0].floorLayouts![0].rooms[0].x=100;assert.throws(()=>parseProject(outside),/outside/);assert.throws(()=>importLegacy(outside),/outside/);
 const duplicate=structuredClone(base);duplicate.proposals[0].floorLayouts!.push(duplicate.proposals[0].floorLayouts![0]);assert.throws(()=>parseProject(duplicate),/Duplicate/);
 const index=structuredClone(base);index.proposals[0].floorLayouts![0].floorIndex=2;assert.throws(()=>parseProject(index),/floor count/);assert.throws(()=>importLegacy(index),/floor count/);
});

test('private cross-unit doors are rejected by editing and program rules reach the AI context',()=>{
 const brief={...defaults,use:'Apartments' as const},p=generate(brief).find(p=>p.id==='apartments-mix')!,model=importLegacy({version:1,brief,proposals:[p],selected:0}),d=model.designs[0];
 const foyerB=model.elements.find(e=>e.type==='room'&&e.unitId==='Unit B'&&e.circulation&&e.floorId===d.floors[0].id)!;
 const foyerC=model.elements.find(e=>e.type==='room'&&e.unitId==='Unit C'&&e.circulation&&e.floorId===d.floors[0].id)!;
 const host=model.elements.find(e=>e.type==='wall'&&e.roomIds.includes(foyerB.id)&&e.roomIds.includes(foyerC.id))!;assert.ok(host);
 assert.throws(()=>applyOperations(model,d.id,[{kind:'opening',wallId:host.id,type:'door',offset:.1,width:.9}]),/private unit boundary/);
 const context=assembleInstructionContext(model,{baseRevision:crypto.randomUUID(),designId:d.id,floorId:d.floors[0].id,selectedIds:[foyerB.id],text:'Rename this room to Private foyer'});
 assert.equal(context.program.family,'apartments-mix');assert.ok(context.program.constraints.some(s=>s.includes('private unit foyer')));assert.equal(context.selected[0].type,'room');
 const renamed=applyOperations(model,d.id,[{kind:'rename_room',id:foyerB.id,name:'My foyer'}]).model;const r=renamed.elements.find(e=>e.id===foyerB.id);assert.ok(r?.type==='room'&&r.unitId==='Unit B'&&r.circulation);
});

test('Excel exports preserve unit identity, staff zones, actual upper programs and research links',async()=>{
 for(const use of ['Apartments','Restaurant'] as const){const brief={...defaults,use},p=generate(brief)[0],model=importLegacy({version:1,brief,proposals:[p],selected:0}),d=model.designs[0];
  const files=unzipSync(await estimateWorkbook({model,designId:d.id,floorId:d.floors[0].id,revisionId:crypto.randomUUID()})),rooms=strFromU8(files['xl/worksheets/sheet2.xml']),meta=strFromU8(files['xl/worksheets/sheet4.xml']);
  assert.match(rooms,/Access zone/);assert.ok(meta.includes(p.designFamily!));assert.ok(meta.includes('https://www.archdaily.com/'));
  if(use==='Apartments')assert.match(rooms,/Unit A/);else{assert.match(rooms,/staff/);assert.match(rooms,/Service pantry/);}
 }
});

test('unsupported plots fail explicitly for every use instead of silently relabelling a generic plan',()=>{
 for(const use of buildingTypes)assert.throws(()=>generate({...defaults,use,width:8,depth:12}),/No supported layout/);
 for(const use of buildingTypes)for(const width of [12.127,15.555,24.999])for(const depth of [19.127,28.999]){
  const brief={...defaults,use,width,depth,side:1.123,front:2.157,rear:1.333};
  const matching=typedCandidates(brief);for(const p of matching)for(const drawing of generatedFloorDrawings(p,brief.floors))assert.deepEqual(geometryIssues(drawing,brief),[]);
  const plans=generate(brief);for(const p of plans){const a=buildingAccess(generatedFloorDrawings(p,brief.floors));assert.equal(a.connected,a.roomCount);assert.deepEqual(a.issues,[]);}
 }
});
