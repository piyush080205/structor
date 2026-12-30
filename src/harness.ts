import { z } from 'zod';
import { briefSchema, proposalSchema, type Brief, type Proposal } from './model.ts';
import { geometryIssues } from './engine.ts';
import { applyRoomAreas } from './areaEdits.ts';

export const commandSchema = z.object({
  operation:z.enum(['set_brief','rename_room','resize_room','move_room','set_room_area']),
  target:z.string().max(80),field:z.enum(['width','depth','floors','budget','roadWidth','front','rear','side','rate','use','name','x','y','w','h','area']),
  number:z.number().finite().nullable(),text:z.string().max(100).nullable(),evidence:z.string().min(1).max(1000)
}).strict();
export const planSchema = z.object({status:z.enum(['proposed','needs_information','unsupported']),commands:z.array(commandSchema).max(10),missing:z.array(z.enum(['dimensions','building_use','room_target','requested_change','site_information'])).max(5)}).strict();
export type IntentPlan=z.infer<typeof planSchema>;
export const contextSchema=z.object({prompt:z.string().min(1).max(3000),brief:briefSchema,proposal:proposalSchema}).strict();
export type IntentContext=z.infer<typeof contextSchema>;

export const outputJsonSchema={type:'object',additionalProperties:false,properties:{status:{type:'string',enum:['proposed','needs_information','unsupported']},commands:{type:'array',items:{type:'object',additionalProperties:false,properties:{operation:{type:'string',enum:['set_brief','rename_room','resize_room','move_room','set_room_area']},target:{type:'string'},field:{type:'string',enum:['width','depth','floors','budget','roadWidth','front','rear','side','rate','use','name','x','y','w','h','area']},number:{type:['number','null']},text:{type:['string','null']},evidence:{type:'string'}},required:['operation','target','field','number','text','evidence']}},missing:{type:'array',items:{type:'string',enum:['dimensions','building_use','room_target','requested_change','site_information']}}},required:['status','commands','missing']};

const normalized=(text:string)=>text.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const quoteText=(text:string)=>text.normalize('NFKC').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').toLowerCase().replace(/\b(?:sqm|sq\.?\s*m|m2|square\s+met(?:re|er)s?)\b/g,'sqm').replace(/\s+/g,' ').trim();
function resolveTarget(target:string,ctx:IntentContext){
 if(target==='brief'||ctx.proposal.rooms.some(r=>r.id===target))return target;
 const name=normalized(target);
 const matches=ctx.proposal.rooms.filter(r=>normalized(r.name)===name||(name==='circulation reserve'&&normalized(r.name).includes('circulation reserve')));
 return matches.length===1?matches[0].id:target;
}
function mentionsRoom(id:string,ctx:IntentContext){
 const room=ctx.proposal.rooms.find(r=>r.id===id);if(!room)return false;
 const escapedId=room.id.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 if(new RegExp(`(?<![a-z0-9_-])${escapedId}(?![a-z0-9_-])`,'i').test(ctx.prompt))return true;
 const input=` ${normalized(ctx.prompt)} `,name=normalized(room.name);
 if(input.includes(` ${name} `)&&ctx.proposal.rooms.filter(r=>normalized(r.name)===name).length===1)return true;
 return name.includes('circulation reserve')&&input.includes(' circulation reserve ')&&ctx.proposal.rooms.filter(r=>normalized(r.name).includes('circulation reserve')).length===1;
}
export function hasKnownAreaTarget(ctx:IntentContext){return /\bsqm\b|\bm2\b|m²|square\s+met(?:re|er)s?/i.test(ctx.prompt)&&ctx.proposal.rooms.some(r=>mentionsRoom(r.id,ctx));}

