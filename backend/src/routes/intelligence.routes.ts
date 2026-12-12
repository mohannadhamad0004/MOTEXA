import {AutomotiveAssistant} from '../intelligence/automotive-assistant.js';
import {Router, type NextFunction, type Request, type Response} from 'express';
import {requireAuth} from '../middleware/auth.middleware.js';
import {prisma} from '../prisma.js';
import {detectHazards, safetyFinding} from '../intelligence/automotive-safety.js';
import type {DiagnosticLanguage, VehicleSnapshot} from '../intelligence/contracts.js';
import {DiagnosticEngine, DiagnosticError} from '../intelligence/diagnostic-engine.js';
import {createOllamaProvider} from '../intelligence/ollama-provider.js';
import {AutomotiveKnowledge} from '../intelligence/knowledge-retrieval.js';
import {supportsWorkshopRepair} from '../services/workshop-repair.js';
import {assessSavedCase, generateVehicleAssessment, listDiagnosticCases, readDiagnosticCase, readVehicleAssessment} from '../intelligence/case-store.js';
import {confirmCaseFeedback, eligibleFeedbackServices, readAssignedFeedback, readCaseFeedback, requestCaseFeedback} from '../intelligence/case-feedback.js';
import {createHandoff, readHandoff} from '../intelligence/service-handoff.js';
import {defaultModel} from '../intelligence/model-selection.js';

import {recommendServices} from '../intelligence/triage-recommendations.js';

const router = Router();
const provider = () => createOllamaProvider(
  process.env.MOTEXA_OLLAMA_MODEL?.trim() || defaultModel,
  process.env.MOTEXA_OLLAMA_URL?.trim() || undefined,
);
const engine = new DiagnosticEngine(
  {assess: input => provider().assess(input)},
  new AutomotiveKnowledge(input => provider().rank(input),(reason,elapsedMs)=>{
    console.info('Intelligence inference fallback',{reason,elapsedMs});
  }),
  {async read({actorId, vehicleId}) {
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
  }},
  new AutomotiveAssistant(input=>provider().answer(input),(reason,elapsedMs)=>{
    console.info('Intelligence conversation fallback',{reason,elapsedMs});
  }),
);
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
  return {message: message.trim(), language, fields};
}
function id(value: unknown, code: string) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^[a-z0-9_-]{1,100}$/i.test(value)) throw new DiagnosticError(400, code);
  return value;
}

router.post('/safety', (req, res) => {
  const {message, language} = input(req.body);
  res.json({success: true, safety: safetyFinding(new Set(detectHazards(message)), language)});
});

router.get('/cases', async (_req, res) => {
  res.json({success:true,cases:await listDiagnosticCases(res.locals.authUser.id)});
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
  res.json({success:true,...await generateVehicleAssessment(res.locals.authUser.id,caseId,language,
    input=>provider().rankAssessment(input))});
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
  const conversationId = id(fields.conversationId, 'INVALID_CONVERSATION_ID');
  const vehicleId = id(fields.vehicleId, 'INVALID_VEHICLE_ID');
  const {answerTo} = fields;
  const engineCode=fields.engineCode===undefined?undefined:id(fields.engineCode,'INVALID_ENGINE_CODE');
  if(engineCode&&(!vehicleId||engineCode.length>16))throw new DiagnosticError(400,'INVALID_ENGINE_CODE');
  if (answerTo !== undefined && (typeof answerTo !== 'string' || !answerTo.trim() || answerTo.length > 400)) {
    throw new DiagnosticError(400,'INVALID_QUESTION');
  }
  const {id: actorId, role} = res.locals.authUser;
  let vehicle: VehicleSnapshot | undefined;
  if (vehicleId) {
    if (role !== 'CUSTOMER') throw new DiagnosticError(404, 'VEHICLE_NOT_FOUND');
    const saved = await prisma.customerVehicle.findFirst({
      where: {id: vehicleId, customerId: actorId, archivedAt: null},
      select: {make: true, model: true, year: true, fuel: true},
    });
    if (!saved) throw new DiagnosticError(404, 'VEHICLE_NOT_FOUND');
    vehicle = engineCode?{...saved,engine:engineCode}:saved;
  }
  const controller=new AbortController();
  res.once('close',()=>{if(!res.writableEnded)controller.abort();});
  const turn = {actorId, message, language, conversationId, vehicleId, vehicle, answerTo,signal:controller.signal};
  const recommend = role === 'CUSTOMER' ? recommendServices : undefined;
  if (!req.get('Accept')?.includes('application/x-ndjson')) {
    try {
      const result=await assessSavedCase(engine,turn,recommend);
      if(!controller.signal.aborted)return res.json({success:true,...result});
      return;
    }catch(error){if(controller.signal.aborted)return;throw error;}
  }
  res.setHeader('Content-Type','application/x-ndjson; charset=utf-8');
  res.setHeader('X-Accel-Buffering','no');
  res.flushHeaders();
  const send = (event: object) => {
    if (!res.destroyed && !res.writableEnded) res.write(JSON.stringify(event)+'\n');
  };
  send({type:'phase', phase:'SAVING'});
  try {
    const result = await assessSavedCase(engine,turn,recommend,safety => {
      if (safety.warning) send({type:'safety',safety});
      send({type:'phase',phase:'REVIEWING'});
    });
    send({type:'report',data:{success:true,...result}});
  } catch(error) {
    send({type:'error', status:error instanceof DiagnosticError?error.status:503,
      code:error instanceof DiagnosticError?error.code:'ASSESSMENT_UNAVAILABLE'});
  } finally {
    res.end();
  }
});

router.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (!(error instanceof DiagnosticError)) return next(error);
  res.status(error.status).json({success: false, code: error.code});
});
export default router;
