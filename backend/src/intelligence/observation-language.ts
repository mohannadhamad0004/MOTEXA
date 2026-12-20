import {normalizeSignal} from './knowledge-cues.js';

const terms = [
  'temperature','gauge','engine','battery','braking','brakes','brake','pedal','steering','wheel',
  'vibration','vibrates','shakes','bounces','grinding','squeals','coolant','cooling','radiator',
  'charging','alternator','warning','indicator','cranks','starts','starter','restart','ignition',
  'traffic','highway','stationary','idling','reverse','engage','climbs','wipers','ventilation',
  'conditioner','pressure','diesel','gasoline','exhaust','overnight','transmission','pulsates','pulsing',
  'bouncing','bump','start','crank','steers','vents','charging','sitting','warm','warmth','blows',
  'windscreen','windshield','halfway','light','dead','little','very','height','strength','meaning',
  'pull','pulls','pulling','pulled','holding','holds','held',
] as const;
const vocabulary = new Set<string>(terms);
const anchor = /\b(?:car|vehicle|engine|motor|battery|gauge|pedal|dashboard|wheel|brakes?|starter|coolant|tires?|tyres?|gear|wipers?|air|alternator|traffic|highway|motorway|bump|reverse|crank\w*|vents?)\b|(?:^|[^a-z0-9])[pcbu][0-3][0-9a-f]{3}(?![a-z0-9])|سيار[هة]|مركب[هة]|المحرك|ماتور|موتور|حرار[هة]|فرامل|الدركسيون|بطاري[هة]|لمب[هة]/u;
const words = /\b[a-z]+\b/gu;
const adjacentCode = /[\p{L}\p{N}_@#./-]/u;

function oneChange(left:string,right:string){
  if(Math.abs(left.length-right.length)>1)return false;
  const shorter=left.length<=right.length?left:right;
  const longer=left.length>right.length?left:right;
  let index=0;
  while(index<shorter.length&&shorter[index]===longer[index])index++;
  if(index===shorter.length)return longer.length===shorter.length+1;
  if(shorter.length!==longer.length)return shorter.slice(index)===longer.slice(index+1);
  return shorter.slice(index+1)===longer.slice(index+1)||
    shorter[index]===longer[index+1]&&shorter[index+1]===longer[index]&&shorter.slice(index+2)===longer.slice(index+2);
}

const common = new Map([
  ['tempreture','temperature'],['temperatuer','temperature'],['wheb','when'],['ehen','when'],['colud','could'],
  ['engin','engine'],['battrey','battery'],
]);
const mechanicalNouns=new Set(['engine','battery','steering','brake','brakes','charging','crank','cranks','reverse','wipers','highway','transmission','ventilation','windshield','radiator']);
const shortVariants=new Set(['strt','ded','ovrn','idln']);

/** Spelling is a secondary lexical view. Never apply it to the independent safety screen or original excerpts. */
export function normalizeObservation(value:string){
  const clean=normalizeSignal(value);
  if(!anchor.test(clean)&&!/\b(?:temperatuer|tempreture|engin|battrey)\b/u.test(clean)&&
    ![...clean.matchAll(words)].some(([token])=>token.length>=4&&
      [...mechanicalNouns].some(term=>term[0]===token[0]&&oneChange(token,term))))return clean;
  return clean.replace(words,(token,offset:number)=>{
    if(adjacentCode.test(clean[offset-1]??'')||adjacentCode.test(clean[offset+token.length]??'')&&
      clean[offset+token.length]!=='.')return token;
    if(clean[offset+token.length]==='.'&&adjacentCode.test(clean[offset+token.length+1]??''))return token;
    if(token==='sises'&&/\b(?:temperature|temperatuer|tempreture|temp|gauge)\s*$/u.test(clean.slice(0,offset)))return 'rises';
    if(/^[a-z]{4}$/u.test(token)&&/\b(?:code|printout|scanner|[pcbu][0-3][0-9a-f]{3})\b/u.test(clean)){
      if(token==='dose'&&/\bwhat\s+$/u.test(clean.slice(0,offset)))return 'does';
      if(token==='meen')return 'mean';
    }
    const known=common.get(token);
    if(known)return known;
    if(token.length<5&&!shortVariants.has(token)||vocabulary.has(token)||/^(?:still|night|after|under|ahead|brave|lives|tight|smile|white|write|start|learn|sleep|heavy)$/u.test(token))return token;
    const alternatives=terms.filter(term=>term[0]===token[0]&&oneChange(token,term));
    return alternatives.length===1?alternatives[0]:token;
  });
}
