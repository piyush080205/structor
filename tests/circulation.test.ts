import { generatedFloorDrawings } from '../src/floorOpenings.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, buildingTypes, type Proposal } from '../src/model.ts';
import { generate } from '../src/engine.ts';
import { buildingAccess } from '../src/access.ts';
import { doorConnections } from '../src/doorGraph.ts';
import { canGenerateDoorBetween, isCirculation } from '../src/circulation.ts';
import { accessDoors } from '../src/generatedAccess.ts';
import { importLegacy, floorDrawing, validateModel } from '../src/buildingModel.ts';
import { applyOperations } from '../server/changes.ts';
import { deriveIntelligence } from '../src/intelligence.ts';
import { typedCandidates, typedDesigns } from '../src/typedLayouts.ts';

function oldInterconnectedPlan(){const p=generate(defaults)[0];for(const [i,wall] of p.walls.filter(w=>w.id.includes('partition-')).entries())p.openings.push({id:`economy-access-${900+i}`,wallId:wall.id,offset:1,width:.9,kind:'door'});return p;}
const oldModel=()=>importLegacy({version:1,brief:defaults,proposals:[oldInterconnectedPlan()],selected:0});
test('new plans never add a door between two ordinary rooms',()=>{
 for(const use of buildingTypes)for(const floors of [1,2,3])for(const p of generate({...defaults,use,floors})){
  for(const d of doorConnections(p).filter(d=>d.internal))assert.ok(d.adjacent.some(a=>isCirculation(a.room)),`${p.title}: ${d.adjacent.map(a=>a.room.name).join(' to ')}`);
  assert.equal(buildingAccess(generatedFloorDrawings(p,floors)).interRoomDoorCount,0);
 }
});
test('legacy all-adjacency doors are diagnosed even when every room already has a corridor door',()=>{
 const p=oldInterconnectedPlan(),a=buildingAccess([p,p]);assert.equal(a.connected,14);assert.equal(a.interRoomDoorCount,8);assert.ok(a.issues.some(s=>s.includes('violate shared circulation')));
 // Adding access must never manufacture another private-room connection.
 const newDoors=accessDoors({...p,openings:[]});for(const d of doorConnections({...p,openings:newDoors}).filter(d=>d.internal))assert.ok(canGenerateDoorBetween(d.adjacent[0].room,d.adjacent[1].room));
});
test('repair removes only generated inter-room doors on both floors, preserving rooms, walls and windows',()=>{
 const m=oldModel(),d=m.designs[0],original=JSON.stringify(m),a=applyOperations(m,d.id,[{kind:'connect_access'}]),b=applyOperations(m,d.id,[{kind:'connect_access'}]);
 assert.deepEqual(a,b);assert.equal(JSON.stringify(m),original);assert.equal(a.effects.removed.length,8);assert.equal(a.effects.added.length,0);assert.deepEqual(a.effects.modified,[]);
 assert.deepEqual(a.model.elements.filter(e=>e.type==='room'||e.type==='wall'||e.type==='window'),m.elements.filter(e=>e.type==='room'||e.type==='wall'||e.type==='window'));
 const access=buildingAccess(d.floors.map(f=>floorDrawing(a.model,d.id,f.id)));assert.equal(access.connected,14);assert.equal(access.stairLinks,1);assert.equal(access.interRoomDoorCount,0);assert.deepEqual(access.issues,[]);
 assert.equal(a.effects.before.area,a.effects.after.area);assert.equal(a.effects.before.cost,a.effects.after.cost);validateModel(JSON.parse(JSON.stringify(a.model)));
 const again=applyOperations(a.model,d.id,[{kind:'connect_access'}]);assert.deepEqual(again.effects.removed,[]);assert.deepEqual(again.effects.added,[]);
});
test('a user-edited opening is kept, even if its legacy ID looks generated, and explicit removal is reviewable',()=>{
 const m=oldModel(),d=m.designs[0],drawing=floorDrawing(m,d.id,d.floors[0].id),door=doorConnections(drawing).find(c=>c.internal&&!canGenerateDoorBetween(c.adjacent[0].room,c.adjacent[1].room))!.door;
 const edited=applyOperations(m,d.id,[{kind:'opening',id:door.id,wallId:door.wallId,type:'door',offset:door.offset,width:door.width}]).model;
 const repaired=applyOperations(edited,d.id,[{kind:'connect_access'}]);assert.equal(repaired.effects.removed.length,7);assert.ok(repaired.model.elements.some(e=>e.id===door.id));assert.equal(repaired.model.elements.find(e=>e.id===door.id)?.type,'door');
 const assessment=buildingAccess(d.floors.map(f=>floorDrawing(repaired.model,d.id,f.id)));assert.equal(assessment.interRoomDoorCount,1);
 const removed=applyOperations(repaired.model,d.id,[{kind:'remove_opening',id:door.id}]);assert.deepEqual(removed.effects.removed,[door.id]);assert.equal(buildingAccess(d.floors.map(f=>floorDrawing(removed.model,d.id,f.id))).interRoomDoorCount,0);
});
test('door cleanup and explicit removal respect door locks, host locks and preserved opening geometry',()=>{
 for(const protect of ['door','wall','preserve'] as const){const m=oldModel(),d=m.designs[0],drawing=floorDrawing(m,d.id,d.floors[0].id),connection=doorConnections(drawing).find(c=>c.internal&&!canGenerateDoorBetween(c.adjacent[0].room,c.adjacent[1].room))!;
  if(protect==='door')m.elements.find(e=>e.id===connection.door.id)!.locked=true;if(protect==='wall')m.elements.find(e=>e.id===connection.door.wallId)!.locked=true;
  const prefix=protect==='preserve'?[{kind:'preserve',id:connection.door.id,fields:['geometry']}]:[];
  for(const operation of [{kind:'connect_access'},{kind:'remove_opening',id:connection.door.id}])assert.throws(()=>applyOperations(m,d.id,[...prefix,operation]),/protected|preserved/);
 }
});
function bedroomPassage():Proposal{return {id:'privacy-case',title:'Private room passage',priority:'space',revision:1,rooms:[
 {id:'hall',name:'Hall',kind:'service',circulation:true,x:0,y:0,w:3,h:4},
 {id:'a',name:'Bedroom A',kind:'bed',x:3,y:0,w:3,h:4},
 {id:'b',name:'Bedroom B',kind:'bed',x:6,y:0,w:3,h:4}],walls:[
 {id:'outer',x:0,y:0,length:4,vertical:true},{id:'ha',x:3,y:0,length:4,vertical:true},{id:'ab',x:6,y:0,length:4,vertical:true}],openings:[
 {id:'entry',wallId:'outer',offset:1,width:.9,kind:'door'},{id:'ha-door',wallId:'ha',offset:1,width:.9,kind:'door'},{id:'ab-door',wallId:'ab',offset:1,width:.9,kind:'door'}]};}
