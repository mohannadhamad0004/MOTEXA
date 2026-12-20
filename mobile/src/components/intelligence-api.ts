import {Platform} from 'react-native';
import {mechanicApi} from './mechanic-api';
import type {OwnerVehicle} from './OwnerTypes';

export type Language = 'en' | 'ar';
export type Safety = {
  level: 'UNKNOWN' | 'CAUTION' | 'STOP_DRIVING' | 'EMERGENCY';
  source: 'RULE_ENGINE' | 'MODEL_SCREENING' | 'NONE';
  warning: string | null;
  actions: string[];
};
export type Citation = {id: string; publisher: string; title: string; url: string; scope: 'generic' | 'terminology-only'};
type Evidence = {observation: number; excerpt: string; question?: string};
type Cause = {
  id: string; system: string; cause: string; rationale: string; supportingEvidence: Evidence[]; contradictoryEvidence: Evidence[];
  missingInformation: string[]; citations: Citation[]; uncertainty: 'OPEN' | 'LIMITED' | 'CONFLICTING';
};
export type ServiceMode = 'WORKSHOP' | 'ON_SITE' | 'ONLINE';
export type IntelligenceBookingMode = Extract<ServiceMode,'WORKSHOP'|'ON_SITE'>;
export type IntelligenceBookingDraft = {note?:string;specialty?:string};
export type IntelligenceServiceSeed = {vehicleId?:string;specialty?:string};
export type ServiceHandoff = {id:string;vehicleId:string;draft?:IntelligenceBookingDraft};
export type SharedAssessment = {vehicle:NonNullable<SavedCase['vehicleSnapshot']>;symptoms:string;createdAt?:string;
  report:Pick<Report,'language'|'generation'|'safety'|'possibleCauses'|'knowledge'>&{confirmedDiagnosis:null}};
export type Recommendation = {mode: ServiceMode | 'TOWING'; action: 'OPEN_SERVICE' | 'CONTACT_ROADSIDE_ASSISTANCE'; reason: string; specialties?:string[]};
export type DecisionTrace = {
  version:1;revision:number|null;language:Language;
  outcome:'PRELIMINARY'|'NEEDS_INFORMATION'|'ABSTAIN'|'SAFETY_ONLY'|'GENERAL_GUIDANCE';
  limitations:Record<Language,string>;followUpIds?:string[];
  model?: {status:'NOT_USED'|'ACCEPTED_SELECTION'|'REJECTED'};
  languageInference?:{status:'ACCEPTED_SELECTION'|'REJECTED';unconfirmedConcepts:string[]};
  safety:{technicalReferences?:{publisher:string;url:string;scope:string}[]};
  hypotheses:{id:string;name:Record<Language,string>;explanation:Record<Language,string>;
    uncertainty:'OPEN'|'LIMITED'|'CONFLICTING';
    support:TraceEvidence[];conflicts:TraceEvidence[];
    missing:{id:string;question:Record<Language,string>}[];
    alternatives:{id:string;role:'RETRIEVED'|'FOR_PROFESSIONAL_COMPARISON'}[];
    professionalInspection:Record<Language,string>;
    sources:{citation:Citation;role:'SYSTEM_GUIDANCE'|'SCOPED_EXAMPLE'|'CATALOG_CONTEXT';
      supportedClaim?:string;locator?:string;applicability?:string}[];
  }[];
};
type TraceEvidence=Evidence & {id:string;kind:'SYMPTOM'|'DTC';source:string};
export type Report = {
  conversationId: string;
  language: Language;
  answeredQuestion?: string;
  decisionTrace?:DecisionTrace;
  reportedSymptoms?: string[];
  assistant?: {intent:'ADVISORY'|'DIAGNOSTIC';source:'OLLAMA'|'GEMINI'|'REVIEWED_KNOWLEDGE'|'INSUFFICIENT_EVIDENCE';text:string;citations:Citation[];followUp?:string};
  vehicleNeeds?: {kind:string;status:'REQUIRED'|'POTENTIALLY_REQUIRED'|'NOT_CURRENTLY_INDICATED'|'INSUFFICIENT_EVIDENCE';reason:string;specialties?:string[]}[];
  safety: Safety;
  generation: 'MODEL' | 'SAFETY_ONLY' | 'UNAVAILABLE' | 'KNOWLEDGE_ONLY';
  possibleCauses: {cause: string; rationale: string}[];
  followUpQuestions: string[];
  knowledge?: {status: 'GROUNDED' | 'INSUFFICIENT_EVIDENCE'; ranking: 'OLLAMA' | 'LOCAL_RULES';
    differential: Cause[]};
  maintenanceHistory?: {status: 'AVAILABLE' | 'UNAVAILABLE'; entries: {
    requestId: string; recordedAt: string; mode: 'WORKSHOP' | 'ON_SITE'; mechanicDiagnosis: string | null}[]};
  recommendations?: Recommendation[];
  serviceDecision?: {
    primary:ServiceMode|'TOWING'|'PARTS'|'EMERGENCY'|'CLARIFY'|'INFORMATION';
    reason:string;
    availability:'UNCHECKED'|'AVAILABLE'|'CHECK_COVERAGE'|'UNAVAILABLE'|'NOT_INTEGRATED'|'NOT_APPLICABLE';
    specialties:string[];
    systems:string[];
    specialtyNote?:string;
    question?:{id:string;text:string};
    next:{mode:ServiceMode|'TOWING';condition:string}[];
  };
};
export type SavedCase = {
  title?:string;
  id: string; vehicleId: string | null; revision: number; updatedAt: string;
  vehicleSnapshot: Pick<OwnerVehicle,'make' | 'model' | 'year' | 'fuel'> | null;
};
export type Turn = {
  id: string; revision: number; message: string; language: Language;
  status: 'PENDING' | 'COMPLETE' | 'SUPERSEDED'; report: Report | null;
};
export type Feedback = {caseId:string;assessmentId:string|null;serviceRequestId:string;requestedAt:string;diagnosis:string|null;confirmedAt:string|null};
export type FeedbackService = {id:string;title:string;mode:ServiceMode;updatedAt:string};
export type CaseDetail = {case: SavedCase; turns: Turn[]; next: number | null; feedback?:Feedback|null;feedbackServices?:FeedbackService[]};

