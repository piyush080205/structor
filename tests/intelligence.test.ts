import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, type Project } from '../src/model.ts';
import { calculate, generate } from '../src/engine.ts';
import { deriveIntelligence, projectIntelligence } from '../src/intelligence.ts';
import { applyProjectPlan } from '../src/projectEdits.ts';
const project=():Project=>({version:1,brief:structuredClone(defaults),proposals:generate(defaults),selected:0});

test('all three designs derive distinct quantities and reference bounds from their own geometry',()=>{
 const p=project(),designs=projectIntelligence(p);
 assert.equal(new Set(designs.slice(0,3).map(d=>d.structure.footprint!.w)).size,3);
 assert.equal(new Set(designs.slice(0,3).map(d=>d.metrics.total)).size,3);
 for(let i=0;i<3;i++){
  const d=designs[i],proposal=p.proposals[i];
  assert.equal(d.proposalId,proposal.id);assert.equal(d.revision,proposal.revision);
  assert.deepEqual(d.metrics,calculate(proposal,p.brief));
  assert.equal(d.structure.footprint!.x,Math.min(...proposal.rooms.map(r=>r.x)));
  assert.equal(d.structure.grid[0].x,d.structure.footprint!.x);
  assert.ok(d.mep.roomLoads.every(row=>proposal.rooms.some(r=>r.id===row.sourceId)));
  assert.ok(d.fire.paths.every(path=>proposal.rooms.some(r=>r.id===path.roomId)));
 }
});

test('switching proposals keeps every panel attached to the selected design',()=>{
 const p=project(),before=JSON.stringify(p);
 for(const selected of [2,0,1,2]){
  const d=projectIntelligence({...p,selected})[selected];
  assert.equal(d.title,p.proposals[selected].title);assert.equal(d.metrics.cost,calculate(p.proposals[selected],p.brief).cost);
 }
 assert.equal(JSON.stringify(p),before);
});

test('an edit changes the selected design intelligence and leaves the other alternatives untouched',()=>{
 const p=project();p.selected=1;const before=projectIntelligence(p),prompt='Set Kitchen to 33.32 sqm';
 const next=applyProjectPlan(p,{status:'proposed',commands:[{operation:'set_room_area',target:'Kitchen',field:'area',number:33.32,text:null,evidence:prompt}],missing:[]},prompt);
 const after=projectIntelligence(next),old=before[1],edited=after[1];
 assert.deepEqual(after[0],before[0]);assert.deepEqual(after[2],before[2]);
 assert.equal(edited.revision,old.revision+1);assert.notEqual(edited.metrics.total,old.metrics.total);assert.notEqual(edited.metrics.cost,old.metrics.cost);
 assert.notEqual(edited.metrics.load,old.metrics.load);assert.notEqual(edited.metrics.far,old.metrics.far);
 assert.equal(edited.mep.roomLoads.find(r=>r.name==='Kitchen')!.area,33.32);
 assert.notDeepEqual(edited.mep.wetZones.find(r=>r.name==='Kitchen'),old.mep.wetZones.find(r=>r.name==='Kitchen'));
});

test('service references follow actual moved wet zones and disappear when circulation is absent',()=>{
 const p=generate(defaults)[1],kitchen=p.rooms.find(r=>r.name==='Kitchen')!,before=deriveIntelligence(p,defaults);
 kitchen.x+=.5;kitchen.w-=.5;
 const after=deriveIntelligence(p,defaults);
 assert.notEqual(after.mep.wetZones.find(r=>r.id===kitchen.id)!.x,before.mep.wetZones.find(r=>r.id===kitchen.id)!.x);
 p.rooms=p.rooms.filter(r=>r.kind!=='service');const without=deriveIntelligence(p,defaults);
 assert.equal(without.mep.spine,null);assert.equal(without.mep.branches.length,0);
});