test('physical connectivity through a bedroom is not functional circulation or a drawn escape route',()=>{
 const p=bedroomPassage(),a=buildingAccess([p]);assert.equal(a.physicalConnected,3);assert.equal(a.connected,2);assert.deepEqual(a.floors[0].privateTraversal,[{id:'b',name:'Bedroom B'}]);assert.ok(a.issues.some(s=>s.includes('passing through another private room')));
 const fire=deriveIntelligence(p,{...defaults,floors:1}).fire;assert.equal(fire.connected,2);assert.ok(fire.disconnected.some(r=>r.id==='b'));assert.ok(!fire.paths.some(path=>path.roomId==='b'));
});
test('cleanup refuses to remove the sole usable route when the layout needs a new corridor',()=>{
 const p=bedroomPassage();p.rooms[1].kind='living';p.rooms[1].name='Living room';p.openings[2].id='privacy-case-access-900';
 for(const r of p.rooms){r.x+=2;r.y+=2;}for(const w of p.walls){w.x+=2;w.y+=2;}
 const m=importLegacy({version:1,brief:{...defaults,floors:1},proposals:[p],selected:0}),original=JSON.stringify(m);assert.equal(buildingAccess([p]).connected,3);
 assert.throws(()=>applyOperations(m,m.designs[0].id,[{kind:'connect_access'}]),/shared-circulation geometry change/);assert.equal(JSON.stringify(m),original);
});
test('renaming a corridor preserves its circulation role across saved-model serialization',()=>{
 const m=importLegacy({version:1,brief:{...defaults,floors:1},proposals:[generate({...defaults,floors:1})[0]],selected:0}),d=m.designs[0],hall=m.elements.find(e=>e.type==='room'&&e.kind==='service')!;if(hall.type!=='room')throw Error();delete hall.circulation;hall.stairCore=false;
 const next=applyOperations(m,d.id,[{kind:'rename_room',id:hall.id,name:'Main walkway'}]).model;validateModel(next);assert.equal(next.elements.find(e=>e.id===hall.id)?.type,'room');const drawing=floorDrawing(JSON.parse(JSON.stringify(next)),d.id,d.floors[0].id);assert.equal(isCirculation(drawing.rooms.find(r=>r.id===hall.id)!),true);assert.equal(buildingAccess([drawing]).connected,drawing.rooms.length);
});
test('a storeroom is not automatically circulation and unroutable catalog candidates are not offered',()=>{
 assert.equal(isCirculation({id:'s',name:'Store',kind:'service',x:0,y:0,w:2,h:2,stairCore:false}),false);
 const candidates=typedCandidates(defaults),offered=new Set(typedDesigns(defaults).map(p=>p.id));assert.ok(candidates.length>0);
 for(const p of candidates){const a=buildingAccess(generatedFloorDrawings(p,2));assert.equal(offered.has(p.id),a.connected===a.roomCount&&a.stairLinks===1&&!a.issues.length,p.title);}
});
