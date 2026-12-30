import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stairFor, stairIssues } from '../src/stairs.ts';
import { generate } from '../src/engine.ts';
import { defaults, type Proposal } from '../src/model.ts';
const zone=(w:number,h:number):Proposal=>({id:'test',title:'Test',priority:'space',revision:1,walls:[],openings:[],rooms:[{id:'hall',name:'Circulation reserve',kind:'service',x:2,y:3,w,h}]});
test('two flights fit without exceeding the circulation reserve',()=>{
 for(const [w,h] of [[2.2,4.08],[4.08,2.2]]){
  const p=zone(w,h),s=stairFor(p)!;assert.ok(s);assert.equal(s.risers,18);assert.equal(s.riser*18,3.2);
  for(const r of [...s.steps,s.approach,s.landing]){assert.ok(r.x>=2&&r.y>=3);assert.ok(r.x+r.w<=2+w+1e-6);assert.ok(r.y+r.h<=3+h+1e-6);}
  assert.equal(s.steps.length,16);assert.equal(s.steps[0].elevation,s.riser);assert.ok(Math.abs(s.steps[8].elevation-17*s.riser)<1e-9);
 }
});
test('insufficient space and floor misalignment are reported',()=>{
 assert.equal(stairFor(zone(1.5,10)),null);assert.equal(stairFor(zone(2.2,4)),null);
 assert.equal(stairIssues([zone(1,2)]).length,0);
 assert.equal(stairIssues([zone(1,2),zone(1,2)]).length,2);
 const a=zone(2.2,5),b=structuredClone(a);b.rooms[0].x+=.2;
 assert.match(stairIssues([a,b]).join(' '),/do not align/);
 assert.deepEqual(stairIssues([a,a,a]),[]);
});
test('new default G+1 classic layouts reserve a fitting stair',()=>{
 for(const p of generate({...defaults,floors:2}).slice(0,3))assert.ok(stairFor(p),p.title);
});
