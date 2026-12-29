import { buildSuggestion, matchesSuggestion, suggestionRequestSchema } from '../src/suggestions.ts';
import { AgentError } from './agent.ts';
import type { IntentContext, IntentPlan } from '../src/harness.ts';
export function createSuggestionAgent<T extends {plan:IntentPlan}>(interpret:(ctx:IntentContext)=>Promise<T>){
 return async(raw:unknown)=>{
  const parsed=suggestionRequestSchema.safeParse(raw);if(!parsed.success)throw new AgentError('INVALID_SUGGESTION','The selected suggestion is not supported.',400);
  let built:ReturnType<typeof buildSuggestion>;
  try{built=buildSuggestion(parsed.data.brief,parsed.data.proposal,parsed.data.selection);}catch(error){throw new AgentError('INVALID_SUGGESTION',error instanceof Error?error.message:'The selected change is not valid for this project.',422);}
  const result=await interpret(built.context);
  if(!matchesSuggestion(result.plan,built.expected))throw new AgentError('SUGGESTION_MISMATCH','Groq did not return the selected change. Nothing was applied. Please retry.',422);
  return {...result,requestPrompt:built.context.prompt};
 };
}
