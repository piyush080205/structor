import type { BuildingModelV2 } from './buildingModel.ts';
export const API=import.meta.env?.VITE_API_BASE_URL??`http://${typeof window==='undefined'?'127.0.0.1':window.location.hostname}:3001`;
export class ApiError extends Error {status:number;constructor(status:number,message:string){super(message);this.name='ApiError';this.status=status;}}
export async function api<T=any>(path:string,body?:unknown,options:{signal?:AbortSignal}={}):Promise<T>{
 let response:Response;
 try{response=await fetch(`${API}/api${path}`,{credentials:'include',method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000)});}
 catch(error){if(options.signal?.aborted)throw error;throw new ApiError(0,'The project connection was interrupted. Your saved design is safe. Reconnect and try again.');}
 const data=await response.json().catch(()=>null);
 if(!response.ok)throw new ApiError(response.status,typeof data?.message==='string'?data.message:response.status===401?'Sign in again to open your saved projects.':'The project service could not complete that action. Please try again.');
 if(data===null)throw new ApiError(503,'The project service returned an incomplete response. Reconnect and try again.');return data as T;
}
export type SavedProject={id:string;revisionId:string;model:BuildingModelV2};
export type ProposalReview={id:string;designId:string;baseRevision:string;model:BuildingModelV2;effects:{added:string[];removed:string[];modified:string[];records?:{label:string;before:string;after:string}[];before:{area:number;cost:number;wallLength:number;openingArea:number};after:{area:number;cost:number;wallLength:number;openingArea:number};affectedSystems:string[];checks:string[];issues:{id:string;message:string}[]}};
