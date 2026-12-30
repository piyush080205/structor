import { z } from 'zod';
export const buildingTypes = ['House', 'Apartments', 'Shops', 'Office', 'Restaurant'] as const;
export const briefSchema = z.object({
  name: z.string().min(1).max(100), use: z.enum(buildingTypes), width: z.number().min(8).max(40), depth: z.number().min(12).max(60),
  floors: z.number().int().min(1).max(3), budget: z.number().min(100000).max(1000000000), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
  roadWidth: z.number().min(0).max(50), front: z.number().min(0).max(15), rear: z.number().min(0).max(15), side: z.number().min(0).max(10),
  prompt: z.string().max(3000), rate: z.number().min(5000).max(100000),
}).strict();
export type Brief = z.infer<typeof briefSchema>;
export const roomSchema = z.object({id:z.string().min(1).max(80),name:z.string().min(1).max(60),x:z.number().finite(),y:z.number().finite(),w:z.number().finite().min(1),h:z.number().finite().min(1),kind:z.enum(['living','wet','bed','service','work']),unitId:z.string().min(1).max(40).optional(),accessZone:z.enum(['shared','guest','staff']).optional(),circulation:z.boolean().optional(),publicAccess:z.boolean().optional(),stairCore:z.boolean().optional(),stairReverse:z.boolean().optional()}).strict();
export const wallSchema = z.object({id:z.string().min(1).max(80),x:z.number().finite(),y:z.number().finite(),length:z.number().finite().min(0.05),vertical:z.boolean()}).strict();
export const openingSchema = z.object({id:z.string().min(1).max(80),wallId:z.string().min(1).max(80),offset:z.number().finite().min(0),width:z.number().finite().min(0.3).max(5),kind:z.enum(['door','window']),accessGenerated:z.boolean().optional(),entryGenerated:z.boolean().optional(),entryRole:z.enum(['main','service']).optional(),windowGenerated:z.boolean().optional()}).strict();
export const floorLayoutSchema=z.object({floorIndex:z.number().int().min(1).max(2),rooms:z.array(roomSchema).max(100),walls:z.array(wallSchema).max(200),openings:z.array(openingSchema).max(200)}).strict();
export const proposalSchema = z.object({id:z.string(), title:z.string(),priority:z.enum(['economy','space','comfort']),revision:z.number().int().min(1),designFamily:z.string().max(50).optional(),referenceIds:z.array(z.string().max(80)).max(10).optional(),floorLayouts:z.array(floorLayoutSchema).max(2).refine(f=>new Set(f.map(v=>v.floorIndex)).size===f.length,'Duplicate floor layout indices.').optional(),rooms:z.array(roomSchema).max(100),walls:z.array(wallSchema).max(200),openings:z.array(openingSchema).max(200)}).strict();
export type Room = z.infer<typeof roomSchema>; export type Wall = z.infer<typeof wallSchema>; export type Opening = z.infer<typeof openingSchema>; export type Proposal = z.infer<typeof proposalSchema>;
export const projectSchema = z.object({version:z.literal(1),brief:briefSchema,proposals:z.array(proposalSchema).min(1).max(12),selected:z.number().int().min(0).max(11)}).strict().refine(p=>p.selected<p.proposals.length,{message:'Invalid selected proposal.',path:['selected']});
export type Project = z.infer<typeof projectSchema>;
export type Check = {label:string;status:'pass'|'fail'|'unverified';detail:string;source?:string};
export const defaults: Brief = { name:'Siliguri residence',use:'House',width:15,depth:24,floors:2,budget:6500000,latitude:26.7271,longitude:88.3953,roadWidth:6,front:3,rear:2,side:1.5,prompt:'A bright family home with three bedrooms, a generous living area and stacked wet spaces.',rate:24000 };
export const isCommercialUse=(use:Brief['use'])=>use==='Office'||use==='Shops'||use==='Restaurant';
export const usePrompts:Record<Brief['use'],string>={House:defaults.prompt,Apartments:'Independent dwelling units with private foyers, kitchens and baths around shared stair access.',Office:'Reception, workspaces, meeting rooms and support areas with shared circulation.',Shops:'Retail display and sales spaces with stock, staff facilities and customer access.',Restaurant:'Guest dining, customer toilets and welcome areas separated from kitchen, food preparation, dry storage and staff service access.'};
export const colors: Record<Room['kind'],string> = {living:'#e7ebdb',wet:'#dbe9ec',bed:'#eee4d9',service:'#e1e0ea',work:'#e3e8df'};
export const uid = () => crypto.randomUUID();
