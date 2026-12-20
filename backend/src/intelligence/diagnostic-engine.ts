import {analyzeObservations} from './structured-evidence.js';
import {AutomotiveAssistant,asksForEquipment,assessVehicleNeeds,type AssistantTurn} from './automotive-assistant.js';
import {clarificationReason,type DiagnosticState} from './adaptive-reasoning.js';
import {randomUUID} from 'node:crypto';
import {evaluateSafetyEvidence, safetyEvidence, safetyFinding, safetyReferences} from './automotive-safety.js';
import {decisionTrace,type HypothesisTrace,type ModelContribution} from './diagnostic-explanation.js';
import {canLinkDiagnosticAnswer,type AutomotiveKnowledge,type LinkedAnswer} from './knowledge-retrieval.js';
import {logDiagnosticDecision} from './diagnostic-debug.js';
import {validateAssessment, type DiagnosticVehicleHistory, type DiagnosticLanguage, type DiagnosticModel, type DiagnosticResult, type VehicleSnapshot} from './contracts.js';
import {normalizeSignal} from './knowledge-cues.js';
import {assistLanguage,canAssistLanguage,type LanguageAssist,type ObservationModel} from './language-observations.js';

export function startsIndependentIssue(message:string){
  return /^(?:separate issue|different problem|new problem|unrelated (?:issue|problem|question)|switching topics|موضوع (?:ثاني|اخر|مختلف)|مشكل[هة] (?:ثاني[هة]|اخر[ىي]|مختلف[هة]|جديد[هة])|سؤال (?:ثاني|اخر|مختلف))(?=\s|[:،,.!?]|$)/u
    .test(normalizeSignal(message));
}

export function socialIntent(message:string) {
  const text=normalizeSignal(message).trim().replace(/[.!?؟،…]+$/u,'').trim();
  if (/^(?:thanks(?: a lot| so much)?|thank you(?: very much| so much)?|many thanks|شكرا(?: جزيلا| كتير| كثير)?|مشكور(?:ه)?|تسلم(?:ي)?|يعطيك العافيه)$/u.test(text)) return 'THANKS';
  if (/^(?:hi|hey|hello|good (?:morning|evening)|مرحبا|اهلا(?: وسهلا)?|هلا|السلام عليكم|صباح الخير|مساء الخير)$/u.test(text)) return 'GREETING';
}

const maxConversations = 250;
const maxPerActor = 8;
const maxObservations = 120;
const idleMs = 60 * 60_000;
type Safety = DiagnosticResult['safety'];
export type ReasoningOutcome = {safety:Safety; progress:DiagnosticState['progress']|'SAFETY_ONLY';
  state?:DiagnosticState; noLongerRetrieved:string[]};
