import { z } from 'zod';
import { briefSchema, proposalSchema, type Brief, type Proposal } from './model.ts';
import { validatePlan, type IntentContext, type IntentPlan } from './harness.ts';

export const suggestionKinds=['budget','floors','room_width','room_name','building_use'] as const;
export const suggestionSelectionSchema=z.object({kind:z.enum(suggestionKinds),number:z.number().finite().nullable(),text:z.string().max(60).nullable(),roomId:z.string().max(80).nullable()}).strict();
export type SuggestionSelection=z.infer<typeof suggestionSelectionSchema>;
export const suggestionRequestSchema=z.object({brief:briefSchema,proposal:proposalSchema,selection:suggestionSelectionSchema}).strict();
export const roomLabels=['Study','Guest room','Home office','Storage'] as const;
export const useOptions=['House','Apartments','Shops','Office'] as const;
export function buildSuggestion(brief:Brief,proposal:Proposal,input:SuggestionSelection):{context:IntentContext;expected:IntentPlan}{
 const selection=suggestionSelectionSchema.parse(input);
 let prompt='',operation='set_brief',target='brief',field='',number:number|null=null,text:string|null=null;
 if(selection.kind==='budget'||selection.kind==='floors'){
  if(selection.text!==null||selection.roomId!==null||selection.number===null)throw new Error('Select a numeric value.');
  field=selection.kind;number=selection.number;
  if(number===brief[selection.kind])throw new Error('Choose a value different from the current value.');
  prompt=selection.kind==='budget'?`Set my budget to ${number} rupees.`:`Set the total number of floors including ground to ${number}.`;
 }else if(selection.kind==='building_use'){
  if(selection.number!==null||selection.roomId!==null||!useOptions.includes(selection.text as typeof useOptions[number]))throw new Error('Select a supported building use.');
  if(selection.text===brief.use)throw new Error('Choose a different building use.');
  field='use';text=selection.text;prompt=`Set the building use to ${text}.`;
 }else{
  const room=proposal.rooms.find(r=>r.id===selection.roomId);if(!room)throw new Error('Select an existing room.');
  target=room.id;
  if(selection.kind==='room_width'){
   if(selection.text!==null||selection.number===null)throw new Error('Select a room width.');
   if(Math.abs(selection.number-room.w)<.001)throw new Error('Choose a different room width.');
   operation='resize_room';field='w';number=selection.number;prompt=`Resize room ${JSON.stringify(room.name)} (ID ${room.id}) to a width of ${number} metres. Keep its other dimensions unchanged.`;
  }else{
   if(selection.number!==null||!roomLabels.includes(selection.text as typeof roomLabels[number]))throw new Error('Select a supported room label.');
   if(selection.text===room.name)throw new Error('Choose a different room label.');
   operation='rename_room';field='name';text=selection.text;prompt=`Rename room ${JSON.stringify(room.name)} (ID ${room.id}) to ${text}.`;
  }
 }
 const context={prompt,brief,proposal};
 const expected=validatePlan({status:'proposed',commands:[{operation,target,field,number,text,evidence:prompt}],missing:[]},context);
 return {context,expected};
}
export function matchesSuggestion(actual:IntentPlan,expected:IntentPlan){
 if(actual.status!=='proposed'||actual.commands.length!==1)return false;
 const a=actual.commands[0],b=expected.commands[0];
 return a.operation===b.operation&&a.target===b.target&&a.field===b.field&&a.text===b.text&&(a.number===b.number||(a.number!==null&&b.number!==null&&Math.abs(a.number-b.number)<.001));
}
