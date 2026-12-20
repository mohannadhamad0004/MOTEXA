import {canLinkDiagnosticAnswer} from './knowledge-retrieval.js';
import {safeStoredAdvisory} from './gemini-conversation.js';
import {asksForEquipment} from './automotive-assistant.js';
import {assessmentFormatVersion,buildVehicleAssessment,type AssessmentRanker,type VehicleAssessment} from './vehicle-assessment.js';
import type {DiagnosticLanguage} from './contracts.js';
import type {Prisma} from '../generated/prisma/client.js';
import {prisma} from '../prisma.js';
import {detectHazards, evaluateSafetyEvidence, safetyFinding} from './automotive-safety.js';
import {verifiedRecommendations} from './recommendation-safety.js';
import type {DiagnosticResult, VehicleSnapshot} from './contracts.js';
import {DiagnosticEngine, DiagnosticError, socialIntent, type DiagnosticInput} from './diagnostic-engine.js';
import type {recommendServices} from './triage-recommendations.js';

type Tx = Prisma.TransactionClient;
const selectCase = {id:true, vehicleId:true, revision:true, hazardCodes:true, modelUrgency:true,
  vehicleSnapshot:true, createdAt:true, updatedAt:true} as const;
const selectTurn = {id:true, revision:true, message:true, language:true, status:true,
  report:true, recommendations:true, createdAt:true, finishedAt:true} as const;
const json = (value: object) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const urgent = (value: unknown) => value === 'EMERGENCY' || value === 'STOP_DRIVING' ? value : undefined;
const leaseMs = 120_000;

async function lockCase(tx: Tx, actorId: string, id: string) {
  const found = await tx.$queryRaw<{id:string}[]>`SELECT id FROM "IntelligenceCase"
    WHERE id=${id} AND "ownerId"=${actorId} FOR UPDATE`;
  if (!found.length) throw new DiagnosticError(404, 'CONVERSATION_NOT_FOUND');
  return tx.intelligenceCase.findUniqueOrThrow({where:{id},select:selectCase});
}

