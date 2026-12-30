import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, buildingTypes, proposalSchema, projectSchema } from '../src/model.ts';
import { generatedFloorDrawings } from '../src/floorOpenings.ts';
import { generate, calculate, geometryIssues, checks } from '../src/engine.ts';

for(const use of buildingTypes)for(const floors of [1,2,3])test(`${use}, ${floors} floors generates valid alternatives`,()=>{
 const b={...defaults,use,floors};const proposals=generate(b);assert.equal(proposals.length,use==='House'?6:use==='Restaurant'?2:3);
 for(const p of proposals){proposalSchema.parse(p);assert.deepEqual(geometryIssues(p,b),[]);const c=calculate(p,b);assert.ok(c.total>0);assert.ok(c.cost>0);assert.equal(c.total,Math.round(generatedFloorDrawings(p,floors).flatMap(f=>f.rooms).reduce((sum,r)=>sum+r.w*r.h,0)*100)/100);assert.equal(c.cost,Math.round(c.base*1.1*100)/100);}
 assert.equal(new Set(proposals.map(p=>JSON.stringify(p.rooms.map(r=>[r.x,r.y,r.w,r.h])))).size,proposals.length);
});
test('unsupported envelope is rejected',()=>assert.throws(()=>generate({...defaults,width:8,side:4})));
test('small and large supported plots remain schema-valid',()=>{for(const width of [8,10,20,40])for(const depth of [12,24,60]){const b={...defaults,width,depth};if(width===8||depth===12){assert.throws(()=>generate(b),/No supported layout/);continue;}for(const p of generate(b)){proposalSchema.parse(p);assert.deepEqual(geometryIssues(p,b),[]);}}});
test('overlapping room is rejected',()=>{const p=generate(defaults)[0];p.rooms.push({...p.rooms[0],id:'new'});assert.ok(geometryIssues(p,defaults).some(s=>s.includes('overlaps')));});
test('detached opening is rejected',()=>{const p=generate(defaults)[0];p.openings[0].wallId='invented';assert.ok(geometryIssues(p,defaults).some(s=>s.includes('detached')));});
test('overlapping openings are rejected',()=>{const p=generate(defaults)[0];p.openings.push({...p.openings[0],id:'duplicate-opening'});assert.ok(geometryIssues(p,defaults).some(s=>s.includes('Two openings')));});
test('duplicate IDs are rejected',()=>{const p=generate(defaults)[0];p.rooms[1].id=p.rooms[0].id;assert.ok(geometryIssues(p,defaults).some(s=>s.includes('unique')));});
test('unknown laws and engineering never pass',()=>{const results=checks(generate(defaults)[0],defaults);assert.equal(results.filter(c=>c.status==='pass').length,1);assert.ok(results.filter(c=>c.label!=='Geometry integrity').every(c=>c.status==='unverified'));});
test('quantities update when wall length changes',()=>{const p=generate(defaults)[0],before=calculate(p,defaults);p.walls[0].length-=1;assert.equal(calculate(p,defaults).wallLength,before.wallLength-defaults.floors);});
test('model export round trips',()=>{const project={version:1,brief:defaults,proposals:generate(defaults),selected:0};assert.deepEqual(projectSchema.parse(JSON.parse(JSON.stringify(project))),project);});
test('nonfinite values and oversized projects are rejected',()=>{assert.equal(proposalSchema.safeParse({...generate(defaults)[0],revision:NaN}).success,false);assert.equal(projectSchema.safeParse({version:1,brief:{...defaults,floors:100},proposals:generate(defaults),selected:0}).success,false);});
