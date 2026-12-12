import type {ModelInput, PossibleCause, Urgency} from './contracts.js';
import {answerCue, knowledgeRecords, troubleCodes, type Citation, type KnowledgeRecord, type Question} from './knowledge-base.js';
import {symptomAliases} from './symptom-aliases.js';
import {cues, normalizeSignal, type Cue} from './knowledge-cues.js';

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
};
export type LinkedAnswer = {question: string; observation: number};
export type KnowledgeInput = ModelInput & {signal?: AbortSignal;history?: readonly ServiceHistoryEntry[]; answers?: readonly LinkedAnswer[]};
export type RankInput = {
  signal?: AbortSignal;
  observations: readonly string[];
  vehicleFuel?: string;
  history?: readonly {mode: string; mechanicDiagnosis: string | null}[];
  candidates: readonly Pick<CitedCause, 'id' | 'system' | 'cause' | 'rationale' | 'supportingEvidence' | 'contradictoryEvidence'>[];
  questions: readonly {id: string; question: string}[];
};
export type KnowledgeRanker = (input: RankInput) => Promise<unknown>;

function observationClauses(observations: readonly string[]) {
  return observations.flatMap((observation, index) =>
    observation.split(/[.,؛،;\n!?؟]|\b(?:but|however)\b|(?:و)?لكن/iu)
      .map(excerpt => ({observation: index + 1, excerpt: excerpt.trim()})).filter(entry => entry.excerpt));
}

function isNegated(prefix: string) {
  if (/\b(?:except|only)\b|(?:^|\s)الا(?=\s|$)/u.test(prefix)) return false;
  return /(?:\b(?:no|without|not|never|doesn't|didn't)\b|(?:^|\s)و?(?:لا|لم|بدون|ليس|ليست|ما في|مفيش|مش)(?=\s|$))(?:\s+[^\s]+){0,3}\s*$/u.test(prefix);
}

const tokens = (value: string) => [...value.matchAll(/[\p{L}\p{N}]+/gu)];
const aliases = Object.entries(symptomAliases).flatMap(([cue, phrases]) =>
  phrases.map(phrase => ({cue:cue as Cue, words:tokens(normalizeSignal(phrase)).map(match=>match[0])})));

function oneEdit(left:string,right:string) {
  if(left===right || Math.min(left.length,right.length)<5 || Math.abs(left.length-right.length)>1) return false;
  const a=left.length<=right.length?left:right, b=left.length<=right.length?right:left;
  let index=0;
  while(index<a.length&&a[index]===b[index]) index++;
  return a.slice(index+(a.length===b.length?1:0))===b.slice(index+1);
}

function findCues(clauses: ObservationEvidence[]) {
  const found = new Map<Cue, ObservationEvidence>();
  const negated = new Map<Cue, ObservationEvidence>();
  function record(cue:Cue,clause:ObservationEvidence,prefix:string) {
    (isNegated(prefix)?negated:found).set(cue,clause);
  }
  for (const clause of clauses) {
    const value=normalizeSignal(clause.excerpt);
    const words=tokens(value);
    for (const cue of Object.keys(cues) as Cue[]) {
      for (const match of value.matchAll(new RegExp(cues[cue].source,'gu'))) record(cue,clause,value.slice(0,match.index));
    }
    for (const {cue,words:phrase} of aliases) {
      for (let start=0;start<=words.length-phrase.length;start++) {
        let edits=0;
        const matches=phrase.every((term,offset)=>{
          const observed=words[start+offset][0];
          return term===observed || (phrase.length>=3 && edits++===0 && oneEdit(term,observed));
        });
        if(matches) record(cue,clause,value.slice(0,words[start].index));
      }
    }
  }
  for (const [cue,negative] of negated) {
    const positive=found.get(cue);
    if(positive && negative.observation>positive.observation) found.delete(cue);
  }
  const noFiring = found.get('noFiring');
  if (!found.has('crankNoStart') && found.has('normalCrank') && noFiring) found.set('crankNoStart', noFiring);
  return {found,negated};
}

export function vehicleApplies(record:KnowledgeRecord, vehicle:KnowledgeInput['vehicle']) {
  const fuel=vehicle?.fuel.trim().toUpperCase();
  if(record.applicability==='combustion' && ['ELECTRIC','BEV'].includes(fuel??''))return false;
  const limits=record.vehicle;
  if(!limits)return true;
  if(fuel&&limits.fuels&&!limits.fuels.includes(fuel))return false;
  const includes=(values:string[]|undefined,value:string|undefined)=>
    !values||!!value&&values.some(item=>normalizeSignal(item.trim())===normalizeSignal(value.trim()));
  return includes(limits.makes,vehicle?.make)&&includes(limits.models,vehicle?.model)&&includes(limits.engines,vehicle?.engine)
    && (!limits.fromYear||!!vehicle&&vehicle.year>=limits.fromYear)
    && (!limits.throughYear||!!vehicle&&vehicle.year<=limits.throughYear);
}