const base = '/api/intelligence';
export const getCases = () => mechanicApi<{cases: SavedCase[]}>(base + '/cases');
export const getCase = (id: string, before?: number) => mechanicApi<CaseDetail>(
  base + '/cases/' + encodeURIComponent(id) + (before ? '?before=' + before : ''));
export const consentToHandoff = (caseId:string,turnId:string,mode:ServiceMode) => mechanicApi<{handoff:ServiceHandoff}>(
  base+'/cases/'+encodeURIComponent(caseId)+'/handoffs','POST',{turnId,mode,consent:true});
export const getServiceAssessment = (serviceId:string) => mechanicApi<{handoff:SharedAssessment|null}>(
  base+'/handoffs/service/'+encodeURIComponent(serviceId));
export const requestFeedback = (caseId:string, serviceRequestId:string) => mechanicApi<{feedback:Feedback}>(
  base+'/cases/'+encodeURIComponent(caseId)+'/feedback','POST',{serviceRequestId});
export const getAssignedFeedback = (serviceId:string) => mechanicApi<{feedback:Feedback|null}>(
  base+'/feedback/service/'+encodeURIComponent(serviceId));
export const confirmAssignedFeedback = (serviceId:string, diagnosis:string) => mechanicApi<{feedback:Feedback}>(
  base+'/feedback/service/'+encodeURIComponent(serviceId),'POST',{diagnosis});
export type VehicleAssessment = {
 formatVersion?:number;
 kind?:'KNOWLEDGE'|'DIAGNOSTIC'|'EMERGENCY';
 services?:{mode:'ONLINE'|'ON_SITE'|'WORKSHOP'|'PARTS'|'TOWING'|'EMERGENCY';status:'REQUIRED'|'RECOMMENDED'|'CONDITIONAL'|'INSUFFICIENT_EVIDENCE';reason:string}[];
 language:Language; revision:number; turnsReviewed:number; createdAt:string;
 vehicle?:Pick<OwnerVehicle,'make'|'model'|'year'|'fuel'>; safety:Safety; summary:string; serviceGuidance?:Report['vehicleNeeds'];
 decisionTrace?:DecisionTrace;
 sections:{id:string;title:string;items:{text:string;citations?:Citation[];language?:Language}[]}[];
};
type AssessmentResponse={assessment:VehicleAssessment|null; currentRevision:number|null;currentSafety?:Safety};
export const getVehicleAssessmentPdf=(caseId:string,language:Language,revision:number)=>
 mechanicApi<{base64:string}>(base+'/cases/'+encodeURIComponent(caseId)+'/assessment/pdf?language='+language+'&revision='+revision,
  'GET',undefined,false,60_000);
export const getVehicleAssessment=(caseId:string,language:Language,signal?:AbortSignal)=>
 mechanicApi<AssessmentResponse>(base+'/cases/'+encodeURIComponent(caseId)+'/assessment?language='+language,
  'GET',undefined,false,30_000,undefined,signal);
export const generateVehicleAssessment=(caseId:string,language:Language,signal?:AbortSignal)=>
 mechanicApi<AssessmentResponse>(base+'/cases/'+encodeURIComponent(caseId)+'/assessment',
  'POST',{language},false,30_000,undefined,signal);

export const checkSafety = (message: string, language: Language) =>
  mechanicApi<{safety: Safety}>(base + '/safety', 'POST', {message, language});
export type DiagnosticProgress = {type:'phase';phase:'SAVING'|'REVIEWING'} | {type:'safety';safety:Safety};
export type ChatDocument = {type: 'pdf' | 'txt'; name: string; base64: string};

export const diagnose = (input: {message: string; language: Language; conversationId?: string; vehicleId?: string; answerTo?: string; document?: ChatDocument}, onProgress?: (progress:DiagnosticProgress)=>void,signal?:AbortSignal) =>
  mechanicApi<Report>(base + '/diagnose', 'POST', input, false, 110_000, Platform.OS==='web' && onProgress
    ? frame=>onProgress(frame as DiagnosticProgress) : undefined,signal);
