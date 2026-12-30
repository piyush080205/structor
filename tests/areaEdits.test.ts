import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults } from '../src/model.ts';
import { generate, geometryIssues, round } from '../src/engine.ts';
import { applyPlan, validatePlan, type IntentContext } from '../src/harness.ts';
import { applyRoomAreas, AreaEditError } from '../src/areaEdits.ts';
import { createAgent, AgentError, systemPrompt } from '../server/agent.ts';
// Preserve the original narrow-corridor geometry for this historical area-edit regression.
const proposal=generate({...defaults,floors:1})[1];
const kitchen=proposal.rooms.find(r=>r.name==='Kitchen')!,hall=proposal.rooms.find(r=>r.kind==='service')!;
const prompt='i want you to decrease size of kitchen to 33.32 sqm and increase circulation reserve from 27.08 sqm to 28.08 sqm';
const ctx:IntentContext={prompt,brief:defaults,proposal};
const commands=[{operation:'set_room_area',target:kitchen.id,field:'area',number:33.32,text:null,evidence:'kitchen to 33.32 sqm'},{operation:'set_room_area',target:hall.id,field:'area',number:28.08,text:null,evidence:'circulation reserve from 27.08 sqm to 28.08 sqm'}];
const plan={status:'proposed',commands,missing:[]};
test('the exact kitchen and circulation request fits the generated space proposal',()=>{
 assert.equal(round(hall.w*hall.h),27.08);const before=JSON.stringify(proposal);const valid=validatePlan(plan,ctx);const result=applyPlan(valid,ctx);
 assert.equal(round(result.proposal.rooms.find(r=>r.id===kitchen.id)!.w*result.proposal.rooms.find(r=>r.id===kitchen.id)!.h),33.32);
 assert.equal(round(result.proposal.rooms.find(r=>r.id===hall.id)!.w*result.proposal.rooms.find(r=>r.id===hall.id)!.h),28.08);
 assert.deepEqual(geometryIssues(result.proposal,defaults),[]);assert.equal(JSON.stringify(proposal),before);
 for(const old of proposal.rooms){const next=result.proposal.rooms.find(r=>r.id===old.id)!;assert.equal(next.x,old.x);assert.equal(next.y,old.y);if(old.id!==hall.id&&old.id!==kitchen.id)assert.deepEqual(next,old);}
 assert.deepEqual(result.proposal.walls,proposal.walls);
});
test('area solver falls back to preserving width when depth-preserving growth collides',()=>{const result=applyRoomAreas(proposal,defaults,[{id:hall.id,area:28.08}]);const next=result.rooms.find(r=>r.id===hall.id)!;assert.equal(next.w,hall.w);assert.ok(Math.abs(next.w*next.h-28.08)<1e-8);});
test('joint area edits work in reverse command order',()=>{const valid=validatePlan({...plan,commands:[...commands].reverse()},ctx);const result=applyPlan(valid,ctx);assert.deepEqual(geometryIssues(result.proposal,defaults),[]);});
test('infeasible area targets fail transactionally with a geometry explanation',()=>{const before=JSON.stringify(proposal);assert.throws(()=>applyRoomAreas(proposal,defaults,[{id:kitchen.id,area:200}]),AreaEditError);assert.equal(JSON.stringify(proposal),before);});
test('area targets must be positive, finite and nonduplicated',()=>{for(const area of [0,-1,Infinity,NaN])assert.throws(()=>applyRoomAreas(proposal,defaults,[{id:kitchen.id,area}]),AreaEditError);assert.throws(()=>applyRoomAreas(proposal,defaults,[{id:kitchen.id,area:33.32},{id:kitchen.id,area:30}]),/one area target/);});
test('old circulation area cannot be mistaken for the new target',()=>{assert.throws(()=>validatePlan({...plan,commands:[{...commands[1],number:27.08}]},ctx),/destination area/);});
test('invented areas fail the same source-evidence checks as dimensions',()=>assert.throws(()=>validatePlan({...plan,commands:[{...commands[0],number:34}]},ctx),/not supported/));
test('circulation alias is rejected if multiple rooms could match',()=>{const duplicate={...proposal,rooms:[...proposal.rooms,{...hall,id:'second-hall'}]};assert.throws(()=>validatePlan({...plan,commands:[commands[1]]},{...ctx,proposal:duplicate}),/ambiguous/);});
test('a room area and explicit dimensions cannot conflict in one plan',()=>{const text=prompt+' and set Kitchen width to 5';assert.throws(()=>validatePlan({...plan,commands:[commands[0],{operation:'resize_room',target:kitchen.id,field:'w',number:5,text:null,evidence:'Kitchen width to 5'}]},{...ctx,prompt:text}),/either an area target/);});
test('provider-returned area plans are accepted without requiring new width or depth inputs',async()=>{const agent=createAgent({key:'fake',model:'test',fetcher:(async()=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(plan)}}]}))) as typeof fetch});const result=await agent(ctx);assert.equal(result.plan.commands.length,2);assert.ok(systemPrompt.includes('set_room_area'));});
test('infeasible model-returned area plans get an area conflict instead of a generic invalid output',async()=>{const text='Set Kitchen to 200 sqm';const invalid={status:'proposed',commands:[{...commands[0],number:200,evidence:text}],missing:[]};const agent=createAgent({key:'fake',model:'test',fetcher:(async()=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(invalid)}}]}))) as typeof fetch});await assert.rejects(agent({...ctx,prompt:text}),(error:unknown)=>error instanceof AgentError&&error.code==='AREA_CONFLICT'&&error.status===422);});
test('a spurious request for known dimensions gets one corrective model attempt',async()=>{let calls=0;const agent=createAgent({key:'fake',model:'test',fetcher:(async()=>{calls++;return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(calls===1?{status:'needs_information',commands:[],missing:['dimensions']}:plan)}}]}));}) as typeof fetch});assert.equal((await agent(ctx)).plan.status,'proposed');assert.equal(calls,2);});
