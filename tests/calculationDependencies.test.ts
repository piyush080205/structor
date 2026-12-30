import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults } from '../src/model.ts';
import { generate } from '../src/engine.ts';
import { importLegacy, validateModel } from '../src/buildingModel.ts';
import { indicativeResults } from '../src/disciplineModules.ts';
import { applyOperations } from '../server/changes.ts';
function fixture(){const model=importLegacy({version:1,brief:defaults,proposals:[generate(defaults)[0]],selected:0}),d=model.designs[0];model.results=indicativeResults(model,d.id,crypto.randomUUID());return {model,d};}
test('budget, rate, labels and locks do not stale geometry-derived discipline results',()=>{
 const {model,d}=fixture(),room=model.elements.find(e=>e.type==='room')!;
 for(const operations of [[{kind:'brief',values:{budget:7000000,rate:25000}}],[{kind:'rename_room',id:room.id,name:'Family room'}],[{kind:'lock',ids:[room.id],locked:true}]]){
  const next=applyOperations(model,d.id,operations);assert.ok(next.model.results.every(r=>r.freshness==='Current'));
 }
});
test('adding a ground-floor door affects the fire graph and preserves unrelated estimates',()=>{
 const {model,d}=fixture(),wall=model.elements.find(e=>e.type==='wall'&&e.floorId===d.floors[0].id&&e.legacyId?.endsWith('east'))!;
 const next=applyOperations(model,d.id,[{kind:'opening',wallId:wall.id,type:'door',offset:.2,width:1}]);
 assert.equal(next.model.results.find(r=>r.discipline==='Fire')!.freshness,'Reassessment needed');assert.ok(next.model.results.filter(r=>r.discipline!=='Fire').every(r=>r.freshness==='Current'));
});
test('upper-floor partition edits do not pretend that a ground-floor-only fire record covers those floors',()=>{
 const {model,d}=fixture(),wall=model.elements.find(e=>e.type==='wall'&&e.floorId===d.floors[1].id&&e.legacyId?.endsWith('hall-l'))!;if(wall.type!=='wall')throw Error();
 const next=applyOperations(model,d.id,[{kind:'move_partition',id:wall.id,position:wall.x+.1}]);
 assert.equal(next.model.results.find(r=>r.discipline==='Fire')!.freshness,'Current');assert.ok(next.model.results.filter(r=>r.discipline!=='Fire').every(r=>r.freshness==='Reassessment needed'));assert.match(next.model.results.find(r=>r.discipline==='Fire')!.scope!,/Ground-floor/);
});
test('engine-version changes retain old results but require reassessment',()=>{
 const {model,d}=fixture();model.results.forEach(r=>r.engineVersion='indicative-v1');
 const next=applyOperations(model,d.id,[{kind:'brief',values:{budget:7000000}}]);assert.ok(next.model.results.every(r=>r.freshness==='Reassessment needed'&&r.engineVersion==='indicative-v1'));
});
test('circulation and public access roles are fire-graph dependencies and survive renaming',()=>{
 const {model,d}=fixture(),living=model.elements.find(e=>e.type==='room'&&e.name==='Living & dining'&&e.floorId===d.floors[0].id)!;
 const fire=model.results.find(r=>r.discipline==='Fire')!;assert.ok(fire.consumes.includes(`${living.id}.publicAccess`));assert.ok(fire.consumes.includes(`${living.id}.circulation`));
 const renamed=applyOperations(model,d.id,[{kind:'rename_room',id:living.id,name:'Family gathering room'}]);assert.equal(renamed.model.results.find(r=>r.discipline==='Fire')!.freshness,'Current');
 const current=renamed.model.elements.find(e=>e.id===living.id);if(current?.type!=='room')throw Error();assert.equal(current.publicAccess,true);
});
test('requirements and protection notes can be revised and removed through validated proposals',()=>{
 const {model,d}=fixture(),room=model.elements.find(e=>e.type==='room')!;if(room.type!=='room')throw Error();
 const required=applyOperations(model,d.id,[{kind:'requirement',name:room.name,minArea:1,floorId:room.floorId}]).model,r=required.requirements[0];
 const updated=applyOperations(required,d.id,[{kind:'requirement',id:r.id,name:room.name,minArea:2,floorId:room.floorId}]).model;
 assert.equal(updated.requirements[0].id,r.id);assert.equal(updated.requirements[0].minArea,2);
 assert.equal(applyOperations(updated,d.id,[{kind:'remove_requirement',id:r.id}]).model.requirements.length,0);
 const protectedModel=applyOperations(model,d.id,[{kind:'constraint',text:'Preserve this room',elementIds:[room.id]}]).model,c=protectedModel.constraints[0];
 assert.throws(()=>applyOperations(protectedModel,d.id,[{kind:'remove_constraint',id:c.id},{kind:'rename_room',id:room.id,name:'Changed'}]),/protected/);
 const unprotected=applyOperations(protectedModel,d.id,[{kind:'remove_constraint',id:c.id}]).model;
 assert.doesNotThrow(()=>applyOperations(unprotected,d.id,[{kind:'rename_room',id:room.id,name:'Changed'}]));
});
test('site updates preserve customized geometry and reject a smaller envelope that cannot contain it',()=>{
 const {model,d}=fixture();const expanded=applyOperations(model,d.id,[{kind:'brief',values:{width:16}}]);
 assert.deepEqual(expanded.model.elements,model.elements);assert.equal(expanded.model.brief.width,16);assert.equal(expanded.model.results.find(r=>r.discipline==='MEP')!.freshness,'Current');
 assert.throws(()=>applyOperations(model,d.id,[{kind:'brief',values:{use:'Office'}}]),/new project/i);
 assert.throws(()=>applyOperations(model,d.id,[{kind:'brief',values:{width:8}}]),/outside/);
});
test('result maturity requires a review purpose and facts cannot contradict the accepted brief',()=>{
 const {model}=fixture();model.results[0].maturity='Reviewed';assert.throws(()=>validateModel(model),/review purpose/);
 model.results[0].reviewPurpose='Concept coordination';assert.doesNotThrow(()=>validateModel(model));
 model.briefValues.budget.value=1;assert.throws(()=>validateModel(model),/source value/);
});
