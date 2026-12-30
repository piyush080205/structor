import { libraryCandidates } from '../src/designLibrary.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults } from '../src/model.ts';
import { calculate, generate } from '../src/engine.ts';
import { boundary, floorDrawing, importLegacy, quantities, validateModel } from '../src/buildingModel.ts';
import { modelIntelligence } from '../src/modelIntelligence.ts';
import { stairFor } from '../src/stairs.ts';
import { applyOperations } from '../server/changes.ts';
const fixture=()=>importLegacy({version:1,brief:defaults,proposals:[generate(defaults)[0]],selected:0});
test('cost, area, load and FAR use every independent floor and do not change with floor selection',()=>{
 const model=fixture(),d=model.designs[0],upper=model.elements.find(e=>e.type==='room'&&e.floorId===d.floors[1].id)!;
 if(upper.type!=='room')throw Error();upper.w-=.5;upper.boundary=boundary(upper);
 const rawArea=model.elements.filter(e=>e.type==='room').reduce((s,r)=>s+r.w*r.h,0),plot=defaults.width*defaults.depth;
 const expectedCost=Math.round(rawArea*defaults.rate*1.1*100)/100;
 for(const f of d.floors){const data=modelIntelligence(model,d.id,f.id);
  assert.equal(data.metrics.cost,expectedCost);assert.equal(data.metrics.cost,quantities(model,d.id).cost);
  assert.equal(data.metrics.total,Math.round(rawArea*100)/100);assert.equal(data.metrics.far,Math.round(rawArea/plot*100)/100);
  assert.equal(data.metrics.load,Math.round(rawArea*.045*100)/100);
  assert.equal(data.mep.roomLoads.length,14);assert.equal(data.cost.balance,Math.round((defaults.budget-expectedCost)*100)/100);
 }
});
test('fire graph always refers to the ground floor when an upper floor is selected',()=>{
 const model=fixture(),d=model.designs[0];
 model.elements=model.elements.filter(e=>!(e.type==='door'&&e.floorId===d.floors[1].id));
 const ground=modelIntelligence(model,d.id,d.floors[0].id),upper=modelIntelligence(model,d.id,d.floors[1].id);
 assert.ok(ground.fire.exits.length);assert.deepEqual(upper.fire,ground.fire);
 assert.ok(upper.fire.paths.every(p=>model.elements.find(e=>e.id===p.roomId)?.floorId===d.floors[0].id));
});
test('renaming an explicit or legacy stair core preserves its identity through review and export',()=>{
 for(const legacy of [false,true]){const model=fixture(),d=model.designs[0],hall=model.elements.find(e=>e.type==='room'&&e.kind==='service')!;
  if(hall.type!=='room')throw Error();if(legacy)delete hall.stairCore;
  const result=applyOperations(model,d.id,[{kind:'rename_room',id:hall.id,name:'Family hall'}]);
  const exported=JSON.parse(JSON.stringify(result.model)),drawing=floorDrawing(exported,d.id,hall.floorId);
  assert.ok(stairFor(drawing));assert.equal(exported.elements.find((e:{id:string})=>e.id===hall.id).stairCore,true);
 }
});
test('proposal review and saved model expose newly misaligned stairs',()=>{
 const model=fixture(),d=model.designs[0],wall=model.elements.find(e=>e.type==='wall'&&e.floorId===d.floors[1].id&&e.legacyId?.endsWith('hall-l'))!;
 if(wall.type!=='wall')throw Error();
 const result=applyOperations(model,d.id,[{kind:'move_partition',id:wall.id,position:wall.x-.1}]);
 assert.ok(result.effects.issues.some(i=>i.message.includes('do not align')));
 assert.ok(result.model.issues.some(i=>i.message.includes('do not align')));
 const again=applyOperations(result.model,d.id,[{kind:'brief',values:{budget:7000000}}]);
 assert.equal(again.model.issues.filter(i=>i.message.startsWith('Stair access: ')).length,1);
});

test('unsupported elevations are rejected instead of being silently rendered at different heights',()=>{
 for(const elevation of [0,-1,3.5,6.4]){const m=fixture();m.designs[0].floors[1].elevation=elevation;assert.throws(()=>validateModel(m),/Unsupported floor elevation/);}
 assert.doesNotThrow(()=>validateModel(fixture()));
});

test('display rounding does not change cost or occupancy at an area threshold',()=>{
 const p=generate({...defaults,floors:1})[0];p.rooms=[{id:'precision-case',name:'Office',kind:'work',x:0,y:0,w:5,h:5.0001}];
 const c=calculate(p,{...defaults,floors:1});assert.equal(c.area,25);assert.equal(c.people,2);assert.equal(c.cost,660013.2);
});

test('initial imports also retain missing stair-space warnings',()=>{
 const p=libraryCandidates(defaults).find(p=>p.designFamily==='side-spine')!;
 const core=p.rooms.find(r=>r.kind==='service')!;core.stairCore=false; // A deliberately unresolved imported core, independent of fresh template improvements.
 const model=importLegacy({version:1,brief:defaults,proposals:[p],selected:0});
 assert.ok(model.issues.some(i=>i.message.includes('no stair fits')));
});
