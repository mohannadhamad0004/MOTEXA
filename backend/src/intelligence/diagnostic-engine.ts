import {AutomotiveAssistant,asksForEquipment,assessVehicleNeeds,type AssistantTurn} from './automotive-assistant.js';
import {randomUUID} from 'node:crypto';
import {detectHazards, safetyFinding} from './automotive-safety.js';
import type {AutomotiveKnowledge, LinkedAnswer} from './knowledge-retrieval.js';
import {validateAssessment, type DiagnosticVehicleHistory, type DiagnosticLanguage, type DiagnosticModel, type DiagnosticResult, type VehicleSnapshot} from './contracts.js';

const maxConversations = 250;
const maxPerActor = 8;
const maxObservations = 6;
const idleMs = 60 * 60_000;
type Safety = DiagnosticResult['safety'];
type Session = {
  actorId: string;
  vehicleId?: string;
  vehicle?: VehicleSnapshot;
  observations: string[];
  dialogue: AssistantTurn[];
  questions: string[];
  hazards: Set<string>;
  modelUrgency?: 'EMERGENCY' | 'STOP_DRIVING';
  updatedAt: number;
  busy: boolean;
};
export type DiagnosticInput = {
  actorId: string;
  message: string;
  language: DiagnosticLanguage;
  conversationId?: string;
  answerTo?: string;
  vehicleId?: string;
  vehicle?: VehicleSnapshot;
  signal?: AbortSignal;
};
export type SavedDiagnosticContext = {id: string; observations: string[]; questions: string[]; hazards: string[];
  modelUrgency?: Session['modelUrgency']; answers?: LinkedAnswer[]; dialogue?:AssistantTurn[]};

export class DiagnosticError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

const questionKey = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
function fallbackQuestions(language: DiagnosticLanguage, observations: string[], previous: string[]) {
  const joined = observations.join(' ');
  const candidates: string[] = [];
  if (!/\b(?:warning|dashboard light)\b|لمب[هة]|تحذير/iu.test(joined)) {
    candidates.push(language === 'ar' ? 'هل لاحظت أي لمبة تحذير على لوحة العدادات؟' : 'Did a warning light appear on the dashboard?');
  }
  if (!/\b(?:when|after|before|at idle|while|since)\b|لما|عندما|بعد|قبل|اثناء|منذ/u.test(joined)) {
    candidates.push(language === 'ar' ? 'متى بدأت المشكلة، وما الظروف التي لاحظتها عندما ظهرت؟' :
      'When did it first happen, and what conditions did you notice at the time?');
  }
  return candidates.filter(question => !previous.includes(questionKey(question))).slice(0, 1);
}

export class DiagnosticEngine {
  private readonly sessions = new Map<string, Session>();
  private working = false;

  constructor(private readonly model: DiagnosticModel, private readonly knowledge?: AutomotiveKnowledge,
    private readonly history?: DiagnosticVehicleHistory,private readonly assistant?:AutomotiveAssistant) {}

