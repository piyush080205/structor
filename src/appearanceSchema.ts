import {z} from 'zod';
export const appearanceSettingsSchema=z.object({palette:z.enum(['cream-charcoal','brick-timber','white-grey']),lighting:z.enum(['day','evening']),parapetHeight:z.number().min(.4).max(1.2),landscaping:z.boolean()}).strict();
export type AppearanceSettings=z.infer<typeof appearanceSettingsSchema>;
export const defaultAppearance:AppearanceSettings={palette:'cream-charcoal',lighting:'day',parapetHeight:.8,landscaping:true};
export const appearanceSchema=z.object({designId:z.string().uuid(),settings:appearanceSettingsSchema}).strict();
export const finishPalettes={
 'cream-charcoal':{label:'Cream & charcoal',wall:'#e7dfcf',accent:'#4b5150',base:'#7f8179',roof:'#8a8c86',frame:'#303e43',door:'#946344',paving:'#d3cabc',accentMaterial:2},
 'brick-timber':{label:'Brick & timber',wall:'#b77d63',accent:'#976b48',base:'#776b5f',roof:'#837c70',frame:'#3b4240',door:'#785139',paving:'#cbbdad',accentMaterial:5},
 'white-grey':{label:'White & grey',wall:'#eeeeea',accent:'#747f83',base:'#8f9898',roof:'#909899',frame:'#334148',door:'#686f70',paving:'#d1d5d2',accentMaterial:2},
} as const;
