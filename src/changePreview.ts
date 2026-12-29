import type { IntentContext, IntentPlan } from './harness.ts';
import { applyPlan, validatePlan } from './harness.ts';
import { calculate, generate, money, round } from './engine.ts';
export type ChangePreview={regenerates:boolean;changes:{target:string;label:string;before:string;after:string}[];areaPreview:{name:string;before:number;after:number;w:number;h:number}[];impact:{beforeArea:number;afterArea:number;beforeCost:number;afterCost:number;beforeWeeks:number;afterWeeks:number}};
export function buildChangePreview(plan:IntentPlan,ctx:IntentContext):ChangePreview{
 plan=validatePlan(plan,ctx);
 const applied=applyPlan(plan,ctx),next=applied.regenerate?generate(applied.brief)[0]:applied.proposal;
 const before=calculate(ctx.proposal,ctx.brief),after=calculate(next,applied.brief);
 const labels:Record<string,string>={budget:'Budget',floors:'Total floors',use:'Building use',name:'Name',w:'Width',h:'Depth',x:'X position',y:'Y position',area:'Floor area',width:'Plot width',depth:'Plot depth',front:'Front assumption',rear:'Rear assumption',side:'Side assumption',roadWidth:'Road width',rate:'Base rate'};
 const display=(field:string,value:unknown)=>field==='budget'?money(Number(value)):field==='rate'?`${money(Number(value))}/m²`:field==='area'?`${round(Number(value))} m²`:['w','h','x','y','width','depth','front','rear','side','roadWidth'].includes(field)?`${Number(value).toFixed(3)} m`:String(value);
 const changes=plan.commands.map(cmd=>{
  if(cmd.operation==='set_brief')return {target:'Project',label:labels[cmd.field],before:display(cmd.field,ctx.brief[cmd.field as keyof typeof ctx.brief]),after:display(cmd.field,applied.brief[cmd.field as keyof typeof applied.brief])};
  const old=ctx.proposal.rooms.find(r=>r.id===cmd.target)!,room=next.rooms.find(r=>r.id===cmd.target)!;
  return {target:old.name,label:labels[cmd.field],before:display(cmd.field,cmd.field==='area'?old.w*old.h:old[cmd.field as keyof typeof old]),after:display(cmd.field,cmd.field==='area'?room.w*room.h:room[cmd.field as keyof typeof room])};
 });
 const areaPreview=plan.commands.filter(cmd=>cmd.operation==='set_room_area').map(cmd=>{const old=ctx.proposal.rooms.find(r=>r.id===cmd.target)!,room=next.rooms.find(r=>r.id===cmd.target)!;return {name:old.name,before:round(old.w*old.h),after:round(room.w*room.h),w:room.w,h:room.h};});
 return {regenerates:applied.regenerate,changes,areaPreview,impact:{beforeArea:before.total,afterArea:after.total,beforeCost:before.cost,afterCost:after.cost,beforeWeeks:before.weeks,afterWeeks:after.weeks}};
}
