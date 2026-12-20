
import type {DiagnosticLanguage, DiagnosticResult, SafetyFinding, VehicleSnapshot} from './contracts.js';
import type {KnowledgeRecord, Citation} from './knowledge-base.js';
import {diagnosticProfiles, reviewedReferences} from './knowledge-engineering.js';
import {coverageProfiles} from './knowledge-coverage.js';
import type {RoutingDecision} from './model-routing.js';
import type {StructuredEvidence} from './structured-evidence.js';

type Localized = Readonly<Record<DiagnosticLanguage,string>>;
type EvidenceRef = Pick<StructuredEvidence,'id'|'kind'|'assertion'|'observation'|'excerpt'|'attribution'|'timing'|'conditions'|'question'|'source'>;
type SourceUse = {citation:Citation; role:'SYSTEM_GUIDANCE'|'SCOPED_EXAMPLE'|'CATALOG_CONTEXT';
  supportedClaim?:string; locator?:string; applicability?:string; reviewedOn?:string};
export type HypothesisTrace = {
  id:string; system:string; name:Localized; explanation:Localized; status:'PRELIMINARY';
  uncertainty:'OPEN'|'LIMITED'|'CONFLICTING'; support:EvidenceRef[]; conflicts:EvidenceRef[];
  missing:{id:string;question:Localized}[]; alternatives:{id:string;role:'RETRIEVED'|'FOR_PROFESSIONAL_COMPARISON'}[];
  professionalInspection:Localized; sources:SourceUse[];
};
export type ModelContribution = {status:'NOT_USED'|'ACCEPTED_SELECTION'|'REJECTED';
  reorderedHypotheses:boolean; selectedDifferentQuestion:boolean};
export type DecisionTrace = {
  version:1; revision:number|null; language:DiagnosticLanguage;
  outcome:'PRELIMINARY'|'NEEDS_INFORMATION'|'ABSTAIN'|'SAFETY_ONLY'|'GENERAL_GUIDANCE';
  vehicle:{value:VehicleSnapshot;source:'SAVED_VEHICLE_CONTEXT'}|null;
  history:{status:'AVAILABLE'|'UNAVAILABLE'|'NOT_USED';records:{date:string;mode:string;hasProfessionalNote:boolean}[];role:'CONTEXT_ONLY'};
  hypotheses:HypothesisTrace[]; followUpIds:string[]; model:ModelContribution; routing?:RoutingDecision;
  languageInference?: {status:'ACCEPTED_SELECTION'|'REJECTED';unconfirmedConcepts:string[]};
  safety:{finding:SafetyFinding; establishedBy:'RULE_ENGINE'|'MODEL_SCREENING'|'NONE'; correctedReportCodes:string[];
    observedAt?:{code:string;turns:number[]}[]; technicalReferences?:{publisher:string;url:string;scope:string}[]};
  limitations:Localized; confirmedByProfessional:null;
};
export const noModelContribution:ModelContribution={status:'NOT_USED',reorderedHypotheses:false,selectedDifferentQuestion:false};

