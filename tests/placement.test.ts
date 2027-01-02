import {test} from 'node:test';
import assert from 'node:assert/strict';
import {engineeringFixture} from './fixtures/engineering.ts';
import {proposeColumns,columnConflicts} from '../src/engineering/placement.ts';
import {structureCalculation} from '../src/engineering/structure.ts';

test('automatic alternatives cover every storey and feed the RCC solver without coordinates',()=>{
 const {model,design,structure}=engineeringFixture();
 const {options,floors}=proposeColumns(model,design.id,structure.columnDepth,structure.columnWidth);
 assert.equal(options.length,3);
 assert.equal(options[0].clashes,0);
 assert.deepEqual(options,proposeColumns(model,design.id,structure.columnDepth,structure.columnWidth).options);
 for(const {gridX,gridY,clashes} of options){
  const count=gridX.length*gridY.length*floors.length;
  assert.ok(count<=60);
  const result=structureCalculation(model,{...structure,gridX,gridY});
  assert.equal(result.members.filter(m=>m.kind==='column').length,count);
  assert.equal(result.issues.filter(i=>/^Column .* (overlaps|intersects|lies)/.test(i)).length,clashes);
  for(const floor of floors)for(const r of floor.plan.rooms){
   assert.ok(gridX[0]<=r.x+1e-6&&gridX.at(-1)!>=r.x+r.w-1e-6);
   assert.ok(gridY[0]<=r.y+1e-6&&gridY.at(-1)!>=r.y+r.h-1e-6);
  }
 }
});

test('clearance uses column depth on X, width on Y and the full stair envelope',()=>{
 const {model,design}=engineeringFixture();
 const floor=proposeColumns(model,design.id).floors[0];
 const check={...floor,openings:[{...floor.openings[0],x:5,y:5,w:0,h:1}],stair:{x:6,y:7,w:1,h:1}};
 assert.ok(columnConflicts(check,4.7,5.5,.7,.25).some(s=>s.includes('overlaps')));
 assert.ok(!columnConflicts(check,4.7,5.5,.25,.7).some(s=>s.includes('overlaps')));
 assert.ok(columnConflicts(check,6.5,6.8,.25,.5).some(s=>s.includes('stair')));
});

import {importLegacy} from '../src/buildingModel.ts';
import {defaults} from '../src/model.ts';
import {architectureBasis,structuralObstructions} from '../src/engineering/structure.ts';

test('L wing excludes garden bays, clears windows and preserves applied loads',()=>{
 const model=importLegacy({version:1,brief:{...defaults,width:30,depth:40,floors:1},selected:0,
  proposals:[{id:'wing',title:'L wing',revision:1,priority:'comfort',
   rooms:[{id:'a',kind:'bed',name:'Private wing',x:6,y:10,w:8,h:12},
    {id:'b',kind:'living',name:'Living',x:6,y:22,w:16,h:6}],
   walls:[{id:'east',vertical:true,x:14,y:10,length:12},{id:'west',vertical:true,x:6,y:10,length:18},
    {id:'garden',vertical:false,x:14,y:22,length:8}],
   openings:[{id:'window',wallId:'east',kind:'window',offset:8.1,width:.8},
    {id:'other',wallId:'west',kind:'window',offset:5.1,width:1.8}]}]});
 const {structure,design}=engineeringFixture(model);
 const g=proposeColumns(model,design.id).options[0];
 assert.equal(g.clashes,0);
 assert.equal(g.partial,0);
 const input={...structure,gridX:g.gridX,gridY:g.gridY,columnWidth:.3,columnDepth:.3,
  windX:[10],windY:[0],quakeX:[0],quakeY:[0]};
 const result=structureCalculation(model,input);
 assert.equal(result.foundations.length,g.count);
 assert.ok(g.count<g.gridX.length*g.gridY.length);
 assert.ok(result.nodes.every(n=>n.x<=14||n.y>=22));
 assert.ok(!result.issues.some(i=>i.includes('overlaps a window')));
 model.engineering={structures:[{input,basis:architectureBasis(model,design.id)}],services:[]};
 const boxes=structuralObstructions(model,design.id);
 assert.equal(boxes.length,result.members.length+g.count);
 assert.ok(boxes.every(b=>b.x+b.w/2<=14||b.y+b.h/2>=22));
 const total=(name:string,k:number)=>result.cases.find(c=>c.name===name)!.reactions.reduce((s,r)=>s+r.forces[k],0);
 assert.ok(Math.abs(total('Wind +',0)+12)<1e-6);
 const frameWeight=result.members.reduce((s,m)=>s+m.length*(m.kind==='beam'?
  input.density*m.width*(m.depth-input.slabThickness)+input.wallLine:input.density*m.width*m.depth),0);
 const slabWeight=192*(input.deadArea+input.liveArea+input.density*input.slabThickness);
 assert.ok(Math.abs(total('Service',2)-frameWeight-slabWeight)<1e-5);
});
