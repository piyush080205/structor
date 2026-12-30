import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, buildingTypes } from '../src/model.ts';
import { generate } from '../src/engine.ts';
import { generatedFloorDrawing } from '../src/floorOpenings.ts';
import { doorConnections } from '../src/doorGraph.ts';
import { buildingAccess } from '../src/access.ts';
import { importLegacy, floorDrawing, validateModel } from '../src/buildingModel.ts';
import { applyOperations } from '../server/changes.ts';
import { exportData } from '../src/exports/data.ts';

function copiedLegacyEntry(floors=2){const brief={...defaults,floors},p=generate(brief)[0];for(const o of p.openings)delete o.entryGenerated;return importLegacy({version:1,brief,proposals:[p],selected:0});}
test('new G+1 and G+2 models have a ground entrance and no cloned upper-floor exterior doors',()=>{
 for(const use of buildingTypes)for(const floors of [1,2,3]){const brief={...defaults,use,floors},model=importLegacy({version:1,brief,proposals:generate(brief),selected:0});
  for(const d of model.designs){const drawings=d.floors.map(f=>floorDrawing(model,d.id,f.id));assert.ok(doorConnections(drawings[0]).some(c=>c.exterior),d.title);for(const upper of drawings.slice(1))assert.equal(doorConnections(upper).filter(c=>c.exterior).length,0,d.title);const access=buildingAccess(drawings);assert.equal(access.connected,access.roomCount);assert.equal(access.stairLinks,floors-1);assert.deepEqual(access.issues,[]);}
 }
});
test('floor instantiation preserves interior doors and windows without mutating the ground template',()=>{
 const p=generate(defaults)[0],before=JSON.stringify(p),upper=generatedFloorDrawing(p,1),exterior=new Set(doorConnections(p).filter(c=>c.exterior).map(c=>c.door.id));assert.ok(exterior.size);
 assert.equal(generatedFloorDrawing(p,0),p);assert.equal(JSON.stringify(p),before);assert.deepEqual(upper.rooms,p.rooms);assert.deepEqual(upper.walls,p.walls);assert.deepEqual(upper.openings,p.openings.filter(o=>!exterior.has(o.id)));
 assert.deepEqual(upper.openings.filter(o=>o.kind==='window'),p.openings.filter(o=>o.kind==='window'));
});
test('unmarked legacy material is preserved on import and unsupported upper doors are reported',()=>{
 const m=copiedLegacyEntry(),d=m.designs[0],drawings=d.floors.map(f=>floorDrawing(m,d.id,f.id));assert.equal(doorConnections(drawings[1]).filter(c=>c.exterior).length,1);
 const access=buildingAccess(drawings);assert.equal(access.unsupportedExteriorDoorCount,1);assert.ok(access.issues.some(s=>s.includes('no modelled receiving balcony')));assert.ok(m.issues.some(i=>i.message.includes('not ground-level exits')));
});
test('repair removes only copied upper entries, leaving the real ground entrance and room geometry intact',()=>{
 for(const floors of [2,3]){const m=copiedLegacyEntry(floors),d=m.designs[0],groundEntries=doorConnections(floorDrawing(m,d.id,d.floors[0].id)).filter(c=>c.exterior).map(c=>c.door.id),before=JSON.stringify(m),result=applyOperations(m,d.id,[{kind:'connect_access'}]);
  assert.equal(JSON.stringify(m),before);assert.equal(result.effects.removed.length,floors-1);assert.deepEqual(result.effects.modified,[]);assert.deepEqual(result.effects.added,[]);assert.ok(groundEntries.every(id=>result.model.elements.some(e=>e.id===id)));
  assert.deepEqual(result.model.elements.filter(e=>e.type==='room'||e.type==='wall'||e.type==='window'),m.elements.filter(e=>e.type==='room'||e.type==='wall'||e.type==='window'));
  const access=buildingAccess(d.floors.map(f=>floorDrawing(result.model,d.id,f.id)));assert.equal(access.unsupportedExteriorDoorCount,0);assert.equal(access.connected,access.roomCount);assert.equal(access.stairLinks,floors-1);assert.deepEqual(access.issues,[]);validateModel(JSON.parse(JSON.stringify(result.model)));
  assert.equal(applyOperations(result.model,d.id,[{kind:'connect_access'}]).effects.removed.length,0);
 }
});
test('user-edited upper exterior doors are preserved and remain under receiving-space review',()=>{
 const m=copiedLegacyEntry(),d=m.designs[0],door=doorConnections(floorDrawing(m,d.id,d.floors[1].id)).find(c=>c.exterior)!.door;
 const edited=applyOperations(m,d.id,[{kind:'opening',id:door.id,wallId:door.wallId,type:'door',offset:door.offset,width:door.width}]).model;
 const repaired=applyOperations(edited,d.id,[{kind:'connect_access'}]);assert.deepEqual(repaired.effects.removed,[]);assert.ok(repaired.model.elements.some(e=>e.id===door.id));assert.equal(buildingAccess(d.floors.map(f=>floorDrawing(repaired.model,d.id,f.id))).unsupportedExteriorDoorCount,1);
});
test('upper-door repair respects opening locks, host protection and preserved geometry',()=>{
 for(const protection of ['door','host','preserve']){const m=copiedLegacyEntry(),d=m.designs[0],door=doorConnections(floorDrawing(m,d.id,d.floors[1].id)).find(c=>c.exterior)!.door;
  if(protection==='door')m.elements.find(e=>e.id===door.id)!.locked=true;if(protection==='host')m.constraints.push({id:crypto.randomUUID(),text:'Protect upper wall',elementIds:[door.wallId]});
  const ops=protection==='preserve'?[{kind:'preserve',id:door.id,fields:['geometry']},{kind:'connect_access'}]:[{kind:'connect_access'}];assert.throws(()=>applyOperations(m,d.id,ops),/protected|preserved/);
 }
});
test('the saved export model uses the floor-specific door schedule and retains review warnings for user doors',()=>{
 const fresh=importLegacy({version:1,brief:defaults,proposals:[generate(defaults)[0]],selected:0}),d=fresh.designs[0],input={model:fresh,designId:d.id,floorId:d.floors[1].id,revisionId:'floor-entry-fixture'},data=exportData(input);
 assert.equal(doorConnections(data.floors[1].drawing).filter(c=>c.exterior).length,0);assert.equal(data.access.unsupportedExteriorDoorCount,0);
 const legacy=copiedLegacyEntry(),design=legacy.designs[0],old=exportData({...input,model:legacy,designId:design.id,floorId:design.floors[1].id});assert.ok(old.warnings.some(s=>s.includes('not ground-level exits')));
});
