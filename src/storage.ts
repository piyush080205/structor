function open():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const request=indexedDB.open('structor',1);request.onupgradeneeded=()=>request.result.createObjectStore('projects');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
export async function get(key:string):Promise<unknown>{const db=await open();try{return await new Promise((resolve,reject)=>{const request=db.transaction('projects').objectStore('projects').get(key);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}finally{db.close();}}
let saveQueue:Promise<void>=Promise.resolve();
export function set(key:string,value:unknown):Promise<void>{
 const snapshot=structuredClone(value);
 const save=saveQueue.catch(()=>{}).then(async()=>{
  const db=await open();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction('projects','readwrite');tx.objectStore('projects').put(snapshot,key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}
 });
 saveQueue=save;return save;
}
