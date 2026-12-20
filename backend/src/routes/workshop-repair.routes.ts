import {Router} from 'express';
import {prisma} from '../prisma.js';
import {fail} from '../services/mechanic-policy.js';
import {lockWorkshopMechanicAccess} from '../services/workshop-engagement.js';
import {nextWorkshopStage,supportsWorkshopRepair} from '../services/workshop-repair.js';

const router=Router();
const repairFields={stage:true,diagnosis:true,proposal:true,progress:true,progressNote:true,updatedAt:true} as const;
function actor(user:{id:string;role:string}){
 if(!['MECHANIC','CUSTOMER'].includes(user.role))fail(403,'Workshop participant access is required.');
 return user;
}
function details(input:unknown,min:number,max:number){
 if(typeof input!=='string'||input.trim().length<min||input.trim().length>max)fail(400,'Review the required repair details.');
 return input.trim();
}
function ownership(who:{id:string;role:string}){
 return who.role==='MECHANIC'?{mechanicId:who.id}:{customerId:who.id};
}
router.get('/:id/repair',async(req,res)=>{
 const who=actor(res.locals.authUser),id=String(req.params.id);
 const request=await prisma.serviceRequest.findFirst({where:{id,mode:'WORKSHOP',...ownership(who)},
  select:{status:true,version:true,journey:{select:{state:true}}}});
 if(!request)fail(404,'Workshop request not found.');
 const supported=await supportsWorkshopRepair(prisma);
 const repair=supported?await prisma.workshopRepair.findUnique({where:{requestId:id},select:repairFields}):null;
 res.json({success:true,supported,repair,status:request.status,version:request.version,arrived:request.journey?.state==='ARRIVED'});
});
router.post('/:id/repair',async(req,res)=>{
 const who=actor(res.locals.authUser),id=String(req.params.id);
 const action=details(req.body?.action,1,30),version=req.body?.version;
 if(!Number.isInteger(version))fail(400,'Refresh the request before updating.');
 const result=await prisma.$transaction(async tx=>{
  const owned=await tx.serviceRequest.findFirst({where:{id,mode:'WORKSHOP',...ownership(who)},select:{id:true}});
  if(!owned)fail(404,'Workshop request not found.');
  if(who.role==='MECHANIC'&&!await lockWorkshopMechanicAccess(tx,who.id))fail(403,'Mechanic approval is required.');
  await tx.$queryRaw`SELECT "id" FROM "ServiceRequest" WHERE id=${id} FOR UPDATE`;
  const request=await tx.serviceRequest.findUniqueOrThrow({where:{id},select:{
   status:true,version:true,customerId:true,mechanicId:true,journey:{select:{state:true}},
  }});
  if(request.version!==version)fail(409,'The workshop visit changed. Refresh and try again.');
  if(!await supportsWorkshopRepair(tx))fail(503,'Workshop repair requires the latest database migration.');
  const current=await tx.workshopRepair.findUnique({where:{requestId:id},select:repairFields});
  const manual=req.body?.confirmArrival===true;
  let repair;
  let status=request.status;
  if(action==='BEGIN'){
   if(current||who.role!=='MECHANIC'||request.status!=='ACCEPTED')fail(409,'Inspection cannot begin for this request.');
   if(!manual&&request.journey?.state!=='ARRIVED')fail(409,'Confirm vehicle arrival before starting inspection.');
   repair=await tx.workshopRepair.create({data:{requestId:id},select:repairFields});
   status='IN_PROGRESS';
   await tx.workshopJourney.updateMany({where:{requestId:id},data:{
    state:'ARRIVED',sharing:false,session:null,latitude:null,longitude:null,accuracy:null,positionAt:null,
   }});
  }else{
   if(!current||request.status!=='IN_PROGRESS')fail(409,'Start a workshop inspection first.');
   const stage=nextWorkshopStage(action,who.role,current.stage);
   if(!stage)fail(409,'This repair action is unavailable.');
   const update:{stage:string;diagnosis?:string;proposal?:string;progress?:number;progressNote?:string}={stage};
   if(action==='PROPOSE'){
    update.diagnosis=details(req.body?.diagnosis,5,2000);
    update.proposal=details(req.body?.proposal,5,2000);
   }
   if(action==='PROGRESS'){
    const progress=req.body?.progress;
    if(!Number.isInteger(progress)||progress<current.progress||progress>99)fail(400,'Enter progress between the current value and 99.');
    update.progress=progress;
    update.progressNote=details(req.body?.progressNote,2,500);
   }
   if(action==='FINISH')update.progress=100;
   if(stage==='COMPLETED')status='COMPLETED';
   if(stage==='REJECTED')status='CANCELLED';
   repair=await tx.workshopRepair.update({where:{requestId:id},data:update,select:repairFields});
  }
  const updated=await tx.serviceRequest.update({where:{id},data:{status,version:{increment:1}},select:{version:true}});
  const other=who.role==='MECHANIC'?request.customerId:request.mechanicId;
  await tx.notification.create({data:{userId:other,relatedUserId:who.id,serviceRequestId:id,kind:'WORKSHOP_REPAIR_'+action,
   title:'Workshop service updated',body:'Open the workshop request to see the latest update.'}});
  await tx.auditLog.create({data:{actorId:who.id,targetId:id,action:'WORKSHOP_REPAIR_'+action,
   details:{stage:repair.stage,...(action==='BEGIN'?{arrival:request.journey?.state==='ARRIVED'?'CUSTOMER':'MECHANIC'}:{})}}});
  return {repair,status,version:updated.version};
 });
 res.json({success:true,supported:true,...result});
});
export default router;
