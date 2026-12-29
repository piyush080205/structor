import { lazy, Suspense, useEffect, useState } from 'react';
import HomePage from './HomePage';
import { routeFromHash } from './routes';
const Workspace=lazy(()=>import('./PersistentWorkspace'));

export default function Root(){
 const [route,setRoute]=useState(()=>routeFromHash(window.location.hash));
 useEffect(()=>{const change=()=>setRoute(routeFromHash(window.location.hash));window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
 useEffect(()=>{
  document.title=route==='workspace'?'Workspace · Structor':'Structor — A clearer start to building';
  if(route==='workspace'||window.location.hash==='#/'||!window.location.hash)window.scrollTo(0,0);
  else document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
 },[route]);
 return route==='home'?<HomePage/>:<Suspense fallback={<div className="loading" role="status">Opening your workspace...</div>}><Workspace/></Suspense>;
}