  async assess(input: DiagnosticInput, saved?: SavedDiagnosticContext): Promise<DiagnosticResult> {
    const {language, message} = input;
    input.signal?.throwIfAborted();
    const [conversationId, session]: [string, Session] = saved ? [saved.id, {
      actorId:input.actorId, vehicleId:input.vehicleId, vehicle:input.vehicle,
      observations:[...saved.observations], dialogue:[...(saved.dialogue??[])], questions:[...saved.questions], hazards:new Set(saved.hazards),
      modelUrgency:saved.modelUrgency, updatedAt:Date.now(),busy:false,
    }] : this.session(input);
    const turn=input.vehicle||!session.vehicle?input:{...input,vehicle:session.vehicle};
    const observations = [...session.observations, message].slice(-maxObservations);
    const detected = detectHazards(observations.join('\n'));
    if (session.busy && detected.length === 0 && session.hazards.size === 0) {
      throw new DiagnosticError(409, 'TURN_IN_PROGRESS');
    }
    session.updatedAt = Date.now();
    detected.forEach(code => session.hazards.add(code));
    const response = (safety: Safety, generation: DiagnosticResult['generation'],
      possibleCauses: DiagnosticResult['possibleCauses'] = [],
      followUpQuestions: string[] = []): DiagnosticResult =>
      ({conversationId, language, safety, generation, reportedSymptoms: [...session.observations],
        possibleCauses, followUpQuestions, confirmedDiagnosis: null});
    const checkSafety = () => safetyFinding(session.hazards, language);
    const finish=(result:DiagnosticResult,hints?:Parameters<typeof assessVehicleNeeds>[2])=>{
      if(this.assistant)result.vehicleNeeds=assessVehicleNeeds(result,turn,hints);
      return result;
    };
    const safetyOnly=(safety:Safety)=>finish(response(safety,'SAFETY_ONLY'));
    if(session.hazards.size||session.modelUrgency){
      session.observations=observations;
      return safetyOnly(session.hazards.size?checkSafety():safetyFinding(session.hazards,language,session.modelUrgency));
    }
    const plan=this.assistant?.plan(turn,session.dialogue);
    const remember=(answer:NonNullable<DiagnosticResult['assistant']>)=>{
      session.dialogue=[...session.dialogue,{message,topics:answer.topics,intent:answer.intent,followUp:answer.followUp}].slice(-6);
      if(answer.followUp)session.questions=[...session.questions,answer.followUp].slice(-6);
    };
    if(this.assistant&&plan?.mode==='ADVISORY'){
      const available=!this.working;
      if(available)this.working=true;
      session.busy=true;
      try{
        const answer=await this.assistant.reply(turn,plan,session.questions,available);
        if(session.hazards.size)return safetyOnly(checkSafety());
        remember(answer);
        return finish({...response(checkSafety(),answer.source==='OLLAMA'?'MODEL':'KNOWLEDGE_ONLY',
          [],answer.followUp?[answer.followUp]:[]),assistant:answer},plan.hints);
      }finally{session.busy=false;if(available)this.working=false;}
    }
    session.observations=observations;
    session.dialogue=[...session.dialogue,{message,topics:[],intent:'DIAGNOSTIC' as const}].slice(-6);
    const unavailable = () => {
      if (session.hazards.size) return safetyOnly(checkSafety());
      const questions = fallbackQuestions(language, session.observations, session.questions.map(questionKey));
      session.questions = [...session.questions, ...questions].slice(-6);
      return finish(response(checkSafety(), 'UNAVAILABLE', [], questions));
    };
    if (this.knowledge) {
      const rank = !this.working;
      if (rank) this.working = true;
      session.busy = true;
      try {
        let maintenanceHistory: DiagnosticResult['maintenanceHistory'];
        if (this.history && session.vehicleId) {
          try {
            maintenanceHistory = {status: 'AVAILABLE', entries: await this.history.read({actorId: input.actorId, vehicleId: session.vehicleId})};
          } catch {
            maintenanceHistory = {status: 'UNAVAILABLE', entries: []};
          }
        }
        if (session.hazards.size) return safetyOnly(checkSafety());
        const assessment = await this.knowledge.assess({language, observations: [...observations], priorQuestions: [...session.questions],
          vehicle: session.vehicle, history: maintenanceHistory?.entries, answers: saved?.answers, signal:input.signal}, rank);
        input.signal?.throwIfAborted();
        if (session.hazards.size) return safetyOnly(checkSafety());
        const safety = safetyFinding(session.hazards, language, assessment.urgency);
        if (safety.level === 'EMERGENCY' || safety.level === 'STOP_DRIVING') {
          session.modelUrgency = safety.level;
          return safetyOnly(safety);
        }
        const questions=assessment.followUpQuestions.filter(question=>!asksForEquipment(question)).slice(0,1);
        if(!questions.length&&assessment.status==='INSUFFICIENT_EVIDENCE'){
          questions.push(...fallbackQuestions(language,observations,session.questions.map(questionKey)));
        }
        session.questions = [...session.questions, ...questions].slice(-6);
        const result:DiagnosticResult={
          ...response(safety, assessment.ranking === 'OLLAMA' ? 'MODEL' : 'KNOWLEDGE_ONLY',
            assessment.possibleCauses, questions),
          knowledge: {status: assessment.status, ranking: assessment.ranking,
            reportedCodes: assessment.reportedCodes, differential: assessment.possibleCauses},
          ...(maintenanceHistory ? {maintenanceHistory} : {}),
        };
        if(this.assistant&&plan?.direct&&assessment.possibleCauses.length){
          const answer=await this.assistant.reply(turn,plan,session.questions,false,result);
          if(session.hazards.size)return safetyOnly(checkSafety());
          result.assistant=answer;
          if(answer.followUp&&!result.followUpQuestions.length)result.followUpQuestions.push(answer.followUp);
          session.dialogue=session.dialogue.slice(0,-1);
          remember(answer);
        }
        return finish(result);
      } catch {
        input.signal?.throwIfAborted();
        return unavailable();
      } finally {
        session.busy = false;
        if (rank) this.working = false;
      }
    }
    if (this.working) return unavailable();
    this.working = session.busy = true;
    try {
      const generated = validateAssessment(await this.model.assess({
        language, observations: [...session.observations],
        ...(session.questions.length ? {priorQuestions: [...session.questions]} : {}),
        ...(session.vehicle ? {vehicle: session.vehicle} : {}),
      }), language);
      if (session.hazards.size) return safetyOnly(checkSafety());
      const safety = safetyFinding(session.hazards, language, generated.urgency);
      if (safety.level === 'EMERGENCY' || safety.level === 'STOP_DRIVING') {
        session.modelUrgency = safety.level;
        return safetyOnly(safety);
      }
      const asked = new Set(session.questions.map(questionKey));
      const questions = generated.questions.filter(question => {
        const key = questionKey(question);
        if (!key || asked.has(key) || asksForEquipment(question)) return false;
        asked.add(key);
        return true;
      });
      session.questions = [...session.questions, ...questions].slice(-6);
      return response(safety, 'MODEL', generated.possibleCauses, questions);
    } catch {
      return unavailable();
    } finally {
      this.working = session.busy = false;
    }
  }

  private session(input: DiagnosticInput): [string, Session] {
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      if (!session.busy && now - session.updatedAt > idleMs) this.sessions.delete(id);
    }
    if (input.conversationId) {
      const found = this.sessions.get(input.conversationId);
      if (!found || found.actorId !== input.actorId) throw new DiagnosticError(404, 'CONVERSATION_NOT_FOUND');
      if (input.vehicleId && found.vehicleId !== input.vehicleId) throw new DiagnosticError(409, 'VEHICLE_CHANGED');
      return [input.conversationId, found];
    }
    const personal = [...this.sessions.values()].filter(session => session.actorId === input.actorId);
    if (this.sessions.size >= maxConversations || personal.length >= maxPerActor) {
      throw new DiagnosticError(429, 'CONVERSATION_LIMIT');
    }
    const id = randomUUID();
    const created = {actorId: input.actorId, vehicleId: input.vehicleId, vehicle: input.vehicle,
      observations: [], dialogue:[], questions: [], hazards: new Set<string>(), updatedAt: now, busy: false};
    this.sessions.set(id, created);
    return [id, created];
  }
}
