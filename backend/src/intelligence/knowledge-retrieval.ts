import type {ModelInput, PossibleCause, Urgency} from './contracts.js';
import {knowledgeRecords, troubleCodes, type Citation, type KnowledgeRecord, type Question} from './knowledge-base.js';
import {normalizeSignal, type Cue} from './knowledge-cues.js';
import {currentEvidence, extractStructuredEvidence, separateOperatingContexts, type StructuredEvidence,type ObservationAnalysis} from './structured-evidence.js';
import {observationQuestions, reviewedQuestions} from './knowledge-engineering.js';
import {assertedMatches, evidenceClauses} from './evidence-language.js';
import {adaptiveClarifications,brakeEffortQuestion,canLinkAnswer,personalUnclearReport,fuelPressureConflict, longCrankQuestion, interpretAnswer, observationOnly, questionKey, questionTargets, type DiagnosticState, type InterpretedAnswer} from './adaptive-reasoning.js';
import {loadTransferQuestion} from './knowledge-coverage.js';
import {diagnosticRouting,type InferenceMode,type RoutingDecision} from './model-routing.js';
import {asksForEquipment} from './automotive-assistant.js';
import type {SemanticLookup,SemanticMatch} from './local-semantic-retrieval.js';
import {observedDomains} from './symptom-frames.js';
import {normalizeObservation} from './observation-language.js';
import {hypothesisTrace,noModelContribution,type HypothesisTrace,type ModelContribution} from './diagnostic-explanation.js';
import {conceptIndex} from './concept-retrieval.js';
import {observationConfirmations} from './language-observations.js';
import {baseDtc} from './dtc-format.js';

const conceptLookup=conceptIndex(knowledgeRecords);

export type ServiceHistoryEntry = {
  requestId: string; recordedAt: string; mode: 'WORKSHOP' | 'ON_SITE'; mechanicDiagnosis: string | null;
};
export type ObservationEvidence = {observation: number; excerpt: string; question?: string};
export type CitedCause = PossibleCause & {
  id: string; system: string;
  supportingEvidence: ObservationEvidence[];
  contradictoryEvidence: ObservationEvidence[];
  missingInformation: string[];
  citations: Citation[];
  uncertainty: 'OPEN' | 'LIMITED' | 'CONFLICTING';
};
export type ReportedCode = {code: string; known: boolean; meaning: string | null; citation: Citation | null};
export type KnowledgeResult = {
  status: 'GROUNDED' | 'INSUFFICIENT_EVIDENCE';
  ranking: 'OLLAMA' | 'LOCAL_RULES';
  possibleCauses: CitedCause[];
  followUpQuestions: string[];
  reportedCodes: ReportedCode[];
  urgency: Urgency;
  diagnosticState: DiagnosticState;
  explanations:HypothesisTrace[];
  followUpIds:string[];
  modelContribution:ModelContribution;
  routing:RoutingDecision;
};
export type LinkedAnswer = {question: string; observation: number};
export type KnowledgeInput = ModelInput & {signal?: AbortSignal;history?: readonly ServiceHistoryEntry[]; answers?: readonly LinkedAnswer[]; observationAnalysis?:ObservationAnalysis};
export type RankInput = {
  signal?: AbortSignal;
  observations: readonly string[];
  vehicleFuel?: string;
  historyContext?:'RELEVANT_RECORDED_CONCEPTS';
  structuredCandidates?:readonly {id:string;system:string;support:readonly ModelEvidence[];conflicts:readonly ModelEvidence[]}[];
  candidates: readonly Pick<CitedCause, 'id' | 'system' | 'cause' | 'rationale' | 'supportingEvidence' | 'contradictoryEvidence'>[];
  questions: readonly {id: string; question: string}[];
};
export type KnowledgeRanker = (input: RankInput) => Promise<unknown>;
export type InferencePolicy = InferenceMode;
type ModelEvidence=Pick<StructuredEvidence,'id'|'kind'|'assertion'|'timing'|'conditions'|'source'>;
const modelEvidence=({id,kind,assertion,timing,conditions,source}:StructuredEvidence):ModelEvidence=>({id,kind,assertion,timing,conditions,source});

function cueEvidence(entries: Map<string,StructuredEvidence>) {
  return new Map([...entries.values()].filter(item=>item.kind==='SYMPTOM').map(item=>[item.id as Cue,item] as const));
}

export function vehicleApplies(record:KnowledgeRecord, vehicle:KnowledgeInput['vehicle']) {
  const fuel=vehicle?.fuel.trim().toUpperCase();
  if(record.applicability==='combustion' && ['ELECTRIC','BEV','EV','BATTERY ELECTRIC'].includes(fuel??''))return false;
  if(record.id==='boost-underperformance'&&vehicle?.engineType==='NATURALLY_ASPIRATED')return false;
  if(['manual-clutch-transfer','converter-clutch-operation'].includes(record.id)&&
    ['SINGLE_SPEED','POWER_SPLIT'].includes(vehicle?.transmission??''))return false;
  if(record.id==='converter-clutch-operation'&&['MANUAL','DCT'].includes(vehicle?.transmission??''))return false;
  if(record.requiresKnownFuel && !fuel)return false;
  const limits=record.vehicle;
  if(!limits)return true;
  if(fuel&&limits.fuels&&!limits.fuels.includes(fuel))return false;
  const includes=(values:string[]|undefined,value:string|undefined)=>
    !values||!!value&&values.some(item=>normalizeSignal(item.trim())===normalizeSignal(value.trim()));
  return includes(limits.makes,vehicle?.make)&&includes(limits.models,vehicle?.model)&&includes(limits.engines,vehicle?.engine)
    &&includes(limits.drivetrains,vehicle?.drivetrain??undefined)
    &&includes(limits.engineTypes,vehicle?.engineType??undefined)&&includes(limits.transmissions,vehicle?.transmission??undefined)
    && (!limits.fromYear||!!vehicle&&vehicle.year>=limits.fromYear)
    && (!limits.throughYear||!!vehicle&&vehicle.year<=limits.throughYear);
}

