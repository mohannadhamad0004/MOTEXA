export const dtcPattern=/\b[pcbu][0-3][0-9a-f]{3}(?:-?[0-9a-f]{2})?\b/giu;

// A hyphen-delimited subtype can share the base-code definition. A proprietary
// undelimited code needs its own catalog entry and is never truncated.
export function baseDtc(code:string){
  return code.replace(/-[0-9A-F]{2}$/u,'');
}
