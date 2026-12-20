import type {Prisma} from '../generated/prisma/client.js';
import {prisma} from '../prisma.js';
import {fail} from '../services/mechanic-policy.js';
import type {DiagnosticResult} from './contracts.js';
import {DiagnosticError} from './diagnostic-engine.js';

const modes = ['WORKSHOP', 'ON_SITE', 'ONLINE'] as const;
const assignedStatuses = ['ACCEPTED', 'IN_PROGRESS', 'COMPLETED'];
export function handoffId(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^[a-f0-9-]{36}$/i.test(value)) fail(400, 'Choose a valid Intelligence report.');
  return value;
}

export async function createHandoff(ownerId: string, caseId: string, raw: unknown) {
  const {turnId, mode, consent} = (raw ?? {}) as Record<string, unknown>;
  if (consent !== true || !modes.some(value => value === mode) || typeof turnId !== 'string' ||
      !/^[a-f0-9-]{36}$/i.test(turnId)) throw new DiagnosticError(400, 'INVALID_HANDOFF_CONSENT');
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "IntelligenceCase" WHERE "id"=${caseId} AND "ownerId"=${ownerId} FOR UPDATE`;
    const diagnosticCase = await tx.intelligenceCase.findFirst({
      where: {id:caseId,ownerId}, select: {vehicleId:true,revision:true,hazardCodes:true,modelUrgency:true,
        vehicleSnapshot:true,vehicle:{select:{archivedAt:true,customerId:true}}},
    });
    if (!diagnosticCase) throw new DiagnosticError(404, 'CONVERSATION_NOT_FOUND');
    const {vehicleId, vehicle, revision, hazardCodes, modelUrgency, vehicleSnapshot} = diagnosticCase;
    if (!vehicleId || !vehicle || vehicle.customerId !== ownerId || vehicle.archivedAt || !vehicleSnapshot)
      throw new DiagnosticError(409, 'ATTACHED_VEHICLE_REQUIRED');
    const turn = await tx.intelligenceTurn.findFirst({where:{id:turnId,caseId,revision,status:'COMPLETE'},select:{report:true,createdAt:true}});
    const report = turn?.report as DiagnosticResult | undefined;
    if (!turn || !report || hazardCodes.length || modelUrgency || ['STOP_DRIVING','EMERGENCY'].includes(report.safety.level))
      throw new DiagnosticError(409, 'HANDOFF_ASSESSMENT_UNAVAILABLE');
    if(report.serviceDecision&&!report.recommendations?.some(option=>option.mode===mode&&option.action==='OPEN_SERVICE'))
      throw new DiagnosticError(409,'HANDOFF_SERVICE_UNAVAILABLE');
    const symptoms = report.reportedSymptoms.join('\n');
    const snapshot = {vehicle:vehicleSnapshot,symptoms,createdAt:turn.createdAt.toISOString(),report:{
      language:report.language, generation:report.generation, safety:report.safety, possibleCauses:report.possibleCauses,
      ...(report.knowledge ? {knowledge:report.knowledge} : {}), confirmedDiagnosis:null,
    }} as Prisma.InputJsonValue;
    const previous = await tx.intelligenceHandoff.findUnique({where:{turnId_mode:{turnId,mode:mode as string}}});
    if (previous?.requestId || previous?.consultationId) throw new DiagnosticError(409, 'HANDOFF_ALREADY_USED');
    const {id} = previous ?? await tx.intelligenceHandoff.create({data:{turnId,mode:mode as string,snapshot}});
    return {id,vehicleId};
  });
}

export async function attachHandoff(tx: Prisma.TransactionClient, id: string | undefined, ownerId: string,
  vehicleId: string | null, mode: string, target: {requestId:string} | {consultationId:string}) {
  if (id === undefined) return;
  const candidate = await tx.intelligenceHandoff.findFirst({
    where:{id,mode,turn:{diagnosticCase:{ownerId,vehicleId:{equals:vehicleId,not:null}}}},
    select:{turn:{select:{caseId:true,revision:true}}},
  });
  if (!candidate) fail(404, 'The Intelligence report does not match this service and vehicle.');
  const [diagnosticCase] = await tx.$queryRaw<{hazardCodes:string[];modelUrgency:string|null;revision:number}[]>`
    SELECT "hazardCodes", "modelUrgency", "revision" FROM "IntelligenceCase"
    WHERE "id"=${candidate.turn.caseId} AND "vehicleId"=${vehicleId} AND "ownerId"=${ownerId} FOR UPDATE`;
  if (!diagnosticCase || diagnosticCase.hazardCodes.length || diagnosticCase.modelUrgency ||
      diagnosticCase.revision !== candidate.turn.revision)
    fail(409, 'The Intelligence assessment changed. Return to Intelligence before sharing.');
  const result = await tx.intelligenceHandoff.updateMany({where:{id,requestId:null,consultationId:null},data:target});
  if (!result.count) fail(409, 'This Intelligence report has already been shared with a service.');
}

export async function readHandoff(mechanicId: string, requestId: string) {
  const row = await prisma.intelligenceHandoff.findFirst({
    where:{requestId,request:{mechanicId,OR:[
      {status:{in:assignedStatuses}},
      // The owner explicitly chose this workshop and consented to this snapshot.
      {mode:'WORKSHOP',status:'NEW',responseExpiresAt:{gt:new Date()}},
    ],
      mechanic:{role:'MECHANIC',status:'ACTIVE',mechanicProfile:{verificationStatus:'VERIFIED'}}}},
    select:{snapshot:true},
  });
  return row?.snapshot ?? null;
}
