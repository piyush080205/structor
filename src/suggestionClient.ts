import { z } from 'zod';
import { contextSchema, planSchema, validatePlan } from './harness.ts';
import { buildSuggestion, matchesSuggestion, type SuggestionSelection } from './suggestions.ts';
import type { Brief, Proposal } from './model.ts';
const intentResponseSchema=z.object({plan:planSchema,model:z.string().max(200),cached:z.boolean(),trace:z.array(z.object({step:z.string().max(100),status:z.string().max(100)}).strict()).max(10)}).strict();
const responseSchema=intentResponseSchema.extend({requestPrompt:z.string().max(3000)}).strict();
async function postRequest(api:string,path:string,body:unknown,fetcher:typeof fetch){
 const response=await fetcher(`${api}${path}`,{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(100000),body:JSON.stringify(body)});
 let data:unknown;try{data=await response.json();}catch{throw new Error(`The AI service returned an unreadable response (HTTP ${response.status}). Check that the updated API server is running.`);}
 if(!response.ok){const error=data as {message?:unknown};throw new Error(typeof error?.message==='string'?error.message:response.status===404?'Restart the local backend to enable supported Groq suggestions.':`The AI request failed (HTTP ${response.status}).`);}
 return data;
}
export async function requestSuggestion(api:string,brief:Brief,proposal:Proposal,selection:SuggestionSelection,fetcher:typeof fetch=fetch){
 const built=buildSuggestion(brief,proposal,selection);
 const data=await postRequest(api,'/api/suggestions',{brief,proposal,selection},fetcher);
 const parsed=responseSchema.safeParse(data);if(!parsed.success)throw new Error('The AI service returned an invalid suggestion. Nothing was applied.');
 if(parsed.data.requestPrompt!==built.context.prompt)throw new Error('The returned suggestion belongs to a different request.');
 const plan=validatePlan(parsed.data.plan,built.context);
 if(!matchesSuggestion(plan,built.expected))throw new Error('The returned suggestion does not match your selected change.');
 return {...parsed.data,plan};
}

export async function requestCustomSuggestion(api:string,brief:Brief,proposal:Proposal,prompt:string,fetcher:typeof fetch=fetch){
 const trimmed=prompt.trim();if(!trimmed)throw new Error('Write a prompt before sending it to Groq.');
 if(trimmed.length>3000)throw new Error('Keep the prompt within 3,000 characters.');
 const context=contextSchema.parse({brief,proposal,prompt:trimmed});
 const data=await postRequest(api,'/api/intent',context,fetcher);
 const parsed=intentResponseSchema.safeParse(data);if(!parsed.success)throw new Error('Groq returned an invalid response. Nothing was applied.');
 const plan=validatePlan(parsed.data.plan,context);
 return {...parsed.data,plan,requestPrompt:trimmed};
}

export function customResponseNotice(plan:import('./harness.ts').IntentPlan){
 if(plan.status==='proposed')return '';
 if(plan.status==='unsupported')return 'The current design tools cannot apply this request. You can request changes to the project dimensions, budget, floors or building use, and rename, resize or move an existing room, including target areas in square metres. Try a specific edit with the room name and requested value. Full design generation is not available in this release.';
 const labels:Record<string,string>={dimensions:'the requested dimensions and units',building_use:'the building use',room_target:'the exact room name',requested_change:'the specific change and value',site_information:'the relevant site details'};
 return `A little more detail will help. Please specify ${plan.missing.length?plan.missing.map(key=>labels[key]).join(', '):'the room or project field and the change you want'}. Nothing was changed.`;
}
