import {test} from 'node:test';
import assert from 'node:assert/strict';
import {engineeringFixture} from './fixtures/engineering.ts';
import {structureCalculation,architectureBasis} from '../src/engineering/structure.ts';
import {servicesBasis} from '../src/engineering/services.ts';
import {currentEngineering} from '../src/exports/currentEngineering.ts';
import {engineeringCsvFiles,engineeringReportPdf,reinforcementDetailSheets} from '../src/exports/submissionPackage.ts';
import {sectionAt,visibleFaces} from '../src/exports/projection.ts';
import {defaults,type Proposal} from '../src/model.ts';
import {generate} from '../src/engine.ts';

test('positive live load requires both service and ultimate coverage',()=>{
 const {model,structure}=engineeringFixture();
 for(const kind of ['service','ultimate','both']){
  const combinations=structure.combinations.map(c=>kind==='both'||c.kind===kind?{...c,live:0}:c);
  assert.throws(()=>structureCalculation(model,{...structure,liveArea:30,combinations}),
   new RegExp('Live load omitted from '+(kind==='both'?'service and ultimate':kind)));
 }
 const zero=structure.combinations.map(c=>({...c,live:0}));
 assert.doesNotThrow(()=>structureCalculation(model,{...structure,liveArea:0,combinations:zero}));
});

test('gravity compression cannot suppress a wind tension case',()=>{
 const {model,structure}=engineeringFixture();
 const result=structureCalculation(model,{...structure,windX:[3000,3000]});
 const reversing=result.members.filter(m=>m.kind==='column'&&m.P>0&&m.Pmin<-.1);
 assert.ok(reversing.length);
 for(const m of reversing){
  assert.equal(m.Pmin,Math.min(...m.envelopes.map(e=>e.Pmin)));
  assert.equal(m.column?.selected,null);
  assert.ok(m.issues.some(i=>i.includes('tension')));
  assert.ok(result.issues.some(i=>i.startsWith(m.id+' in tension under Wind +')));
 }
});

test('stale frame and service records cannot produce submission calculations',async()=>{
 const {model,design,structure,services}=engineeringFixture();
 model.engineering={structures:[{input:structure,basis:architectureBasis(model,design.id)}],services:[]};
 model.engineering.services.push({input:services,basis:servicesBasis(model,design.id)});
 assert.ok(currentEngineering(model,design.id).services);
 model.brief.depth+=1;
 const state=currentEngineering(model,design.id);
 assert.ok(state.staleFrame&&state.staleServices);
 assert.deepEqual(engineeringCsvFiles(model,design.id),{});
 assert.deepEqual(reinforcementDetailSheets(model,design.id,'test'),[]);
 // Deliberately invalid old grid to ensure reporting can still finish.
 structure.gridX=[];
 const report=await engineeringReportPdf(model,design.id,'test');
 assert.ok(report.length>100);
});

test('L-wing projections include setbacks and clip occluded openings',()=>{
 const plan:Proposal={id:'l',title:'Garden',revision:1,priority:'comfort',rooms:[
  {id:'a',kind:'bed',name:'Bedroom',x:6,y:10,w:8,h:12},
  {id:'b',kind:'living',name:'Living',x:6,y:22,w:16,h:6}],
  walls:[{id:'w',vertical:false,x:6,y:22,length:16}],
  openings:[{id:'hidden',kind:'door',wallId:'w',offset:1,width:1},
   {id:'visible',kind:'window',wallId:'w',offset:10,width:2}]};
 for(const side of ['rear','front','left','right'] as const){
  const visible=visibleFaces(plan,side);
  assert.equal(visible.reduce((s,f)=>s+f.end-f.start,0),side==='front'||side==='rear'?16:18);
 }
 const rear=visibleFaces(plan,'rear');
 assert.deepEqual(rear.map(r=>r.depth),[10,22]);
 assert.deepEqual(rear.flatMap(f=>f.openings),[{start:16,end:18,kind:'window'}]);
 assert.deepEqual(visibleFaces(plan,'right').map(r=>r.depth),[14,22]);
});

test('long plot section fits A3 bounds and an empty cut is explicit',()=>{
 const plan=generate({...defaults,width:12,depth:40,floors:1})[0];
 const section=sectionAt([plan],6)!;
 assert.ok(section.right-section.left>20);
 assert.ok(section.x+section.scale*section.left>=35-1e-6);
 assert.ok(section.x+section.scale*section.right<=385+1e-6);
 assert.equal(sectionAt([plan],0),null);
});
