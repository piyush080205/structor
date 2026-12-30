import type {MepLayout,MepRoute,ServicePoint} from './mepSchema.ts';
/** Clip saved 3D segments to the selected storey; no positions are invented by renderers. */
export function clipServiceRoute(route:MepRoute,low:number,high:number):[ServicePoint,ServicePoint][]{
 const result:[ServicePoint,ServicePoint][]=[];
 for(let i=1;i<route.points.length;i++){const a=route.points[i-1],b=route.points[i],dz=b.z-a.z;
  if(Math.abs(dz)<1e-9){if(a.z>=low&&a.z<=high)result.push([a,b]);continue;}
  const t1=(low-a.z)/dz,t2=(high-a.z)/dz,start=Math.max(0,Math.min(t1,t2)),end=Math.min(1,Math.max(t1,t2));
  if(end<start)continue;const at=(t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+dz*t});result.push([at(start),at(end)]);
 }return result;
}
export const mepSymbols:Record<string,string>={board:'DB',light:'L',switch:'S',socket:'SO','equipment-power':'P','water-source':'W',tap:'T',wc:'WC',basin:'B',sink:'SK',stack:'R','sewer-outlet':'MH','ac-indoor':'AC','ac-outdoor':'ODU',fan:'F',extract:'EF',terminal:'T','condensate-outlet':'CD'};
export function routeFloorSegments(layout:MepLayout,elevation:number,includeUnderground=true){return layout.routes.flatMap(route=>clipServiceRoute(route,elevation===0&&includeUnderground?-10:elevation,elevation+3.2).map(([a,b])=>({route,a,b})));}
