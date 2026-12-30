import { generatedFloorDrawings } from '../src/floorOpenings.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, buildingTypes } from '../src/model.ts';
import { generate } from '../src/engine.ts';
import { buildingAccess } from '../src/access.ts';
import { doorConnections } from '../src/doorGraph.ts';
import { stairFor, stairSymbol } from '../src/stairs.ts';
import { floorDrawing, importLegacy } from '../src/buildingModel.ts';
import { applyOperations } from '../server/changes.ts';
for(const use of buildingTypes)for(const floors of [1,2,3])test(`${use}: ${floors}-floor templates connect actual room centres and stairs`,()=>{
 for(const p of generate({...defaults,use,floors})){const a=buildingAccess(generatedFloorDrawings(p,floors));assert.equal(a.connected,a.roomCount,p.title);assert.equal(a.stairLinks,floors-1,p.title);assert.deepEqual(a.issues,[],p.title);assert.match(a.headroom,/Unverified/);}
});
test('upper-floor exterior doors do not substitute for a ground-floor exit',()=>{
 const ground=generate(defaults)[0],upper=structuredClone(ground);const ids=new Set(doorConnections(ground).filter(d=>d.exterior).map(d=>d.door.id));ground.openings=ground.openings.filter(o=>!ids.has(o.id));const a=buildingAccess([ground,upper]);assert.equal(a.connected,0);assert.equal(a.stairLinks,1);
});
test('window gaps do not provide a route and missing room doors are reported',()=>{
 const p=generate(defaults)[0],room=p.rooms[0],ids=new Set(doorConnections(p).filter(d=>d.adjacent.some(a=>a.room.id===room.id)).map(d=>d.door.id));p.openings=p.openings.map(o=>ids.has(o.id)?{...o,kind:'window' as const}:o);
 const a=buildingAccess([p,p]);assert.ok(a.floors.every(f=>f.disconnected.some(r=>r.id===room.id)));
});
test('a 0.8 m door does not satisfy the explicit 0.9 m route assumption',()=>{
 const p=generate(defaults)[0],room=p.rooms[0],links=doorConnections(p).filter(d=>d.adjacent.some(a=>a.room.id===room.id)),first=links[0].door,ids=new Set(links.map(d=>d.door.id));p.openings=p.openings.filter(o=>!ids.has(o.id));p.openings.push({...first,width:.8});const a=buildingAccess([p,p]);assert.ok(a.floors[0].disconnected.some(r=>r.id===room.id));assert.ok(a.floors[0].blockedDoors.includes(first.id));
});
test('stair flights block a legacy corridor even when its room-level door graph is connected',()=>{
 const p=generate(defaults)[0];p.rooms.find(r=>r.stairCore)!.stairReverse=false;const a=buildingAccess([p,p]);assert.ok(a.connected<a.roomCount);assert.ok(a.floors[0].blockedDoors.length);
});
test('misalignment and reversed upper flights prevent a vertical connection',()=>{
 for(const shift of [false,true]){const p=generate(defaults)[0],upper=structuredClone(p),room=upper.rooms.find(r=>r.stairCore)!;if(shift)room.x+=.1;else room.stairReverse=false;const a=buildingAccess([p,upper]);assert.equal(a.stairLinks,0);assert.equal(a.floors[1].connected,0);assert.ok(a.issues.some(s=>s.includes('do not align')));}
});
test('a wall obstructing part of a landing blocks the stair connection even away from its centre',()=>{
 const p=generate(defaults)[0],s=stairFor(p)!;p.walls.push({id:'landing-obstruction',vertical:true,x:s.approach.x+.15,y:s.approach.y+.1,length:s.approach.h-.2});const a=buildingAccess([p,p]);assert.equal(a.stairLinks,0);assert.equal(a.floors[0].landingClear,false);
});
function legacy(){const p=generate(defaults)[0];p.openings=p.openings.filter(o=>o.kind==='window'||o.id.endsWith('-entry'));for(const r of p.rooms)if(r.stairCore)delete r.stairReverse;return importLegacy({version:1,brief:defaults,proposals:[p],selected:0});}
test('access improvements are deterministic reviewable changes, preserve dimensions and survive JSON',()=>{
 const model=legacy(),d=model.designs[0],before=JSON.stringify(model),ops=[{kind:'connect_access'}],a=applyOperations(model,d.id,ops),b=applyOperations(model,d.id,ops);assert.deepEqual(a,b);assert.equal(JSON.stringify(model),before);assert.ok(a.effects.added.length>=12);
 for(const r of model.elements)if(r.type==='room'){const n=a.model.elements.find(e=>e.id===r.id)!;if(n.type!=='room')throw Error();assert.deepEqual([n.x,n.y,n.w,n.h],[r.x,r.y,r.w,r.h]);}
 const restored=JSON.parse(JSON.stringify(a.model)),access=buildingAccess(d.floors.map(f=>floorDrawing(restored,d.id,f.id)));assert.equal(access.connected,access.roomCount);assert.equal(access.stairLinks,1);
 const repeated=applyOperations(a.model,d.id,ops);assert.equal(repeated.effects.added.length,0);
});
test('access proposals respect protected walls and stair cores',()=>{
 for(const what of ['wall','room']){const model=legacy(),d=model.designs[0],e=model.elements.find(e=>what==='wall'?e.type==='wall'&&e.legacyId?.endsWith('hall-l'):e.type==='room'&&e.stairCore)!;e.locked=true;assert.throws(()=>applyOperations(model,d.id,[{kind:'connect_access'}]),/protected/);}
});
test('up/down arrow direction follows the same reversed stair geometry as the flight',()=>{
 const p=generate(defaults)[0],s=stairFor(p)!,up=stairSymbol(s,0,2),down=stairSymbol(s,1,2);assert.deepEqual(up.points,[...down.points].reverse());assert.deepEqual(up.arrow[1],up.points.at(-1));assert.deepEqual(down.arrow[1],down.points.at(-1));
});

test('preserved stair geometry cannot be reversed by a combined access operation',()=>{
 const model=legacy(),d=model.designs[0],room=model.elements.find(e=>e.type==='room'&&e.stairCore)!;
 assert.throws(()=>applyOperations(model,d.id,[{kind:'preserve',id:room.id,fields:['geometry']},{kind:'connect_access'}]),/preserved geometry/);
});
