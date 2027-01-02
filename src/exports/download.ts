import { exportData, safeName, type ExportInput } from './data.ts';
import { drawingSheets, estimateSheets } from './sheets.ts';
export type ExportFormat='all-pdf'|'all-zip'|'drawings-pdf'|'dxf'|'estimate-xlsx'|'estimate-pdf'|'png'|'json';
export function saveBlob(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
export async function rasterSheet(svg:string,dpi=200){
 const width=Math.round(420/25.4*dpi),height=Math.round(297/25.4*dpi),canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image export is unavailable in this browser.');
 const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'})),img=new Image();
 try{await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(new Error('The drawing image could not be prepared.'));img.src=url;});ctx.drawImage(img,0,0,width,height);
  return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('The drawing image could not be saved.')),'image/png'));
 }finally{URL.revokeObjectURL(url);canvas.width=0;canvas.height=0;}
}
export async function sheetsPdf(sheets:string[],title:string){
 const {PDFDocument}=await import('pdf-lib');
 const doc=await PDFDocument.create();doc.setTitle(title);doc.setCreator('Structor');doc.setSubject('Concept drawings and indicative estimates; not for sanction or construction.');
 const {appendSheet}=await import('./vector.ts');
 for(const svg of sheets)await appendSheet(doc,svg);
 return new Blob([new Uint8Array(await doc.save()).buffer],{type:'application/pdf'});
}
export async function downloadExport(format:ExportFormat,input:ExportInput){
 const data=exportData(input),name=safeName(data.model.brief.name)+'-'+safeName(data.design.title)+'-'+safeName(input.revisionId.slice(0,8));
 if(format==='all-pdf'||format==='all-zip'){
  const {drawingPackage}=await import('./drawingPackage.ts');
  const zip=format==='all-zip';
  saveBlob(await drawingPackage(input,zip),name+'-all-drawings.'+(zip?'zip':'pdf'));
  return;
 }
 if(format==='json'){saveBlob(new Blob([JSON.stringify(input.model,null,2)],{type:'application/json'}),name+'-backup.json');return;}
 if(format==='dxf'){const{drawingDxf}=await import('./dxf.ts');saveBlob(new Blob([drawingDxf(input)],{type:'application/dxf'}),name+'.dxf');return;}
 if(format==='estimate-xlsx'){const{estimateWorkbook}=await import('./excel.ts');saveBlob(new Blob([new Uint8Array(await estimateWorkbook(input)).buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),name+'-estimate.xlsx');return;}
 if(format==='png'){const f=data.floors.find(f=>f.id===input.floorId)!;saveBlob(await rasterSheet(drawingSheets(input)[f.index+(input.includeMep&&data.mep?data.floors.length:0)]),name+'-'+safeName(f.name)+(input.includeMep&&data.mep?'-MEP':'')+'.png');return;}
 const sheets=format==='drawings-pdf'?drawingSheets(input):estimateSheets(input);saveBlob(await sheetsPdf(sheets,data.model.brief.name),name+(format==='drawings-pdf'?'-drawings':'-estimate')+'.pdf');
}
