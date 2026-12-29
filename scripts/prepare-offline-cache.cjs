// Optional recovery for this workstation's read-only npm cache. No network access.
const path=require('node:path');
const npmModules=path.join(path.dirname(process.execPath),'node_modules/npm/node_modules');
const cache=require(path.join(npmModules,'cacache'));
const semver=require(path.join(npmModules,'semver'));
const source=path.join(process.env.LOCALAPPDATA,'npm-cache/_cacache');
const dest=path.resolve('.npm-cache/_cacache');
const prefix='make-fetch-happen:request-cache:https://registry.npmjs.org/';
(async()=>{
 const index=await cache.ls(source);const seen=new Set();
 async function copy(name,range){
  const tag=name+'@'+range;if(seen.has(tag))return;seen.add(tag);
  const key=prefix+name.replace('/','%2f');let entry;
  try{entry=await cache.get(source,key);}catch{console.log('Missing metadata',name);return;}
  const data=JSON.parse(entry.data.toString());
  const versions=Object.keys(data.versions||{}).filter(v=>index[prefix+name+'/-/'+name.split('/').pop()+'-'+v+'.tgz']);
  const version=semver.maxSatisfying(versions,range);if(!version){console.log('Missing version',tag);return;}
  const metadata=structuredClone(entry.metadata);delete metadata.resHeaders.vary;
  await cache.put(dest,key,entry.data,{metadata});
  const tarKey=prefix+name+'/-/'+name.split('/').pop()+'-'+version+'.tgz';
  const tgz=await cache.get(source,tarKey);const tm=structuredClone(tgz.metadata);delete tm.resHeaders.vary;
  await cache.put(dest,tarKey,tgz.data,{metadata:tm});
  const pkg=data.versions[version];
  for(const [dep,versionRange] of Object.entries({...pkg.dependencies,...pkg.optionalDependencies})){
   if((dep.includes('linux')||dep.includes('darwin')||dep.includes('android')||dep.includes('freebsd')||dep.includes('openbsd')||dep.includes('sunos')||dep.includes('aix')||dep.includes('netbsd'))&&!dep.includes('win32'))continue;
   await copy(dep,versionRange);
  }
 }
 const pkg=require('../package.json');for(const [name,range]of Object.entries({...pkg.dependencies,...pkg.devDependencies}))await copy(name,range);
 console.log('Prepared offline cache for',seen.size,'dependency constraints.');
})().catch(error=>{console.error(error.message);process.exitCode=1;});
