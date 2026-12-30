import type { Opening, Proposal } from './model.ts';
import { doorConnections } from './doorGraph.ts';

/** Only the known classic-template entry ID is inferred for older saved models. */
export function generatedEntryOpening(opening:Pick<Opening,'entryGenerated'>&{id:string;legacyId?:string}){
 return opening.entryGenerated??/^(economy|space|comfort)-entry$/.test(opening.legacyId??opening.id);
}
/** Instantiate a fresh template on a floor; its ground entrance is not an upper opening. */
export function generatedFloorDrawing(proposal:Proposal,floorIndex:number):Proposal{
 if(floorIndex===0)return proposal;
 const own=proposal.floorLayouts?.find(f=>f.floorIndex===floorIndex);if(own)proposal={...proposal,rooms:own.rooms,walls:own.walls,openings:own.openings};
 const entries=new Set(doorConnections(proposal).filter(d=>d.exterior&&d.door.entryGenerated===true).map(d=>d.door.id));
 return {...proposal,openings:proposal.openings.filter(o=>!entries.has(o.id))};
}
export const generatedFloorDrawings=(proposal:Proposal,floors:number)=>Array.from({length:floors},(_,index)=>generatedFloorDrawing(proposal,index));
