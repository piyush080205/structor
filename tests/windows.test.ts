import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, buildingTypes, type Proposal } from '../src/model.ts';
import { generate, geometryIssues } from '../src/engine.ts';
import { generatedFloorDrawings } from '../src/floorOpenings.ts';
import { assessWindows, addMissingWindows, buildingWindows, windowConnections } from '../src/windows.ts';
import { floorDrawing, importLegacy, validateModel } from '../src/buildingModel.ts';
import { applyOperations } from '../server/changes.ts';
import { buildingAccess } from '../src/access.ts';
import { estimateWorkbook } from '../src/exports/excel.ts';
import { exportData } from '../src/exports/data.ts';
import { drawingSheets } from '../src/exports/sheets.ts';
import { planGeometry } from '../src/exports/geometry.ts';
import { assembleInstructionContext } from '../server/instructionContext.ts';
import { unzipSync, strFromU8 } from 'fflate';

function empty():Proposal{return {id:'windows',title:'Window fixture',priority:'comfort',revision:1,rooms:[],walls:[],openings:[]};}
function oldHouse(floors=2){const brief={...defaults,floors},p=generate(brief)[0];p.openings=p.openings.filter(o=>o.kind!=='window'||o.id==='economy-window');return importLegacy({version:1,brief,proposals:[p],selected:0});}

for(const use of buildingTypes)for(const floors of [1,2,3])test(`${use}, ${floors}: every offered room program has a real open-air window`,()=>{
 const brief={...defaults,use,floors},plans=generate(brief);assert.ok(plans.length);
 for(const p of plans){const drawings=generatedFloorDrawings(p,floors),coverage=buildingWindows(drawings);assert.equal(coverage.covered,coverage.roomCount,p.title);assert.deepEqual(coverage.issues,[]);
  for(const drawing of drawings){assert.deepEqual(geometryIssues(drawing,brief),[]);for(const c of windowConnections(drawing)){assert.ok(c.exposed&&c.room);assert.equal(c.touching.length,1);}}
  const access=buildingAccess(drawings);assert.equal(access.connected,access.roomCount);assert.equal(access.stairLinks,floors-1);
 }
});

test('classic house supplies all six rooms on each floor, preserving its existing window',()=>{
 const p=generate(defaults)[0],windows=p.openings.filter(o=>o.kind==='window');assert.equal(windows.length,6);
 assert.deepEqual(windows.find(o=>o.id==='economy-window'),{id:'economy-window',wallId:'economy-west',offset:1,width:1.5,kind:'window'});
 const data=buildingWindows(generatedFloorDrawings(p,2));assert.equal(data.covered,12);assert.equal(data.roomCount,12);
});

test('windows on an unsplit long wall stay within each actual room boundary',()=>{
 const p=empty();for(let i=0;i<3;i++)p.rooms.push({id:`r${i}`,name:`Bedroom ${i}`,kind:'bed',x:0,y:i*4,w:3,h:4});p.walls=[{id:'outer',x:0,y:0,length:12,vertical:true}];
 const result=addMissingWindows(p);assert.equal(result.openings.length,3);
 for(const [i,o] of result.openings.entries()){assert.ok(o.offset>=i*4+.1);assert.ok(o.offset+o.width<=(i+1)*4-.1);}
 assert.deepEqual(assessWindows(result).issues,[]);
});

test('an entrance on one part of a wall does not suppress a room window on its clear part',()=>{
 const p=empty();p.rooms=[{id:'r',name:'Living room',kind:'living',x:0,y:0,w:6,h:4}];p.walls=[{id:'front',x:0,y:4,length:6,vertical:false}];p.openings=[{id:'entry',kind:'door',wallId:'front',offset:2.5,width:1}];
 const result=addMissingWindows(p);assert.equal(result.openings.length,2);assert.deepEqual(result.openings[0],p.openings[0]);
 const o=result.openings[1];assert.ok(o.offset+o.width<=2.4||o.offset>=3.6);assert.equal(assessWindows(result).covered,1);
});

