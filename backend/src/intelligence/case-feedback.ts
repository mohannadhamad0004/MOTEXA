import type {Prisma} from '../generated/prisma/client.js';
import {prisma} from '../prisma.js';
import {DiagnosticError} from './diagnostic-engine.js';

const fields = {caseId:true,serviceRequestId:true,requestedAt:true,diagnosis:true,confirmedAt:true,
  serviceRequest:{select:{intelligenceHandoff:{select:{turnId:true,turn:{select:{caseId:true}}}}}}} as const;

function present(row:Prisma.IntelligenceFeedbackGetPayload<{select:typeof fields}>|null){
  if(!row)return null;
  const {serviceRequest,...feedback}=row;
  const assessment=serviceRequest.intelligenceHandoff;
  return {...feedback,assessmentId:assessment?.turn.caseId===row.caseId?assessment.turnId:null};
}
const serviceModes = ['WORKSHOP','ON_SITE','ONLINE'];
const availableMechanic = {status:'ACTIVE',role:'MECHANIC',mechanicProfile:{verificationStatus:'VERIFIED'}} as const;

export function eligibleFeedbackServices(ownerId:string, vehicleId:string, caseId:string) {
  return prisma.serviceRequest.findMany({
    where:{customerId:ownerId,vehicleId,status:'COMPLETED',mode:{in:serviceModes},mechanic:availableMechanic,intelligenceFeedback:null,intelligenceHandoff:{turn:{caseId}}},
    select:{id:true,title:true,mode:true,updatedAt:true},orderBy:[{updatedAt:'desc'},{id:'desc'}],take:8,
  });
}
export async function readCaseFeedback(ownerId:string,caseId:string) {
  return present(await prisma.intelligenceFeedback.findFirst({where:{caseId,diagnosticCase:{ownerId}},select:fields}));
}
export async function requestCaseFeedback(ownerId:string,caseId:string,serviceRequestId:string) {
  return prisma.$transaction(async tx=>{
    const [record]=await tx.$queryRaw<{vehicleId:string|null}[]>`SELECT "vehicleId" FROM "IntelligenceCase"
      WHERE id=${caseId} AND "ownerId"=${ownerId} FOR UPDATE`;
    if(!record)throw new DiagnosticError(404,'CONVERSATION_NOT_FOUND');
    if(!record.vehicleId)throw new DiagnosticError(409,'ATTACHED_VEHICLE_REQUIRED');
    const previous=await tx.intelligenceFeedback.findUnique({where:{caseId},select:fields});
    if(previous){
      if(previous.serviceRequestId!==serviceRequestId)throw new DiagnosticError(409,'FEEDBACK_ALREADY_LINKED');
      return present(previous);
    }
    const service=await tx.serviceRequest.findFirst({where:{id:serviceRequestId,customerId:ownerId,vehicleId:record.vehicleId,
      status:'COMPLETED',mode:{in:serviceModes},mechanic:availableMechanic,intelligenceHandoff:{turn:{caseId}}},select:{mechanicId:true}});
    if(!service)throw new DiagnosticError(404,'COMPLETED_SERVICE_NOT_FOUND');
    const linked=await tx.intelligenceFeedback.findUnique({where:{serviceRequestId},select:{caseId:true}});
    if(linked)throw new DiagnosticError(409,'SERVICE_ALREADY_LINKED');
    const feedback=await tx.intelligenceFeedback.create({data:{caseId,serviceRequestId},select:fields});
    await tx.notification.create({data:{userId:service.mechanicId,relatedUserId:ownerId,serviceRequestId,
      kind:'INTELLIGENCE_FEEDBACK_REQUEST',title:'A customer requested diagnostic feedback',body:'Open the completed service to confirm your findings.'}});
    return present(feedback);
  }).catch(error=>{
    if((error as {code?:string})?.code==='P2002')throw new DiagnosticError(409,'SERVICE_ALREADY_LINKED');
    throw error;
  });
}

function assignedFilter(mechanicId:string,serviceRequestId:string):Prisma.IntelligenceFeedbackWhereInput {
  return {serviceRequestId,serviceRequest:{mechanicId,status:'COMPLETED',mechanic:availableMechanic}};
}
export async function readAssignedFeedback(mechanicId:string,serviceRequestId:string){
  return present(await prisma.intelligenceFeedback.findFirst({where:assignedFilter(mechanicId,serviceRequestId),select:fields}));
}
export async function confirmCaseFeedback(mechanicId:string,serviceRequestId:string,diagnosis:string){
  return prisma.$transaction(async tx=>{
    const where=assignedFilter(mechanicId,serviceRequestId);
    const confirmed=await tx.intelligenceFeedback.updateMany({where:{...where,confirmedAt:null},data:{diagnosis,confirmedAt:new Date()}});
    const feedback=await tx.intelligenceFeedback.findFirst({where,select:fields});
    if(!feedback)throw new DiagnosticError(404,'FEEDBACK_NOT_ASSIGNED');
    if(!confirmed.count&&feedback.diagnosis!==diagnosis)throw new DiagnosticError(409,'FEEDBACK_ALREADY_CONFIRMED');
    if(confirmed.count){
      const record=await tx.intelligenceCase.findUniqueOrThrow({where:{id:feedback.caseId},select:{ownerId:true}});
      await tx.notification.create({data:{userId:record.ownerId,relatedUserId:mechanicId,serviceRequestId,
        kind:'INTELLIGENCE_FEEDBACK_CONFIRMED',title:'Your mechanic confirmed a diagnosis',body:'Open the saved Intelligence case to read it.'}});
    }
    return present(feedback);
  });
}
