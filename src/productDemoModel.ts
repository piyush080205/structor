import {defaults} from './model.ts';
import {generate} from './engine.ts';
import {floorDrawing,importLegacy} from './buildingModel.ts';
import {generateMep} from './mep.ts';
export const demoChapters=[
 {id:'brief',label:'Your brief',title:'Start with the place.',description:'Your plot, your floors, your way of living.',duration:4},
 {id:'plan',label:'Floor plan',title:'Give the idea a shape.',description:'Explore the actual rooms, doors and stairs. Click a room to inspect it.',duration:5},
 {id:'exterior',label:'Exterior',title:'See it take form.',description:'Try different materials on the same building. Drag to find your favourite angle.',duration:6},
 {id:'interior',label:'Interiors',title:'Step into the rooms.',description:'Explore furnishings, finishes and lighting at human height.',duration:6},
 {id:'services',label:'Services',title:'Connect the disciplines.',description:'Follow the service routes. Keep the engineering decisions in view.',duration:5},
 {id:'review',label:'Next steps',title:'Move forward with clarity.',description:'Preview the drawings and see what still needs inputs and professional review.',duration:4},
] as const;
export type DemoChapter=typeof demoChapters[number]['id'];
export const demoDuration=demoChapters.reduce((s,c)=>s+c.duration,0);
export const demoChapterStart=(index:number)=>demoChapters.slice(0,index).reduce((s,c)=>s+c.duration,0);
export function demoMoment(seconds:number){const time=Number.isFinite(seconds)?Math.min(demoDuration,Math.max(0,seconds)):0;let start=0;for(let i=0;i<demoChapters.length;i++){const chapter=demoChapters[i];if(time<start+chapter.duration||i===demoChapters.length-1)return {index:i,chapter,progress:Math.min(1,(time-start)/chapter.duration),time};start+=chapter.duration;}throw Error('Unknown demo chapter.');}
export function createProductDemo(layout:'family'|'courtyard'){
 const brief={...defaults,name:'Structor example home',use:'House' as const},proposals=generate(brief),proposal=layout==='courtyard'?proposals.find(p=>p.id==='house-court')??proposals[0]:proposals[0],model=importLegacy({version:1,brief,proposals:[proposal],selected:0}),design=model.designs[0];
 model.mepLayouts=[generateMep(model,design.id)];const drawings=design.floors.map(f=>floorDrawing(model,design.id,f.id));
 return {model,design,drawings,layout:model.mepLayouts[0],area:drawings.flatMap(p=>p.rooms).reduce((s,r)=>s+r.w*r.h,0)};
}
export type ProductDemoData=ReturnType<typeof createProductDemo>;
