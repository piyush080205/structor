import type { buildingWindows } from '../windows';

export default function WindowCoverage({coverage,busy,preview}:{coverage:ReturnType<typeof buildingWindows>;busy:boolean;preview:()=>void}){
 return <section className="workspace-access workspace-card" aria-label="Room windows">
  <div className="workspace-section-heading"><div><span className="workspace-kicker">ROOM WINDOWS</span><h2>{coverage.covered} / {coverage.roomCount} rooms have windows facing open air</h2><p className="workspace-hint">Checks bedrooms, living and work areas, kitchens, bathrooms and support rooms across all floors. Corridors and stair cores are excluded.</p></div><span className="workspace-pill">Concept check</span></div>
  <div className="workspace-access-floors">{coverage.floors.map(f=><span key={f.index}>{f.index===0?'Ground floor':`Floor ${f.index}`}: {f.covered}/{f.roomCount}</span>)}</div>
  {coverage.issues.length>0&&<details className="workspace-disclosure"><summary>Window issues to review <span>{coverage.issues.length}</span></summary>{coverage.floors.map(f=><div key={f.index}><strong>{f.index===0?'Ground floor':`Floor ${f.index}`}</strong>{f.missing.map(r=><p key={r.id}>{r.name}: {r.hasExposedWall?'window missing on an exposed wall.':'no exposed wall; review the layout or design a ventilation solution.'}</p>)}{f.invalid.map(c=><p key={c.window.id}>Existing window: {c.reason.toLowerCase()}.</p>)}</div>)}</details>}
  {coverage.repairable>0&&<><button className="workspace-button is-subtle" disabled={busy} onClick={preview}>Preview missing windows</button><p className="workspace-hint">Adds windows where an exposed wall has a clear space. Preserves rooms, doors and existing windows. Protected walls are skipped. Enclosed rooms need a layout change; an internal opening cannot provide an outside window.</p></>}
  {coverage.issues.length>0&&coverage.repairable===0&&<p className="workspace-hint">No automatic window additions are available. Review protected walls, available wall space or the room layout.</p>}
  <p className="workspace-hint">Open air includes modelled courtyards and garden gaps. Window area, court dimensions, neighbouring obstructions, ventilation and local-rule compliance still need review.</p>
 </section>;
}
