/** Original, deterministic surfaces. Tile sizes are metres, independent of room or mesh size. */
export type SurfaceKind='grass'|'plaster'|'concrete'|'brick'|'timber'|'paving'|'metal';
export const surfaceTiles:Record<SurfaceKind,number>={grass:2,plaster:1,concrete:2,brick:1.28,timber:1,paving:2.4,metal:1};
const fract=(x:number)=>x-Math.floor(x);
const hash=(x:number,y:number)=>{let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263);h=Math.imul(h^(h>>>13),1274126177);return (h>>>0)/4294967295;};
const smooth=(x:number)=>x*x*(3-2*x);
const noise=(u:number,v:number)=>{const x=Math.floor(u),y=Math.floor(v),a=smooth(fract(u)),b=smooth(fract(v));return (hash(x,y)*(1-a)+hash(x+1,y)*a)*(1-b)+(hash(x,y+1)*(1-a)+hash(x+1,y+1)*a)*b;};
export function surfaceSample(kind:SurfaceKind,u:number,v:number){
 const fine=noise(u*170,v*170),coarse=noise(u*9,v*9);let color=.9,height=.5,roughness=.85;
 switch(kind){
  case 'plaster':color=.94+fine*.055+coarse*.018;height=fine*.7+coarse*.3;roughness=.87+fine*.1;break;
  case 'concrete':color=.77+coarse*.12+fine*.08;height=coarse*.2+fine*.8;roughness=.82+fine*.15;break;
  case 'brick':{const row=Math.floor(v/.08),bx=u/.256+(row%2)*.5,by=fract(v/.08),joint=fract(bx)<.026||by<.085;const brick=noise(Math.floor(bx)*17,row*13);color=joint?.63:.72+brick*.23+fine*.07;height=joint?.15:.64+fine*.17;roughness=joint?.98:.77+fine*.16;break;}
  case 'timber':{const grain=noise(u*64,v*2.5),streak=Math.sin(u*430+noise(u*7,v*4)*9);color=.69+grain*.2+streak*.045+fine*.025;height=.45+grain*.15+streak*.035;roughness=.46+grain*.2;break;}
  case 'paving':{const x=fract(u/.6),y=fract(v/.6),joint=Math.min(x,y)<.012,slab=noise(Math.floor(u/.6)*8,Math.floor(v/.6)*9);color=joint?.53:.84+slab*.08+fine*.045;height=joint?.1:.65+fine*.08;roughness=.8+fine*.13;break;}
  case 'grass':color=.72+coarse*.09+fine*.13;height=fine;roughness=.98;break;
  case 'metal':color=.93+fine*.04;height=.5;roughness=.3+fine*.06;break;
 }
 return {color:Math.min(1,Math.max(0,color)),height:Math.min(1,Math.max(0,height)),roughness};
}
export function surfacePixels(kind:SurfaceKind,size=256){
 const color=new Uint8Array(size*size*4),height=new Uint8Array(color.length),roughness=new Uint8Array(color.length),tile=surfaceTiles[kind];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const p=surfaceSample(kind,x/size*tile,y/size*tile),i=(y*size+x)*4;for(let k=0;k<3;k++){color[i+k]=Math.round(p.color*255);height[i+k]=Math.round(p.height*255);roughness[i+k]=Math.round(p.roughness*255);}color[i+3]=height[i+3]=roughness[i+3]=255;}
 return {color,height,roughness,size,tile};
}
