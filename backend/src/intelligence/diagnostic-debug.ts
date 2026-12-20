import type {DiagnosticState} from './adaptive-reasoning.js';
import type {DiagnosticResult} from './contracts.js';
import {normalizeObservation} from './observation-language.js';
import {extractStructuredEvidence} from './structured-evidence.js';

const vocabulary=new Set(
  ('temperature temp engine traffic idle stationary highway moving rises increases climbs drops normal '+
   'smoke steam petrol diesel fuel smell exhaust brakes battery steering vibration noise stop not no when while '+
   'حراره المحرك الزحام واقف وقوف بترجع ترتفع بنزين ريحه دخان بخار فرامل نفي اثناء لما لا مش').split(' '),
);

export function logDiagnosticDecision(message:string,result:DiagnosticResult,
  intent?:{selected:string;candidates:string[]},state?:DiagnosticState){
  if(process.env.NODE_ENV!=='development'||process.env.MOTEXA_INTELLIGENCE_TRACE!=='1')return;
  const normalizedInput=(normalizeObservation(message).match(/\p{L}+/gu)??[]).slice(0,48)
    .map(word=>vocabulary.has(word)?word:'[redacted]');
  const observed=state?[...state.confirmedEvidence,...state.negatedEvidence,...state.uncertainEvidence]:extractStructuredEvidence([message]);
  const safetyOnly=result.generation==='SAFETY_ONLY';
  const fallback=result.generation==='UNAVAILABLE'?'ASSESSMENT_UNAVAILABLE':
    result.assistant?.source==='INSUFFICIENT_EVIDENCE'&&intent?.selected==='UNRELATED'?'UNRELATED':
    result.knowledge?.status==='INSUFFICIENT_EVIDENCE'?
      result.followUpQuestions.length?'CLARIFICATION_REQUIRED':'NO_SUPPORTED_HYPOTHESIS':
    result.assistant?.source==='INSUFFICIENT_EVIDENCE'?'NO_VERIFIED_GUIDANCE':null;
  console.info(JSON.stringify({event:'intelligence_decision',normalizedInput,
    observations:observed.filter(item=>item.kind==='SYMPTOM').slice(-32).map(item=>({
      id:item.id,assertion:item.assertion,timing:item.timing,attribution:item.attribution,
      trigger:item.triggeringConditions??item.conditions,relief:item.relievingConditions??[],
    })),
    intentCandidates:safetyOnly?['SAFETY']:intent?.candidates??['DIAGNOSIS'],
    selectedIntent:safetyOnly?'SAFETY':intent?.selected??'DIAGNOSIS',
    safety:{level:result.safety.level,codes:result.safety.codes,source:result.safety.source},
    candidates:state?.activeHypotheses??[],questions:result.decisionTrace?.followUpIds??[],
    decisionRules:[safetyOnly?'SAFETY_PRECEDENCE':result.knowledge?'GROUNDED_RETRIEVAL':'CONTEXTUAL_GUIDANCE',
      ...(fallback?[fallback]:[])],
    fallback,
  }));
}