function hasRelevantHistory(input:KnowledgeInput,current:readonly StructuredEvidence[]) {
  const active=new Set(current.map(item=>item.id));
  return (input.history??[]).some(entry=>{
    if(!entry.mechanicDiagnosis)return false;
    const history=currentEvidence(extractStructuredEvidence([entry.mechanicDiagnosis],'SERVICE_HISTORY')).positive;
    return [...history.keys()].some(id=>active.has(id));
  });
}

function reportedCodes(positive: Map<string,StructuredEvidence>, language: KnowledgeInput['language']) {
  const entries = [...positive.values()].filter(item=>item.kind==='DTC').slice(0,12);
  const evidence = new Map(entries.map(item=>[item.id,[item]] as const));
  const codes: ReportedCode[] = entries.map(({id:code})=>{
    const exact=troubleCodes[code];
    const record = exact??troubleCodes[baseDtc(code)];
    const qualifier=record&&!exact?(language==='ar'?' هذا تفسير الرمز الأساسي فقط.':' This explains the base code only.'):'';
    return {code, known: !!record, meaning: record?record.meaning[language]+qualifier:null, citation: record?.citation ?? null};
  });
  return {codes,evidence};
}

function uniqueEvidence(values: ObservationEvidence[]) {
  return [...new Map(values.map(value => [value.observation + ':' + value.excerpt, value])).values()]
    .slice(0,4)
    .map(({observation,excerpt,question})=>({observation,excerpt,...(question?{question}:{})}));
}

function matchesEvidenceScope(record:KnowledgeRecord, found:Map<Cue,ObservationEvidence>, observations:readonly string[]) {
  if (record.evidenceScope!=='same-door') return true;
  const window=found.get('doorWindowIntermittent'), companion=found.get('doorElectricalCompanion');
  if (!window || !companion || window.observation!==companion.observation) return false;
  // A shared circuit needs shared-door evidence. Separate accessories in different doors do not qualify.
  return evidenceClauses([observations[window.observation-1]??'']).some(clause=>
    clause.attribution!=='OTHER_VEHICLE' && assertedMatches(clause,/\bsame door\b|(?:نفس الباب|الباب نفسه)/u).length>0);
}
const chargingArchitecture:Question={id:'charging-architecture',answeredBy:[],prompt:{
  en:'Is this a conventional petrol or diesel vehicle, a hybrid, or fully electric? The charging hardware depends on that distinction.',
  ar:'هل المركبة بنزين أو ديزل تقليدية، هايبرد، أم كهربائية بالكامل؟ مكونات الشحن بتختلف حسب النوع.',
}};
const catalog = new Map([chargingArchitecture,...Object.values(adaptiveClarifications),...knowledgeRecords.flatMap(record=>reviewedQuestions(record)),
  ...observationQuestions.map(item=>item.question),...observationConfirmations,fuelPressureConflict,longCrankQuestion,brakeEffortQuestion].map(question=>[question.id,question]));
const promptKeys = new Map([...catalog.values()].flatMap(question=>
  Object.values(question.prompt).map(prompt=>[questionKey(prompt),question.id] as const)));
const requiresEquipment=(question:Question)=>Object.values(question.prompt).some(asksForEquipment);

const previousAdaptivePrompts:Record<string,readonly string[]>={
  cooling:['Did the temperature gauge rise above its usual range, and what was the car doing at the time?','هل ارتفع عداد الحرارة عن وضعه المعتاد، وشو كانت السيارة بتعمل وقتها؟'],
  hvac:['Did the amount of air from the vents change, or was it the air temperature?','تغيّرت قوّة الهوا من الفتحات، ولا كانت المشكلة بحرارة الهوا؟'],
  engine:['When it happened, was the engine running or were you trying to start it?','لما صار العرض، كان المحرك شغّال ولا كنت بتحاول تشغّله؟'],
};
for(const [domain,prompts] of Object.entries(previousAdaptivePrompts)){
  for(const prompt of prompts)promptKeys.set(questionKey(prompt),adaptiveClarifications[domain].id);
}

export function canLinkDiagnosticAnswer(message:string,question?:string) {
  return !!question&&canLinkAnswer(message,promptKeys.get(questionKey(question))??null);
}

