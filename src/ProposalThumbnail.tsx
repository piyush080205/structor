import { colors, type Proposal } from './model';
export default function ProposalThumbnail({proposal}:{proposal:Proposal}){
 if(!proposal.rooms.length)return null;
 const x=Math.min(...proposal.rooms.map(r=>r.x)),y=Math.min(...proposal.rooms.map(r=>r.y));
 const w=Math.max(...proposal.rooms.map(r=>r.x+r.w))-x,h=Math.max(...proposal.rooms.map(r=>r.y+r.h))-y;
 return <svg className="proposal-thumbnail" viewBox={`${x-.25} ${y-.25} ${w+.5} ${h+.5}`} role="img" aria-label={`${proposal.title} layout preview`}><rect x={x-.25} y={y-.25} width={w+.5} height={h+.5} fill="#f3f5ec"/>{proposal.rooms.map(r=><rect key={r.id} x={r.x+.025} y={r.y+.025} width={r.w-.05} height={r.h-.05} fill={colors[r.kind]} stroke="#647768" strokeWidth=".045"/>)}</svg>;
}
