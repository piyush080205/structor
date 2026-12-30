import type { Opening, Room } from './model.ts';
import { isStairCore } from './stairs.ts';

/** Circulation is a model role; a store or a bedroom is not a passageway. */
export const isCirculation=(room:Room)=>room.circulation??(isStairCore(room)||(room.kind==='service'&&/\b(corridor|hall|lobby|passage|circulation)\b/i.test(room.name)));
export function canCrossAccessBoundary(a:Room,b:Room){
 if(a.unitId&&b.unitId&&a.unitId!==b.unitId)return false;
 if(!!a.unitId!==!!b.unitId){const unit=a.unitId?a:b,shared=a.unitId?b:a;if(!isCirculation(unit)||!isCirculation(shared)||isStairCore(shared))return false;}
 for(const [room,access] of [[a,b],[b,a]])if(!isCirculation(room)&&room.accessZone==='staff'&&isCirculation(access)&&access.accessZone!=='staff')return false;
 if(a.accessZone&&b.accessZone&&a.accessZone!==b.accessZone&&a.accessZone!=='shared'&&b.accessZone!=='shared'&&(!isCirculation(a)||!isCirculation(b)))return false;
 return true;
}
export const canGenerateDoorBetween=(a:Room,b:Room)=>(isCirculation(a)||isCirculation(b))&&canCrossAccessBoundary(a,b);
/** Public entry/living spaces may distribute access; private rooms are destinations. */
export const canWalkThrough=(room:Room)=>isCirculation(room)||(room.publicAccess??((room.kind==='living'||room.kind==='work')&&/\b(living|dining|reception|open work|lobby)\b/i.test(room.name)&&!/(bed|bath|toilet|kitchen|pantry|stock)/i.test(room.name)));

/** Explicit false records a user-edited opening and overrides the legacy ID convention. */
export function generatedAccessOpening(opening:Pick<Opening,'accessGenerated'>&{id:string;legacyId?:string}){
 return opening.accessGenerated??/-access-\d+$/.test(opening.legacyId??opening.id);
}