const clarification:Record<string,readonly [string,string]> = {
  'electric-charging':['Which vehicle is this, and does its manual list AC or DC fast charging support?',
    'شو المركبة المقصودة؟ وهل كتيّبها بذكر دعم شحن AC أو الشحن السريع DC؟'],

  brakes:['Did you notice it only when pressing the brake pedal, or also with the pedal released?','لاحظت العرض بس لما كبست عالفرامل، ولا كمان لما رفعت إجرك؟'],
  electrical:['Which warning or electrical function changed, and was the engine running at the time?','أي لمبة أو وظيفة كهربائية تغيّرت، وكان المحرك شغّال وقتها؟'],

  transmission:['Which gear did you select when it happened, and was the vehicle cold or already warmed up?','على أي غيار صار العرض، وكانت السيارة باردة ولا كانت دافية؟'],
  runningGear:['Did it happen at a particular speed, while turning, or over uneven pavement?','صار العرض على سرعة معيّنة، وإنت بتلف، ولا على طريق مكسر؟'],

  fluid:['From what you already saw, what color was the fluid and where was it under the vehicle?','من اللي شفته، شو لون السائل ووين كان تحت السيارة؟'],
  noise:['When did you hear the sound, and did it come from the engine area, a wheel, or somewhere else?','متى سمعت الصوت، وكان جاي من جهة المحرك، من عجلة، ولا من مكان ثاني؟'],
};

function clarificationType(item:StructuredEvidence){
  if(item.id==='fluidLeak'||item.id==='fuelOdor')return 'fluid';
  if(item.id==='unusualNoise')return 'noise';
  if(item.system==='braking')return 'brakes';
  if(['wheels','steering','suspension'].includes(item.system))return 'runningGear';
  if(item.system==='fuel')return 'engine';
  return item.system;
}