export async function assessSavedCase(engine: Pick<DiagnosticEngine,'assess'>, input: DiagnosticInput,
  recommend?: typeof recommendServices,
  onSaved?: (safety: DiagnosticResult['safety']) => void, newCaseLimit=30): Promise<DiagnosticResult> {
  input.signal?.throwIfAborted();
  const pending = await prisma.$transaction(async tx => {
    let record;
    if (input.conversationId) {
      record = await lockCase(tx, input.actorId, input.conversationId);
      if (input.vehicleId && input.vehicleId !== record.vehicleId) throw new DiagnosticError(409, 'VEHICLE_CHANGED');
    } else {
      // Serialize new-case limits for this owner only. Existing user records are read and locked.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${input.actorId} FOR NO KEY UPDATE`;
      if (await tx.intelligenceCase.count({where:{ownerId:input.actorId,createdAt:{gte:new Date(Date.now()-86_400_000)}}}) >= newCaseLimit) {
        throw new DiagnosticError(429, 'CONVERSATION_LIMIT');
      }
      record = await tx.intelligenceCase.create({
        data:{ownerId:input.actorId, vehicleId:input.vehicleId, ...(input.vehicle ? {vehicleSnapshot:json(input.vehicle)} : {})},
        select:selectCase,
      });
    }
    const recent = await tx.intelligenceTurn.findMany({
      where:{caseId:record.id},orderBy:{revision:'desc'},take:124,select:selectTurn,
    });
    const completed=recent.filter(turn=>turn.status==='COMPLETE').reverse();
    const priorQuestion=completed.slice(-8).reverse().map(turn=>(turn.report as Partial<DiagnosticResult>|null)?.serviceDecision?.question)
      .find(question=>question!==undefined);
    const dialogue=completed.filter(turn=>!socialIntent(turn.message)).slice(-5).map(turn=>{
      const report=turn.report as Partial<TurnAssessmentData>|null;
      const assistant=safeStoredAdvisory(report?.assistant,turn.message,turn.language==='ar'?'ar':'en');
      return {message:turn.message,topics:assistant?.topics??[],
        intent:assistant?.intent??(report?.knowledge?'DIAGNOSTIC' as const:undefined),
        followUp:report?.followUpQuestions?.[0],reply:assistant?.text?.slice(0,850)};
    });
    const context=completed.filter(turn=>(turn.report as Partial<DiagnosticResult>|null)?.assistant?.intent!=='ADVISORY');
    const observations = context.map(turn => turn.message);
    // Safety uses the raw turn stream even when a turn was routed as advisory.
    const safetyObservations=completed.map(turn=>turn.message);
    const priorHypotheses=(context.at(-1)?.report as Partial<DiagnosticResult>|null)?.knowledge?.differential.map(cause=>cause.id)??[];
    const hazards=evaluateSafetyEvidence([...safetyObservations,input.message],record.hazardCodes).codes;
    const safetyBypass = hazards.length > 0 || urgent(record.modelUrgency);
    const latest=recent[0];
    const activeTurn=latest&&socialIntent(latest.message)
      ? recent.find(turn=>turn.status==='COMPLETE'&&!socialIntent(turn.message)) : latest;
    const activeReport = activeTurn?.report as Partial<DiagnosticResult> | null | undefined;
    const activeQuestions=activeReport?.followUpQuestions??[];
    const answeredQuestion=safetyBypass?undefined:input.answerTo?(activeQuestions.includes(input.answerTo)?input.answerTo:undefined):
      canLinkDiagnosticAnswer(input.message,activeQuestions[0])?activeQuestions[0]:undefined;
    if (input.answerTo && !answeredQuestion && !safetyBypass) throw new DiagnosticError(409, 'QUESTION_UNAVAILABLE');
    const answers = context.flatMap((turn,index) => {
      const question = (turn.report as Partial<DiagnosticResult> | null)?.answeredQuestion;
      return question ? [{question,observation:index+1}] : [];
    });
    if (answeredQuestion) answers.push({question:answeredQuestion, observation:observations.length+1});
    if (!safetyBypass && latest?.status === 'PENDING' && Date.now()-latest.createdAt.getTime() < leaseMs) {
      throw new DiagnosticError(409, 'TURN_IN_PROGRESS');
    }
    if (record.revision >= 120 && !safetyBypass) throw new DiagnosticError(429, 'TURN_LIMIT');
    if (latest?.status === 'PENDING') {
      await tx.intelligenceTurn.update({where:{id:latest.id},data:{status:'SUPERSEDED',finishedAt:new Date()}});
    }
    const revision = record.revision + 1;
    await tx.intelligenceCase.update({where:{id:record.id},data:{revision,hazardCodes:hazards}});
    const turn = await tx.intelligenceTurn.create({
      data:{caseId:record.id,revision,language:input.language,message:input.message},select:{id:true},
    });
    const questions = [...recent].reverse().flatMap(turn => {
      const report = turn.report as Partial<DiagnosticResult> | null;
      return Array.isArray(report?.followUpQuestions) ? report.followUpQuestions : [];
    });
    return {record,turn,revision,observations,safetyObservations,questions,hazards,answers,answeredQuestion,dialogue,priorHypotheses,priorQuestion};
  });

  const {record, turn, revision, observations,safetyObservations,questions,hazards,answers,answeredQuestion,dialogue,priorHypotheses,priorQuestion} = pending;
  onSaved?.(safetyFinding(new Set(hazards),input.language,urgent(record.modelUrgency)));
  const vehicle=(record.vehicleSnapshot as VehicleSnapshot | null) ?? undefined;
  let result:DiagnosticResult;
  try {
    input.signal?.throwIfAborted();
    result=await engine.assess({...input, conversationId:record.id,vehicleId:record.vehicleId??undefined,vehicle},
      {id:record.id,createdAt:record.createdAt,observations,safetyObservations,questions,hazards,answers,dialogue,priorHypotheses,modelUrgency:urgent(record.modelUrgency)});
    if(answeredQuestion)result.answeredQuestion=answeredQuestion;
    if(result.decisionTrace)result.decisionTrace.revision=revision;
    const urgentNeed=result.safety.level==='EMERGENCY'||result.safety.level==='STOP_DRIVING';
    if(recommend){
      const service=await recommend(result,vehicle,{messages:[...safetyObservations,input.message],priorQuestion,location:input.serviceLocation});
      result.serviceDecision=service.decision;
      result.recommendations=service.recommendations;
    }else if(urgentNeed)result.recommendations=verifiedRecommendations(result);
    input.signal?.throwIfAborted();
  }catch(error){
    await prisma.intelligenceTurn.updateMany({where:{id:turn.id,status:'PENDING'},data:{status:'SUPERSEDED',finishedAt:new Date()}});
    throw error;
  }
  const saved = await prisma.$transaction(async tx => {
    const current = await lockCase(tx,input.actorId,record.id);
    if (current.revision !== revision) return false;
    const updated = await tx.intelligenceTurn.updateMany({
      where:{id:turn.id,caseId:record.id,status:'PENDING'},
      data:{report:json(result), ...(result.recommendations?.length ? {recommendations:json(result.recommendations)} : {}),
        status:'COMPLETE',finishedAt:new Date()},
    });
    if (updated.count !== 1) return false;
    const level = result.safety.source === 'MODEL_SCREENING' ? urgent(result.safety.level) : undefined;
    if (level) await tx.intelligenceCase.update({where:{id:record.id},data:{modelUrgency:level}});
    return true;
  });
  if (!saved) throw new DiagnosticError(409, 'TURN_SUPERSEDED');
  return result;
}