const verifiedBindings = new Map<string,ReadonlySet<string>>([
  ...Object.entries(coverageProfiles).map(([id,profile])=>[id,new Set(profile.reviewedSources)] as const),
  ['charging-circuit',new Set(['p4-denso-charging','denso-charge'])],
  ['battery-discharge',new Set(['mazda-sa03124','p4-mazda-discharge'])],
  ['thermostat-open',new Set(['p4-hella-cooling','hella-cooling'])],
  ['cabin-heat-output',new Set(['p4-hella-cooling'])],
  ['cooling-fan',new Set(['p4-hella-cooling','hella-cooling'])],
  ['suspension-damping',new Set(['p4-monroe-inspection','p4-monroe-tread'])],
  ['wheel-balance',new Set(['p4-nhtsa-tirewise','nhtsa-tires'])],
  ['brake-disc-variation',new Set(['p4-audi-pulsation'])],
  ['wiper-return-control',new Set(['p4-nhtsa-wiper-park'])],
  ['door-shared-circuit',new Set(['p4-stellantis-window-observation'])],
  ['steering-assist',new Set(['p4-nhtsa-assist','nhtsa-eps'])],
  ['crank-signal',new Set(['hella-ckp'])],
  ['fuel-delivery',new Set(['delphi-fuel'])],
]);
const reviewed = new Map(Object.values(reviewedReferences).map(reference=>[reference.citation.id,reference]));
for(const [alias,id] of [
  ['mazda-sa03124','p4-mazda-discharge'],['hella-cooling','p4-hella-cooling'],
  ['nhtsa-tires','p4-nhtsa-tirewise'],['nhtsa-eps','p4-nhtsa-assist'],
] as const){
  const reference=reviewed.get(id);
  if(reference)reviewed.set(alias,reference);
}
const additionalClaims:Record<string,{supportedClaim:string;locator:string;applicability:string;url:string}>={
  'denso-charge': {supportedClaim:'The battery, wiring and connections can affect charging performance independently of the alternator.',
    locator:'Initial checks / battery and wiring',applicability:'Conventional charging systems; use vehicle-specific specifications.',
    url:'https://www.denso-am.eu/news/denso-techtip-diagnosing-alternator-faults-the-right-way'},
  'hella-ckp': {supportedClaim:'A missing crankshaft signal can be associated with starting problems; wiring and the signal system require evaluation.',
    locator:'Symptoms of failure; troubleshooting',applicability:'Combustion-engine crankshaft sensor circuits; sensor technology and test method vary.',
    url:'https://www.hella.com/techworld/uk/technical/sensors-and-actuators/crankshaft-sensor/'},
  'delphi-fuel': {supportedClaim:'Insufficient fuel supply can contribute to difficult starting or no start.',
    locator:'Hard or non-start problems due to fuel injection system',applicability:'Common-rail diesel example discussed by Delphi. No applicability to a specific vehicle or pressure target is assumed.',
    url:'https://www.delphiautoparts.com/products-technologies/gasoline-fuel-systems/fuel-management-system/fuel-modules-and-pumps/hard-or-non-start-problems-due-to-fuel-injection-system'},
};
function sameDocument(a:string,b:string) {
  return a.split('#')[0]===b.split('#')[0];
}
function sourceFor(record:KnowledgeRecord,citation:Citation):SourceUse {
  if(!verifiedBindings.get(record.id)?.has(citation.id))return {citation,role:'CATALOG_CONTEXT'};
  const prior=reviewed.get(citation.id);
  const supplemental=additionalClaims[citation.id];
  const match=prior&&sameDocument(prior.citation.url,citation.url)?prior:
    supplemental&&sameDocument(supplemental.url,citation.url)?supplemental:undefined;
  if(!match)return {citation,role:'CATALOG_CONTEXT'};
  const verifiedUse=citation.id==='mazda-sa03124'||citation.id==='p4-mazda-discharge'?
    {supportedClaim:'The Mazda service advisory distinguishes battery condition, charging and parked draw checks.',
      locator:'PDF pages 7–9, charging and causes of excessive battery current draw'}:
    citation.id==='p4-monroe-inspection'?{supportedClaim:'A ride and visual evaluation helps check ride-control components and distinguish tire wear.',locator:match.locator}:
    {supportedClaim:match.supportedClaim,locator:match.locator};
  return {citation,role:prior?.scope==='vehicle-specific-example'||citation.id==='delphi-fuel'?'SCOPED_EXAMPLE':'SYSTEM_GUIDANCE',
    ...verifiedUse,applicability:match.applicability,reviewedOn:prior?.checkedOn??'2026-12-14'};
}

function evidenceRefs(items:readonly StructuredEvidence[]):EvidenceRef[] {
  return [...new Map(items.map(e=>[[e.id,e.observation,e.assertion,e.excerpt].join('\u0000'),
    {id:e.id,kind:e.kind,assertion:e.assertion,observation:e.observation,excerpt:e.excerpt,
      attribution:e.attribution,timing:e.timing,conditions:e.conditions,question:e.question,source:e.source}])).values()];
}