function relevantHistory(input:KnowledgeInput) {
  const current=findCues(observationClauses(input.observations)).found;
  const codes=reportedCodes(observationClauses(input.observations),input.language).codes;
  return (input.history??[]).filter(entry=>{
    if(!entry.mechanicDiagnosis)return false;
    const clauses=observationClauses([entry.mechanicDiagnosis]);
    const history=findCues(clauses).found;
    const historyCodes=reportedCodes(clauses,input.language).codes;
    return [...history.keys()].some(cue=>current.has(cue))||codes.some(code=>historyCodes.some(previous=>previous.code===code.code));
  });
}

function reportedCodes(clauses: ObservationEvidence[], language: KnowledgeInput['language']) {
  const evidence = new Map<string, ObservationEvidence[]>();
  for (const clause of clauses) {
    const value = normalizeSignal(clause.excerpt);
    for (const match of value.matchAll(/\b[pcbu][0-3][0-9a-f]{3}\b/g)) {
      const code = match[0].toUpperCase();
      if (isNegated(value.slice(0, match.index))) {evidence.delete(code);continue;}
      const entries = evidence.get(code) ?? [];
      evidence.set(code, [...entries, clause]);
    }
  }
  const codes: ReportedCode[] = [...evidence.keys()].slice(0, 12).map(code => {
    const record = troubleCodes[code];
    return {code, known: !!record, meaning: record?.meaning[language] ?? null, citation: record?.citation ?? null};
  });
  return {codes, evidence};
}

function uniqueEvidence(values: ObservationEvidence[]) {
  return [...new Map(values.map(value => [value.observation + ':' + value.excerpt, value])).values()].slice(0, 4);
}
const questionKey = (value: string) => normalizeSignal(value).replace(/[^\p{L}\p{N}]/gu, '');

export function prepareKnowledge(input: KnowledgeInput) {
  const clauses = observationClauses(input.observations);
  const {found,negated} = findCues(clauses);
  for (const answer of input.answers ?? []) {
    const excerpt = input.observations[answer.observation-1];
    if (!excerpt) continue;
    const value = normalizeSignal(excerpt).replace(/[.!؟?]+$/u,'').trim();
    const affirmative = /^(?:yes|yeah|yep|نعم|اجل|ايوه|ايوا|اه)$/u.test(value);
    const negative = /^(?:no|nope|لا|كلا)$/u.test(value);
    if (!affirmative && !negative) continue;
    const cue = answerCue(answer.question, affirmative);
    if (cue && !found.has(cue)) found.set(cue,{observation:answer.observation,excerpt,question:answer.question});
  }
  const {codes, evidence} = reportedCodes(clauses, input.language);
  const answered = new Set((input.priorQuestions ?? []).map(questionKey));
  const isMissing = (question: Question) => !question.answeredBy.some(cue => found.has(cue));
  const notAsked = (question: Question) => !Object.values(question.prompt).some(value => answered.has(questionKey(value)));
  const candidates = knowledgeRecords.flatMap(record => {
    if (!vehicleApplies(record,input.vehicle)) return [];
    const codeHits = codes.filter(entry => record.codes?.includes(entry.code));
    if (!codeHits.length && (record.requiresCode || record.required?.some(alternatives => !alternatives.some(cue => found.has(cue))))) return [];
    const matches = (Object.keys(record.cues) as Cue[]).filter(cue => found.has(cue));
    const conflicts = (record.conflicts ?? []).filter(cue => found.has(cue));
    const negations = matches.flatMap(cue => negated.has(cue) ? [negated.get(cue)!] : []);
    const score = matches.reduce((total, cue) => total + record.cues[cue]!, 0) + codeHits.length * 9 - conflicts.length * 5 - negations.length * 3;
    if (score < 3) return [];
    const codeEvidence = codeHits.flatMap(({code}) => evidence.get(code) ?? []);
    const missing = record.questions.filter(isMissing);
    const questions = missing.filter(notAsked);
    const citations = [...new Map([...record.references, ...codeHits.flatMap(hit => hit.citation ? [hit.citation] : [])]
      .map(citation => [citation.id, citation])).values()];
    const cause: CitedCause = {
      id: record.id, system: record.system, cause: record.name[input.language], rationale: record.explanation[input.language],
      supportingEvidence: uniqueEvidence([...codeEvidence, ...matches.map(cue => found.get(cue)!)]),
      contradictoryEvidence: uniqueEvidence([...conflicts.map(cue => found.get(cue)!),...negations]),
      missingInformation: missing.slice(0, 3).map(question => question.prompt[input.language]), citations,
      uncertainty: (conflicts.length || negations.length) ? 'CONFLICTING' : matches.length + codeHits.length >= 2 ? 'OPEN' : 'LIMITED',
    };
    return [{cause, questions, score}];
  }).sort((a, b) => b.score - a.score || a.cause.id.localeCompare(b.cause.id)).slice(0, 5);

  const questionWeights=new Map<string,{id:string;question:string;weight:number}>();
  candidates.forEach(({cause,questions,score},index)=>questions.forEach(question=>{
    const previous=questionWeights.get(question.id);
    const weight=Math.max(previous?.weight??0,score-index)+(cause.uncertainty==='CONFLICTING'?4:0);
    questionWeights.set(question.id,{id:question.id,question:question.prompt[input.language],weight});
  }));
  const questionList=[...questionWeights.values()].sort((a,b)=>b.weight-a.weight).slice(0,6).map(({id,question})=>({id,question}));
  return {candidates, questions: questionList, reportedCodes: codes};
}

