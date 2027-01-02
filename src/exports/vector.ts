import {PDFDocument} from 'pdf-lib';
import {rasterSheet} from './download.ts';

// Use points throughout to preserve physical SVG scale. The built-in PDF
// fonts cannot shape non-Latin scripts, so retain browser rendering there.
export async function appendSheet(doc:PDFDocument,svg:string){
 const width=420*72/25.4,height=297*72/25.4;
 const element=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement;
 if(element.localName!=='svg')throw Error('Invalid drawing markup.');
 const body=element.textContent??'';
 if(/[^\x00-\xff–—‘’“”•…€]/u.test(body)){
  const img=await doc.embedPng(await (await rasterSheet(svg,200)).arrayBuffer());
  doc.addPage([width,height]).drawImage(img,{width,height});
  await img.embed();
  return;
 }
 const [{jsPDF},{svg2pdf}]=await Promise.all([import('jspdf'),import('svg2pdf.js')]);
 const pdf=new jsPDF({orientation:'landscape',unit:'pt',format:[width,height],compress:true,putOnlyUsedFonts:true});
 element.setAttribute('width',String(width));
 element.setAttribute('height',String(height));
 element.querySelectorAll('[font-family]').forEach(node=>node.setAttribute('font-family','sans-serif'));
 await svg2pdf(element,pdf,{width,height});
 const rendered=await PDFDocument.load(pdf.output('arraybuffer'));
 const [page]=await doc.copyPages(rendered,[0]);
 doc.addPage(page);
}
