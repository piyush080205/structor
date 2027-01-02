import {useState} from 'react';
import {frameGrid,columnConflicts,type Grid,type proposeColumns} from '../engineering/placement';

export function ColumnPreview({placement,values,choose,update,automatic,brief,depth,width}:{
 placement:ReturnType<typeof proposeColumns>;values:Record<string,string>;automatic:boolean;
 choose:(grid?:Grid)=>void;update:(key:string,value:string)=>void;
 brief:{width:number;depth:number};depth:number;width:number;
}){
 const [level,setLevel]=useState(0);
 const {floors,options}=placement;
 const floor=floors[level]??floors[0];
 const parse=(key:string)=>values[key].split(',').map(v=>v.trim()?Number(v):NaN);
 const xs=parse('gridX'),ys=parse('gridY');
 const valid=(a:number[],max:number)=>a.length>=2&&a.length<=7&&a.every((v,i)=>v>=0&&v<=max&&(!i||v-a[i-1]>=1));
 const mesh=frameGrid(xs.length<=7?xs:[],ys.length<=7?ys:[],floors.map(f=>f.plan));
 const ok=valid(xs,brief.width)&&valid(ys,brief.depth)&&mesh.count*floors.length<=60;
 const uncovered=ok&&floors.some(f=>f.plan.rooms.some(r=>
  r.x<xs[0]-1e-6||r.y<ys[0]-1e-6||r.x+r.w>xs.at(-1)!+1e-6||r.y+r.h>ys.at(-1)!+1e-6));
 const points=ok?xs.flatMap((x,i)=>ys.flatMap((y,j)=>mesh.column(i,j)?[{x,y,i,j,issues:columnConflicts(floor,x,y,depth,width)}]:[])):[];
 const problems=points.flatMap(p=>p.issues.map(issue=>`Column at (${p.x}, ${p.y}) ${issue}`));
 return <section>
  <h4>{automatic?'Automatic column layout':'Selected column layout'}</h4>
  <p>Ranked by wall and corner alignment, opening clearance, column count and spacing. The 4 m spacing target is a layout preference. An engineer must verify spans, circulation, loads and foundations.</p>
  <div style={{display:'flex',flexWrap:'wrap',gap:6}}>
   {options.map((g,i)=><button type="button" key={i} aria-pressed={String(xs)===String(g.gridX)&&String(ys)===String(g.gridY)}
    onClick={()=>choose(i?g:undefined)}>{i?`Option ${i+1}`:'Auto'} · {g.count} columns · {g.longest.toFixed(2)} m max · {g.clashes} conflicts</button>)}
  </div>
  {!options.length&&<p role="alert">No grid fits the solver limits. Review the footprint and floor count.</p>}
  {ok&&mesh.partial>0&&<p role="alert">Partial bays need explicit slab and support review.</p>}
  {uncovered&&<p role="alert">The selected grid must extend to the outer edges of every floor.</p>}
  <label>Preview floor <select value={floors.indexOf(floor)} onChange={e=>setLevel(Number(e.target.value))}>
   {floors.map((_,i)=><option value={i} key={i}>{i===0?'Ground':`Level ${i}`}</option>)}
  </select></label>
  {ok&&floor?<><svg role="img" aria-label="Proposed columns on floor plan" viewBox={`-1 -1 ${brief.width+2} ${brief.depth+2}`} style={{display:'block',width:'100%',maxHeight:360,background:'#f5f7f6'}}>
   {floor.plan.rooms.map(r=><rect key={r.id} x={r.x} y={r.y} width={r.w} height={r.h} fill="white" stroke="#52606a" strokeWidth=".08"/>)}
   {floor.stair&&<rect x={floor.stair.x} y={floor.stair.y} width={floor.stair.w} height={floor.stair.h} fill="#ffdb92"/>}
   {floor.openings.map((o,i)=><line key={i} x1={o.x} y1={o.y} x2={o.x+o.w} y2={o.y+o.h} stroke="#2a98d3" strokeWidth=".15"/>)}
   <g stroke="#718a85" strokeWidth=".04" strokeDasharray=".15 .12">
    {points.map(({x,y,i,j})=><g key={i+','+j}>
     {mesh.beamX(i,j)&&<line x1={x} y1={y} x2={xs[i+1]} y2={y}/>}
     {mesh.beamY(i,j)&&<line x1={x} y1={y} x2={x} y2={ys[j+1]}/>}
    </g>)}
   </g>
   {points.map(p=><rect key={p.x+','+p.y} x={p.x-depth/2} y={p.y-width/2} width={depth} height={width} fill={p.issues.length?'#c12828':'#006452'} stroke="#182c32" strokeWidth=".035"><title>{p.x}, {p.y} m {p.issues.join(' ')}</title></rect>)}
  </svg>
  <p>{points.length} columns · {depth} × {width} m (X × Y). Blank section dimensions preview at 0.30 m. Blue indicates openings, amber marks stairs and red flags conflicts.</p>
  {problems.length>0&&<details open><summary>{problems.length} conflicts on this floor</summary>{problems.map((s,i)=><p key={i}>{s}</p>)}</details>}
  </>:<p role="alert">Check grid limits and spacing before analysis.</p>}
  <details><summary>Advanced · edit grid lines</summary>
   <p>Move, add or remove entire lines by editing coordinates in metres from the plot’s top-left. Use 2–7 lines per axis at least 1 m apart. Only occupied bays contribute columns. Supports align across floors.</p>
   <div className="delivery-fields">{['gridX','gridY'].map(k=><label key={k}>{k==='gridX'?'X grid lines':'Y grid lines'}<input value={values[k]} onChange={e=>update(k,e.target.value)}/></label>)}</div>
  </details>
 </section>;
}