export async function listDiagnosticCases(actorId: string) {
  const cases=await prisma.intelligenceCase.findMany({
    where:{ownerId:actorId},orderBy:[{updatedAt:'desc'},{id:'desc'}],take:30,
    select:{...selectCase,turns:{where:{status:'COMPLETE'},orderBy:{revision:'asc'},select:{message:true}}},
  });
  return cases.map(({turns,...record})=>({
    ...record,title:turns.find(turn=>!socialIntent(turn.message))?.message,
  }));
}

export async function readDiagnosticCase(actorId: string, id: string, before?: number) {
  const record = await prisma.intelligenceCase.findFirst({where:{id, ownerId:actorId},select:selectCase});
  if (!record) throw new DiagnosticError(404, 'CONVERSATION_NOT_FOUND');
  const turns = await prisma.intelligenceTurn.findMany({
    where:{caseId:id,...(before ? {revision:{lt:before}} : {})},select:selectTurn,
    orderBy:{revision:'desc'},take:21,
  });
  const visibleTurns=turns.slice(0,20).map(turn=>{
    const report=turn.report as Partial<TurnAssessmentData>|null;
    if(!Array.isArray(report?.followUpQuestions))return turn;
    const {vehicleAssessments: _savedReports, ...chatReport}=report;
    const language=turn.language==='ar'?'ar':'en';
    if(chatReport.safety?.level==='UNKNOWN'){
      const detected=safetyFinding(new Set(detectHazards(turn.message)),language);
      if(detected.warning)return {...turn,report:{...chatReport,language,safety:detected,generation:'SAFETY_ONLY',
        assistant:undefined,answeredQuestion:undefined,followUpQuestions:[],possibleCauses:[],knowledge:undefined,
        serviceDecision:undefined,recommendations:[],vehicleNeeds:undefined}};
    }
    const assistant=safeStoredAdvisory(chatReport.assistant,turn.message,language);
    return {...turn,report:{...chatReport,assistant,followUpQuestions:report.followUpQuestions.filter(question=>!asksForEquipment(question)).slice(0,1)}};
  });
  return {case:record,turns:visibleTurns,next:turns.length > 20 ? turns[19].revision : null};
}

type TurnAssessmentData = DiagnosticResult & {vehicleAssessments?:Partial<Record<DiagnosticLanguage,VehicleAssessment>>};

