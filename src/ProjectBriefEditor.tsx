import { useState } from 'react';
import { buildingTypes } from './model';
import type { BuildingModelV2 } from './buildingModel';

export default function ProjectBriefEditor({model,floorId,selectedIds,propose,expanded=false}:{model:BuildingModelV2;floorId:string;selectedIds:string[];propose:(operations:unknown[])=>void;expanded?:boolean}){
 const brief=model.brief;
 const editable=['name','use','width','depth','front','rear','side','roadWidth','budget','rate','orientation','access','preferences','prompt'] as const;
 const initial=Object.fromEntries(editable.map(key=>[key,key in brief?brief[key as keyof typeof brief]:model.briefValues[key]?.value??null]));
 const [values,setValues]=useState(initial),[requirementId,setRequirementId]=useState<string|undefined>(),[roomName,setRoomName]=useState(''),[area,setArea]=useState<number|''>(''),[roomScope,setRoomScope]=useState(floorId),[constraintId,setConstraintId]=useState<string|undefined>(),[note,setNote]=useState(''),[protect,setProtect]=useState(false);
 const names:Record<string,string>={name:'Project name',use:'Building use',width:'Plot width (m)',depth:'Plot depth (m)',front:'Front clearance (m)',rear:'Rear clearance (m)',side:'Side clearance (m)',roadWidth:'Road width (m)',budget:'Budget (INR)',rate:'Indicative rate (INR/m²)',orientation:'Orientation',access:'Site access',preferences:'Preferences',prompt:'Room and use requirements'};
 const field=(key:typeof editable[number])=><label key={key}>{names[key]}{key==='use'?<select disabled={key==='use'} value={String(values[key])} onChange={e=>setValues({...values,[key]:e.target.value})}>{buildingTypes.map(use=><option key={use}>{use}</option>)}</select>:<input type={typeof initial[key]==='number'?'number':'text'} value={values[key]===null?'':String(values[key])} onChange={e=>setValues({...values,[key]:typeof initial[key]==='number'?e.target.valueAsNumber:e.target.value===''&&!(key in brief)?null:e.target.value})}/>}<small>{model.briefValues[key]?.status??'unknown'}</small></label>;
 const floorName=(id:string|null)=>id?model.designs.flatMap(d=>d.floors.map(f=>({id:f.id,name:`${d.title} · ${f.name}`}))).find(f=>f.id===id)?.name??'Unknown floor':'All designs';
 return <details open={expanded||undefined}><summary>Edit brief and requirements</summary>
  <h3>Site and access</h3><div className="brief-field-grid">{(['width','depth','front','rear','side','roadWidth','orientation','access'] as const).map(field)}</div>
  <h3>Building and floors</h3><div className="brief-field-grid">{(['name','use'] as const).map(field)}</div><p>{brief.floors} independently editable floors. Create a new project to choose another building use. Adding or removing floors requires a new design alternative.</p>
  <h3>Budget and preferences</h3><div className="brief-field-grid">{(['budget','rate','preferences','prompt'] as const).map(field)}</div>
  <button onClick={()=>{const changed=Object.fromEntries(Object.entries(values).filter(([key,value])=>value!==initial[key]));if(Object.keys(changed).length)propose([{kind:'brief',values:changed}]);}}>Preview brief changes</button>
  <p className="muted">Site and use changes retain your layout and must pass the same geometry checks. Clearances remain user assumptions.</p>
  <h3>Required rooms and desired areas</h3>
  {model.requirements.map(r=><div key={r.id}><p>{r.name} · {r.minArea===null?'Area unspecified':`at least ${r.minArea} m²`} · {floorName(r.floorId)}</p><button onClick={()=>{setRequirementId(r.id);setRoomName(r.name);setArea(r.minArea??'');setRoomScope(r.floorId??'');}}>Edit requirement</button><button onClick={()=>propose([{kind:'remove_requirement',id:r.id}])}>Preview removal</button></div>)}
  <label>Required room name<input value={roomName} onChange={e=>setRoomName(e.target.value)}/></label>
  <label>Minimum area (m², optional)<input type="number" min="0" step=".1" value={area} onChange={e=>setArea(e.target.value===''?'':e.target.valueAsNumber)}/></label>
  <label>Applies to<select value={roomScope} onChange={e=>setRoomScope(e.target.value)}><option value="">All designs</option>{model.designs.map(d=><optgroup key={d.id} label={d.title}>{d.floors.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</optgroup>)}</select></label>
  <button disabled={!roomName.trim()} onClick={()=>propose([{kind:'requirement',...(requirementId?{id:requirementId}:{}),name:roomName,minArea:area===''?null:area,floorId:roomScope||null}])}>{requirementId?'Preview updated requirement':'Preview requirement'}</button>
  {requirementId&&<button onClick={()=>{setRequirementId(undefined);setRoomName('');setArea('');}}>Start another requirement</button>}
  <h3>Constraints and protected elements</h3>
  {model.constraints.map(c=><div key={c.id}><p>{c.text} · {c.elementIds.length} protected elements</p><button onClick={()=>{setConstraintId(c.id);setNote(c.text);setProtect(c.elementIds.length>0);}}>Edit note</button><button onClick={()=>propose([{kind:'remove_constraint',id:c.id}])}>Preview removal</button></div>)}
  <label>Design note<textarea value={note} maxLength={1000} onChange={e=>setNote(e.target.value)}/></label>
  <label><input type="checkbox" checked={protect} onChange={e=>setProtect(e.target.checked)}/> Protect the {selectedIds.length} selected elements</label>
  <button disabled={!note.trim()||(protect&&!selectedIds.length&&!constraintId)} onClick={()=>{const existing=model.constraints.find(c=>c.id===constraintId);propose([{kind:'constraint',...(constraintId?{id:constraintId}:{}),text:note,elementIds:protect?(selectedIds.length?selectedIds:existing?.elementIds??[]):[]}]);}}>{constraintId?'Preview updated constraint':'Preview constraint'}</button>
  {constraintId&&<button onClick={()=>{setConstraintId(undefined);setNote('');setProtect(false);}}>Start another constraint</button>}
  <p className="muted">Notes with protected elements prevent edits to those elements. Remove protection in a separate accepted revision before changing their geometry.</p>
 </details>;
}
