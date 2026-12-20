import {PDFParse} from 'pdf-parse';
import {transcribeSpeech} from '../intelligence/speech-transcription.js';
import {AutomotiveAssistant} from '../intelligence/automotive-assistant.js';
import {Router, type NextFunction, type Request, type Response} from 'express';
import {requireAuth} from '../middleware/auth.middleware.js';
import {prisma} from '../prisma.js';
import {detectHazards, safetyFinding} from '../intelligence/automotive-safety.js';
import type {DiagnosticLanguage, VehicleSnapshot} from '../intelligence/contracts.js';
import {DiagnosticEngine, DiagnosticError} from '../intelligence/diagnostic-engine.js';
import {buildConversation,diagnosticConversation} from '../intelligence/gemini-conversation.js';
import {assessmentFormatVersion} from '../intelligence/vehicle-assessment.js';
import {createGeminiTrial} from '../intelligence/gemini-trial.js';
import {createOllamaProvider} from '../intelligence/ollama-provider.js';
import {AutomotiveKnowledge} from '../intelligence/knowledge-retrieval.js';

import {supportsWorkshopRepair} from '../services/workshop-repair.js';
import {assessSavedCase, generateVehicleAssessment, listDiagnosticCases, readDiagnosticCase, readVehicleAssessment} from '../intelligence/case-store.js';
import {confirmCaseFeedback, eligibleFeedbackServices, readAssignedFeedback, readCaseFeedback, requestCaseFeedback} from '../intelligence/case-feedback.js';
import {createHandoff, readHandoff} from '../intelligence/service-handoff.js';
import {defaultModel} from '../intelligence/model-selection.js';
import {inferenceMode} from '../intelligence/model-routing.js';

import {recommendServices} from '../intelligence/triage-recommendations.js';

const router = Router();
const mode=inferenceMode(process.env.MOTEXA_INTELLIGENCE_MODE);
const provider = () => createOllamaProvider(
  process.env.MOTEXA_OLLAMA_MODEL?.trim() || defaultModel,
  process.env.MOTEXA_OLLAMA_URL?.trim() || undefined,
  {onSample:process.env.MOTEXA_INTELLIGENCE_METRICS==='1'
    ? sample=>console.info('Intelligence local inference',sample)
    : undefined},
);
const trialSignals=new WeakSet<AbortSignal>();
const academicOwners=process.argv.includes('--academic')||process.env.MOTEXA_GEMINI_ACADEMIC_OWNERS==='1';
const trialMode=academicOwners||process.env.MOTEXA_GEMINI_TRIAL_MODE==='conversation'?'conversation':'observe';
const trialAccounts=new Set((process.env.MOTEXA_GEMINI_TRIAL_ACCOUNT_ID??'').split(',').map(value=>value.trim()).filter(Boolean));
const academicSince=academicOwners||process.env.MOTEXA_GEMINI_ACADEMIC==='1'?Date.now():0;
const academicOwnerSignals=new WeakSet<AbortSignal>();
const trialKey=process.env.GEMINI_API_KEY?.trim();
const trial=(academicOwners||process.env.MOTEXA_GEMINI_TRIAL==='1'&&trialAccounts.size>0)&&trialKey
  ?createGeminiTrial({
    key:trialKey,model:process.env.MOTEXA_GEMINI_MODEL?.trim()||undefined,
    fallback:{observe:input=>provider().observe(input),answer:input=>provider().answer(input)},
    eligible:signal=>!!signal&&trialSignals.has(signal),
    onUsage:usage=>console.info('Intelligence Gemini trial usage',usage),
  })
  :undefined;
const semanticExperiment=process.env.MOTEXA_INTELLIGENCE_HYBRID==='1'
  ?import('../intelligence/local-semantic-retrieval.js').then(module=>module.localSemanticLookup()).catch(()=>{
    console.info('Intelligence E5 module unavailable');
    return undefined;
  })
  :undefined;