test('courtyard-facing windows count even when their wall is inside the overall bounding box',()=>{
 const p=empty();p.rooms=[{id:'left',name:'Bedroom',kind:'bed',x:0,y:0,w:3,h:6},{id:'top',name:'Kitchen',kind:'wet',x:3,y:0,w:4,h:2},{id:'bottom',name:'Living',kind:'living',x:3,y:4,w:4,h:2}];
 p.walls=[{id:'court',x:3,y:2,length:2,vertical:true}];p.openings=[{id:'court-window',wallId:'court',offset:.4,width:1.2,kind:'window'}];
 const c=windowConnections(p)[0];assert.equal(c.exposed,true);assert.equal(c.room?.id,'left');
});

test('partial opposing rooms, junctions and walls through a room cannot masquerade as open air',()=>{
 const p=empty();p.rooms=[{id:'a',name:'Bedroom',kind:'bed',x:0,y:0,w:3,h:5},{id:'b',name:'Store',kind:'service',x:3,y:2,w:2,h:2}];p.walls=[{id:'edge',x:3,y:0,length:5,vertical:true}];p.openings=[{id:'bad',wallId:'edge',offset:1.5,width:1,kind:'window'}];
 assert.equal(windowConnections(p)[0].exposed,false);const result=addMissingWindows(p);assert.equal(result.openings[0].id,'bad');for(const c of windowConnections(result).slice(1))assert.ok(c.exposed);
 p.walls=[{id:'cut',x:1,y:0,length:5,vertical:true}];p.openings=[{id:'inside',wallId:'cut',offset:1,width:1,kind:'window'}];assert.equal(windowConnections(p)[0].exposed,false);
});

test('an enclosed room is reported instead of receiving a fake window into its neighbours',()=>{
 const p=empty();p.rooms=[{id:'inner',name:'Enclosed bedroom',kind:'bed',x:2,y:2,w:2,h:2},{id:'left',name:'Left',kind:'work',x:0,y:0,w:2,h:6},{id:'right',name:'Right',kind:'work',x:4,y:0,w:2,h:6},{id:'top',name:'Top',kind:'work',x:2,y:0,w:2,h:2},{id:'bottom',name:'Bottom',kind:'work',x:2,y:4,w:2,h:2}];
 p.walls=[{id:'il',x:2,y:2,length:2,vertical:true},{id:'ir',x:4,y:2,length:2,vertical:true},{id:'it',x:2,y:2,length:2,vertical:false},{id:'ib',x:2,y:4,length:2,vertical:false}];
 const result=addMissingWindows(p);assert.equal(result.openings.length,0);const missing=assessWindows(result).missing.find(r=>r.id==='inner')!;assert.equal(missing.hasExposedWall,false);assert.match(assessWindows(result).issues[0],/layout change/);
});

test('coplanar duplicate hosts cannot hide a window/door collision',()=>{
 const p=empty();p.rooms=[{id:'r',name:'Living',kind:'living',x:0,y:0,w:6,h:4}];p.walls=[{id:'a',x:0,y:4,length:6,vertical:false},{id:'b',x:2,y:4,length:4,vertical:false}];p.openings=[{id:'door',kind:'door',wallId:'a',offset:2.5,width:1},{id:'window',kind:'window',wallId:'b',offset:.6,width:1}];
 const c=windowConnections(p)[0];assert.equal(c.exposed,false);assert.equal(c.reason,'Overlaps another opening');
 const result=addMissingWindows(p);assert.equal(result.openings.length,3);assert.equal(windowConnections(result).filter(c=>c.exposed).length,1);
});

test('clearance rules skip tiny fragments and do not move a customized opening',()=>{
 const p=empty();p.rooms=[{id:'r',name:'Room',kind:'work',x:0,y:0,w:1.3,h:3}];p.walls=[{id:'wall',x:0,y:0,length:1.3,vertical:false}];p.openings=[{id:'custom-door',kind:'door',wallId:'wall',offset:.2,width:.8}];const before=structuredClone(p);
 assert.deepEqual(addMissingWindows(p),before);assert.deepEqual(p,before);assert.equal(assessWindows(p).missing[0].hasExposedWall,true);
});

