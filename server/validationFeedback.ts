import { ZodError } from 'zod';
export function validationFeedback(error:unknown):{code:string;message:string}{
 if(error instanceof ZodError)return {code:'SCHEMA',message:'Use exactly the supplied JSON schema and allowed operation and field enums. Every command must contain operation, target, field, number, text and evidence. Numeric edits require text:null. Use area with set_room_area.'};
 const text=error instanceof Error?error.message:'';
 const rules:[string,RegExp,string][]=[
  ['EVIDENCE_QUOTE',/exact excerpt/,'Copy evidence from the user prompt without paraphrasing. Quote only the clause for the affected room.'],
  ['EVIDENCE_VALUE',/not supported by/,'The numeric or text value must appear in that command\'s quoted evidence. For area edits, copy the destination area, not a calculated width or depth.'],
  ['AREA_DESTINATION',/destination area/,'Use the final target after "to". Quote only this room\'s clause so another room\'s target is not included.'],
  ['ROOM_TARGET',/room target|room does not exist/,'Use an existing room ID from proposal.rooms. "Circulation reserve" can match the unique "Stair / circulation reserve". Never invent room IDs.'],
  ['AREA_COMPLETENESS',/area request was omitted/,'Include every explicit room area target from the request. Associate each destination value with its own room; do not return a partial edit.'],
  ['DUPLICATE_EDIT',/one edit per target/,'Return a single final command for each room or project field. Do not duplicate or overwrite a field in one response.'],
  ['AREA_OPERATION',/area target|either an area target/,'Use operation:set_room_area, field:area, number:requested square metres, text:null. Do not additionally resize or move the same room.'],
  ['GEOMETRY',/overlaps|outside|detached|envelope/,'The proposed geometry fails validation. For explicit area targets use set_room_area and let the application fit dimensions. Do not invent room positions.'],
  ['MIXED_EDITS',/site requirements separately/,'Do not combine set_brief and room edits. Ask the user to separate these requests.'],
  ['INCOMPLETE',/Incomplete response/,'Return one complete JSON response within the token limit.'],
  ['STATUS',/Non-proposed|No supported edits/,'proposed must contain commands. needs_information and unsupported must contain no commands.']
 ];
 const found=rules.find(([,pattern])=>pattern.test(text));
 return found?{code:found[0],message:found[2]}:{code:'INVALID_OUTPUT',message:'Return only supported edits grounded in the request. Use supplied room IDs, valid field/value pairs, and exact source excerpts.'};
}
