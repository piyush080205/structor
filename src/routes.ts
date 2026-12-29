export type Route='home'|'workspace';
/** Hash routes work on local Vite, static hosts and refresh without server rewrites. */
export function routeFromHash(hash:string):Route {
 return /^#\/workspace(?:[/?]|$)/.test(hash)?'workspace':'home';
}