test('repair is deterministic, idempotent, saved per floor and adds windows without changing custom geometry',()=>{
 const model=oldHouse(3),d=model.designs[0],before=JSON.stringify(model),originalWindows=model.elements.filter(e=>e.type==='window');
 const a=applyOperations(model,d.id,[{kind:'repair_windows'}]),b=applyOperations(model,d.id,[{kind:'repair_windows'}]);assert.deepEqual(a,b);assert.equal(JSON.stringify(model),before);assert.equal(a.effects.added.length,15);assert.deepEqual(a.effects.modified,[]);assert.deepEqual(a.effects.removed,[]);
 assert.deepEqual(a.model.elements.filter(e=>e.type!=='window'),model.elements.filter(e=>e.type!=='window'));for(const w of originalWindows)assert.deepEqual(a.model.elements.find(e=>e.id===w.id),w);
 const restored=validateModel(JSON.parse(JSON.stringify(a.model))),windows=buildingWindows(d.floors.map(f=>floorDrawing(restored,d.id,f.id)));assert.equal(windows.covered,18);assert.deepEqual(windows.issues,[]);
 assert.ok(restored.elements.filter(e=>a.effects.added.includes(e.id)).every(e=>e.type==='window'&&e.windowGenerated));
 assert.equal(a.effects.before.area,a.effects.after.area);assert.equal(a.effects.before.cost,a.effects.after.cost);assert.ok(a.effects.after.openingArea>a.effects.before.openingArea);
 assert.deepEqual(applyOperations(restored,d.id,[{kind:'repair_windows'}]).effects.added,[]);assert.ok(!restored.issues.some(i=>i.message.startsWith('Window coverage:')));
});

test('repair skips protected walls and preserves locked existing windows and protection notes',()=>{
 for(const kind of ['lock','constraint'] as const){const model=oldHouse(1),d=model.designs[0];
  const walls=model.elements.filter(e=>e.type==='wall');if(kind==='lock')for(const w of walls)w.locked=true;else model.constraints.push({id:crypto.randomUUID(),text:'Keep external walls',elementIds:walls.map(w=>w.id)});
  const result=applyOperations(model,d.id,[{kind:'repair_windows'}]);assert.deepEqual(result.effects.added,[]);assert.deepEqual(result.model.elements,model.elements);assert.deepEqual(result.model.constraints,model.constraints);
 }
 const model=oldHouse(1),d=model.designs[0],window=model.elements.find(e=>e.type==='window')!;window.locked=true;const result=applyOperations(model,d.id,[{kind:'repair_windows'}]);assert.equal(result.effects.added.length,5);assert.deepEqual(result.model.elements.find(e=>e.id===window.id),window);
});

test('new internal, junction-straddling and conflicting windows are rejected without mutating the base model',()=>{
 const model=oldHouse(1),d=model.designs[0],original=JSON.stringify(model),partition=model.elements.find(e=>e.type==='wall'&&e.legacyId==='economy-hall-l')!;
 assert.throws(()=>applyOperations(model,d.id,[{kind:'opening',wallId:partition.id,type:'window',offset:1,width:1}]),/facing open air/);
 const west=model.elements.find(e=>e.type==='wall'&&e.legacyId==='economy-west')!,window=model.elements.find(e=>e.type==='window')!,room=model.elements.find(e=>e.type==='room')!;if(room.type!=='room')throw Error();
 assert.throws(()=>applyOperations(model,d.id,[{kind:'opening',id:window.id,wallId:west.id,type:'window',offset:room.h-.3,width:1}]),/facing open air/);
 assert.throws(()=>applyOperations(model,d.id,[{kind:'opening',wallId:west.id,type:'window',offset:1.1,width:.8}]),/overlaps another/);assert.equal(JSON.stringify(model),original);
});

