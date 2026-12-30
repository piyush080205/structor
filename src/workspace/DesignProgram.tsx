import type { BuildingModelV2 } from '../buildingModel';
import type { Proposal } from '../model';
import { typologyCatalog } from '../typedLayouts';
import { designResearch } from '../designResearch';

export default function DesignProgram({design,drawing}:{design:BuildingModelV2['designs'][number];drawing:Proposal}){
 const program=typologyCatalog.find(p=>p.id===design.designFamily);
 const units=new Set(drawing.rooms.map(r=>r.unitId).filter(Boolean));
 const staff=drawing.rooms.filter(r=>r.accessZone==='staff'&&!r.circulation).length;
 if(!program)return null;
 return <details className="workspace-program"><summary>How this layout works{units.size?` · ${units.size} independent units on this floor`:staff?` · ${staff} staff rooms on this floor`:''}</summary><p>{program.description}</p><p className="workspace-hint">Each floor is saved separately. Layout and door checks are conceptual; equipment, accessibility, ventilation and statutory design need professional development.</p>{program.referenceIds.length>0&&<div className="workspace-program-sources"><span>Design research</span>{designResearch.filter(s=>(program.referenceIds as readonly string[]).includes(s.id)).map(s=><a key={s.id} href={s.sourceUrl} target="_blank" rel="noreferrer">{s.title} ↗</a>)}</div>}</details>;
}
