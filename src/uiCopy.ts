import type { Check } from './model.ts';

/** Keep calculation/status records intact; present plain-language next steps. */
export function checkForDisplay(check:Check):Check {
 const copy:Record<string,[string,string]>={
  'Assumed setbacks':['Boundary clearances','Confirm the front, rear and side clearances with your local planning team.'],
  'Land use & SJDA compatibility':['Site and land use','Confirm that the intended building use is permitted on this plot.'],
  'SMC jurisdiction & building rules':['Local building permissions','Review the site-specific area, height, parking and access requirements before submission.'],
  'Structural safety':['Structural design','Have a structural engineer review ground conditions, loads, foundations and member sizes.'],
  'Fire & accessibility':['Fire access and escape','Review exit widths, stairs, accessibility and firefighting access with your design team.'],
  'Room connectivity & stair design':['Doors and stairs','Complete the stair details and review access between rooms and floors.'],
  'Commercial feasibility':['Project feasibility','Confirm local rates, service needs and the construction programme with your project team.']
 };
 if(check.label==='Geometry integrity')return {...check,label:'Layout fit',detail:check.status==='pass'?'Rooms, walls and openings fit the current layout checks.':check.detail};
 const entry=copy[check.label];return entry?{...check,label:entry[0],detail:entry[1]}:check;
}
export function checkStatusLabel(status:Check['status']){return status==='pass'?'Fits layout':status==='fail'?'Needs attention':'To review';}

/** Provider/setup diagnostics remain in the service; the UI explains the next step. */
export function messageForDisplay(error:unknown):string {
 if(error instanceof Error&&error.name==='ZodError')return 'Some details need adjusting. Check the values and try again.';
 const message=error instanceof Error?error.message:String(error??'');
 if(/usage limit|rate.limit|quota|HTTP 429/i.test(message))return 'Suggestions are busy right now. Please try again in a little while.';
 if(/timed? ?out|TimeoutError|AbortError/i.test(message))return 'The suggestion took too long. Please try again; your design has not changed.';
 if(/network|EACCES|EPERM|DNS|could not resolve|could not be reached|unreachable|fetch failed|Failed to fetch|HTTP 50[234]|unreadable response|backend/i.test(message))return 'Design suggestions are temporarily unavailable. Please try again shortly. You can continue editing your plan.';
 if(/API key|GROQ_API_KEY|NOT_CONFIGURED|model permissions|model request|HTTP 40[013]|structured outputs/i.test(message))return 'Design suggestions need a connection. Please ask your administrator to complete the setup.';
 if(/Groq|schema|validation \(|invalid (?:response|suggestion)|invalid or unsupported edit|provider|JSON|ZodError/i.test(message))return 'We could not prepare a suitable change from that request. Try one specific edit with the room name and the area or dimensions you want. Your design has not changed.';
 return message||'The change could not be completed. Please try again.';
}