test('manually relocated valid windows retain their exact width/offset and become user-owned',()=>{
 const model=oldHouse(1),d=model.designs[0],old=model.elements.find(e=>e.type==='window')!;if(old.type!=='window')throw Error();
 const changed=applyOperations(model,d.id,[{kind:'opening',id:old.id,wallId:old.wallId,type:'window',offset:1.123,width:.876}]).model;
 const repaired=applyOperations(changed,d.id,[{kind:'repair_windows'}]).model,window=repaired.elements.find(e=>e.id===old.id);assert.ok(window?.type==='window');assert.equal(window.offset,1.123);assert.equal(window.width,.876);assert.equal(window.windowGenerated,false);
});

test('new apartment light court and cafe facade expose the formerly enclosed rooms without changing access logic',()=>{
 const apt=generate({...defaults,use:'Apartments'}).find(p=>p.id==='apartments-family')!,units=['Unit A','Unit B'].map(id=>apt.rooms.filter(r=>r.unitId===id));
 const bottom=Math.max(...units[0].map(r=>r.y+r.h)),top=Math.min(...units[1].map(r=>r.y));assert.ok(Math.abs(top-bottom-1.8)<1e-6);assert.deepEqual(assessWindows(apt).missing,[]);
 const cafe=generate({...defaults,use:'Restaurant'}).find(p=>p.id==='restaurant-cafe')!,seating=cafe.rooms.find(r=>r.name==='Cafe seating')!;assert.equal(seating.x+seating.w,Math.max(...cafe.rooms.map(r=>r.x+r.w)));assert.ok(windowConnections(cafe).some(c=>c.exposed&&c.room?.id===seating.id));
});

test('exports include actual windows, saved floor geometry and unresolved coverage',async()=>{
 const before=oldHouse(2),d=before.designs[0],input={model:before,designId:d.id,floorId:d.floors[1].id,revisionId:'window-test'};
 assert.equal(exportData(input).windows.covered,2);assert.ok(exportData(input).warnings.some(s=>s.includes('no window')));
 const model=applyOperations(before,d.id,[{kind:'repair_windows'}]).model,after={...input,model},data=exportData(after),files=unzipSync(await estimateWorkbook(after));
 assert.equal(data.windows.covered,12);assert.match(strFromU8(files['xl/workbook.xml']),/Room windows/);assert.ok(Object.entries(files).some(([name,v])=>name.startsWith('xl/worksheets')&&strFromU8(v).includes('Window facing modelled open air')));
 for(const [i,f] of data.floors.entries()){const primitives=planGeometry(f.drawing,model.brief,i);assert.equal(primitives.filter(p=>p.kind==='line'&&p.layer==='WINDOWS').length,6);}
 assert.equal(drawingSheets(after).length,2);
});

test('fractional plots preserve exposed window coverage across all types',()=>{
 for(const use of buildingTypes)for(const width of [12.127,15.555,24.999])for(const depth of [19.127,28.999]){
  const brief={...defaults,use,width,depth,side:1.123,front:2.157,rear:1.333};for(const p of generate(brief)){const data=buildingWindows(generatedFloorDrawings(p,2));assert.equal(data.covered,data.roomCount,`${use}: ${p.id}`);assert.deepEqual(data.issues,[]);}
 }
});

test('bounded AI context identifies missing windows on the active floor without inventing locations',()=>{
 const model=oldHouse(2),d=model.designs[0],context=assembleInstructionContext(model,{baseRevision:crypto.randomUUID(),designId:d.id,floorId:d.floors[1].id,selectedIds:[],text:'Add a window to this room'});
 assert.equal(context.windowCoverage.length,1);assert.equal(context.windowCoverage[0].floorId,d.floors[1].id);assert.equal(context.windowCoverage[0].covered,1);assert.equal(context.windowCoverage[0].missing.length,5);assert.ok(context.program.constraints.some(s=>s.includes('Interior glazing')));
});