const diagnosticHistory:import('../intelligence/contracts.js').DiagnosticVehicleHistory={async read({actorId, vehicleId}) {
    const workshopRepair = await supportsWorkshopRepair(prisma);
    const rows = await prisma.serviceRequest.findMany({
      where: {customerId: actorId, vehicleId, status: 'COMPLETED', mode: {in: ['WORKSHOP', 'ON_SITE']},
        savedVehicle: {customerId: actorId, archivedAt: null}},
      select: {id: true, mode: true, updatedAt: true, mobile: {select: {diagnosis: true, completedAt: true}},
        ...(workshopRepair ? {workshopRepair: {select: {diagnosis: true}}} : {})},
      take: 5, orderBy: [{updatedAt: 'desc'}, {id: 'desc'}],
    });
    return rows.map(row => ({
      requestId: row.id, mode: row.mode === 'WORKSHOP' ? 'WORKSHOP' : 'ON_SITE',
      recordedAt: (row.mobile?.completedAt ?? row.updatedAt).toISOString(),
      mechanicDiagnosis: (row.mode === 'WORKSHOP' ? row.workshopRepair?.diagnosis : row.mobile?.diagnosis)?.slice(0, 500) ?? null,
    }));
  }};
const engine = new DiagnosticEngine(
  {assess: input => provider().assess(input)},
  new AutomotiveKnowledge(input => provider().rank(input),(reason,elapsedMs)=>{
    console.info('Intelligence inference fallback',{reason,elapsedMs});
  },mode,semanticExperiment?async (observations,signal)=>{
    const lookup=await semanticExperiment;
    return lookup?lookup(observations,signal):[];
  }:undefined),
  diagnosticHistory,
  new AutomotiveAssistant(input=>provider().answer(input),(reason,elapsedMs)=>{
    console.info('Intelligence conversation fallback',{reason,elapsedMs});
  },mode),
  mode==='rules'?undefined:input=>trial&&trialMode==='observe'?trial.observe(input):provider().observe(input),
);
const reviewedKnowledge=new AutomotiveKnowledge(undefined,undefined,'rules');
const reviewedEngine=new DiagnosticEngine({assess:input=>provider().assess(input)},
  reviewedKnowledge,diagnosticHistory,
  new AutomotiveAssistant(input=>provider().answer(input),undefined,'rules'));
const chatEngine:Pick<DiagnosticEngine,'assess'>={
  async assess(input,saved){
    if(input.signal&&academicSince&&(saved?.createdAt?.getTime()??0)<academicSince){
      trialSignals.delete(input.signal);
    }
    const academicOwner=!!input.signal&&academicOwnerSignals.has(input.signal);
    if(academicOwner||trial&&trialMode==='conversation'&&trialAccounts.has(input.actorId)){
      const baseline=await reviewedEngine.assess(input,saved);
      if(baseline.safety.level==='EMERGENCY'||baseline.safety.level==='STOP_DRIVING')return baseline;
      const reply=input.signal&&trialSignals.has(input.signal)?await trial?.conversation(input,baseline,saved):undefined;
      if(reply)return reply;
      const {lane,evidence}=buildConversation(input,baseline,saved);
      return lane==='diagnostic'?diagnosticConversation(input,baseline,evidence):baseline;
    }
    return engine.assess(input,saved);
  },
};
router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
}, requireAuth, (_req, res, next) => {
  if (!['CUSTOMER', 'MECHANIC'].includes(res.locals.authUser.role)) {
    throw new DiagnosticError(403, 'AUTOMOTIVE_ACCESS_REQUIRED');
  }
  next();
});

function input(body: unknown): {message: string; language: DiagnosticLanguage; fields: Record<string, unknown>} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new DiagnosticError(400, 'INVALID_INPUT');
  const fields = body as Record<string, unknown>;
  const {message, language} = fields;
  if (typeof message !== 'string' || !message.trim() || message.length > 1200 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(message) ||
    (language !== 'en' && language !== 'ar')) {
    throw new DiagnosticError(400, 'INVALID_INPUT');
  }
  const trimmed=message.trim();
  const arabic=trimmed.match(/\p{Script=Arabic}/gu)?.length??0;
  const latin=trimmed.match(/\p{Script=Latin}/gu)?.length??0;
  const turnLanguage=arabic>latin?'ar':latin>arabic?'en':language;
  return {message:trimmed, language:turnLanguage, fields};
}
function id(value: unknown, code: string) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^[a-z0-9_-]{1,100}$/i.test(value)) throw new DiagnosticError(400, code);
  return value;
}

const documentLimit = 5 * 1024 * 1024;
let activePdfReads = 0;

