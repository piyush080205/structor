import type { BuildingModelV2 } from './buildingModel.ts';
export const API=import.meta.env.VITE_API_BASE_URL??`http://${window.location.hostname}:3001`;
export async function api<T=any>(path:string,body?:unknown):Promise<T>{
 const response=await fetch(`${API}/api${path}`,{credentials:'include',method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await response.json().catch(()=>({message:'The project service did not respond. Please retry.'}));if(!response.ok)throw new Error(data.message??'The request failed.');return data;
}
export type SavedProject={id:string;revisionId:string;model:BuildingModelV2};
export type ProposalReview={id:string;designId:string;baseRevision:string;model:BuildingModelV2;effects:{added:string[];removed:string[];modified:string[];records?:{label:string;before:string;after:string}[];before:{area:number;cost:number;wallLength:number;openingArea:number};after:{area:number;cost:number;wallLength:number;openingArea:number};affectedSystems:string[];checks:string[];issues:{id:string;message:string}[]}};