test('classic templates now model internal door links without certifying escape',()=>{
 for(const p of generate(defaults).slice(0,3)){const d=deriveIntelligence(p,defaults);assert.equal(d.fire.exits.length,1);assert.ok(d.fire.internalDoors>=6);assert.equal(d.fire.connected,p.rooms.length);assert.equal(d.fire.disconnected.length,0);assert.equal(d.fire.upperFloorsVerified,false);}
});

test('door graph connects rooms only through actual aligned doors and updates after door deletion',()=>{
 const p=generate(defaults)[1],wall=p.walls.find(w=>w.id.endsWith('hall-l'))!;p.openings=p.openings.filter(o=>o.kind==='window'||o.id.endsWith('-entry'));
 p.openings.push({id:'living-door',wallId:wall.id,kind:'door',offset:1,width:.9});
 const d=deriveIntelligence(p,defaults);assert.equal(d.fire.internalDoors,1);assert.equal(d.fire.connected,2);
 assert.ok(d.fire.paths.some(path=>path.roomId===p.rooms[0].id));
 p.openings=p.openings.filter(o=>o.id!=='living-door');assert.equal(deriveIntelligence(p,defaults).fire.connected,1);
 p.openings=p.openings.filter(o=>o.kind!=='door');assert.equal(deriveIntelligence(p,defaults).fire.paths.length,0);
});

test('a window does not create a door connection or exit',()=>{
 const p=generate(defaults)[1];p.openings=p.openings.map(o=>({...o,kind:'window' as const}));
 const d=deriveIntelligence(p,defaults);assert.equal(d.fire.exits.length,0);assert.equal(d.fire.connected,0);
});

test('unmatched doors and doors crossing room partitions are reported without inventing links',()=>{
 const p=generate(defaults)[1],wall=p.walls.find(w=>w.id.endsWith('hall-l'))!;p.openings=p.openings.filter(o=>o.kind==='window'||o.id.endsWith('-entry'));
 p.openings.push({id:'cross-partition',wallId:wall.id,offset:p.rooms[0].h-.3,width:.9,kind:'door'});
 const d=deriveIntelligence(p,defaults);assert.ok(d.fire.unattachedDoors.includes('cross-partition'));assert.equal(d.fire.internalDoors,0);
});

test('commercial and residential assumptions are recomputed from the selected brief',()=>{
 const p=generate(defaults)[1],residential=deriveIntelligence(p,defaults),commercial=deriveIntelligence(p,{...defaults,use:'Office'});
 assert.ok(commercial.metrics.load>residential.metrics.load);assert.notEqual(commercial.metrics.people,residential.metrics.people);
 assert.equal(commercial.metrics.cost,residential.metrics.cost);
});

test('empty layouts produce no structure, service references or fire routes',()=>{
 const p=generate(defaults)[1];p.rooms=[];p.openings=[];p.walls=[];
 const d=deriveIntelligence(p,defaults);assert.equal(d.structure.footprint,null);assert.deepEqual(d.structure.grid,[]);
 assert.deepEqual(d.mep.branches,[]);assert.deepEqual(d.fire.paths,[]);assert.equal(d.cost.perArea,0);
});

test('budget, floor count and rate changes update all design comparisons consistently',()=>{
 const p=project(),before=projectIntelligence(p),brief={...defaults,budget:10000000,floors:3,rate:25000};
 const after=projectIntelligence({...p,brief});
 for(let i=0;i<3;i++){
  assert.equal(after[i].cost.budget,brief.budget);assert.equal(after[i].cost.balance,Math.round((brief.budget-after[i].metrics.cost)*100)/100);
  assert.ok(after[i].metrics.total>before[i].metrics.total);assert.ok(after[i].metrics.weeks>=before[i].metrics.weeks);
  assert.equal(after[i].structure.height,3*3.2);assert.equal(after[i].mep.roomLoads[0].totalArea,Math.round(p.proposals[i].rooms[0].w*p.proposals[i].rooms[0].h*(p.proposals[i].floorLayouts?1:3)*100)/100);
 }
});
