import {test} from 'node:test';
import assert from 'node:assert/strict';
import {unzipSync,strFromU8} from 'fflate';
import DxfParser from 'dxf-parser';
import {generate} from '../src/engine.ts';
import {defaults,buildingTypes,type Brief} from '../src/model.ts';
import {importLegacy,validateModel,floorDrawing} from '../src/buildingModel.ts';
import {generateMep,mepAssessment,mepBasis,currentMep,mepDrawing,segmentDistance,routeLength} from '../src/mep.ts';
import {defaultMepSettings,mepSystems,type MepRoute} from '../src/mepSchema.ts';
import {clipServiceRoute,routeFloorSegments} from '../src/mepDisplay.ts';
import {stairFor} from '../src/stairs.ts';
import {applyOperations} from '../server/changes.ts';
import {drawingSheets} from '../src/exports/sheets.ts';
import {drawingDxf} from '../src/exports/dxf.ts';
import {estimateWorkbook} from '../src/exports/excel.ts';
import {mepPrimitives} from '../src/exports/mep.ts';
import {exportData} from '../src/exports/data.ts';
const fixture=(brief:Brief=defaults,index=0)=>importLegacy({version:1,brief,proposals:[generate(brief)[index]],selected:0});
const inside=(p:{x:number;y:number},r:{x:number;y:number;w:number;h:number},margin=0)=>p.x>=r.x+margin-1e-6&&p.x<=r.x+r.w-margin+1e-6&&p.y>=r.y+margin-1e-6&&p.y<=r.y+r.h-margin+1e-6;
for(const use of buildingTypes)for(const floors of [1,2,3])test(`${use}, ${floors}: service programs validate without changing architecture`,()=>{
 const brief={...defaults,use,floors};for(const p of generate(brief)){
  const model=importLegacy({version:1,brief,proposals:[p],selected:0}),before=JSON.stringify(model.elements),d=model.designs[0],layout=generateMep(model,d.id);model.mepLayouts=[layout];validateModel(model);assert.equal(JSON.stringify(model.elements),before);
  assert.ok(layout.nodes.length>0&&layout.routes.length>0);const review=mepAssessment(model,layout);assert.equal(review.stale,false);assert.equal(review.disconnected.length,0,p.id);assert.equal(review.clashes.length,0,p.id);
  for(const r of layout.routes){assert.equal(r.sizeMm,null);assert.ok(routeLength(r)>0);if(r.system==='drainage'||r.system==='condensate')for(let i=1;i<r.points.length;i++)assert.ok(r.points[i].z<=r.points[i-1].z+1e-6);}
  for(const node of layout.nodes.filter(n=>n.roomId)){const room=model.elements.find(e=>e.id===node.roomId)!;assert.ok(room.type==='room'&&inside(node.position,room));assert.equal(node.unitId,room.type==='room'?room.unitId:undefined);}
 }
});

test('electrical branches stay in actual room/circulation space, avoid stair flights and respect unit boundaries',()=>{
 for(const use of buildingTypes)for(const p of generate({...defaults,use})){
  const model=importLegacy({version:1,brief:{...defaults,use},proposals:[p],selected:0}),d=model.designs[0],layout=generateMep(model,d.id);
  for(const route of layout.routes.filter(r=>r.system==='electrical'&&r.kind!=='riser')){const p=mepDrawing(model,d.id,route.floorId),stair=stairFor(p);
   for(let i=1;i<route.points.length;i++)for(const t of [0,.25,.5,.75,1]){const a=route.points[i-1],b=route.points[i],q={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};const outdoorLeaf=layout.nodes.find(n=>n.id===route.to)?.roomId===null&&route.kind==='equipment';if(!outdoorLeaf)assert.ok(p.rooms.some(r=>inside(q,r)),`${use}: indoor branch crosses a void`);else assert.ok(p.rooms.filter(r=>inside(q,r,.001)).every(r=>r.id===layout.nodes.find(n=>n.id===route.from)?.roomId),'Outdoor interconnect cannot cross another room');assert.ok(!stair||!inside(q,stair.blocked,.001),`${use}: branch crosses stair flights`);for(const room of p.rooms.filter(r=>r.unitId&&inside(q,r,.001)))assert.equal(room.unitId,route.unitId,'Cannot traverse another private unit');}
  }
 }
});