const generalInspection:Localized={en:'Have a qualified technician inspect the affected system and compare the finding against the service information for this vehicle.',
  ar:'اطلب من فني مختص فحص النظام المعني ومقارنة النتيجة بمعلومات الصيانة الخاصة بهذه المركبة.'};

export function hypothesisTrace(record:KnowledgeRecord, uncertainty:HypothesisTrace['uncertainty'],
  support:readonly StructuredEvidence[], conflicts:readonly StructuredEvidence[],
  missing:HypothesisTrace['missing'], citations:readonly Citation[]):HypothesisTrace {
  const profile=diagnosticProfiles[record.id];
  const profileCitations=(profile?.reviewedSources??[]).flatMap(id=>{
    const source=reviewed.get(id);
    return source&&verifiedBindings.get(record.id)?.has(id)?[source.citation]:[];
  });
  const references=[...new Map([...citations,...profileCitations].map(citation=>[citation.id,citation])).values()];
  return {id:record.id,system:record.system,name:record.name,explanation:record.explanation,status:'PRELIMINARY',
    uncertainty,support:evidenceRefs(support.filter(item=>item.assertion==='PRESENT'&&item.attribution!=='OTHER_VEHICLE'&&item.timing!=='HISTORICAL')),
    conflicts:evidenceRefs(conflicts),missing,professionalInspection:profile?.professionalInspection??generalInspection,
    alternatives:(profile?.alternatives??[]).map(id=>({id,role:'FOR_PROFESSIONAL_COMPARISON'})),
    sources:references.map(citation=>sourceFor(record,citation))};
}

export function decisionTrace(result:DiagnosticResult, vehicle:VehicleSnapshot|undefined,
  hypotheses:HypothesisTrace[]=[], followUpIds:string[]=[], model:ModelContribution=noModelContribution,
  correctedReportCodes:string[]=[]):DecisionTrace {
  const safetyOnly=result.generation==='SAFETY_ONLY';
  const outcome=safetyOnly?'SAFETY_ONLY':result.assistant?.intent==='ADVISORY'&&result.assistant.source!=='INSUFFICIENT_EVIDENCE'?'GENERAL_GUIDANCE':
    hypotheses.length?'PRELIMINARY':result.followUpQuestions.length?'NEEDS_INFORMATION':'ABSTAIN';
  const limitations:Localized=safetyOnly?{en:'The safety action takes priority over fault diagnosis.',ar:'إجراء السلامة له الأولوية على تشخيص العطل.'}:
    hypotheses.length?{en:'These are preliminary possibilities based on reported evidence. A qualified inspection is needed to establish the fault.',
      ar:'هذه احتمالات أولية تستند إلى الأدلة المُبلّغ عنها. يلزم فحص مختص لإثبات العطل.'}:
    {en:'This assessment does not establish a fault or confirm the vehicle is safe to drive.',
      ar:'هذا التقييم لا يثبت عطلًا ولا يؤكد أن المركبة آمنة للقيادة.'};
  return {version:1,revision:null,language:result.language,outcome,
    vehicle:vehicle?{value:vehicle,source:'SAVED_VEHICLE_CONTEXT'}:null,
    history:{status:result.maintenanceHistory?.status??'NOT_USED',role:'CONTEXT_ONLY',
      records:(result.maintenanceHistory?.entries??[]).slice(0,5).map(entry=>({date:entry.recordedAt,mode:entry.mode,
        hasProfessionalNote:!!entry.mechanicDiagnosis}))},
    hypotheses:safetyOnly?[]:hypotheses,followUpIds:safetyOnly?[]:followUpIds,model,
    safety:{finding:result.safety,establishedBy:result.safety.source,correctedReportCodes},limitations,confirmedByProfessional:null};
}