async function readChatDocument(document: unknown) {
  const {base64, type, name} = (document ?? {}) as Record<string, unknown>;
  if ((type !== 'pdf' && type !== 'txt') || typeof name !== 'string' || !name.trim() ||
      name.length > 160 || /[\u0000-\u001f\u007f]/u.test(name) || typeof base64 !== 'string' || !base64 ||
      base64.length > Math.ceil(documentLimit / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new DiagnosticError(400, 'INVALID_CHAT_DOCUMENT');
  }
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length > documentLimit || !bytes.length) throw new DiagnosticError(400, 'INVALID_CHAT_DOCUMENT');
  let text: string;
  if (type === 'pdf') {
    if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new DiagnosticError(400, 'INVALID_CHAT_DOCUMENT');
    if (activePdfReads >= 2) throw new DiagnosticError(429, 'CHAT_DOCUMENT_BUSY');
    activePdfReads++;
    try {
      const parser = new PDFParse({data: new Uint8Array(bytes), isEvalSupported: false});
      try {
        text = (await parser.getText({first: 5, pageJoiner: ''})).text;
      } finally {
        await parser.destroy();
      }
    } catch {
      throw new DiagnosticError(422, 'CHAT_DOCUMENT_UNREADABLE');
    } finally {
      activePdfReads--;
    }
  } else {
    try {
      text = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
    } catch {
      throw new DiagnosticError(422, 'CHAT_DOCUMENT_UNREADABLE');
    }
  }
  text = text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu, '').trim();
  if (!text) throw new DiagnosticError(422, 'CHAT_DOCUMENT_UNREADABLE');
  return {name: name.trim(), excerpt: text.slice(0, 2800)};
}

router.post('/speech/transcribe', async (req, res) => {
  const {audio} = req.body ?? {};
  const controller = new AbortController();
  res.once('close', () => {if (!res.writableEnded) controller.abort();});
  try {
    const transcript = await transcribeSpeech(audio, controller.signal);
    if (!controller.signal.aborted) res.json({success: true, transcript});
  } catch (error) {
    if (!controller.signal.aborted) throw error;
  }
});

router.post('/safety', (req, res) => {
  const {message, language} = input(req.body);
  res.json({success: true, language, safety: safetyFinding(new Set(detectHazards(message)), language)});
});

router.get('/cases', async (_req, res) => {
  res.json({success:true,cases:await listDiagnosticCases(res.locals.authUser.id)});
});

router.get('/cases/:id/assessment/pdf',async(req,res)=>{
  const caseId=id(req.params.id,'INVALID_CONVERSATION_ID')!;
  const language=assessmentLanguage(req.query.language);
  const actorId=res.locals.authUser.id;
  const {assessment,currentRevision,currentSafety}=await readVehicleAssessment(actorId,caseId,language);
  if(assessment?.formatVersion!==assessmentFormatVersion||assessment.revision!==currentRevision||
    (req.query.revision!==undefined&&String(req.query.revision)!==String(assessment.revision))||
    (currentSafety.warning&&currentSafety.warning!==assessment.safety.warning))
    throw new DiagnosticError(409,'ASSESSMENT_CASE_UPDATED');
  const {assessmentPdf}=await import('../intelligence/assessment-pdf.js');
  const pdf=await assessmentPdf(assessment);
  const latest=await readVehicleAssessment(actorId,caseId,language);
  if(latest.currentRevision!==currentRevision||latest.currentSafety.warning!==currentSafety.warning)
    throw new DiagnosticError(409,'ASSESSMENT_CASE_UPDATED');
  res.set('Cache-Control','private, no-store').json({success:true,base64:pdf.toString('base64')});
});

function assessmentLanguage(value:unknown):DiagnosticLanguage {
  if(value==='ar'||value==='en')return value;
  throw new DiagnosticError(400,'INVALID_INPUT');
}

router.get('/cases/:id/assessment',async(req,res)=>{
  const caseId=id(req.params.id,'INVALID_CONVERSATION_ID')!;
  const language=assessmentLanguage(req.query.language);
  res.json({success:true,...await readVehicleAssessment(res.locals.authUser.id,caseId,language)});
});