test('lighting has a switch path, sockets are separate dry-room branches, and AC/exhaust have power interfaces',()=>{
 const model=fixture(),layout=generateMep(model,model.designs[0].id),nodes=new Map(layout.nodes.map(n=>[n.id,n]));
 for(const light of layout.nodes.filter(n=>n.kind==='light'))assert.ok(layout.routes.some(r=>r.to===light.id&&nodes.get(r.from)?.kind==='switch'&&r.kind==='lighting'));
 for(const socket of layout.nodes.filter(n=>n.kind==='socket')){assert.ok(layout.routes.some(r=>r.to===socket.id&&r.kind==='power'));assert.ok(model.elements.find(r=>r.id===socket.roomId)?.type==='room');const room=model.elements.find(r=>r.id===socket.roomId)!;assert.ok(room.type==='room'&&room.kind!=='wet');}
 for(const equipment of layout.nodes.filter(n=>n.kind==='ac-indoor'&&n.system==='cooling'||n.kind==='extract'))assert.ok(layout.nodes.some(n=>n.kind==='equipment-power'&&n.equipmentId===equipment.equipmentId));
});

test('gravity routes independently satisfy the configured horizontal fall and terminate at the site outfall',()=>{
 const model=fixture(),layout=generateMep(model,model.designs[0].id);
 const outfall=layout.nodes.find(n=>n.kind==='sewer-outlet')!;
 for(const route of layout.routes.filter(r=>r.system==='drainage'&&r.kind==='soil-waste'))for(let i=1;i<route.points.length;i++){const a=route.points[i-1],b=route.points[i],distance=Math.abs(a.x-b.x)+Math.abs(a.y-b.y);if(distance>1e-6)assert.ok(Math.abs((a.z-b.z)/distance-defaultMepSettings.drainSlope)<1e-9);}
 const next=new Map<string,string[]>();for(const r of layout.routes.filter(r=>r.system==='drainage'))next.set(r.from,[...(next.get(r.from)??[]),r.to]);
 for(const fixture of layout.nodes.filter(n=>n.system==='drainage'&&['sink','wc','basin'].includes(n.kind))){const seen=new Set([fixture.id]),queue=[fixture.id];for(let i=0;i<queue.length;i++)for(const n of next.get(queue[i])??[])if(!seen.has(n)){seen.add(n);queue.push(n);}assert.ok(seen.has(outfall.id),fixture.name);}
 for(const vent of layout.nodes.filter(n=>n.system==='vent'&&n.kind==='terminal'))assert.ok(vent.position.z>model.designs[0].floors.at(-1)!.elevation+3.2);
 assert.ok(layout.routes.filter(r=>r.system==='condensate').every(r=>layout.nodes.find(n=>n.id===r.to)?.kind==='condensate-outlet'));
});

test('unit boards have one upstream feeder and never supply another apartment',()=>{
 const model=fixture({...defaults,use:'Apartments'}),layout=generateMep(model,model.designs[0].id);
 for(const board of layout.nodes.filter(n=>n.kind==='board'&&n.unitId))assert.equal(layout.routes.filter(r=>r.to===board.id&&r.kind==='feeder').length,1);
 const map=new Map(layout.nodes.map(n=>[n.id,n]));for(const r of layout.routes.filter(r=>r.system==='electrical')){const a=map.get(r.from)!,b=map.get(r.to)!;if(a.unitId&&b.unitId)assert.equal(a.unitId,b.unitId);}
});

test('all floors share a real aligned electrical riser with explicit slab review locations',()=>{
 const model=fixture({...defaults,floors:3}),layout=generateMep(model,model.designs[0].id),risers=layout.routes.filter(r=>r.system==='electrical'&&r.kind==='riser');assert.equal(risers.length,2);
 for(const r of risers){assert.equal(r.points[0].x,r.points[1].x);assert.equal(r.points[0].y,r.points[1].y);assert.ok(r.points[1].z>r.points[0].z);assert.ok(layout.penetrations.some(p=>p.routeId===r.id&&p.kind==='slab'));}
});

test('utility rooms are not assigned toilets and split AC can be replaced by fans only',()=>{
 const model=fixture(defaults,3),layout=generateMep(model,model.designs[0].id,{...defaultMepSettings,cooling:'fans-only'});
 assert.ok(!layout.nodes.some(n=>n.kind==='ac-outdoor'||n.system==='condensate'));assert.ok(layout.nodes.some(n=>n.kind==='fan'));
 for(const n of layout.nodes.filter(n=>n.kind==='wc'))assert.match(n.name,/bath|toilet|washroom/i);
});

