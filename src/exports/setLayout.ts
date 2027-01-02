import {box,line,txt,type Sheet} from './drafting.ts';
import {frame} from './sheets.ts';
import type {ExportData} from './data.ts';

export function issueSet(data:ExportData,pages:Sheet[]){
 const count=Math.ceil(pages.length/30);
 const rows=Math.ceil(Math.min(30,pages.length)/2);
 const index:Sheet[]=[];
 for(let j=0;j<count;j++){
  const title='Drawing register';
  let body=txt(19,54,'DRAWING REGISTER',5,'start','#18383b',true);
  pages.slice(30*j,30*j+30).forEach(({title,code},i)=>{
   const x=i<rows?19:213,y=66+i%rows*10;
   body+=line(x,y+3,x+184,y+3,'#c1cfcc')+txt(x,y,code!,3.2,'start','#196b70',true)
    +txt(x+28,y,title.slice(0,64),3)+txt(x+182,y,String(j*30+i+count+1),3,'end');
  });
  body+=txt(19,230,'DESIGN REVIEW    /    CHECK BEFORE ISSUE',3.7,'start','#18383b',true)
   +txt(19,240,'Dimensions are nominal. Verify site boundaries, north, levels, wall build-ups, opening sizes and service routes.')
   +txt(19,248,'Automatic grids are proposals. Use reviewed material, loading and ground data before sizing foundations or issuing details.');
  index.push({code:'G-00'+(j+1),title,svg:frame(data,title,1,1,body)});
 }
 return [...index,...pages].map(({title,svg,code},i,list)=>{
  const strip=`<g font-family="Helvetica, Arial, sans-serif">`+
   box(10,264,400,23,'white','#18383b')+box(10,264,55,23,'#18383b')+
   txt(15,274,'STRUCTOR',5,'start','white',true)+txt(15,282,'DESIGN REVIEW',2.7,'start','white')+
   txt(70,273,data.model.brief.name.slice(0,52),3.5,'start','#18383b',true)+txt(70,281,title.slice(0,60),3.2)+
   line(211,264,211,287)+txt(216,273,'CONCEPT ONLY   /   NOT FOR CONSTRUCTION',3,'start','#96482d',true)+
   txt(216,281,'Rev. '+data.revisionId.slice(0,40)+'    /    A3',2.7)+line(352,264,352,287)+
   txt(357,274,code!,5,'start','#18383b',true)+txt(357,282,'Sheet '+(i+1)+' / '+list.length,3)+'</g>';
  return {title,code,svg:svg
   .replace(/<text x="[^"]+" y="(?:270|271|276|277|278|281|283|284)"[^>]*>[^<]*<\/text>/g,'')
   .replace('</svg>',strip+'</svg>')};
 });
}
