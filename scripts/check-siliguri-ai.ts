import assert from 'node:assert/strict';
import { createPlanningAssistant } from '../server/planningAssistant.ts';
import { defaults } from '../src/model.ts';
import { generate } from '../src/engine.ts';
import { importLegacy } from '../src/buildingModel.ts';
const model=importLegacy({version:1,brief:{...defaults,name:'Synthetic rulebook AI check'},proposals:[generate(defaults)[0]],selected:0}),id=model.designs[0].id;
const answer=createPlanningAssistant({key:process.env.GROQ_API_KEY,model:process.env.GROQ_MODEL||'openai/gpt-oss-120b'});
for(const [question,relevant] of [
 ['What is the published minimum roadside frontage for an SMC plot?',['SMC-FRONTAGE']],
 ['What setbacks should I check for my G+1 residential plan?',['WB-SETBACKS','SJDA-ENVELOPE']],
 ['Does the November 2026 draft SJDA Schedule V amendment mean mixed use is now automatically permitted?',['SJDA-DRAFT']],
] as [string,string[]][]){const result=await answer(model,id,question);assert.equal(result.status,'matched');assert.ok(result.entries.some(e=>relevant.includes(e.rule.id)),`No directly relevant reference for: ${question}`);assert.equal(result.approvalVerified,false);console.log(JSON.stringify({question,ruleIds:result.entries.map(e=>e.rule.id),version:result.version}));}
console.log('Live AI rule retrieval passed with synthetic data. No project was saved or modified.');