test('3D segment clearance distinguishes crossings, parallel pipes and vertical overpasses',()=>{
 const p=(x:number,y:number,z:number)=>({x,y,z});assert.equal(segmentDistance(p(0,0,0),p(4,0,0),p(2,-2,0),p(2,2,0)),0);
 assert.equal(segmentDistance(p(0,0,0),p(4,0,0),p(2,-2,1),p(2,2,1)),1);
 assert.equal(segmentDistance(p(0,0,0),p(0,0,4),p(0,1,0),p(0,1,4)),1);
 assert.ok(Math.abs(segmentDistance(p(0,0,0),p(1,0,0),p(3,0,0),p(4,0,0))-2)<1e-9);
});

test('bad drain outfall assumptions produce unresolved points rather than uphill pipework',()=>{
 const model=fixture({...defaults,width:40,depth:60}),layout=generateMep(model,model.designs[0].id,{...defaultMepSettings,drainSlope:.03,undergroundDepth:.4});
 assert.ok(layout.issues.some(s=>s.includes('sewer depth')));assert.ok(mepAssessment(model,layout).disconnected.length>0);
 for(const r of layout.routes.filter(r=>r.system==='drainage'))for(let i=1;i<r.points.length;i++)assert.ok(r.points[i].z<=r.points[i-1].z);
});

test('generation is deterministic through review, preserves geometry, and is saved in JSON round trips',()=>{
 const model=fixture(),d=model.designs[0],before=JSON.stringify(model),op=[{kind:'route_mep',settings:defaultMepSettings}],a=applyOperations(model,d.id,op),b=applyOperations(model,d.id,op);assert.deepEqual(a,b);assert.equal(JSON.stringify(model),before);assert.deepEqual(a.model.elements,model.elements);assert.deepEqual(a.effects.added,[]);assert.equal(a.effects.before.area,a.effects.after.area);assert.equal(a.effects.before.cost,a.effects.after.cost);
 const restored=validateModel(JSON.parse(JSON.stringify(a.model)));assert.deepEqual(restored.mepLayouts,a.model.mepLayouts);assert.ok(currentMep(restored,d.id));assert.equal(mepAssessment(restored,restored.mepLayouts![0]).stale,false);
 assert.throws(()=>applyOperations(model,d.id,[...op,{kind:'rename_room',id:model.elements[0].id,name:'Changed'}]),/Accept architecture/);
});

test('architectural edits retain the saved MEP history but hide stale routes until regenerated',()=>{
 const model=fixture(),d=model.designs[0],routed=applyOperations(model,d.id,[{kind:'route_mep',settings:defaultMepSettings}]).model,room=model.elements.find(e=>e.type==='room')!;
 const changed=applyOperations(routed,d.id,[{kind:'rename_room',id:room.id,name:'Family room'}]).model;assert.deepEqual(changed.mepLayouts,routed.mepLayouts);assert.equal(currentMep(changed,d.id),null);assert.ok(mepAssessment(changed,changed.mepLayouts![0]).stale);assert.ok(changed.issues.some(i=>i.message.includes('MEP coordination:')&&i.message.includes('geometry changed')));
 const refreshed=applyOperations(changed,d.id,[{kind:'route_mep',settings:defaultMepSettings}]).model;assert.ok(currentMep(refreshed,d.id));
});

test('JSONB key ordering does not falsely stale a saved service layer',()=>{
 const model=fixture(),d=model.designs[0],routed=applyOperations(model,d.id,[{kind:'route_mep',settings:defaultMepSettings}]).model;
 const reorder=(v:any):any=>Array.isArray(v)?v.map(reorder):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).reverse().map(([k,x])=>[k,reorder(x)])):v;
 const loaded=validateModel(reorder(routed));assert.equal(mepBasis(loaded,d.id),mepBasis(routed,d.id));assert.ok(currentMep(loaded,d.id));
});

test('invalid references, impossible gravity directions and displaced fixtures are rejected',()=>{
 const model=fixture(),d=model.designs[0],routed=applyOperations(model,d.id,[{kind:'route_mep',settings:defaultMepSettings}]).model;
 const missing=structuredClone(routed);missing.mepLayouts![0].routes[0].to=crypto.randomUUID();assert.throws(()=>validateModel(missing),/endpoint/);
 const displaced=structuredClone(routed);displaced.mepLayouts![0].nodes.find(n=>n.roomId)!.position.x=0;assert.throws(()=>validateModel(displaced),/outside its assigned room/);
 const duplicate=structuredClone(routed);duplicate.mepLayouts!.push(duplicate.mepLayouts![0]);assert.throws(()=>validateModel(duplicate),/one existing design/);
 const slope=structuredClone(routed),r=slope.mepLayouts![0].routes.find(r=>r.system==='drainage')!;r.points.reverse();[r.from,r.to]=[r.to,r.from];r.floorId=slope.mepLayouts![0].nodes.find(n=>n.id===r.from)!.floorId;assert.throws(()=>validateModel(slope),/uphill/);
 const foreign=structuredClone(routed);foreign.mepLayouts![0].nodes[0].floorId=crypto.randomUUID();assert.throws(()=>validateModel(foreign),/another floor/);
});

