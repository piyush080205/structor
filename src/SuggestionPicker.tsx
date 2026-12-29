import { useState } from 'react';
import { Sparkles, Loader2, ArrowRight } from './icons';
import { buildSuggestion, roomLabels, useOptions, type SuggestionSelection, type suggestionKinds } from './suggestions';
import type { Brief, Proposal } from './model';
import { money } from './engine';
const choices:[typeof suggestionKinds[number],string,string][]=[['budget','Budget','Set an investment target'],['floors','Floors','Change total floor count'],['room_width','Room size','Adjust an existing room'],['room_name','Room label','Change a room name'],['building_use','Building use','Switch the project use']];
export default function SuggestionPicker({brief,proposal,busy,onRequest,onPromptRequest,onInvalidate}:{brief:Brief;proposal:Proposal;busy:boolean;onRequest:(selection:SuggestionSelection)=>void;onPromptRequest:(prompt:string)=>void;onInvalidate:()=>void}){
 const [kind,setKind]=useState<SuggestionSelection['kind']>('budget');
 const [budget,setBudget]=useState(Math.min(1000000000,Math.round(brief.budget*1.1/100000)*100000));
 const [floors,setFloors]=useState(brief.floors===3?2:brief.floors+1);
 const [roomId,setRoomId]=useState(proposal.rooms.find(r=>r.kind!=='service')?.id??'');
 const room=proposal.rooms.find(r=>r.id===roomId)??proposal.rooms.find(r=>r.kind!=='service');
 const [width,setWidth]=useState(room?Math.max(1,Math.floor((room.w-.2)*10)/10):1);
 const [label,setLabel]=useState<string>(room?.name==='Study'?'Guest room':'Study');
 const [use,setUse]=useState<string>(brief.use==='House'?'Office':'House');
 const [customPrompt,setCustomPrompt]=useState('');
 const selection:SuggestionSelection={kind,number:kind==='budget'?budget:kind==='floors'?floors:kind==='room_width'?width:null,text:kind==='room_name'?label:kind==='building_use'?use:null,roomId:kind==='room_name'||kind==='room_width'?room?.id??null:null};
 let request='',invalid='';try{request=buildSuggestion(brief,proposal,selection).context.prompt;}catch(error){invalid=(error as Error).message;}
 function change(action:()=>void){onInvalidate();action();}
 const maxBudget=Math.min(1000000000,Math.max(10000000,Math.ceil(brief.budget*2/100000)*100000));
 return <fieldset className="suggestion-picker" disabled={busy}>
  <legend>What would you like to change?</legend>
  <div className="suggestion-slider" role="radiogroup" aria-label="Type of design change">{choices.map(([value,title,detail])=><label className={`suggestion-option ${kind===value?'chosen':''}`} key={value}><input type="radio" name="suggestion-kind" value={value} checked={kind===value} onChange={()=>change(()=>setKind(value))}/><span><strong>{title}</strong><small>{detail}</small></span></label>)}</div>
  <div className="suggestion-controls">
   {kind==='budget'&&<label className="slider-label"><span>Requested budget <strong>{money(budget)}</strong></span><input aria-label="Requested budget" type="range" min="100000" max={maxBudget} step="100000" value={budget} onChange={ev=>change(()=>setBudget(Number(ev.target.value)))}/><small>Current budget {money(brief.budget)}. This updates the budget while preserving your layouts.</small></label>}
   {kind==='floors'&&<label className="slider-label"><span>Total floors, including ground <strong>{floors}</strong></span><input aria-label="Requested floor count" type="range" min="1" max="3" step="1" value={floors} onChange={ev=>change(()=>setFloors(Number(ev.target.value)))}/><small>Ground only = 1. Upper floors repeat the concept layout. Confirm permitted height with your architect.</small></label>}
   {(kind==='room_width'||kind==='room_name')&&<label className="field">Target room<select value={room?.id??''} onChange={ev=>change(()=>{setRoomId(ev.target.value);const selected=proposal.rooms.find(r=>r.id===ev.target.value);if(selected){setWidth(Math.max(1,Math.floor((selected.w-.2)*10)/10));setLabel(selected.name==='Study'?'Guest room':'Study');}})}>{proposal.rooms.filter(r=>r.kind!=='service').map(r=><option value={r.id} key={r.id}>{r.name}</option>)}</select></label>}
   {kind==='room_width'&&<label className="slider-label"><span>Requested width <strong>{width.toFixed(1)} m</strong></span><input aria-label="Requested room width" type="range" min="1" max={Math.max(1,Math.floor((room?.w??1)*10)/10)} step=".1" value={width} onChange={ev=>change(()=>setWidth(Number(ev.target.value)))}/><small>Widths are limited to the current room footprint to avoid overlaps. Adjust nearby walls after resizing a room.</small></label>}
   {kind==='room_name'&&<label className="field">New room label<select value={label} onChange={ev=>change(()=>setLabel(ev.target.value))}>{roomLabels.map(name=><option key={name}>{name}</option>)}</select></label>}
   {kind==='building_use'&&<label className="field">Requested building use<select value={use} onChange={ev=>change(()=>setUse(ev.target.value))}>{useOptions.map(name=><option key={name}>{name}</option>)}</select><small>This creates fresh layouts for the chosen use. Check permitted land use before proceeding.</small></label>}
  </div>
  <div className="suggestion-preview"><span className="eyebrow">YOUR REQUEST</span><p>{invalid||request.replace(/ \(ID [^)]+\)/g,'')}</p></div>
  {invalid&&<p className="suggestion-invalid" role="status">{invalid}</p>}
  <button className="primary suggestion-submit" disabled={busy||!!invalid} onClick={()=>onRequest(selection)} type="button">{busy?<Loader2 size={16} className="spin"/>:<Sparkles size={16}/>} {busy?'Preparing your suggestion…':'Preview change'}{!busy&&<ArrowRight size={15}/>}</button>
  <p className="tiny muted">Review the proposed changes before adding them to your design.</p>
  <div className="custom-prompt-section">
   <label className="field" htmlFor="design-change-prompt"><strong>Or describe your change</strong><span>Describe a change in your own words. Include the room name and the area or dimensions you want to change.</span></label>
   <textarea id="design-change-prompt" className="custom-prompt-input" rows={4} maxLength={3000} value={customPrompt} onChange={ev=>change(()=>setCustomPrompt(ev.target.value))} placeholder={'For example, set my budget to 75 lakh, or rename Bedroom 1 to a study. For a room size change, include its name and the new dimensions.'}/>
   <div className="custom-prompt-actions"><span className="tiny muted">{customPrompt.length.toLocaleString()} / 3,000</span><button type="button" className="primary" disabled={busy||!customPrompt.trim()} onClick={()=>onPromptRequest(customPrompt)}>{busy?<Loader2 size={16} className="spin"/>:<Sparkles size={16}/>} {busy?'Preparing your suggestion...':'Preview my change'}<ArrowRight size={15}/></button></div>
   <p className="tiny muted">You will see the proposed dimensions and area changes before anything is applied.</p>
  </div>
 </fieldset>;
}
