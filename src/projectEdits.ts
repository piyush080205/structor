import { projectSchema, type Project } from './model.ts';
import { generatedFloorDrawings } from './floorOpenings.ts';
import { generate, geometryIssues } from './engine.ts';
import { applyPlan, type IntentPlan } from './harness.ts';
import { generateLibraryDesigns } from './designLibrary.ts';

/** Use the same checks for disk restore, imports and application. */
export function parseProject(raw:unknown):Project {
 const project=projectSchema.parse(raw);
 for(const proposal of project.proposals){
  const issues=generatedFloorDrawings(proposal,project.brief.floors).flatMap(p=>geometryIssues(p,project.brief));
  if(issues.length)throw new Error(issues[0]);
 }
 return project;
}

export function applyProjectPlan(project:Project,plan:IntentPlan,prompt:string):Project {
 const result=applyPlan(plan,{prompt,brief:project.brief,proposal:project.proposals[project.selected]});
 const briefChanged=plan.commands.some(c=>c.operation==='set_brief');
 return parseProject({...project,brief:result.brief,
  selected:result.regenerate?0:project.selected,
  proposals:result.regenerate?generate(result.brief):project.proposals.map((p,i)=>i===project.selected?result.proposal:briefChanged?{...p,revision:p.revision+1}:p)
 });
}

/** Add only missing families, keeping existing revisions and the active design. */
export function addLibraryProposals(project:Project):Project {
 const additions=generateLibraryDesigns(project.brief).filter(next=>!project.proposals.some(old=>old.id===next.id||old.designFamily===next.designFamily)).slice(0,Math.max(0,12-project.proposals.length));
 return parseProject({...project,proposals:[...project.proposals,...additions]});
}
