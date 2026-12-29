import { createAgent, AgentError } from '../server/agent.ts';
import { defaults } from '../src/model.ts';
import { generate } from '../src/engine.ts';
import { buildChangePreview } from '../src/changePreview.ts';
const model=process.env.GROQ_MODEL||'openai/gpt-oss-120b';
const areaMode=process.argv.includes('--area');
const context={prompt:areaMode?'Reduce Kitchen to 33.32 sqm and increase circulation reserve from 27.08 sqm to 28.08 sqm. Keep all other room areas unchanged.':'Set my budget to 70 lakh',brief:defaults,proposal:generate(defaults)[areaMode?1:0]};
try{
 const result=await createAgent({key:process.env.GROQ_API_KEY,model})(context);
 const passed=result.plan.status==='proposed'&&(areaMode?result.plan.commands.some(c=>c.field==='area'&&c.number===33.32)&&result.plan.commands.some(c=>c.field==='area'&&c.number===28.08):result.plan.commands.some(c=>c.field==='budget'&&c.number===7000000));
 console.log(JSON.stringify({ok:passed,model,status:result.plan.status,commands:result.plan.commands.length,trace:result.trace,...(result.plan.status==='proposed'?{preview:buildChangePreview(result.plan,context)}:{missing:result.plan.missing})},null,2));
 if(!passed)process.exitCode=1;
}catch(error){console.error(JSON.stringify({ok:false,code:error instanceof AgentError?error.code:'UNEXPECTED',message:error instanceof AgentError?error.message:'Smoke test failed.',diagnostics:error instanceof AgentError?error.diagnostics:undefined}));process.exitCode=1;}
