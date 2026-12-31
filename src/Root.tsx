import { lazy, Suspense, useEffect, useState } from 'react';
import { routeFromHash, type Route } from './routes';
const HomePage=lazy(()=>import('./HomePage'));
const Workspace=lazy(()=>import('./PersistentWorkspace'));

export default function Root(){
 const [route,setRoute]=useState(()=>routeFromHash(window.location.hash));
 useEffect(()=>{const change=()=>setRoute(routeFromHash(window.location.hash));window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
 return <Suspense fallback={<div className="loading" role="status">{route==='workspace'?'Opening your workspace...':'Opening Structor...'}</div>}><RouteContent route={route}/></Suspense>;
}

// Commit navigation effects after the lazy page has mounted so section links
// can find their targets on direct visits and when returning from the workspace.
function RouteContent({route}:{route:Route}){
 useEffect(()=>{
  document.title=route==='workspace'?'Workspace · Structor':'Structor — A clearer start to building';
  if(route==='workspace'||window.location.hash==='#/'||!window.location.hash)window.scrollTo(0,0);
  else document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
 },[route]);
 return route==='home'?<HomePage/>:<Workspace/>;
}