const levels = new Set(['UNKNOWN', 'CAUTION', 'STOP_DRIVING', 'EMERGENCY']);
function validateRank(value: unknown, candidates: string[], questions: string[]) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid ranking');
  const data = value as Record<string, unknown>;
  function selection(value: unknown, allowed: string[]) {
    if (!Array.isArray(value) || value.length > 2 || new Set(value).size !== value.length ||
      value.some(id => typeof id !== 'string' || !allowed.includes(id))) throw new Error('Invalid ranking IDs');
    return value as string[];
  }
  const causeIds = selection(data.causeIds, candidates);
  const questionIds = selection(data.questionIds, questions);
  if (typeof data.urgency !== 'string' || !levels.has(data.urgency)) throw new Error('Invalid ranking urgency');
  return {causeIds, questionIds, urgency: data.urgency as Urgency};
}

export class AutomotiveKnowledge {
  constructor(private readonly rank?: KnowledgeRanker,
    private readonly reportFallback?: (reason:string, elapsedMs:number)=>void) {}

  async assess(input: KnowledgeInput, useModel = true): Promise<KnowledgeResult> {
    const {candidates, questions, reportedCodes} = prepareKnowledge(input);
    const causes = candidates.map(entry => entry.cause);
    const ids = causes.map(cause => cause.id);
    const questionIds = questions.map(question => question.id);
    let ranking: KnowledgeResult['ranking'] = 'LOCAL_RULES';
    let urgency: Urgency = 'UNKNOWN';
    let ranked: string[] = ids;
    let asked: string[] = [];
    const started=performance.now();
    if(!causes.length || !useModel) this.reportFallback?.(!causes.length?'insufficient_evidence':'ranker_busy',0);
    if (useModel && this.rank && causes.length) {
      try {
        const result = validateRank(await this.rank({
          signal:input.signal, observations: input.observations, vehicleFuel: input.vehicle?.fuel,
          history: relevantHistory(input).map(entry => ({mode:entry.mode,mechanicDiagnosis:entry.mechanicDiagnosis})),
          candidates: causes.map(({citations: _citations, missingInformation: _missing, uncertainty: _uncertainty, ...cause}) => cause),
          questions,
        }), ids, questionIds);
        ranking = 'OLLAMA';
        urgency = result.urgency;
        ranked = [...result.causeIds, ...ids.filter(id => !result.causeIds.includes(id))];
        asked = result.questionIds;
      } catch(error) {
        if(input.signal?.aborted)throw error;
        const reason=error instanceof Error ? error.name : '';
        this.reportFallback?.(reason==='TimeoutError'?'timeout':reason==='TypeError'?'unavailable':
          reason==='SyntaxError'?'invalid_response':reason==='InferenceUnavailable'?'unavailable':'invalid_or_incomplete',Math.round(performance.now()-started));
      }
    }
    const strongest = candidates[0]?.score ?? 0;
    const score = new Map(candidates.map(entry => [entry.cause.id, entry.score]));
    // Keep responses with substantially stronger observed evidence ahead of model preferences.
    const tier = (id: string) => Math.floor((strongest - score.get(id)!) / 5);
    ranked.sort((a, b) => tier(a)-tier(b));
    const preferredQuestions = [...asked, ...questionIds.filter(id => !asked.includes(id))].slice(0, 2);
    return {
      status: causes.length ? 'GROUNDED' : 'INSUFFICIENT_EVIDENCE',
      ranking, urgency, reportedCodes,
      possibleCauses: ranked.slice(0, 2).map(id => causes.find(cause => cause.id === id)!),
      followUpQuestions: preferredQuestions.map(id => questions.find(question => question.id === id)!.question),
    };
  }
}
