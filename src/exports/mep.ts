import type {mepSizing} from '../engineering/services.ts';
import type {Primitive} from './geometry.ts';
import {mepStyle,mepSystems,type MepLayout} from '../mepSchema.ts';
import {mepSymbols,routeFloorSegments} from '../mepDisplay.ts';
export const mepLayers=['MEP_ELECTRICAL','MEP_WATER','MEP_DRAINAGE','MEP_COOLING','MEP_CONDENSATE','MEP_EXHAUST','MEP_VENT'] as const;
export const mepLayerColors=Object.fromEntries(mepSystems.map((s,i)=>[mepLayers[i],mepStyle[s].color]));
export function mepPrimitives(layout:MepLayout,floorId:string,elevation:number,sizing?:ReturnType<typeof mepSizing>|null):Primitive[]{
 const result:Primitive[]=[],layer=(system:string)=>`MEP_${system.toUpperCase()}` as typeof mepLayers[number];
 for(const {route,a,b} of routeFloorSegments(layout,elevation))if(Math.hypot(b.x-a.x,b.y-a.y)>1e-6)result.push({kind:'line',x:a.x,y:a.y,x2:b.x,y2:b.y,layer:layer(route.system)});
 const seen=new Set<string>();
 for(const n of layout.nodes.filter(n=>n.floorId===floorId&&n.position.z<elevation+3.2)){
  const key=`${n.system}:${n.kind}:${n.position.x.toFixed(5)}:${n.position.y.toFixed(5)}`;if(seen.has(key))continue;seen.add(key);
  result.push({kind:'rect',x:n.position.x-.08,y:n.position.y-.08,w:.16,h:.16,layer:layer(n.system)});
  result.push({kind:'text',x:n.position.x+.18,y:n.position.y-.14,text:mepSymbols[n.kind],height:.15,layer:layer(n.system)});
 }
 for(const s of sizing?.routes??[]){const r=layout.routes.find(r=>r.id===s.routeId);if(!r||r.floorId!==floorId)continue;const p=r.points[Math.floor(r.points.length/2)];result.push({kind:'text',x:p.x+.1,y:p.y+.22,text:s.label,height:.15,layer:layer(r.system)});}
 return result;
}