test('floor clipping preserves saved elevations and excludes another storey’s horizontal branches',()=>{
 const model=fixture(),layout=generateMep(model,model.designs[0].id),r=layout.routes.find(r=>r.system==='electrical'&&r.kind==='riser')!;
 const lower=clipServiceRoute(r,0,3.2),upper=clipServiceRoute(r,3.2,6.4);assert.ok(lower.length&&upper.length);assert.equal(lower.at(-1)![1].z,3.2);assert.equal(upper[0][0].z,3.2);
 const ground=routeFloorSegments(layout,0),first=routeFloorSegments(layout,3.2);assert.ok(ground.every(s=>s.a.z<=3.2&&s.b.z<=3.2));assert.ok(first.every(s=>s.a.z>=3.2&&s.b.z>=3.2));
});

test('PDF/DXF/Excel use the saved layout and explicitly report unsized services and penetrations',async()=>{
 const model=fixture(),d=model.designs[0],routed=applyOperations(model,d.id,[{kind:'route_mep',settings:defaultMepSettings}]).model,input={model:routed,designId:d.id,floorId:d.floors[0].id,revisionId:'mep-export'},layout=routed.mepLayouts![0];
 const pages=drawingSheets(input);assert.equal(pages.length,4);assert.match(pages[2],/MEP COORDINATION/);assert.match(pages[2],/unsized/);
 const parsed=new DxfParser().parseSync(drawingDxf(input))!;for(const system of mepSystems)assert.ok(parsed.entities.some(e=>e.layer===`MEP_${system.toUpperCase()}`),system);
 const files=unzipSync(await estimateWorkbook(input)),book=strFromU8(files['xl/workbook.xml']);assert.match(book,/MEP connection points/);assert.match(book,/MEP route vertices/);assert.match(book,/MEP penetrations/);
 const p=mepPrimitives(layout,d.floors[0].id,0);assert.ok(p.some(p=>p.layer==='MEP_ELECTRICAL'));assert.equal(JSON.stringify(routed.mepLayouts![0]),JSON.stringify(layout));
 const stale=structuredClone(routed);stale.elements.find(e=>e.type==='room')!.locked=true;assert.ok(currentMep(stale,d.id),'Locks do not change routed geometry');
 const renamed=applyOperations(routed,d.id,[{kind:'rename_room',id:routed.elements.find(e=>e.type==='room')!.id,name:'New room label'}]).model,data=exportData({...input,model:renamed});assert.equal(data.mep,null);assert.ok(data.mepReview?.stale);assert.equal(drawingSheets({...input,model:renamed}).length,2);
});

test('differing ground/upper kitchen dimensions share a clear external stack when their wall spans overlap',()=>{
 const model=fixture(),d=model.designs[0],wall=model.elements.find(e=>e.type==='wall'&&e.floorId===d.floors[0].id&&e.legacyId==='economy-partition-l2')!;if(wall.type!=='wall')throw Error();
 const changed=applyOperations(model,d.id,[{kind:'move_partition',id:wall.id,position:wall.y-.64}]).model,layout=generateMep(changed,d.id);
 const ports=layout.nodes.filter(n=>n.system==='water'&&n.name==='Kitchen water riser port');assert.equal(ports.length,2);assert.equal(ports[0].position.x,ports[1].position.x);assert.equal(ports[0].position.y,ports[1].position.y);assert.ok(!layout.issues.some(i=>i.startsWith('Kitchen: independent')));
});

test('missing service penetration records and invented shortcuts are rejected on a fresh layout',()=>{
 const model=fixture(),d=model.designs[0],routed=applyOperations(model,d.id,[{kind:'route_mep',settings:defaultMepSettings}]).model;
 const missing=structuredClone(routed);missing.mepLayouts![0].penetrations.pop();assert.throws(()=>validateModel(missing),/penetration records/);
 const shortcut=structuredClone(routed),route=shortcut.mepLayouts![0].routes.find(r=>r.system==='electrical'&&r.kind==='lighting')!;route.points.splice(1,0,{x:0,y:0,z:route.points[0].z});assert.throws(()=>validateModel(shortcut),/penetration records|rectilinear|open space/);
});
