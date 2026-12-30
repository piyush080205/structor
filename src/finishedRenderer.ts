import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {surfacePixels,surfaceTiles,type SurfaceKind} from './finishedMaterials';
import type {finishedGeometry,FinishBox} from './finishedGeometry';
import type {Brief} from './model';
import type {AppearanceSettings} from './appearanceSchema';
export type ExteriorCamera={yaw:number;pitch:number;distance:number;eyeLevel?:boolean};
export type InteriorRenderOptions={lights:{x:number;y:number;height:number}[];warm:boolean;lookYaw?:number;eye?:{x:number;y:number}|null};
type Geometry=ReturnType<typeof finishedGeometry>;

/** Browser-only renderer; all architecture comes from finishedGeometry. No remote assets or requests. */
export function createFinishedRenderer(canvas:HTMLCanvasElement,geometry:Geometry,brief:Brief,settings:AppearanceSettings,compact=false,interior?:InteriorRenderOptions){
 const context=canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:true});
 if(!context)throw Error('WebGL 2 unavailable');
 // A reused context may retain DOM texture upload flags; WebGL 3D placeholder uploads require both false.
 context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL,false);context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);

 const renderer=new THREE.WebGLRenderer({canvas,context,antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:compact?'low-power':'high-performance'});
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=settings.lighting==='evening'?1.08:1.12;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(38,1,.1,500),evening=settings.lighting==='evening',cx=brief.width/2,cz=brief.depth/2;
 const bounds=geometry.bounds,target=new THREE.Vector3((bounds.x+bounds.right)/2-cx,bounds.height*.40,(bounds.y+bounds.bottom)/2-cz),extent=Math.max(bounds.right-bounds.x,bounds.bottom-bounds.y,bounds.height*1.7,6);
 const textures=new Set<THREE.Texture>(),materials=new Set<THREE.Material>(),geometries=new Set<THREE.BufferGeometry>();let disposed=false;
 const trackGeometry=<T extends THREE.BufferGeometry>(g:T)=>{geometries.add(g);return g;},trackMaterial=<T extends THREE.Material>(m:T)=>{materials.add(m);return m;};
 const dispose=()=>{if(disposed)return;disposed=true;scene.traverse(o=>{if(o instanceof THREE.InstancedMesh)o.dispose();});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());sun.shadow.map?.dispose();environment?.dispose();renderer.resetState();renderer.dispose();};
 let environment:THREE.WebGLRenderTarget|undefined;
 const sun=new THREE.DirectionalLight(evening?0xffc48a:0xffefd8,evening?2.3:3.1);
 try{
  // A local HDR sky supplies both the visible horizon and roughness-filtered reflections.
  const skyWidth=512,skyHeight=256,skyData=new Float32Array(skyWidth*skyHeight*4),sunDir=new THREE.Vector3(-.7,evening?.32:.95,.9).normalize();
  for(let y=0;y<skyHeight;y++)for(let x=0;x<skyWidth;x++){
   const elevation=-Math.cos(y/(skyHeight-1)*Math.PI),azimuth=x/skyWidth*Math.PI*2,direction=new THREE.Vector3(-Math.sin(azimuth)*Math.sqrt(1-elevation*elevation),elevation,Math.cos(azimuth)*Math.sqrt(1-elevation*elevation));
   const top=new THREE.Color(evening?'#3d5576':'#99bdd8'),horizon=new THREE.Color(evening?'#dac4ad':'#e5e7df'),ground=new THREE.Color(evening?'#494c43':'#73796b');
   const color=elevation>=0?horizon.clone().lerp(top,Math.pow(elevation,.48)):horizon.clone().lerp(ground,Math.min(1,-elevation*3));
   const glow=Math.pow(Math.max(0,direction.dot(sunDir)),evening?18:32)*(evening?1.9:1.1);color.add(new THREE.Color(1,.75,.45).multiplyScalar(glow));const i=(y*skyWidth+x)*4;skyData[i]=color.r;skyData[i+1]=color.g;skyData[i+2]=color.b;skyData[i+3]=1;
  }
  const sky=new THREE.DataTexture(skyData,skyWidth,skyHeight,THREE.RGBAFormat,THREE.FloatType);sky.mapping=THREE.EquirectangularReflectionMapping;sky.needsUpdate=true;textures.add(sky);scene.background=new THREE.Color(evening?'#dac4ad':'#e5e7df');
  const pmrem=new THREE.PMREMGenerator(renderer);try{environment=pmrem.fromEquirectangular(sky);scene.environment=environment.texture;}finally{pmrem.dispose();}scene.environmentIntensity=evening?.42:.52;
  scene.fog=new THREE.Fog(evening?'#dac4ad':'#e5e7df',70,180);
  sun.position.copy(target).addScaledVector(sunDir,45);sun.target.position.copy(target);sun.castShadow=true;sun.shadow.mapSize.set(compact?1024:2048,compact?1024:2048);
  const shadowRange=Math.max(brief.width,brief.depth,bounds.height)*.8;Object.assign(sun.shadow.camera,{left:-shadowRange,right:shadowRange,top:shadowRange,bottom:-shadowRange,near:.5,far:100});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.018;sun.shadow.bias=-.00005;sun.shadow.radius=3;scene.add(sun,sun.target);
  scene.add(new THREE.HemisphereLight(evening?0x98b3de:0xd5e9ff,0x7b775c,evening?.48:.38));
  const fill=new THREE.DirectionalLight(evening?0xb0c5ec:0xddeaff,evening?.35:.28);fill.position.set(20,15,-20);scene.add(fill);
  const surfaceCache=new Map<SurfaceKind,{color:THREE.DataTexture;height:THREE.DataTexture;roughness:THREE.DataTexture}>(),materialCache=new Map<string,THREE.MeshStandardMaterial>();
  const maps=(kind:SurfaceKind)=>{let entry=surfaceCache.get(kind);if(entry)return entry;const p=surfacePixels(kind);const texture=(data:Uint8Array,color=false)=>{const t=new THREE.DataTexture(data,p.size,p.size);t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;textures.add(t);return t;};entry={color:texture(p.color,true),height:texture(p.height),roughness:texture(p.roughness)};surfaceCache.set(kind,entry);return entry;};
  const kindFor=(b:FinishBox):SurfaceKind=>b.material===0?'grass':b.material===4?'brick':b.material===5?'timber':b.material===6?'paving':b.material===7?'metal':b.material===1?'plaster':'concrete';
  const glass=trackMaterial(new THREE.MeshPhysicalMaterial({color:evening?'#d5b586':'#d8e3df',roughness:.075,metalness:0,ior:1.5,reflectivity:1,clearcoat:1,clearcoatRoughness:.04,transmission:.75,thickness:.08,attenuationColor:new THREE.Color('#4d6d65'),attenuationDistance:.18,envMapIntensity:1.5,emissive:evening?'#d9a566':'#000000',emissiveIntensity:evening?.32:0}));
  const luminous=trackMaterial(new THREE.MeshStandardMaterial({color:'#fff2d6',emissive:interior?.warm?'#ffd79a':'#e1ebff',emissiveIntensity:2,roughness:.4}));
  const surface=(b:FinishBox)=>{if(b.material===9)return luminous;if(b.material===3)return glass;const kind=kindFor(b),key=`${b.color}-${kind}`;let m=materialCache.get(key);if(m)return m;const p=maps(kind);m=trackMaterial(new THREE.MeshStandardMaterial({color:b.color,map:p.color,bumpMap:p.height,bumpScale:kind==='brick'?.008:kind==='paving'?.003:kind==='grass'?.014:kind==='timber'?.0015:.001,roughness:kind==='metal'?.52:1,roughnessMap:p.roughness,metalness:kind==='metal'?.72:0,envMapIntensity:kind==='metal'?1:.7}));materialCache.set(key,m);return m;};
  // Project UVs in metres rather than stretching one tile to each wall segment.
  const worldUV=(g:THREE.BufferGeometry,b:FinishBox,kind:SurfaceKind)=>{const p=g.getAttribute('position'),normal=g.getAttribute('normal'),uv=new Float32Array(p.count*2),tile=surfaceTiles[kind];for(let i=0;i<p.count;i++){const x=p.getX(i)+b.x+b.w/2,y=p.getY(i)+b.y+b.h/2,z=p.getZ(i)+b.z+b.d/2,nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i)),nz=Math.abs(normal.getZ(i));uv[i*2]=(nx>ny&&nx>nz?z:x)/tile;uv[i*2+1]=(ny>nx&&ny>nz?z:y)/tile;}g.setAttribute('uv',new THREE.BufferAttribute(uv,2));};
  const batches=new Map<THREE.MeshStandardMaterial,THREE.BufferGeometry[]>();
  for(const b of geometry.boxes){
   if(b.role==='tree-trunk')continue;
   const rounded=['furniture','frame','mullion','coping','sill','door-handle'].includes(b.role),r=Math.min(.012,b.w*.16,b.h*.16,b.d*.16),g=trackGeometry(rounded?new RoundedBoxGeometry(b.w,b.h,b.d,2,r):new THREE.BoxGeometry(b.w,b.h,b.d));worldUV(g,b,kindFor(b));
   g.translate(b.x+b.w/2-cx,b.y+b.h/2,b.z+b.d/2-cz);const material=surface(b),parts=batches.get(material)??[];if(g.index){parts.push(g.toNonIndexed());g.dispose();geometries.delete(g);}else parts.push(g);batches.set(material,parts);
  }
  for(const [material,parts] of batches){const merged=mergeGeometries(parts,false);if(!merged)throw Error('Exterior mesh batch failed');const mesh=new THREE.Mesh(trackGeometry(merged),material);mesh.castShadow=material!==glass;mesh.receiveShadow=material!==glass;scene.add(mesh);for(const part of parts){part.dispose();geometries.delete(part);}}
  // Keep the site edge legible against a neutral surrounding ground, with no invented adjacent buildings.
  const groundGeo=trackGeometry(new THREE.PlaneGeometry(2000,2000)),groundMaterial=trackMaterial(new THREE.MeshStandardMaterial({color:evening?'#78796e':'#b6b7a5',roughness:1}));const ground=new THREE.Mesh(groundGeo,groundMaterial);ground.rotation.x=-Math.PI/2;ground.position.y=-.125;ground.receiveShadow=true;scene.add(ground);
  // Baked diffuse contact shading follows actual walls and roofs; it does not bridge open courts.
  const aoSize=512,aoCanvas=document.createElement('canvas');aoCanvas.width=aoCanvas.height=aoSize;const ao=aoCanvas.getContext('2d')!;ao.fillStyle='#fff';ao.fillRect(0,0,aoSize,aoSize);const siteW=brief.width+.8,siteD=brief.depth+.8;
  for(const b of geometry.boxes.filter(b=>b.role==='exterior-wall'&&b.y<.121)){const x=(b.x+.4)/siteW*aoSize,y=(b.z+.4)/siteD*aoSize,w=b.w/siteW*aoSize,h=b.d/siteD*aoSize;ao.shadowColor='rgba(0,0,0,.55)';ao.shadowBlur=12;ao.fillStyle='#888';ao.fillRect(x,y,w,h);}ao.shadowBlur=0;
  const aoTexture=new THREE.CanvasTexture(aoCanvas);textures.add(aoTexture);const contactMat=trackMaterial(new THREE.MeshBasicMaterial({map:aoTexture,blending:THREE.MultiplyBlending,premultipliedAlpha:true,transparent:true,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1}));const contact=new THREE.Mesh(trackGeometry(new THREE.PlaneGeometry(siteW,siteD)),contactMat);contact.rotation.x=-Math.PI/2;contact.position.set(0,-.014,0);scene.add(contact);
  // Detailed, bounded foliage: every leaf remains inside its saved illustrative canopy footprint.
  const leafShape=new THREE.Shape();leafShape.moveTo(0,-.5);leafShape.quadraticCurveTo(.34,-.1,0,.5);leafShape.quadraticCurveTo(-.34,-.1,0,-.5);
  const leafGeometry=trackGeometry(new THREE.ShapeGeometry(leafShape,3)),leafMaterial=trackMaterial(new THREE.MeshStandardMaterial({color:'#d8dec9',roughness:.86,side:THREE.DoubleSide})),bark=trackMaterial(new THREE.MeshStandardMaterial({color:'#79634a',roughness:.98}));
  const dummy=new THREE.Object3D(),tint=new THREE.Color();let randomState=1837;const random=()=>{randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;return randomState/4294967296;};
  for(const tree of geometry.trees){
   const tx=tree.x-cx,tz=tree.y-cz,trunk=new THREE.Mesh(trackGeometry(new THREE.CylinderGeometry(.038,.075,1.4,9)),bark);trunk.position.set(tx,.7,tz);trunk.castShadow=true;scene.add(trunk);
   const count=compact?550:1400,leaves=new THREE.InstancedMesh(leafGeometry,leafMaterial,count);
   for(let i=0;i<count;i++){const a=random()*Math.PI*2,h=random()*2-1,r=Math.cbrt(random())*.7,rr=Math.sqrt(1-h*h)*r*tree.radius;dummy.position.set(tx+Math.cos(a)*rr,1.7+h*r*tree.radius*1.35,tz+Math.sin(a)*rr);dummy.rotation.set(random()*Math.PI,random()*Math.PI,random()*Math.PI);const s=.11+random()*.08;dummy.scale.set(s*.8,s*1.5,s);dummy.updateMatrix();leaves.setMatrixAt(i,dummy.matrix);tint.setHSL(.20+random()*.055,.23+random()*.18,.24+random()*.16);leaves.setColorAt(i,tint);}leaves.instanceMatrix.needsUpdate=true;leaves.castShadow=true;leaves.receiveShadow=true;scene.add(leaves);
   // A small mulch disc stays within the already clearance-checked tree footprint.
   const mulch=new THREE.Mesh(trackGeometry(new THREE.CircleGeometry(tree.radius*.58,32)),trackMaterial(new THREE.MeshStandardMaterial({color:'#645949',roughness:1})));mulch.rotation.x=-Math.PI/2;mulch.position.set(tx,-.011,tz);mulch.receiveShadow=true;scene.add(mulch);
  }
  if(settings.landscaping&&!compact&&!interior){
   const bladeGeo=trackGeometry(new THREE.BufferGeometry());bladeGeo.setAttribute('position',new THREE.Float32BufferAttribute([-.012,0,0,.012,0,0,.003,.045,.006],3));bladeGeo.computeVertexNormals();
   const count=Math.min(14000,Math.round(brief.width*brief.depth*32)),blades=new THREE.InstancedMesh(bladeGeo,trackMaterial(new THREE.MeshStandardMaterial({color:'#eef0de',roughness:1,side:THREE.DoubleSide})),count),excluded=geometry.boxes.filter(b=>b.role==='floor'||b.role==='entry-path');let placed=0;
   for(let i=0;i<count;i++){const x=.15+random()*(brief.width-.3),z=.15+random()*(brief.depth-.3);if(excluded.some(b=>x>b.x-.06&&x<b.x+b.w+.06&&z>b.z-.06&&z<b.z+b.d+.06)||geometry.trees.some(t=>Math.hypot(t.x-x,t.y-z)<t.radius*.6))continue;dummy.position.set(x-cx,-.018,z-cz);dummy.rotation.set(0,random()*Math.PI*2,0);const scale=.55+random()*.8;dummy.scale.setScalar(scale);dummy.updateMatrix();blades.setMatrixAt(placed,dummy.matrix);tint.setHSL(.19+random()*.045,.22+random()*.16,.3+random()*.12);blades.setColorAt(placed,tint);placed++;}
   blades.count=placed;blades.instanceMatrix.needsUpdate=true;blades.receiveShadow=true;scene.add(blades);
  }
  // Render the smooth visible sky analytically; the HDR texture is reserved for reflections.
  const domeMaterial=trackMaterial(new THREE.ShaderMaterial({toneMapped:false,side:THREE.BackSide,depthWrite:false,depthTest:false,uniforms:{zenith:{value:new THREE.Color(evening?'#3d5576':'#83b8df')},horizon:{value:new THREE.Color(evening?'#dac4ad':'#e5e7df')},nadir:{value:new THREE.Color(evening?'#494c43':'#73796b')},sunDirection:{value:sunDir},dusk:{value:evening?1:0}},vertexShader:`varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,fragmentShader:`uniform vec3 zenith;uniform vec3 horizon;uniform vec3 nadir;uniform vec3 sunDirection;uniform float dusk;varying vec3 direction;
void main(){vec3 d=normalize(direction);vec3 sky=d.y>=0.0?mix(horizon,zenith,pow(d.y,.38)):mix(horizon,nadir,min(1.0,-d.y*3.0));sky+=vec3(1.0,.75,.45)*pow(max(0.0,dot(d,sunDirection)),32.0)*mix(.7,1.2,dusk);gl_FragColor=vec4(sky,1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`}));
  const dome=new THREE.Mesh(trackGeometry(new THREE.SphereGeometry(190,24,16)),domeMaterial);dome.renderOrder=-1000;dome.frustumCulled=false;scene.add(dome);
  if(interior)for(const l of interior.lights.slice(0,16)){const light=new THREE.PointLight(interior.warm?0xffdfaf:0xe2edff,interior.eye?80:35,9,2);light.position.set(l.x-cx,l.height-.08,l.y-cz);scene.add(light);}
  renderer.debug.onShaderError=()=>{throw Error('Exterior material compilation failed');};
  const render=(view:ExteriorCamera,width?:number)=>{
   if(disposed||context.isContextLost())return;
   const ratio=Math.max(canvas.clientWidth,1)/Math.max(canvas.clientHeight,1),dpr=Math.min(devicePixelRatio||1,compact?1:1.75),w=width??Math.max(1,Math.round(canvas.clientWidth*dpr)),h=width?Math.round(width/ratio):Math.max(1,Math.round(canvas.clientHeight*dpr));
   if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false);camera.aspect=ratio;camera.fov=interior?.eye?65:38;camera.updateProjectionMatrix();const distance=view.distance*Math.max(1,1/ratio);const lookTarget=view.eyeLevel?new THREE.Vector3(target.x,1.65,target.z):target;camera.position.copy(lookTarget).add(new THREE.Vector3(Math.cos(view.pitch)*Math.sin(view.yaw),view.eyeLevel?0:Math.sin(view.pitch),Math.cos(view.pitch)*Math.cos(view.yaw)).multiplyScalar(distance));camera.lookAt(lookTarget);if(interior?.eye){camera.position.set(interior.eye.x-cx,1.65,interior.eye.y-cz);camera.lookAt(camera.position.clone().add(new THREE.Vector3(Math.sin(view.yaw),Math.sin(view.pitch-.27),Math.cos(view.yaw))));}
   dome.position.copy(camera.position);renderer.render(scene,camera);canvas.dataset.yaw=String(view.yaw);canvas.dataset.pitch=String(view.pitch);canvas.dataset.shadows='true';canvas.dataset.renderer='physical';canvas.dataset.renderStatus='ready';canvas.dataset.eyeHeight=String(camera.position.y);canvas.dataset.drawCalls=String(renderer.info.render.calls);
  };
  return {render,dispose,extent};
 }catch(error){dispose();throw error;}
}