/** Independently check explicit room-to-area clauses, including omitted edits. */
function requestedAreas(ctx:IntentContext){
 const input=quoteText(ctx.prompt),mentions:{start:number;end:number;id:string}[]=[];
 for(const room of ctx.proposal.rooms){
  const labels=[room.id,room.name];
  if(normalized(room.name).includes('circulation reserve')&&ctx.proposal.rooms.filter(r=>normalized(r.name).includes('circulation reserve')).length===1)labels.push('circulation reserve');
  for(const label of labels){
   if(label===room.name&&ctx.proposal.rooms.filter(r=>normalized(r.name)===normalized(label)).length!==1)continue;
   const escaped=quoteText(label).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
   for(const match of input.matchAll(new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`,'g')))mentions.push({start:match.index,end:match.index+match[0].length,id:room.id});
  }
 }
 mentions.sort((a,b)=>a.start-b.start||b.end-a.end);
 const unique=mentions.filter((m,i)=>!mentions.slice(0,i).some(prev=>prev.start<=m.start&&prev.end>=m.end));
 const areas:{id:string;area:number}[]=[];
 for(let i=0;i<unique.length;i++){
  const mention=unique[i],clause=input.slice(mention.end,unique[i+1]?.start);
  const targets=[...clause.matchAll(/\bto\s+(-?\d+(?:,\d{3})*(?:\.\d+)?)\s*(sqm|sq\.?\s*ft|square\s+feet|ft2)\b/g)];
  if(targets.length){const match=targets.at(-1)!;areas.push({id:mention.id,area:Number(match[1].replaceAll(',',''))*(match[2]==='sqm'?1:.09290304)});}
 }
 return areas;
}

function validateEvidence(c:z.infer<typeof commandSchema>,ctx:IntentContext){
 if(!quoteText(ctx.prompt).includes(quoteText(c.evidence)))throw new Error('Edit evidence must be an exact excerpt of the user request.');
 if(c.number!==null){
  const evidence=quoteText(c.evidence);
  const numericEvidence=evidence.replace(/\b(m|ft)2(?=\s|$|[.,;])/gi,'$1');
  const tokens=[...numericEvidence.matchAll(/-?\d+(?:,\d{2,3})*(?:\.\d+)?/g)].map(m=>Number(m[0].replaceAll(',','')));
  const multiplier=c.field==='budget'?/crore/i.test(evidence)?10000000:/lakh|lac\b/i.test(evidence)?100000:1:c.field==='area'&&/\b(sq\.?\s*ft|square\s+feet|ft2)\b/i.test(evidence)?.09290304:/^(width|depth|front|rear|side|roadWidth|x|y|w|h)$/.test(c.field)&&/\b(feet|ft)\b/i.test(evidence)?.3048:1;
  if(!tokens.some(n=>Math.abs(n*multiplier-c.number!)<.001))throw new Error('The proposed number is not supported by the quoted request.');
  if(c.field==='area'){
   const destinations=[...evidence.matchAll(/\bto\s+(-?\d+(?:,\d{2,3})*(?:\.\d+)?)/gi)];
   if(destinations.length&&Math.abs(Number(destinations.at(-1)![1].replaceAll(',',''))*multiplier-c.number!)>.001)throw new Error('Use the destination area after to, not the previous area.');
  }
 }else if(c.text){
  const aliases:Record<string,string[]>={House:['house','home','residential'],Apartments:['apartment','apartments'],Shops:['shop','shops'],Office:['office','offices'],Restaurant:['restaurant','restaurants','cafe','café']};
  const terms=c.field==='use'?aliases[c.text]??[]:[c.text];if(!terms.some(t=>c.evidence.toLowerCase().includes(t.toLowerCase())))throw new Error('The proposed text is not supported by the request.');
 }
 if(c.operation!=='set_brief'&&(!mentionsRoom(c.target,ctx)||!mentionsRoom(c.target,{...ctx,prompt:c.evidence})))throw new Error('The room target is missing or ambiguous in the request evidence.');
}

export function validatePlan(raw:unknown,ctx:IntentContext):IntentPlan {
 const parsed=planSchema.parse(raw);
 const plan={...parsed,commands:parsed.commands.map(c=>({...c,target:c.operation==='set_brief'?c.target:resolveTarget(c.target,ctx)}))};
 if(plan.status!=='proposed'&&plan.commands.length)throw new Error('Non-proposed responses cannot contain edits.');
 if(plan.status==='proposed'&&!plan.commands.length)throw new Error('No supported edits were returned.');
 if(plan.status==='proposed'&&plan.missing.length)throw new Error('Proposed responses cannot contain missing information.');
 const keys=plan.commands.map(c=>`${c.target}:${c.field}`);
 if(new Set(keys).size!==keys.length)throw new Error('Specify only one edit per target field.');
 let b:Brief=structuredClone(ctx.brief);let p:Proposal=structuredClone(ctx.proposal);let changedBrief=false;
 for(const c of plan.commands){
   validateEvidence(c,ctx);
   if(c.operation==='set_brief'){
     if(!['width','depth','floors','budget','roadWidth','front','rear','side','rate','use','name'].includes(c.field)||c.target!=='brief')throw new Error('Unsupported brief edit.');
     const isText=c.field==='use'||c.field==='name';
     if(isText?(c.text===null||c.number!==null):(c.number===null||c.text!==null))throw new Error('Edit value type mismatch.');
     b=briefSchema.parse({...b,[c.field]:isText?c.text:c.number});changedBrief=true;
   }else{
     const room=p.rooms.find(r=>r.id===c.target);if(!room)throw new Error('The requested room does not exist.');
     if(c.operation==='rename_room'){
       if(c.field!=='name'||!c.text||c.number!==null)throw new Error('Invalid rename.');room.name=c.text;
     }else if(c.operation==='set_room_area'){
       if(c.field!=='area'||c.number===null||c.number<=0||c.text!==null)throw new Error('Invalid room area target.');
     }else{
       const allowed=c.operation==='resize_room'?['w','h']:['x','y'];
       if(!allowed.includes(c.field)||c.number===null||c.text!==null)throw new Error('Unsupported room edit.');
       Object.assign(room,{[c.field]:c.number});
     }
   }
 }
 if(changedBrief&&plan.commands.some(c=>c.operation!=='set_brief'))throw new Error('Change site requirements separately from editing a room.');
 const areas=plan.commands.filter(c=>c.operation==='set_room_area');
 if(areas.some(a=>plan.commands.some(c=>c.target===a.target&&(c.operation==='resize_room'||c.operation==='move_room'))))throw new Error('Use either an area target or explicit dimensions for a room in one request.');
 if(plan.status==='proposed')for(const requested of requestedAreas(ctx)){
  const command=areas.find(c=>c.target===requested.id);
  if(!command||Math.abs(command.number!-requested.area)>.001)throw new Error('An explicit room area request was omitted or assigned the wrong target value.');
 }
 if(areas.length)p=applyRoomAreas(p,b,areas.map(c=>({id:c.target,area:c.number!})));
 proposalSchema.parse(p);
 if(!changedBrief){const errors=geometryIssues(p,b);if(errors.length)throw new Error(errors.join(' '));}
 if(b.width-2*b.side<4||b.depth-b.front-b.rear<6)throw new Error('The edited brief leaves an unsupported building envelope.');
 return plan;
}
export function applyPlan(plan:IntentPlan,ctx:IntentContext){
 plan=validatePlan(plan,ctx);
 if(plan.status!=='proposed')throw new Error('Only proposed edits can be applied.');
 const brief=structuredClone(ctx.brief),proposal=structuredClone(ctx.proposal);let regenerate=false;
 for(const c of plan.commands){if(c.operation==='set_brief'){Object.assign(brief,{[c.field]:c.text??c.number});if(['width','depth','front','rear','side','use'].includes(c.field)&&ctx.brief[c.field as keyof Brief] !== (c.text??c.number))regenerate=true;}else if(c.operation!=='set_room_area'){const room=proposal.rooms.find(r=>r.id===c.target)!;Object.assign(room,{[c.field]:c.text??c.number});}}
 const targets=plan.commands.filter(c=>c.operation==='set_room_area').map(c=>({id:c.target,area:c.number!}));
 const resized=targets.length?applyRoomAreas(proposal,brief,targets):proposal;
 resized.revision++;return {brief,proposal:resized,regenerate};
}