type Session = {
  actorId: string;
  vehicleId?: string;
  vehicle?: VehicleSnapshot;
  observations: string[];
  safetyObservations: string[];
  dialogue: AssistantTurn[];
  questions: string[];
  activeQuestion?:string;
  answers:LinkedAnswer[];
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
  serviceLocation?: {latitude:number;longitude:number};
  signal?: AbortSignal;
};
export type SavedDiagnosticContext = {id: string; createdAt?:Date; observations: string[]; questions: string[]; hazards: string[];
  safetyObservations?: readonly string[];
  modelUrgency?: Session['modelUrgency']; answers?: LinkedAnswer[]; dialogue?:AssistantTurn[];
  priorHypotheses?:readonly string[]};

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
  private readonly reasoning=new WeakMap<DiagnosticResult,ReasoningOutcome>();

  reasoningFor(result:DiagnosticResult){
    return this.reasoning.get(result);
  }

  constructor(private readonly model: DiagnosticModel, private readonly knowledge?: AutomotiveKnowledge,
    private readonly history?: DiagnosticVehicleHistory,private readonly assistant?:AutomotiveAssistant,
    private readonly observationModel?:ObservationModel) {}

  async assess(input: DiagnosticInput, saved?: SavedDiagnosticContext): Promise<DiagnosticResult> {
    const {language, message} = input;
    input.signal?.throwIfAborted();
    const [conversationId, session]: [string, Session] = saved ? [saved.id, {
      actorId:input.actorId, vehicleId:input.vehicleId, vehicle:input.vehicle,
      observations:[...saved.observations], dialogue:[...(saved.dialogue??[])], questions:[...saved.questions], hazards:new Set(saved.hazards),
      safetyObservations:[...(saved.safetyObservations??saved.observations)],
      modelUrgency:saved.modelUrgency,updatedAt:Date.now(),busy:false,answers:[...(saved.answers??[])],
    }] : this.session(input);
    const turn=input.vehicle||!session.vehicle?input:{...input,vehicle:session.vehicle};
    const observations = [...session.observations, message];
    const safetyObservations=[...session.safetyObservations,message];
    const checked=evaluateSafetyEvidence(safetyObservations,[...session.hazards]);
    const detected=checked.codes;
    if(!saved&&observations.length>maxObservations&&!detected.length&&!session.hazards.size&&!session.modelUrgency){
      throw new DiagnosticError(429,'TURN_LIMIT');
    }
    if (session.busy && detected.length === 0 && session.hazards.size === 0) {
      throw new DiagnosticError(409, 'TURN_IN_PROGRESS');
    }
    session.updatedAt = Date.now();
    for(const code of checked.corrected)session.hazards.delete(code);
    detected.forEach(code=>session.hazards.add(code));
    const response = (safety: Safety, generation: DiagnosticResult['generation'],
      possibleCauses: DiagnosticResult['possibleCauses'] = [],
      followUpQuestions: string[] = []): DiagnosticResult =>
      ({conversationId, language, safety, generation, reportedSymptoms: [...session.observations],
        possibleCauses, followUpQuestions, confirmedDiagnosis: null});
    const checkSafety = () => safetyFinding(session.hazards, language);
    let plan:ReturnType<AutomotiveAssistant['plan']>|undefined;
    let languageAssist:LanguageAssist|undefined;
    const finish=(result:DiagnosticResult,hints?:Parameters<typeof assessVehicleNeeds>[2], explanations?:HypothesisTrace[],
      questionIds?:string[],model?:ModelContribution,state?:DiagnosticState)=>{
      if(this.assistant)result.vehicleNeeds=assessVehicleNeeds(result,turn,hints);
      result.decisionTrace=decisionTrace(result,session.vehicle,explanations,questionIds,model,checked.corrected);
      if(languageAssist&&languageAssist.status!=='NOT_USED'){
        result.decisionTrace.languageInference={status:languageAssist.status,unconfirmedConcepts:languageAssist.nominated};
      }
      if(result.safety.codes.length){
        result.decisionTrace.safety.observedAt=safetyEvidence(safetyObservations,result.safety.codes);
        result.decisionTrace.safety.technicalReferences=safetyReferences(result.safety.codes);
      }
      logDiagnosticDecision(message,result,plan,state);
      return result;
    };
    const social=socialIntent(message);
    const socialReply=(safety:Safety):NonNullable<DiagnosticResult['assistant']>=>{
      const active=safety.level==='EMERGENCY'||safety.level==='STOP_DRIVING';
      const text=social==='THANKS'
        ? language==='ar'?'العفو.':'You’re welcome.'
        : language==='ar'?'أهلًا بك.':'Hello.';
      const next=active
        ? language==='ar'?' سلامتك أولًا. اتبع إرشادات التحذير أعلاه.':' Your safety comes first. Follow the guidance in the warning above.'
        : social==='GREETING'
          ? language==='ar'?' كيف يمكنني مساعدتك بسيارتك؟':' How can I help with your car?'
          : '';
      return {intent:'ADVISORY',source:'REVIEWED_KNOWLEDGE',text:text+next,topics:[],citations:[]};
    };
    const safetyOnly=(safety:Safety)=>{
      const result=finish({...response(safety,'SAFETY_ONLY'),...(social?{assistant:socialReply(safety)}:{})});
      this.reasoning.set(result,{safety,progress:'SAFETY_ONLY',noLongerRetrieved:[]});
      return result;
    };
    if(session.hazards.size||session.modelUrgency){
      session.safetyObservations=safetyObservations.slice(-maxObservations);
      if(!social)session.observations=observations.slice(-maxObservations);
      return safetyOnly(session.hazards.size?checkSafety():safetyFinding(session.hazards,language,session.modelUrgency));
    }
    if(social)return finish({...response(checkSafety(),'KNOWLEDGE_ONLY'),assistant:socialReply(checkSafety())});
    const linked=!saved&&(input.answerTo??(canLinkDiagnosticAnswer(message,session.activeQuestion)?session.activeQuestion:undefined));
    if(!saved&&input.answerTo&&input.answerTo!==session.activeQuestion)throw new DiagnosticError(409,'QUESTION_UNAVAILABLE');
    session.safetyObservations=safetyObservations.slice(-maxObservations);
    if(linked)session.answers.push({question:linked,observation:observations.length});
    const answer=session.answers.at(-1);
    const linkedPrompt=answer?.observation===observations.length?answer.question:undefined;
    const issueStart=observations.map(startsIndependentIssue).lastIndexOf(true);
    const scopedObservations=observations.map((value,index)=>index<issueStart?'':value);
    const scopedAnswers=session.answers.filter(item=>item.observation>issueStart);
    let observationAnalysis=this.assistant||this.knowledge?analyzeObservations(scopedObservations):undefined;
    const dialogue=issueStart===observations.length-1?[]:session.dialogue;
    const assistantInput=linkedPrompt?{...turn,answerTo:linkedPrompt}:turn;
    plan=this.assistant?.plan(assistantInput,dialogue,observationAnalysis?.latest);
    const knowledgeInput={language,observations:scopedObservations,priorQuestions:issueStart===observations.length-1?[]:[...session.questions],
      vehicle:session.vehicle,answers:scopedAnswers,signal:input.signal};
    if(this.observationModel&&observationAnalysis&&!this.working&&canAssistLanguage(message,observationAnalysis)&&
      !(plan?.mode==='ADVISORY'&&plan.facts.length)&&
      !this.knowledge?.hasGroundedDifferential({...knowledgeInput,observationAnalysis})){
      this.working=session.busy=true;
      try{
        const vehicle=session.vehicle;
        languageAssist=await assistLanguage(this.observationModel,message,language,observationAnalysis,input.signal,{
          vehicle:vehicle&&{make:vehicle.make,model:vehicle.model,year:vehicle.year,fuel:vehicle.fuel},
          dialogue:dialogue.slice(-3).map(item=>({message:item.message.slice(0,450),followUp:item.followUp})),
          answeredQuestion:linkedPrompt,
        });
        if(session.hazards.size)return safetyOnly(checkSafety());
        observationAnalysis=languageAssist.analysis;
        plan=this.assistant?.plan(assistantInput,dialogue,observationAnalysis.latest);
      }finally{this.working=session.busy=false;}
    }
    const remember=(answer:NonNullable<DiagnosticResult['assistant']>)=>{
      session.dialogue=[...session.dialogue,{message,topics:answer.topics,intent:answer.intent,followUp:answer.followUp}].slice(-6);
      if(answer.followUp)session.questions=[...session.questions,answer.followUp];
    };
    if(this.assistant&&plan?.mode==='ADVISORY'){
      const available=!this.working&&!languageAssist;
      if(available)this.working=true;
      session.busy=true;
      try{
        const answer=await this.assistant.reply(turn,plan,session.questions,available);
        if(session.hazards.size)return safetyOnly(checkSafety());
        remember(answer);
        session.activeQuestion=answer.followUp??undefined;
        const modelAnswer=answer.source==='OLLAMA'||answer.source==='GEMINI';
        return finish({...response(checkSafety(),modelAnswer?'MODEL':'KNOWLEDGE_ONLY',
          [],answer.followUp?[answer.followUp]:[]),assistant:answer},plan.hints,undefined,undefined,
          modelAnswer?{status:'ACCEPTED_SELECTION',reorderedHypotheses:false,selectedDifferentQuestion:false}:undefined);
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
        const assessment = await this.knowledge.assess({...knowledgeInput,history:maintenanceHistory?.entries,observationAnalysis},rank&&!languageAssist);
        input.signal?.throwIfAborted();
        if (session.hazards.size) return safetyOnly(checkSafety());
        const safety = safetyFinding(session.hazards, language, assessment.urgency);
        if (safety.level === 'EMERGENCY' || safety.level === 'STOP_DRIVING') {
          session.modelUrgency = safety.level;
          return safetyOnly(safety);
        }
        const questions=assessment.followUpQuestions.filter(question=>!asksForEquipment(question)).slice(0,1);
        const why=questions.length?clarificationReason(assessment.followUpIds[0],language):undefined;
        session.questions=[...session.questions,...questions];
        session.activeQuestion=questions[0];
        const result:DiagnosticResult={
          ...response(safety, assessment.ranking === 'OLLAMA' ? 'MODEL' : 'KNOWLEDGE_ONLY',
            assessment.possibleCauses, questions),
          knowledge: {status: assessment.status, ranking: assessment.ranking,
            reportedCodes: assessment.reportedCodes, differential: assessment.possibleCauses},
          ...(maintenanceHistory ? {maintenanceHistory} : {}),
        };
        if(this.assistant&&plan?.direct&&assessment.possibleCauses.length){
          const answer=await this.assistant.reply(turn,plan,session.questions,rank&&!!this.observationModel&&
            assessment.modelContribution.status==='NOT_USED'&&!languageAssist,result);
          if(session.hazards.size)return safetyOnly(checkSafety());
          result.assistant=why?{...answer,text:answer.text+' '+why}:answer;
          // The diagnostic stopping decision owns the follow-up slot.
          session.dialogue=session.dialogue.slice(0,-1);
          remember(answer);
        } else if(this.assistant&&!assessment.possibleCauses.length&&(questions.length||linkedPrompt||plan?.mode==='DIAGNOSTIC')){
          result.assistant={intent:'DIAGNOSTIC',source:'INSUFFICIENT_EVIDENCE',text:questions.length?(why??(language==='ar'
            ?'في تفصيل من ملاحظتك بيساعدني أضيّق الاحتمالات.'
            :'One more detail about what you noticed would help narrow the possibilities.')):
            language==='ar'?'الملاحظات لحد الآن ما بتكفي لتحديد سبب محتمل. إذا استمرّ العرض، ممكن لمختص يفحصه مباشرة.'
              :'There is not enough information yet to suggest a cause. If the symptom persists, a technician can check it directly.',
            topics:[],citations:[]};
        }
        if(linked)result.answeredQuestion=linked;
        const state=assessment.diagnosticState;
        const noLongerRetrieved=(saved?.priorHypotheses??[]).filter(id=>!state.activeHypotheses.includes(id));
        this.reasoning.set(result,{safety,progress:state.progress,state,noLongerRetrieved});
        const finalized=finish(result,undefined,assessment.explanations,questions.length?assessment.followUpIds:[],assessment.modelContribution,state);
        if(finalized.decisionTrace)finalized.decisionTrace.routing=assessment.routing;
        return finalized;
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
      observations: [], safetyObservations:[], dialogue:[], questions: [], answers:[], hazards: new Set<string>(), updatedAt: now, busy: false};
    this.sessions.set(id, created);
    return [id, created];
  }
}