export async function readVehicleAssessment(actorId:string, id:string, language:DiagnosticLanguage) {
  const [result]=await prisma.$queryRaw<{currentRevision:number|null; assessment:VehicleAssessment|null; hazardCodes?:string[]; modelUrgency?:string}[]>`
  SELECT c."hazardCodes", c."modelUrgency",
    (SELECT max(t."revision") FROM "IntelligenceTurn" t
      WHERE t."caseId"=c."id" AND t."status"='COMPLETE') AS "currentRevision",
    (SELECT t."report" #> ARRAY['vehicleAssessments',${language}::text]
      FROM "IntelligenceTurn" t WHERE t."caseId"=c."id" AND t."status"='COMPLETE'
      AND t."report" #> ARRAY['vehicleAssessments',${language}::text] IS NOT NULL
      ORDER BY t."revision" DESC LIMIT 1) AS "assessment"
    FROM "IntelligenceCase" c WHERE c."id"=${id} AND c."ownerId"=${actorId}`;
  if(!result)throw new DiagnosticError(404,'CONVERSATION_NOT_FOUND');
  const {hazardCodes,modelUrgency,...assessment}=result;
  const currentSafety=safetyFinding(new Set(hazardCodes??[]),language,urgent(modelUrgency));
  return {...assessment,currentSafety};
}

export async function generateVehicleAssessment(actorId:string,id:string,language:DiagnosticLanguage,rank?:AssessmentRanker) {
  const snapshot=await prisma.$transaction(async tx=>{
    const record=await lockCase(tx,actorId,id);
    const newest=await tx.intelligenceTurn.findFirst({where:{caseId:id},orderBy:{revision:'desc'},
      select:{status:true,createdAt:true}});
    if(newest?.status==='PENDING'&&Date.now()-newest.createdAt.getTime()<leaseMs)
      throw new DiagnosticError(409,'TURN_IN_PROGRESS');
    const turns=await tx.intelligenceTurn.findMany({where:{caseId:id,status:'COMPLETE'},orderBy:{revision:'asc'},
      select:{id:true,revision:true,message:true,report:true}});
    const anchor=turns.at(-1);
    if(!anchor?.report)throw new DiagnosticError(409,'ASSESSMENT_NEEDS_CONVERSATION');
    const current=(anchor.report as TurnAssessmentData).vehicleAssessments?.[language];
    return {record,turns,anchor,current};
  });
  const {record,turns,anchor,current}=snapshot;
  if(current?.formatVersion===assessmentFormatVersion)return {assessment:current,currentRevision:anchor.revision};
  const assessment=await buildVehicleAssessment({
    language,revision:anchor.revision,turns:turns.map(turn=>({message:turn.message,report:turn.report as DiagnosticResult|null})),
    vehicle:(record.vehicleSnapshot as VehicleSnapshot|null)??undefined,hazardCodes:record.hazardCodes,
    modelUrgency:urgent(record.modelUrgency),
  },rank);
  const saved=await prisma.$transaction(async tx=>{
    const latest=await lockCase(tx,actorId,id);
    const latestCompleted=await tx.intelligenceTurn.findFirst({where:{caseId:id,status:'COMPLETE'},
      orderBy:{revision:'desc'},select:{id:true,report:true}});
    if(latest.revision!==record.revision||latestCompleted?.id!==anchor.id||!latestCompleted.report)
      throw new DiagnosticError(409,'ASSESSMENT_CASE_UPDATED');
    const payload=latestCompleted.report as TurnAssessmentData;
    const existing=payload.vehicleAssessments?.[language];
    if(existing?.formatVersion===assessmentFormatVersion)return existing;
    await tx.intelligenceTurn.update({where:{id:anchor.id},data:{
      report:json({...payload,vehicleAssessments:{...payload.vehicleAssessments,[language]:assessment}}),
    }});
    return assessment;
  });
  return {assessment:saved,currentRevision:anchor.revision};
}