router.post('/cases/:id/assessment',async(req,res)=>{
  const caseId=id(req.params.id,'INVALID_CONVERSATION_ID')!;
  const language=assessmentLanguage(req.body?.language);
  const actorId=res.locals.authUser.id as string;
  const controller=new AbortController();
  res.once('close',()=>{if(!res.writableEnded)controller.abort();});
  if(trial&&(trialAccounts.has(actorId)||academicOwners&&res.locals.authUser.role==='CUSTOMER'))
    trialSignals.add(controller.signal);
  const assessment=await generateVehicleAssessment(actorId,caseId,language,mode==='rules'?undefined:async input=>{
    const ranked=await trial?.rankReport({options:input.options},controller.signal);
    return ranked??provider().rankAssessment(input);
  });
  res.json({success:true,...assessment});
});

router.get('/cases/:id', async (req, res) => {
  const raw = req.query.before;
  const before = typeof raw === 'string' && /^[0-9]{1,9}$/.test(raw) ? Number(raw) : undefined;
  if (raw !== undefined && !before) throw new DiagnosticError(400,'INVALID_CURSOR');
  const conversationId = id(req.params.id,'INVALID_CONVERSATION_ID')!;
  const ownerId=res.locals.authUser.id as string;
  const detail=await readDiagnosticCase(ownerId,conversationId,before);
  if(before)return res.json({success:true,...detail});
  const feedback=await readCaseFeedback(ownerId,conversationId);
  const feedbackServices=detail.case.vehicleId&&!feedback?await eligibleFeedbackServices(ownerId,detail.case.vehicleId,conversationId):[];
  res.json({success:true,...detail,feedback,feedbackServices});
});

function feedbackRole(res: Response, role:'CUSTOMER'|'MECHANIC') {
  if(res.locals.authUser.role!==role)throw new DiagnosticError(403,'FEEDBACK_ROLE_REQUIRED');
  return res.locals.authUser.id as string;
}
router.post('/cases/:id/handoffs',async(req,res)=>{
  const owner=feedbackRole(res,'CUSTOMER');
  const caseId=id(req.params.id,'INVALID_CONVERSATION_ID')!;
  res.status(201).json({success:true,handoff:await createHandoff(owner,caseId,req.body)});
});
router.get('/handoffs/service/:id',async(req,res)=>{
  const mechanic=feedbackRole(res,'MECHANIC');
  const serviceId=id(req.params.id,'INVALID_SERVICE_ID')!;
  res.json({success:true,handoff:await readHandoff(mechanic,serviceId)});
});
router.post('/cases/:id/feedback',async(req,res)=>{
  const owner=feedbackRole(res,'CUSTOMER');
  const caseId=id(req.params.id,'INVALID_CONVERSATION_ID')!;
  const serviceId=id(req.body?.serviceRequestId,'INVALID_SERVICE_ID');
  if(!serviceId)throw new DiagnosticError(400,'INVALID_SERVICE_ID');
  res.json({success:true,feedback:await requestCaseFeedback(owner,caseId,serviceId)});
});
router.get('/feedback/service/:id',async(req,res)=>{
  const mechanic=feedbackRole(res,'MECHANIC');
  const serviceId=id(req.params.id,'INVALID_SERVICE_ID')!;
  res.json({success:true,feedback:await readAssignedFeedback(mechanic,serviceId)});
});
router.post('/feedback/service/:id',async(req,res)=>{
  const mechanic=feedbackRole(res,'MECHANIC');
  const serviceId=id(req.params.id,'INVALID_SERVICE_ID')!;
  const diagnosis=req.body?.diagnosis;
  if(typeof diagnosis!=='string'||diagnosis.trim().length<10||diagnosis.length>1600) {
    throw new DiagnosticError(400,'INVALID_CONFIRMED_DIAGNOSIS');
  }
  res.json({success:true,feedback:await confirmCaseFeedback(mechanic,serviceId,diagnosis.trim())});
});

