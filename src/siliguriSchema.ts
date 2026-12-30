import { z } from 'zod';
export const planningFactsSchema=z.object({
 designId:z.string().uuid(),jurisdiction:z.enum(['unknown','smc','other']),
 parcelReference:z.string().trim().max(300),planningZone:z.string().trim().max(150),
 frontageM:z.number().finite().nonnegative().max(10000).nullable(),
 accessWidthM:z.number().finite().nonnegative().max(1000).nullable(),
 surveyReference:z.string().trim().min(3).max(500),
}).strict();
export type PlanningFacts=z.infer<typeof planningFactsSchema>;