function moreInformation(state:DiagnosticState,input:KnowledgeInput) {
  const lastAnswer=state.answers.at(-1);
  const latest=lastAnswer?.observation===input.observations.length?lastAnswer:undefined;
  if(latest&&['NO','UNKNOWN'].includes(latest.intent))return undefined;
  const possible=[...state.confirmedEvidence,...state.uncertainEvidence].filter(item=>item.kind==='SYMPTOM')
    .sort((a,b)=>b.observation-a.observation);
  const asked=new Set((input.priorQuestions??[]).map(questionKey));
  const askedIds=new Set([...asked].map(key=>promptKeys.get(key)));
  const canAsk=(question:Question)=>!askedIds.has(question.id);
  const localized=(question:Question)=>({id:question.id,question:question.prompt[input.language]});
  if(state.currentSymptoms.includes('burningOdor')){
    const question=input.language==='ar'
      ?'من اللي لاحظته، الريحة جوا السيارة، جنب عجلة، ولا من جهة المحرك؟ وهل ظهر دخان أو تحذير؟'
      :'From what you already noticed, was the smell inside the cabin, near a wheel or near the engine? Was there smoke or a warning?';
    if(!asked.has(questionKey(question)))return {id:'clarify-burning-odor',question};
  }
  if(state.currentSymptoms.includes('chargingComplaint')){
    const plugIn=/^(?:PHEV|EV|BEV|ELECTRIC)$/i.test(input.vehicle?.fuel??'');
    const id='clarify-charge-stage';
    const prompt=input.language==='ar'
      ?plugIn?'لما توصل السيارة بالشاحن، الشحن ما ببدأ، ببدأ وبفصل، ولا بيوصل بس أبطأ من المعتاد؟':'المقصود شحن بطارية 12 فولت، ولا شحن السيارة من القابس؟'
      :plugIn?'When you plug in, does it fail to start, stop early, or charge more slowly than usual?':'Do you mean the 12-volt battery charging, or charging the car at a plug?';
    if(!asked.has(questionKey(prompt)))return {id,question:prompt};
  }
  const clauses=evidenceClauses(input.observations.slice(-1))
    .filter(clause=>!clause.hypothetical&&clause.timing!=='HISTORICAL'&&clause.attribution!=='OTHER_VEHICLE');
  const failedStart=clauses.some(clause=>assertedMatches(clause,
    /\b(?:won't|will not|doesn't|does not|wouldn't|would not) start\b|(?:السياره|المركبه|المحرك).{0,14}(?:ما بتشتغل|مش راضي[هة]? تشتغل|لا (?:تشتغل|يشتغل|يعمل))/u,true).length);
  const crank=catalog.get('crank-speed');
  if((failedStart||latest?.conditions.includes('starting'))&&crank&&canAsk(crank)&&
    !crank.answeredBy.some(cue=>state.currentSymptoms.includes(cue)))return localized(crank);

  const vibration=clauses.some(clause=>assertedMatches(clause,
    /\b(?:shak\w*|vibrat\w*|shudder\w*)\b|(?:بترج|بتهز|بيهتز|رجف[هة]|اهتزاز)/u).length);
  const stationaryVibration=state.confirmedEvidence.some(item=>item.id==='roughIdle'&&item.triggeringConditions?.includes('idle'));
  if(stationaryVibration)return canAsk(adaptiveClarifications.idleVibration)?localized(adaptiveClarifications.idleVibration):undefined;
  const vibrationQuestion=input.language==='ar'
    ?'الرجّة بتصير والسيارة واقفة والمحرك شغّال، ولا بس مع الدعس؟ وهل بتخف لما ترفع إجرك عن البنزين؟'
    :'Does it shake while stationary with the engine running, or only under acceleration? Does it ease when you lift off the accelerator?';
  if(vibration&&!asked.has(questionKey(vibrationQuestion))){
    return {id:'clarify-vibration-condition',question:vibrationQuestion};
  }

  const burningOdor=clauses.some(clause=>assertedMatches(clause,
    /\b(?:burning (?:smell|odou?r)|smell (?:something burning|of burning|of burnt))\b|(?:ريحه|رائحه) (?:حريق|حرق|شياط|احتراق)/u).length);
  if(burningOdor&&!asked.size)return {id:'clarify-burning-odor',question:input.language==='ar'
    ?'من اللي لاحظته، هل الريحة لسه موجودة؟ وين كانت أوضح، وهل شفت دخان أو شرر؟'
    :'From what you already noticed, is the smell still present, where was it strongest, and did you see smoke or sparks?'};
  const turnNoise=clauses.some(clause=>assertedMatches(clause,
    /\b(?:click\w*|knock\w*|rattle\w*|noise)\b.{0,38}\b(?:turn\w*|steer\w*|corner\w*)\b|(?:طقطق[هة]|صوت|قرقع[هة]).{0,28}(?:الف|بلف|لفيت|باللف[هة]|المنعطف)/u).length);
  if(turnNoise&&canAsk(adaptiveClarifications.turning))return localized(adaptiveClarifications.turning);
  const inferred=clauses.flatMap(clause=>observedDomains(normalizeObservation(clause.text)));
  const linkedDomain=latest?.questionId==='clarify-observation'&&latest.choice==='warning'?'electrical':undefined;
  const known=possible.map(clarificationType);
  for(const type of new Set([...(linkedDomain?[linkedDomain]:[]),...known,...inferred])){
    if(type==='electric-charging'&&input.vehicle&&
      !state.currentSymptoms.some(id=>id==='evAcChargeFailure'||id==='evDcChargeFailure'))continue;
    const question=adaptiveClarifications[type];
    if(question&&canAsk(question))return localized(question);
    const labels=clarification[type];
    if(labels&&!labels.some(label=>asked.has(questionKey(label)))){
      return {id:'clarify-'+type,question:labels[input.language==='ar'?1:0]};
    }
  }
  const last=input.observations.at(-1)??'';
  if(!asked.size&&personalUnclearReport(normalizeObservation(last),!!input.vehicle))return localized(adaptiveClarifications.observation);
  return undefined;
}

function observedConditions(evidence:StructuredEvidence[], answers:InterpretedAnswer[]) {
  const dedupe = (items:string[])=>[...new Set(items)];
  return {
    temporalContext:dedupe(evidence.flatMap(item=>[item.timing,...(item.onset?[item.onset]:[]),...(item.frequency?[item.frequency]:[])])
      .filter(value=>value!=='UNSPECIFIED')),
    operatingConditions:dedupe([...evidence.flatMap(item=>item.conditions),...answers.flatMap(answer=>answer.conditions)]),
  };
}

const semanticSimilarityFloor=0.78;

export function prepareKnowledge(input: KnowledgeInput, semantic:readonly SemanticMatch[]=[]) {
  const structured=input.observationAnalysis?[...input.observationAnalysis.evidence]:extractStructuredEvidence(input.observations);
  const answered:InterpretedAnswer[]=[];
  for (const link of input.answers ?? []) {
    const excerpt=input.observations[link.observation-1];
    const id=promptKeys.get(questionKey(link.question));
    if(!excerpt||!id)continue;
    const result=interpretAnswer(link,excerpt,catalog.get(id)!);
    answered.push(result);
    structured.push(...result.evidence);
  }
  const {positive,negative}=currentEvidence(structured);
  const conflictsWith=(id:string)=>{
    const asserted=positive.get(id),denied=negative.get(id);
    return asserted&&denied&&!separateOperatingContexts(asserted,denied)?denied:undefined;
  };
  const usable=new Map([...positive].filter(([id])=>!conflictsWith(id)));
  const found=cueEvidence(usable),negated=cueEvidence(negative);
  const {codes, evidence} = reportedCodes(usable, input.language);
  const answeredIds=new Set(answered.map(item=>item.questionId));
  const asked=new Set((input.priorQuestions??[]).map(questionKey));
  const askedIds=new Set([...asked].flatMap(key=>promptKeys.has(key)?[promptKeys.get(key)!]:[]));
  const offBrakeDenial=negated.get('brakeVibration');
  const brakeScopeKnown=found.has('brakeVibration')&&!!offBrakeDenial?.conditions.includes('coasting');
  const hasObservation=(cue:Cue)=>found.has(cue)||negated.has(cue);
  const isMissing = (question: Question) => !answeredIds.has(question.id) &&
    (question.id!=='brake-only'||!brakeScopeKnown) &&
    (question.id==='hvac-airflow-clarification'?question.answeredBy.some(cue=>!hasObservation(cue)):
      !question.answeredBy.some(hasObservation));
  const notAsked = (question: Question) => !askedIds.has(question.id) &&
    !Object.values(question.prompt).some(prompt=>asked.has(questionKey(prompt)));
  const semanticIds=new Set(semantic.filter(match=>match.similarity>=semanticSimilarityFloor).map(match=>match.id));
  const reportedByTurn=new Map<number,Set<string>>();
  for(const item of structured){
    if(item.assertion!=='PRESENT'||item.timing==='HISTORICAL'||item.attribution==='OTHER_VEHICLE'||
      !found.has(item.id as Cue))continue;
    const shard=reportedByTurn.get(item.observation)??new Set<string>();
    shard.add(item.id);
    reportedByTurn.set(item.observation,shard);
  }
  const candidates = knowledgeRecords.flatMap(record => {
    if (!vehicleApplies(record,input.vehicle)) return [];
    const confirmedManual=input.vehicle?.transmission==='MANUAL'&&!found.has('transmissionAutomatic');
    if(record.id==='manual-clutch-transfer'&&(found.has('transmissionAutomatic')||
      input.vehicle?.transmission&&input.vehicle.transmission!=='MANUAL'))return [];
    const codeHits = codes.filter(entry => record.codes?.includes(entry.code)||record.codes?.includes(baseDtc(entry.code)));
    if (!codeHits.length && (record.requiresCode || record.required?.some(alternatives => !alternatives.some(cue =>
      found.has(cue)||cue==='transmissionManual'&&confirmedManual)))) return [];
    if(!codeHits.length&&record.coReported&&![...reportedByTurn.values()].some(shard=>
      record.required?.every(group=>group.some(cue=>shard.has(cue)))))return [];
    if (!matchesEvidenceScope(record,found,input.observations)) return [];
    const matches = (Object.keys(record.cues) as Cue[]).filter(cue => found.has(cue));
    const conflicts = (record.conflicts ?? []).filter(cue => found.has(cue));
    const negations = (Object.keys(record.cues) as Cue[]).flatMap(cue=>conflictsWith(cue)??[]);
    const manualContext=record.id==='manual-clutch-transfer'&&confirmedManual&&!found.has('transmissionManual')?4:0;
    const score = matches.reduce((total, cue) => total + record.cues[cue]!, 0) + manualContext + codeHits.length * 9 - conflicts.length * 5 - negations.length * 3;
    // Similarity can recover a weak, independently supported candidate. It cannot
    // supply a missing observation, satisfy a hard gate, or offset a contradiction.
    const semanticRecovery=score===2&&semanticIds.has(record.id)&&!conflicts.length&&!negations.length&&
      !matches.some(cue=>negated.has(cue))&&
      matches.some(cue=>found.get(cue)?.observation===input.observations.length)&&
      reviewedQuestions(record).some(question=>isMissing(question)&&notAsked(question)&&!requiresEquipment(question));
    if (score < 3&&!semanticRecovery) return [];
    const codeEvidence = codeHits.flatMap(({code}) => evidence.get(code) ?? []);
    const missing = reviewedQuestions(record).filter(isMissing);
    const questions = missing.filter(notAsked);
    const citations = [...new Map([...record.references, ...codeHits.flatMap(hit => hit.citation ? [hit.citation] : [])]
      .map(citation => [citation.id, citation])).values()];
    const supporting=[...codeEvidence,...matches.map(cue=>found.get(cue)!)];
    const contradictory=[...conflicts.map(cue=>found.get(cue)!),...negations];
    const cause: CitedCause = {
      id: record.id, system: record.system, cause: record.name[input.language], rationale: record.explanation[input.language],
      supportingEvidence: uniqueEvidence(supporting),
      contradictoryEvidence: uniqueEvidence(contradictory),
      missingInformation: missing.slice(0, 3).map(question => question.prompt[input.language]), citations,
      uncertainty: (conflicts.length || negations.length) ? 'CONFLICTING' : matches.length + codeHits.length >= 2 ? 'OPEN' : 'LIMITED',
    };
    return [{cause,questions,score,record,supporting,contradictory,missing}];
  }).sort((a, b) => b.score - a.score || a.cause.id.localeCompare(b.cause.id)).slice(0, 5);

  const questionPool=new Map<string, {question:Question; sourceScore:number}>();
  for(const {questions,score} of candidates)for(const question of questions){
    if(!questionPool.has(question.id))questionPool.set(question.id,{question,sourceScore:score});
  }
  if(brakeScopeKnown&&candidates.some(entry=>entry.record.id==='brake-disc-variation')&&notAsked(brakeEffortQuestion)){
    questionPool.set(brakeEffortQuestion.id,{question:brakeEffortQuestion,sourceScore:0});
  }
  if(!candidates.length)for(const {cue,question} of observationQuestions){
    if(found.has(cue)&&isMissing(question)&&notAsked(question))questionPool.set(question.id,{question,sourceScore:0});
  }
  if(!candidates.length&&found.has('fuelStarve')&&answeredIds.has('p4-load-behavior')&&
    isMissing(loadTransferQuestion)&&notAsked(loadTransferQuestion)){
    questionPool.set(loadTransferQuestion.id,{question:loadTransferQuestion,sourceScore:0});
  }
  // A model nomination can pick a useful question, never satisfy a cause gate.
  if(!candidates.length&&!questionPool.size){
    const confirmation=structured.filter(item=>item.source==='MODEL_OBSERVATION'&&item.observation===input.observations.length)
      .map(item=>observationConfirmations.find(question=>question.confirmsCue===item.id))
      .find((question):question is Question=>!!question&&notAsked(question)&&isMissing(question));
    if(confirmation)questionPool.set(confirmation.id,{question:confirmation,sourceScore:0});
  }
  const idleVibration=adaptiveClarifications.idleVibration;
  if(!candidates.length&&!questionPool.size&&found.get('roughIdle')?.triggeringConditions?.includes('idle')&&isMissing(idleVibration)&&notAsked(idleVibration)){
    questionPool.set(idleVibration.id,{question:idleVibration,sourceScore:0});
  }
  if(!candidates.length&&!questionPool.size){
    const matches=conceptLookup(structured,input.observations.length).filter(record=>
      !record.requiresCode&&vehicleApplies(record,input.vehicle)&&!record.conflicts?.some(cue=>found.has(cue))&&
      (Object.keys(record.cues) as Cue[]).some(cue=>found.has(cue)&&cue!=='trafficHeat')&&
      (!record.required?.length||record.required[0].some(cue=>found.has(cue))));
    const specific=matches.flatMap(record=>reviewedQuestions(record).filter(question=>
      question.driverObservation&&notAsked(question)&&isMissing(question)&&!requiresEquipment(question)));
    if(specific[0])questionPool.set(specific[0].id,{question:specific[0],sourceScore:0});
  }
  if(!candidates.length&&!questionPool.size&&!answered.some(answer=>
    answer.observation===input.observations.length&&['NO','UNKNOWN'].includes(answer.intent))){
    // A retrieved topic with insufficient evidence can offer a reviewed question only.
    const seenDomains=new Set([...found.values()].map(clarificationType));
    const domainFor=(record:KnowledgeRecord)=>({
      'air-conditioning':'hvac',battery:'electrical',brake:'brakes',steering:'runningGear',suspension:'runningGear',tires:'runningGear',
    } as Record<string,string>)[record.system]??record.system;
    for(const id of semanticIds){
      const record=knowledgeRecords.find(item=>item.id===id);
      if(!record||record.requiresCode||record.evidenceScope||!vehicleApplies(record,input.vehicle)||
        (record.system==='cooling'||seenDomains.size>0)&&!seenDomains.has(domainFor(record))||
        (Object.keys(record.cues) as Cue[]).some(cue=>negated.has(cue)||conflictsWith(cue))||
        record.conflicts?.some(cue=>found.has(cue)))continue;
      const option=reviewedQuestions(record).find(question=>notAsked(question)&&isMissing(question)&&
        questionTargets(question).length&&!requiresEquipment(question));
      if(option){
        questionPool.set(option.id,{question:option,sourceScore:0});
        break;
      }
    }
  }
  if(candidates.some(entry=>entry.cause.id==='crank-signal')&&candidates.some(entry=>entry.cause.id==='fuel-delivery')&&
    isMissing(longCrankQuestion)&&notAsked(longCrankQuestion)){
    questionPool.set(longCrankQuestion.id,{question:longCrankQuestion,sourceScore:candidates[0].score});
  }
  const conflictingPressure=found.has('fuelPressure')&&found.has('fuelPressureNormal');
  if(conflictingPressure&&isMissing(fuelPressureConflict)&&notAsked(fuelPressureConflict)){
    questionPool.set(fuelPressureConflict.id,{question:fuelPressureConflict,sourceScore:0});
  }
  const hasPowertrain=/^(?:PETROL|GASOLINE|DIESEL|HYBRID|HEV|PHEV|ELECTRIC|EV|BEV|LPG|CNG)$/iu.test(input.vehicle?.fuel.trim()??'');
  if(found.has('chargingWarning')&&!hasPowertrain&&notAsked(chargingArchitecture)){
    questionPool.set(chargingArchitecture.id,{question:chargingArchitecture,sourceScore:0});
  }
  const lead=candidates[0];
  // Questions can expose a nearby alternative whose distinctive observation is still missing.
  const plausible=candidates.filter(entry=>lead&&lead.score-entry.score<=7);
  const startingComplaint=['slowCrank','noCrank','normalCrank','extendedCrank','crankNoStart','noFiring'].some(cue=>found.has(cue as Cue));
  const questionList=[...questionPool.values()].flatMap(({question,sourceScore})=>{
    if(requiresEquipment(question)||question.id==='crank-speed'&&!startingComplaint&&found.has('flatBattery')||
      question.id==='transfer-gear-type'&&input.vehicle?.transmission&&!found.has('transmissionAutomatic')&&!found.has('transmissionManual'))return [];
    const targets=questionTargets(question).filter(cue=>!found.has(cue)&&!negated.has(cue));
    const effects=(record:KnowledgeRecord)=>targets.map(cue=>
      record.conflicts?.includes(cue)?-5:(record.cues[cue]??0)+(record.required?.some(group=>group.includes(cue))?8:0));
    const partitions=new Map<string,number>();
    for(const {record} of plausible){
      const signature=effects(record).join(',');
      partitions.set(signature,(partitions.get(signature)??0)+1);
    }
    // Questions gain priority when their possible answers distinguish more pairs of plausible causes.
    const information=plausible.length**2-[...partitions.values()].reduce((sum,count)=>sum+count**2,0);
    const separates=information>0;
    // Count a missing observation that could unlock a nearby, symptom-based differential.
    // Existing DTC, compatibility and scoped-evidence requirements remain hard gates.
    const opensNearby=targets.length>0&&knowledgeRecords.some(record=>!record.requiresCode&&!record.evidenceScope&&
      vehicleApplies(record,input.vehicle)&&!candidates.some(entry=>entry.record.id===record.id)&&
      (Object.keys(record.cues) as Cue[]).some(cue=>found.has(cue))&&effects(record).some(score=>score>0)&&
      !record.required?.some(group=>!group.some(cue=>found.has(cue)||targets.includes(cue))));
    const resolves=question===fuelPressureConflict||targets.some(cue=>lead?.cause.uncertainty==='CONFLICTING'&&
      (lead.record.conflicts?.includes(cue)||(lead.record.cues[cue]??0)>0));
    const observational=question.driverObservation||observationOnly(question)||sourceScore===0;
    const useful=separates||opensNearby||resolves||observational||
      !!lead&&lead.cause.uncertainty==='LIMITED'&&effects(lead.record).some(score=>score!==0);
    if(!useful)return [];
    const priority=resolves?4:separates?3:opensNearby?2:1;
    return [{id:question.id,question:question.prompt[input.language],priority,information,sourceScore,
      discriminative:separates||opensNearby||resolves}];
  }).sort((a,b)=>b.priority-a.priority||b.information-a.information||b.sourceScore-a.sourceScore||a.id.localeCompare(b.id));
  // The model may break ties between comparably useful questions only.
  const questions=questionList.slice(0,6);
  const current=[...positive.values(),...negative.values()];
  const state:DiagnosticState={currentSymptoms:[...found.keys()],confirmedEvidence:[...positive.values()],negatedEvidence:[...negative.values()],
    uncertainEvidence:structured.filter(item=>item.assertion==='UNCERTAIN'&&item.attribution!=='OTHER_VEHICLE'),
    contradictoryEvidence:current.filter(item=>conflictsWith(item.id)||
      conflictingPressure&&(item.id==='fuelPressure'||item.id==='fuelPressureNormal')),
    vehicle:input.vehicle,...observedConditions(current,answered),
    activeHypotheses:candidates.map(entry=>entry.cause.id),
    weakenedHypotheses:candidates.filter(entry=>entry.cause.uncertainty==='CONFLICTING').map(entry=>entry.cause.id),
    missingInformation:questionList.map(question=>question.id),askedQuestionIds:[...askedIds],answeredQuestionIds:[...answeredIds],
    answers:answered,progress:questions.length?'CLARIFY':candidates.length?'PRELIMINARY':'ABSTAIN'};
  return {candidates, questions, reportedCodes: codes, structuredEvidence:structured, state,
    positive:Object.fromEntries(found),negative:Object.fromEntries(negated)};
}

const levels = new Set(['UNKNOWN', 'CAUTION', 'STOP_DRIVING', 'EMERGENCY']);
function validateRank(value: unknown, candidates: string[], questions: string[]) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid ranking');
  const data = value as Record<string, unknown>;
  if(Object.keys(data).length!==3)throw new Error('Unexpected ranking fields');
  function selection(value: unknown, allowed: string[]) {
    if (!Array.isArray(value) || value.length > 2 || new Set(value).size !== value.length ||
      value.some(id => typeof id !== 'string' || !allowed.includes(id))) throw new Error('Invalid ranking IDs');
    return value as string[];
  }
  const causeIds = selection(data.causeIds, candidates);
  const questionIds = selection(data.questionIds, questions);
  if (typeof data.urgency !== 'string' || !levels.has(data.urgency) || data.urgency==='EMERGENCY' || data.urgency==='STOP_DRIVING') throw new Error('Invalid ranking urgency');
  return {causeIds, questionIds, urgency: data.urgency as Urgency};
}

export class AutomotiveKnowledge {
  constructor(private readonly rank?: KnowledgeRanker,
    private readonly reportFallback?: (reason:string, elapsedMs:number)=>void,
    private readonly policy:InferencePolicy='full',
    private readonly semanticLookup?:SemanticLookup) {}

  hasGroundedDifferential(input:KnowledgeInput){
    return prepareKnowledge(input).candidates.length>0;
  }

  async assess(input: KnowledgeInput, useModel = true): Promise<KnowledgeResult> {
    const structured=prepareKnowledge(input);
    let prepared=structured;
    if(this.semanticLookup&&!structured.candidates.length){
      try{
        const matches=await this.semanticLookup(input.observations,input.signal);
        if(matches.length)prepared=prepareKnowledge(input,matches);
      }catch(error){
        if(input.signal?.aborted)throw error;
      }
    }
    const {candidates,questions,reportedCodes,state}=prepared;
    const lastAnswer=state.answers.at(-1);
    const unresolvedReply=lastAnswer?.observation===input.observations.length&&lastAnswer.intent==='UNKNOWN'&&
      !state.confirmedEvidence.some(item=>item.observation===input.observations.length);
    const eligibleQuestions=unresolvedReply?questions.filter(question=>question.discriminative):questions;
    const options=eligibleQuestions.filter(question=>question.priority===eligibleQuestions[0]?.priority).slice(0,4);
    const causes = candidates.map(entry => entry.cause);
    const ids = causes.map(cause => cause.id);
    const questionIds = options.map(question => question.id);
    let ranking: KnowledgeResult['ranking'] = 'LOCAL_RULES';
    let modelStatus:ModelContribution['status']='NOT_USED';
    let urgency: Urgency = 'UNKNOWN';
    let ranked: string[] = ids;
    let asked: string[] = [];
    const started=performance.now();
    if(!causes.length || !useModel) this.reportFallback?.(!causes.length?'insufficient_evidence':'ranker_busy',0);
    const strongest=candidates[0]?.score??0;
    const scores=new Map(candidates.map(entry=>[entry.cause.id,entry.score]));
    // Reworded repeats do not provide independent corroboration. A model may
    // reorder candidates only within the same evidence tier and breadth.
    const breadth=new Map(candidates.map(entry=>[entry.cause.id,new Set(entry.supporting.map(item=>item.id)).size]));
    const tier=(id:string)=>Math.floor((strongest-scores.get(id)!)/5);
    const conflicting=new Set(causes.filter(cause=>cause.uncertainty==='CONFLICTING').map(cause=>cause.id));
    const byEvidence=(a:string,b:string)=>tier(a)-tier(b)||Number(conflicting.has(a))-Number(conflicting.has(b))||
      (breadth.get(b)??0)-(breadth.get(a)??0);
    const close=candidates.length>1&&byEvidence(ids[0],ids[1])===0;
    const ambiguous=state.answers.at(-1);
    const latestAmbiguity=ambiguous?.observation===input.observations.length&&
      ['CONDITIONAL','PARTIAL','FREE_TEXT'].includes(ambiguous.intent);
    const routing=diagnosticRouting({mode:this.policy,modelAvailable:!!this.rank,workerFree:useModel,
      candidates:causes.length,competing:close,questionTie:options.length>1&&options.some(option=>option.discriminative),
      linkedAmbiguity:latestAmbiguity&&causes.length>1});
    if (routing.path==='MODEL_ASSISTED'&&this.rank) {
      try {
        const result = validateRank(await this.rank({
          signal:input.signal,observations:[],vehicleFuel:input.vehicle?.fuel,
          historyContext:hasRelevantHistory(input,state.confirmedEvidence)?'RELEVANT_RECORDED_CONCEPTS':undefined,
          structuredCandidates:candidates.map(row=>({id:row.cause.id,system:row.cause.system,
            support:row.supporting.map(modelEvidence),conflicts:row.contradictory.map(modelEvidence)})),
          candidates: causes.map(({citations: _citations, missingInformation: _missing, uncertainty: _uncertainty, ...cause}) => cause),
          questions:options,
        }), ids, questionIds);
        ranking = 'OLLAMA';
        modelStatus='ACCEPTED_SELECTION';
        urgency = result.urgency;
        ranked = [...result.causeIds, ...ids.filter(id => !result.causeIds.includes(id))];
        asked = result.questionIds;
      } catch(error) {
        if(input.signal?.aborted)throw error;
        modelStatus='REJECTED';
        const reason=error instanceof Error ? error.name : '';
        this.reportFallback?.(reason==='TimeoutError'?'timeout':reason==='TypeError'?'unavailable':
          reason==='SyntaxError'||reason==='InferenceInvalidOutput'?'invalid_response':reason==='InferenceBusy'?'ranker_busy':reason==='InferenceUnavailable'?'unavailable':'invalid_or_incomplete',Math.round(performance.now()-started));
      }
    }
    // The same evidence ordering limits model preferences and informs admission.
    ranked.sort(byEvidence);
    const preferredQuestions = [...asked, ...questionIds.filter(id => !asked.includes(id))].slice(0, 1);
    const clarification=!preferredQuestions.length&&!causes.length?moreInformation(state,input):undefined;
    const lead=candidates.find(entry=>entry.cause.id===ranked[0]);
    const second=lead&&ranked.slice(1).map(id=>candidates.find(entry=>entry.cause.id===id)!).find(entry=>
      entry.cause.system!==lead.cause.system&&entry.cause.uncertainty!=='CONFLICTING'&&
      entry.supporting.some(item=>!lead.supporting.some(other=>other.id===item.id)));
    const presented=second?[ranked[0],second.cause.id]:ranked.slice(0,2);
    const baseOrder=[...ids].sort(byEvidence).slice(0,2);
    const explanations=presented.map(id=>{
      const row=candidates.find(entry=>entry.cause.id===id)!;
      const detail=hypothesisTrace(row.record,row.cause.uncertainty,row.supporting,row.contradictory,
        row.missing.map(question=>({id:question.id,question:question.prompt})),row.cause.citations);
      const retrieved=ids.filter(other=>other!==id).map(other=>({id:other,role:'RETRIEVED' as const}));
      return {...detail,alternatives:[...retrieved,...detail.alternatives.filter(other=>!ids.includes(other.id))]};
    });
    const modelContribution=modelStatus==='NOT_USED'?noModelContribution:{status:modelStatus,
      reorderedHypotheses:ranked.slice(0,2).some((id,index)=>id!==baseOrder[index]),
      selectedDifferentQuestion:!!preferredQuestions[0]&&preferredQuestions[0]!==questionIds[0]};
    return {
      explanations,followUpIds:clarification?[clarification.id]:preferredQuestions,modelContribution,routing,
      status: causes.length ? 'GROUNDED' : 'INSUFFICIENT_EVIDENCE',
      ranking, urgency, reportedCodes, diagnosticState:{...state,progress:clarification||preferredQuestions.length?'CLARIFY':causes.length?'PRELIMINARY':'ABSTAIN'},
      possibleCauses: presented.map(id => causes.find(cause => cause.id === id)!),
      followUpQuestions: clarification?[clarification.question]:preferredQuestions.map(id => questions.find(question => question.id === id)!.question),
    };
  }
}