router.post('/diagnose', async (req, res) => {
  const {message, language, fields} = input(req.body);
  const immediate=safetyFinding(new Set(detectHazards(message)),language);
  const streaming=!!req.get('Accept')?.includes('application/x-ndjson');
  const controller=new AbortController();
  res.once('close',()=>{if(!res.writableEnded)controller.abort();});
  const send=(event:object)=>{
    if(!controller.signal.aborted&&!res.writableEnded)res.write(JSON.stringify(event)+'\n');
  };
  if(streaming){
    res.setHeader('Content-Type','application/x-ndjson; charset=utf-8');
    res.setHeader('X-Accel-Buffering','no');
    res.flushHeaders();
    if(immediate.warning)send({type:'safety',safety:immediate});
    send({type:'phase',phase:'SAVING'});
  }
  try{
    const conversationId = id(fields.conversationId, 'INVALID_CONVERSATION_ID');
    const vehicleId = id(fields.vehicleId, 'INVALID_VEHICLE_ID');
    const {answerTo} = fields;
    const engineCode=fields.engineCode===undefined?undefined:id(fields.engineCode,'INVALID_ENGINE_CODE');
    if(engineCode&&(!vehicleId||engineCode.length>16))throw new DiagnosticError(400,'INVALID_ENGINE_CODE');
    if (answerTo !== undefined && (typeof answerTo !== 'string' || !answerTo.trim() || answerTo.length > 400)) {
      throw new DiagnosticError(400,'INVALID_QUESTION');
    }
    let serviceLocation:{latitude:number;longitude:number}|undefined;
    if(fields.serviceLocation!==undefined){
      const {latitude,longitude}=fields.serviceLocation as Partial<{latitude:number;longitude:number}>??{};
      if(typeof latitude!=='number'||!Number.isFinite(latitude)||Math.abs(latitude)>90||
        typeof longitude!=='number'||!Number.isFinite(longitude)||Math.abs(longitude)>180){
        throw new DiagnosticError(400,'INVALID_SERVICE_LOCATION');
      }
      serviceLocation={latitude,longitude};
    }
    const {id: actorId, role} = res.locals.authUser;
    let vehicle: VehicleSnapshot | undefined;
    if (vehicleId) {
      if (role !== 'CUSTOMER') throw new DiagnosticError(404, 'VEHICLE_NOT_FOUND');
      const saved = await prisma.customerVehicle.findFirst({
        where: {id: vehicleId, customerId: actorId, archivedAt: null},
        select: {make: true, model: true, year: true, fuel: true, engineType: true, transmission: true, drivetrain: true, mileageKm: true},
      });
      if (!saved) throw new DiagnosticError(404, 'VEHICLE_NOT_FOUND');
      vehicle = engineCode?{...saved,engine:engineCode}:saved;
    }
    const academicOwner=academicOwners&&role==='CUSTOMER';
    if(academicOwner)academicOwnerSignals.add(controller.signal);
    if(trial&&(academicOwner||trialAccounts.has(actorId))&&fields.document===undefined&&serviceLocation===undefined){
      trialSignals.add(controller.signal);
    }
    const document = immediate.warning||fields.document===undefined?undefined:await readChatDocument(fields.document);
    if (controller.signal.aborted) return;
    const attachmentLabel = language === 'ar' ? 'مقتطف من المستند المرفق' : 'Excerpt from attached document';
    const evidence = document ? `${message}\n\n${attachmentLabel} (${document.name}):\n${document.excerpt}` : message;
    const turn = {actorId, message: evidence, language, conversationId, vehicleId, vehicle, answerTo,serviceLocation,signal:controller.signal};
    const recommend = role === 'CUSTOMER' ? recommendServices : undefined;
    const newCaseLimit=academicOwner?60:30;
    const result=await assessSavedCase(chatEngine,turn,recommend,streaming?safety=>{
      if(safety.warning&&(!immediate.warning||safety.level!==immediate.level||
        safety.codes.some(code=>!immediate.codes.includes(code))))send({type:'safety',safety});
      send({type:'phase',phase:'REVIEWING'});
    }:undefined,newCaseLimit);
    if(controller.signal.aborted)return;
    if(streaming)send({type:'report',data:{success:true,...result}});
    else res.json({success:true,...result});
  }catch(error){
    if(controller.signal.aborted)return;
    const status=error instanceof DiagnosticError?error.status:503;
    const code=error instanceof DiagnosticError?error.code:'ASSESSMENT_UNAVAILABLE';
    if(streaming)send({type:'error',status,code});
    else if(immediate.warning)res.status(status).json({success:false,code,language,safety:immediate});
    else throw error;
  }finally{
    if(streaming&&!res.writableEnded)res.end();
  }
});

router.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (!(error instanceof DiagnosticError)) return next(error);
  res.status(error.status).json({success: false, code: error.code});
});
export default router;
