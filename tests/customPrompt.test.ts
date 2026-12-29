import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults } from '../src/model.ts';
import { generate } from '../src/engine.ts';
import { applyPlan } from '../src/harness.ts';
import { customResponseNotice, requestCustomSuggestion } from '../src/suggestionClient.ts';
const proposal=generate(defaults)[0];
const prompt='Set my budget to 75 lakh';
const plan={status:'proposed',commands:[{operation:'set_brief',target:'brief',field:'budget',number:7500000,text:null,evidence:'budget to 75 lakh'}],missing:[]};
function response(value:unknown){return new Response(JSON.stringify({plan:value,model:'groq-test',cached:false,trace:[]}));}
test('custom prompt is sent verbatim to the Groq intent endpoint with current project',async()=>{
 const result=await requestCustomSuggestion('http://local',defaults,proposal,prompt,(async(url,options)=>{
  assert.equal(url,'http://local/api/intent');const body=JSON.parse(options!.body as string);assert.equal(body.prompt,prompt);assert.equal(body.brief.name,defaults.name);assert.deepEqual(body.proposal,proposal);assert.equal('selection' in body,false);return response(plan);
 }) as typeof fetch);
 assert.equal(result.requestPrompt,prompt);assert.equal(result.plan.commands[0].number,7500000);
 assert.equal(applyPlan(result.plan,{prompt:result.requestPrompt,brief:defaults,proposal}).brief.budget,7500000);
});
test('empty prompts never make an API request',async()=>{let calls=0;await assert.rejects(requestCustomSuggestion('http://local',defaults,proposal,'   ',(async()=>{calls++;return response(plan);}) as typeof fetch),/Write a prompt/);assert.equal(calls,0);});
test('overlong prompts are rejected rather than silently truncated',async()=>{let calls=0;await assert.rejects(requestCustomSuggestion('http://local',defaults,proposal,'a'.repeat(3001),(async()=>{calls++;return response(plan);}) as typeof fetch),/3,000/);assert.equal(calls,0);});
test('needs-information responses become a clarification message without edits',async()=>{const result=await requestCustomSuggestion('http://local',defaults,proposal,'Resize my bedroom',(async()=>response({status:'needs_information',commands:[],missing:['room_target','dimensions']})) as typeof fetch);assert.equal(result.plan.status,'needs_information');assert.match(customResponseNotice(result.plan),/exact room name/);assert.match(customResponseNotice(result.plan),/dimensions and units/);});
test('unsupported custom requests explain available capabilities without fabricating a plan',async()=>{const result=await requestCustomSuggestion('http://local',defaults,proposal,'Certify this building as legally compliant',(async()=>response({status:'unsupported',commands:[],missing:[]})) as typeof fetch);assert.equal(result.plan.commands.length,0);assert.match(customResponseNotice(result.plan),/cannot apply/);});
test('custom model outputs still need explicit user evidence for every value',async()=>{await assert.rejects(requestCustomSuggestion('http://local',defaults,proposal,prompt,(async()=>response({...plan,commands:[{...plan.commands[0],number:9000000}]})) as typeof fetch),/not supported/);});
test('supported custom rename may use a name outside the guided label options',async()=>{
 const text='Rename Bedroom 1 to Music room';const rename={status:'proposed',commands:[{operation:'rename_room',target:proposal.rooms[1].id,field:'name',number:null,text:'Music room',evidence:text}],missing:[]};
 const result=await requestCustomSuggestion('http://local',defaults,proposal,text,(async()=>response(rename)) as typeof fetch);assert.equal(result.plan.commands[0].text,'Music room');
});
test('custom network errors remain visible without fallback content',async()=>{await assert.rejects(requestCustomSuggestion('http://local',defaults,proposal,prompt,(async()=>new Response(JSON.stringify({message:'Groq network blocked.'}),{status:503})) as typeof fetch),/network blocked/);});
test('custom response cannot add unchecked prose or invented legal findings',async()=>{await assert.rejects(requestCustomSuggestion('http://local',defaults,proposal,prompt,(async()=>new Response(JSON.stringify({plan,model:'groq-test',cached:false,trace:[],compliance:'approved'}))) as typeof fetch),/invalid response/);});
test('custom response preparation leaves the current project untouched',async()=>{const before=JSON.stringify({brief:defaults,proposal});await requestCustomSuggestion('http://local',defaults,proposal,prompt,(async()=>response(plan)) as typeof fetch);assert.equal(JSON.stringify({brief:defaults,proposal}),before);});
