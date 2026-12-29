import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults } from '../src/model.ts';
import { generate } from '../src/engine.ts';
import { boundary, importLegacy, quantities, validateModel } from '../src/buildingModel.ts';
import { applyOperations } from '../server/changes.ts';
import { indicativeResults } from '../src/disciplineModules.ts';
import { databaseConfig } from '../server/database.ts';
export function fixture(){return importLegacy({version:1,brief:{...defaults},proposals:[generate(defaults)[0]],selected:0});}
test('legacy import preserves geometry while separating floor and element identities',()=>{
 const m=fixture(),d=m.designs[0];assert.equal(d.floors.length,2);assert.equal(new Set(m.elements.map(e=>e.id)).size,m.elements.length);
 const rooms=m.elements.filter(e=>e.type==='room');assert.equal(rooms[0].legacyId,rooms[7].legacyId);assert.notEqual(rooms[0].id,rooms[7].id);assert.notEqual(rooms[0].floorId,rooms[7].floorId);assert.equal(m.briefValues.orientation.status,'unknown');assert.equal(m.briefValues.orientation.value,null);
});
test('partition edit coordinates adjacent rooms, walls and hosted openings on one floor',()=>{
 const m=fixture(),d=m.designs[0],f=d.floors[0],wall=m.elements.find(e=>e.type==='wall'&&e.legacyId?.endsWith('hall-l')&&e.floorId===f.id)!;
 assert.equal(wall.type,'wall');if(wall.type!=='wall')return;
 m.elements.push({id:crypto.randomUUID(),designId:d.id,floorId:f.id,locked:false,type:'door',wallId:wall.id,offset:.5,width:.8});validateModel(m);
 const result=applyOperations(m,d.id,[{kind:'move_partition',id:wall.id,position:wall.x+.2}]);
 assert.ok(result.effects.modified.length>=5);assert.deepEqual(result.model.elements.filter(e=>e.floorId!==f.id),m.elements.filter(e=>e.floorId!==f.id));
 const host=result.model.elements.find(e=>e.id===wall.id)!;assert.equal(host.type,'wall');if(host.type==='wall')assert.equal(host.x,wall.x+.2);
 assert.deepEqual(m.elements.find(e=>e.id===wall.id),wall);
});
test('locked adjacent rooms, infeasible edits and cross-design references cannot be accepted',()=>{
 const m=fixture(),d=m.designs[0],wall=m.elements.find(e=>e.type==='wall'&&e.legacyId?.endsWith('hall-l'))!;
 if(wall.type!=='wall')throw Error();const adjacent=m.elements.find(e=>e.id===wall.roomIds[0])!;adjacent.locked=true;
 assert.throws(()=>applyOperations(m,d.id,[{kind:'move_partition',id:wall.id,position:wall.x+.2}]),/protected/);
 assert.throws(()=>applyOperations(m,d.id,[{kind:'rename_room',id:crypto.randomUUID(),name:'No'}]),/not in this project/);
 adjacent.locked=false;assert.throws(()=>applyOperations(m,d.id,[{kind:'move_partition',id:wall.id,position:wall.x+30}]));
});
test('quantities sum actual independent floors and validate closed boundaries',()=>{
 const m=fixture(),d=m.designs[0],room=m.elements.find(e=>e.type==='room')!;if(room.type!=='room')throw Error();
 const before=quantities(m,d.id);room.w-=.1;room.boundary=boundary(room);
 assert.equal(quantities(m,d.id).area,Math.round((before.area-room.h*.1)*100)/100);
 room.boundary[4].x+=1;assert.throws(()=>validateModel(m),/boundary/);
});
test('geometry changes retain result origin and maturity and mark consumed results stale',()=>{
 const m=fixture(),d=m.designs[0],revision=crypto.randomUUID();m.results=indicativeResults(m,d.id,revision);
 const wall=m.elements.find(e=>e.type==='wall'&&e.legacyId?.endsWith('hall-l'))!;if(wall.type!=='wall')throw Error();
 const changed=applyOperations(m,d.id,[{kind:'move_partition',id:wall.id,position:wall.x+.1}]);
 assert.ok(changed.model.results.every(r=>r.freshness==='Reassessment needed'&&r.revisionId===revision&&r.maturity==='Concept'));
 const recalculated=applyOperations(changed.model,d.id,[{kind:'recalculate'}],revision);
 assert.ok(recalculated.model.results.every(r=>r.freshness==='Current'&&r.maturity==='Concept'));
});
test('new opening IDs are stable across preview and acceptance revalidation',()=>{
 const m=fixture(),d=m.designs[0],wall=m.elements.find(e=>e.type==='wall'&&e.legacyId?.endsWith('east'))!,ops=[{kind:'opening',wallId:wall.id,type:'window',offset:.3,width:.8}];
 assert.deepEqual(applyOperations(m,d.id,ops),applyOperations(m,d.id,ops));
});
test('database config requires server credentials and verifies TLS for Supabase',()=>{
 assert.throws(()=>databaseConfig({}),/DATABASE_URL/);
 const c=databaseConfig({DATABASE_URL:'postgresql://user:password@aws-1-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=disable'});
 assert.ok(c.ssl&&c.ssl.rejectUnauthorized);assert.ok(c.ssl&&c.ssl.ca);assert.doesNotMatch(c.connectionString,/sslmode/);
});
