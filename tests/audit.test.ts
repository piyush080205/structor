import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, projectSchema, type Proposal } from '../src/model.ts';
import { calculate, generate, geometryIssues } from '../src/engine.ts';
import { applyPlan, validatePlan, type IntentPlan } from '../src/harness.ts';
import { applyProjectPlan, parseProject } from '../src/projectEdits.ts';
import { applyRoomAreas } from '../src/areaEdits.ts';
import { buildChangePreview } from '../src/changePreview.ts';
import { createAgent } from '../server/agent.ts';

const project=()=>({version:1 as const,brief:structuredClone(defaults),proposals:generate(defaults),selected:1});
const plan=(commands:IntentPlan['commands']):IntentPlan=>({status:'proposed',commands,missing:[]});
const briefEdit=(field:'budget'|'floors'|'rate'|'name'|'width',number:number|null,text:string|null,prompt:string)=>plan([{operation:'set_brief',target:'brief',field,number,text,evidence:prompt}]);

for(const [field,number,text,prompt] of [
 ['budget',7500000,null,'Set budget to 75 lakh'],
 ['floors',3,null,'Set floors to 3'],
 ['rate',25000,null,'Set rate to 25000'],
 ['name',null,'My building','Set name to My building']
] as const)test(`${field} edits preserve every customized layout and selection`,()=>{
 const p=project();p.proposals[1].rooms[0].w-=.3;p.proposals[2].rooms[0].name='Custom zone';
 const before=structuredClone(p),edit=briefEdit(field,number,text,prompt),next=applyProjectPlan(p,edit,prompt);
 assert.equal(next.brief[field],text??number);assert.equal(next.selected,1);
 for(let i=0;i<3;i++){assert.deepEqual(next.proposals[i].rooms,before.proposals[i].rooms);assert.deepEqual(next.proposals[i].walls,before.proposals[i].walls);assert.deepEqual(next.proposals[i].openings,before.proposals[i].openings);}
 const preview=buildChangePreview(edit,{prompt,brief:p.brief,proposal:p.proposals[1]});
 assert.equal(preview.regenerates,false);assert.equal(preview.impact.afterCost,calculate(next.proposals[1],next.brief).cost);
 assert.deepEqual(p,before);
});

test('site changes explicitly regenerate and the preview matches the applied alternative',()=>{
 const p=project(),prompt='Set plot width to 16',edit=briefEdit('width',16,null,prompt);
 const preview=buildChangePreview(edit,{prompt,brief:p.brief,proposal:p.proposals[1]}),next=applyProjectPlan(p,edit,prompt);
 assert.equal(preview.regenerates,true);assert.equal(next.selected,0);assert.deepEqual(next.proposals,generate(next.brief));
 assert.equal(preview.impact.afterArea,calculate(next.proposals[next.selected],next.brief).total);
});

test('raw room-name targets work through validation, preview and apply',()=>{
 const p=project(),prompt='Set Kitchen to 33.32 sqm',ctx={prompt,brief:p.brief,proposal:p.proposals[1]};
 const edit=plan([{operation:'set_room_area',target:'Kitchen',field:'area',number:33.32,text:null,evidence:prompt}]);
 assert.equal(buildChangePreview(edit,ctx).areaPreview[0].after,33.32);
 const next=applyPlan(edit,ctx).proposal.rooms.find(r=>r.name==='Kitchen')!;assert.ok(Math.abs(next.w*next.h-33.32)<1e-8);
});

test('partial or crossed multi-room area edits cannot pass as complete proposals',()=>{
 const p=project(),prompt='Set Kitchen to 33.32 sqm and Circulation Reserve to 28.08 sqm',ctx={prompt,brief:p.brief,proposal:p.proposals[1]};
 const kitchen={operation:'set_room_area' as const,target:'Kitchen',field:'area' as const,number:33.32,text:null,evidence:'Kitchen to 33.32 sqm'};
 assert.throws(()=>validatePlan(plan([kitchen]),ctx),/omitted/);
 assert.throws(()=>validatePlan(plan([{...kitchen,number:28.08,evidence:'Circulation Reserve to 28.08 sqm'}]),ctx),/room target/);
});

test('non-proposed plans cannot increment revisions or be applied',()=>{
 const p=project(),ctx={prompt:'Help',brief:p.brief,proposal:p.proposals[1]};
 assert.throws(()=>applyPlan({status:'unsupported',commands:[],missing:[]},ctx),/Only proposed/);
});

test('duplicate fields and proposed responses asking for information are rejected',()=>{
 const p=project(),prompt='Set budget to 75 lakh',ctx={prompt,brief:p.brief,proposal:p.proposals[1]},edit=briefEdit('budget',7500000,null,prompt);
 assert.throws(()=>validatePlan({...edit,commands:[...edit.commands,...edit.commands]},ctx),/one edit/);
 assert.throws(()=>validatePlan({...edit,missing:['dimensions']},ctx),/missing information/);
});

test('project restore and imports reject selected-index and geometry corruption',()=>{
 const p=project();assert.equal(projectSchema.safeParse({...p,proposals:[p.proposals[0]],selected:2}).success,false);
 p.proposals[0].rooms[0].x=-4;assert.throws(()=>parseProject(p),/outside/);
});

test('geometry checks reject nonfinite coordinates and small real overlaps',()=>{
 const p=generate(defaults)[1];p.walls[0].x=Infinity;assert.ok(geometryIssues(p,defaults).length);
 const q=generate(defaults)[1];q.rooms[0].w+=.005;assert.ok(geometryIssues(q,defaults).some(issue=>issue.includes('overlaps')));
 const r=generate(defaults)[1];r.rooms[0].x-=.005;assert.ok(geometryIssues(r,defaults).some(issue=>issue.includes('outside')));
});

test('fractional site dimensions generate valid shared edges across supported envelopes',()=>{
 for(const width of [8.003,10.127,15.555,39.999])for(const depth of [12.007,24.567,59.999])for(const side of [.127,1.333]){
  const b={...defaults,width,depth,side,front:2.127,rear:1.333};
  // Tight shallow plots are now withheld when the stair blocks the only room route.
  if(depth===12.007||(width===8.003&&side===1.333)){assert.throws(()=>generate(b),/No supported layout/);continue;}
  for(const p of generate(b))assert.deepEqual(geometryIssues(p,b),[],JSON.stringify(b));
 }
});

test('area fitting finds a feasible rectangle that requires both dimensions to change',()=>{
 const b={...defaults,width:10,depth:12,side:0,front:0,rear:0};
 const p:Proposal={id:'test',title:'Test',priority:'space',revision:1,walls:[],openings:[],rooms:[
  {id:'target',name:'Target',kind:'living',x:0,y:0,w:2,h:2},
  {id:'right',name:'Right',kind:'living',x:3,y:0,w:7,h:12},
  {id:'below',name:'Below',kind:'living',x:0,y:3,w:3,h:9}
 ]};
 const next=applyRoomAreas(p,b,[{id:'target',area:8.9}]);assert.deepEqual(geometryIssues(next,b),[]);
 const room=next.rooms[0];assert.ok(Math.abs(room.w*room.h-8.9)<1e-8);assert.ok(room.w<=3&&room.h<=3);
});

test('rounding the per-floor area does not distort repeated-floor totals',()=>{
 const p=generate(defaults)[0];p.rooms=p.rooms.slice(0,1);p.rooms[0].w=1.234;p.rooms[0].h=1;
 assert.equal(calculate(p,{...defaults,floors:3}).total,3.7);
});

test('the Groq correction loop repairs an omitted area edit before showing a proposal',async()=>{
 const p=project(),proposal=p.proposals[1],prompt='Set Kitchen to 33.32 sqm and Circulation Reserve to 28.08 sqm';
 const commands:IntentPlan['commands']=[
  {operation:'set_room_area',target:'Kitchen',field:'area',number:33.32,text:null,evidence:'Kitchen to 33.32 sqm'},
  {operation:'set_room_area',target:'Circulation Reserve',field:'area',number:28.08,text:null,evidence:'Circulation Reserve to 28.08 sqm'}
 ];let calls=0;
 const agent=createAgent({key:'test',model:'test',fetcher:(async()=>{calls++;return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(plan(calls===1?commands.slice(0,1):commands))}}]}));}) as typeof fetch});
 assert.equal((await agent({prompt,brief:p.brief,proposal})).plan.commands.length,2);assert.equal(calls,2);
});

test('Groq provider JSON-generation failures receive one corrective attempt',async()=>{
 const p=project(),prompt='Set budget to 75 lakh',edit=briefEdit('budget',7500000,null,prompt);let calls=0;
 const agent=createAgent({key:'test',model:'test',fetcher:(async()=>{
  calls++;return calls===1?new Response(JSON.stringify({error:{code:'json_validate_failed'}}),{status:400}):new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(edit)}}]}));
 }) as typeof fetch});
 assert.equal((await agent({prompt,brief:p.brief,proposal:p.proposals[1]})).plan.status,'proposed');assert.equal(calls,2);
});

test('changing a returned plan cannot poison the validated cache',async()=>{
 const p=project(),prompt='Set budget to 75 lakh',edit=briefEdit('budget',7500000,null,prompt),ctx={prompt,brief:p.brief,proposal:p.proposals[1]};let calls=0;
 const agent=createAgent({key:'test',model:'test',fetcher:(async()=>{calls++;return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(edit)}}]}));}) as typeof fetch});
 (await agent(ctx)).plan.commands[0].number=9000000;
 const second=await agent(ctx);assert.equal(second.plan.commands[0].number,7500000);second.plan.commands.length=0;
 assert.equal((await agent(ctx)).plan.commands.length,1);assert.equal(calls,1);
});

test('invalid input geometry is rejected before spending a provider call',async()=>{
 const p=project(),proposal=p.proposals[1];proposal.rooms[0].x=-10;let calls=0;
 const agent=createAgent({key:'test',model:'test',fetcher:(async()=>{calls++;return new Response('{}');}) as typeof fetch});
 await assert.rejects(agent({prompt:'Set budget to 75 lakh',brief:p.brief,proposal}),/invalid geometry/);assert.equal(calls,0);
});

test('Indian-grouped rupee amounts and square-foot area units retain evidence checks',()=>{
 const p=project(),prompt='Set budget to 75,00,000 rupees',ctx={prompt,brief:p.brief,proposal:p.proposals[1]};
 assert.equal(validatePlan(briefEdit('budget',7500000,null,prompt),ctx).commands[0].number,7500000);
 const areaPrompt='Set Kitchen to 300 ft²',edit=plan([{operation:'set_room_area',target:'Kitchen',field:'area',number:300*.09290304,text:null,evidence:areaPrompt}]);
 assert.equal(validatePlan(edit,{...ctx,prompt:areaPrompt}).commands[0].number,300*.09290304);
});
