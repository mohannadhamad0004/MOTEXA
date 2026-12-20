import {expertCommunity,validateCommunityInvitation} from './expert-community.routes.js';
import {attachHandoff,handoffId} from '../intelligence/service-handoff.js';
import {createHash,randomUUID} from 'node:crypto';
import {Router,type Request,type Response,type NextFunction} from 'express';
import {prisma} from '../prisma.js';
import type {Prisma} from '../generated/prisma/client.js';
import {requireAuth} from '../middleware/auth.middleware.js';
import {fail,MechanicError} from '../services/mechanic-policy.js';
import {prepareVehiclePhoto} from '../services/vehicle-photo.js';
import {
  actor,assigned,attach,attachmentIds,candidates,categories,choice,closeInvites,eligible,expireRoom,field,
  mechanicDirectory,mediaFields,notice,outcomes,peerId,rank,readRoom,requireActive,specialties,type Actor,type Tx,type Room,
} from '../services/consultation-policy.js';
import {consultationCommunications} from './consultation-communications.routes.js';

const router=Router();
router.use(requireAuth,(_req,res,next)=>{res.setHeader('Cache-Control','private, no-store');next();});
router.use(consultationCommunications);
router.use(expertCommunity);

const minutes=10;
let sweeping:Promise<void>|undefined, nextSweep=0;
export function expireConsultations(){
  if(sweeping)return sweeping;
  if(Date.now()<nextSweep)return Promise.resolve();
  sweeping=(async()=>{
    const expired=await prisma.consultation.findMany({where:{status:'MATCHING',expiresAt:{lte:new Date()}},select:{id:true,customerId:true},take:50});
    for(const room of expired)await prisma.$transaction(async tx=>{
      await expireRoom(tx,await readRoom(tx,room.id,{id:room.customerId,role:'CUSTOMER'},'private',true));
    });
    const missed=await prisma.consultationCall.findMany({
      where:{status:'RINGING',createdAt:{lt:new Date(Date.now()-45_000)}},take:50,
      select:{id:true,callerId:true,consultation:{select:{customerId:true,request:{select:{mechanicId:true}}}}},
    });
    for(const call of missed)await prisma.$transaction(async tx=>{
      const result=await tx.consultationCall.updateMany({where:{id:call.id,status:'RINGING'},data:{status:'MISSED',endedAt:new Date()}});
      const receiver=call.callerId===call.consultation.customerId?call.consultation.request?.mechanicId:call.consultation.customerId;
      if(result.count&&receiver)await notice(tx,receiver,'MISSED',call.callerId);
    });
    // Expire abandoned upload drafts from this feature, never attached records.
    await prisma.consultationMedia.deleteMany({where:{consultationId:null,messageId:null,createdAt:{lt:new Date(Date.now()-3600_000)}}});
    nextSweep=Date.now()+5000;
  })().finally(()=>{sweeping=undefined;});
  return sweeping;
}

router.get('/availability',async(_req,res)=>{
  const who=await actor(res,'MECHANIC');
  const result=await prisma.mechanicProfile.findUnique({where:{userId:who.id},select:{
    offersOnline:true,user:{select:{consultationAvailability:{select:{available:true,avatar:true}}}},
  }});
  const state=result?.user.consultationAvailability;
  const occupied=!!(await prisma.serviceRequest.count({where:{mechanicId:who.id,status:{in:assigned}}}));
  res.json({success:true,allowed:!!result?.offersOnline,available:!!state?.available,occupied,hasAvatar:!!state?.avatar});
});
router.put('/availability',async(req,res)=>{
  const who=await actor(res,'MECHANIC');
  const available=req.body?.available;
  if(typeof available!=='boolean')fail(400,'Choose an availability setting.');
  const avatar=await prepareVehiclePhoto(req.body?.avatar);
  if(avatar&&avatar.bytes.length>450_000)fail(400,'Choose a smaller profile photo.');
  await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "id" FROM "MechanicProfile" WHERE "userId"=${who.id} FOR UPDATE`;
    if(!(await tx.mechanicProfile.findFirst({where:{userId:who.id,offersOnline:true,verificationStatus:'VERIFIED'},select:{id:true}})))
      fail(403,'Online service must be enabled on your approved profile.');
    await tx.consultationAvailability.upsert({
      where:{mechanicId:who.id},create:{mechanicId:who.id,available,avatar:avatar?.bytes},
      update:{available,...(avatar?{avatar:avatar.bytes}:req.body?.removeAvatar===true?{avatar:null}:{})},
    });
  });
  res.json({success:true,available});
});

router.get('/mechanics',async(req,res)=>{
  await actor(res,'CUSTOMER');
  const specialization=req.query.specialization===undefined?null:choice(req.query.specialization,specialties);
  const expertId=req.query.expertId===undefined?undefined:field(req.query.expertId,1,80);
  res.json({success:true,mechanics:await mechanicDirectory(prisma,specialization,expertId,req.query.community==='true')});
});

router.get('/feed',async(req,res)=>{
  const who=await actor(res);
  await expireConsultations();
  const where=who.role==='CUSTOMER'?{customerId:who.id}:{invites:{some:{mechanicId:who.id}}};
  const cursor=typeof req.query.before==='string'?req.query.before:undefined;
  if(cursor&&!(await prisma.consultation.findFirst({where:{id:cursor,...where},select:{id:true}})))fail(400,'Invalid history cursor.');
  const select={
    id:true,category:true,status:true,createdAt:true,expiresAt:true,vehicleSnapshot:true,
    invites:{where:who.role==='MECHANIC'?{mechanicId:who.id}:{},select:{status:true}},
    customer:{select:{fullName:true}},request:{select:{mechanicId:true,mechanic:{select:{fullName:true}}}},
    messages:{orderBy:[{createdAt:'desc'},{id:'desc'}],take:1,select:{body:true,createdAt:true}},
  } satisfies Prisma.ConsultationSelect;
  const historyWhere={...where,OR:[
    {status:{notIn:['MATCHING','ACTIVE']}},
    ...(who.role==='MECHANIC'?[{invites:{some:{mechanicId:who.id,status:{notIn:['INVITED','ACCEPTED','SELECTED']}}}}]:[]),
  ]};
  const current=await prisma.consultation.findMany({
    where:{...where,status:{in:['MATCHING','ACTIVE']},...(who.role==='MECHANIC'?{
      invites:{some:{mechanicId:who.id,status:{in:['INVITED','ACCEPTED','SELECTED']}}},
    }:{})},orderBy:[{createdAt:'desc'},{id:'desc'}],select,take:100,
  });
  const history=await prisma.consultation.findMany({where:historyWhere,
    orderBy:[{createdAt:'desc'},{id:'desc'}],select,take:21,...(cursor?{cursor:{id:cursor},skip:1}:{}),
  });
  const items=history.slice(0,20);
  const present=(rows:typeof current)=>rows.map(({messages,customer,...row})=>{
    const participant=who.role==='CUSTOMER'||row.request?.mechanicId===who.id;
    return {...row,request:participant?row.request:null,
      peerName:participant?(who.role==='CUSTOMER'?row.request?.mechanic.fullName:customer.fullName):null,
      lastMessage:participant?messages[0]??null:null};
  });
  const privateIds=current.filter(row=>row.request&&(who.role==='CUSTOMER'||row.request.mechanicId===who.id)).map(row=>row.id);
  const incomingCall=await prisma.consultationCall.findFirst({
    where:{consultationId:{in:privateIds},status:'RINGING',callerId:{not:who.id},createdAt:{gt:new Date(Date.now()-45_000)}},
    orderBy:[{createdAt:'desc'},{id:'desc'}],select:{id:true,kind:true,consultationId:true},
  });
  const unread=await prisma.consultationMessage.groupBy({by:['consultationId'],where:{
    consultationId:{in:privateIds},
    senderId:{not:who.id},readAt:null,
  },_count:{_all:true}});
  res.json({success:true,current:present(current),history:present(items),incomingCall,next:history.length>20?items.at(-1)?.id:null,
    unread:Object.fromEntries(unread.map(row=>[row.consultationId,row._count._all]))});
});

router.post('/',async(req,res)=>{
  const who=await actor(res,'CUSTOMER');
  const clientKey=field(req.body?.clientKey,8,80),vehicleId=field(req.body?.vehicleId,1,100);
  const category=choice(req.body?.category,categories);
  const specialization=req.body?.specialization==null&&category==='UNKNOWN'?null:choice(req.body?.specialization,specialties);
  const description=field(req.body?.description,10,4000);
  const beganAt=req.body?.beganAt==null?null:new Date(field(req.body.beganAt,10,32));
  if(beganAt&&(!Number.isFinite(beganAt.getTime())||beganAt.getTime()>Date.now()))fail(400,'Choose a problem start date in the past.');
  const ids=attachmentIds(req.body?.mediaIds);
  const directMechanicId=req.body?.directMechanicId===undefined?undefined:field(req.body.directMechanicId,1,100);
  const communityQuestionId=req.body?.communityQuestionId===undefined?undefined:field(req.body.communityQuestionId,1,80);
  const assessment=handoffId(req.body?.intelligenceHandoffId);
  const fingerprint=createHash('sha256').update(JSON.stringify({vehicleId,category,specialization,description,beganAt,ids,directMechanicId,assessment,communityQuestionId})).digest('hex');
  await expireConsultations();
  const row=await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${who.id} FOR NO KEY UPDATE`;
    const previous=await tx.consultation.findUnique({where:{customerId_clientKey:{customerId:who.id,clientKey}},select:{id:true,fingerprint:true}});
    if(previous){
      if(previous.fingerprint!==fingerprint)fail(409,'The submission key belongs to different request details.');
      return previous;
    }
    if(await tx.consultation.count({where:{customerId:who.id,status:{in:['MATCHING','ACTIVE']}}}))fail(409,'Open your current consultation first.');
    if(await tx.consultation.count({where:{customerId:who.id,createdAt:{gt:new Date(Date.now()-600_000)}}})>=5)
      fail(429,'Wait before requesting another consultation.');
    await tx.$queryRaw`SELECT "id" FROM "CustomerVehicle" WHERE "id"=${vehicleId} AND "customerId"=${who.id} FOR SHARE`;
    const vehicle=await tx.customerVehicle.findFirst({where:{id:vehicleId,customerId:who.id,archivedAt:null},
      select:{make:true,model:true,year:true,fuel:true}});
    if(!vehicle)fail(404,'Choose a vehicle from your garage.');
    if(communityQuestionId)await validateCommunityInvitation(tx,communityQuestionId,who.id,directMechanicId);
    let mechanicIds:string[];
    if(directMechanicId){
      await tx.$queryRaw`SELECT "id" FROM "MechanicProfile" WHERE "userId"=${directMechanicId} FOR UPDATE`;
      if(!(await eligible(tx,directMechanicId,specialization,false)))fail(409,'This mechanic is no longer available for the selected specialization.');
      mechanicIds=[directMechanicId];
    }else{
      mechanicIds=(await rank(tx,specialization)).map(profile=>profile.userId);
    }
    const created=await tx.consultation.create({data:{
      customerId:who.id,vehicleId,vehicleSnapshot:vehicle,category,specialization,description,beganAt,clientKey,fingerprint,communityQuestionId,
      expiresAt:new Date(Date.now()+minutes*60_000),status:mechanicIds.length?'MATCHING':'UNMATCHED',
      closedAt:mechanicIds.length?null:new Date(),invites:{create:mechanicIds.map(mechanicId=>({mechanicId}))},
    },select:{id:true}});
    await attachHandoff(tx,assessment,who.id,vehicleId,'ONLINE',{consultationId:created.id});
    await attach(tx,ids,who.id,created.id);
    for(const mechanicId of mechanicIds)await notice(tx,mechanicId,'INVITED');
    return created;
  });
  res.status(201).json({success:true,id:row.id});
});

async function activateConsultation(tx:Tx,room:Pick<Room,'id'|'customerId'|'vehicleId'|'vehicleSnapshot'|'description'>,mechanicId:string){
    const id=room.id;
    const vehicle=room.vehicleSnapshot as {make:string;model:string;year:number};
    const request=await tx.serviceRequest.create({data:{
      customerId:room.customerId,mechanicId,vehicleId:room.vehicleId,clientRequestId:'consultation:'+id,mode:'ONLINE',
      title:'Online consultation',description:room.description.slice(0,2000),
      vehicle:vehicle.make+' '+vehicle.model+' · '+vehicle.year,contactNumber:'',status:'IN_PROGRESS',
    },select:{id:true}});
    await tx.intelligenceHandoff.updateMany({where:{consultationId:id,requestId:null},data:{requestId:request.id}});
    await tx.consultation.update({where:{id},data:{requestId:request.id,status:'ACTIVE'}});
    await tx.consultationInvitation.update({where:{consultationId_mechanicId:{consultationId:id,mechanicId}},data:{status:'SELECTED'}});
    await closeInvites(tx,id,mechanicId);
    await notice(tx,mechanicId,'SELECTED',room.customerId);
    return {requestId:request.id};
}

router.post('/direct-chat',async(req,res)=>{
  const who=await actor(res,'CUSTOMER');
  const mechanicId=field(req.body?.mechanicId,1,100);
  const requestedVehicle=req.body?.vehicleId===undefined?undefined:field(req.body.vehicleId,1,100);
  const communityQuestionId=req.body?.communityQuestionId===undefined?undefined:field(req.body.communityQuestionId,1,80);
  await expireConsultations();
  const result=await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${who.id} FOR NO KEY UPDATE`;
    const current=await tx.consultation.findFirst({
      where:{customerId:who.id,status:{in:['ACTIVE','MATCHING']}},
      select:{id:true,status:true,request:{select:{mechanicId:true}},invites:{select:{mechanicId:true,status:true}}},
    });
    if(current?.status==='ACTIVE'&&current.request?.mechanicId===mechanicId)return {id:current.id,reused:true};
    let pending:Room|undefined;
    if(current){
      if(current.status!=='MATCHING'||current.invites.length!==1||current.invites[0].mechanicId!==mechanicId||
        !['INVITED','ACCEPTED'].includes(current.invites[0].status))fail(409,'You already have an open consultation. Open it from your conversations.');
      const room=await readRoom(tx,current.id,who,'private',true);
      if(room.status==='ACTIVE'&&room.request?.mechanicId===mechanicId)return {id:room.id,reused:true};
      if(room.status!=='MATCHING'||room.expiresAt.getTime()<=Date.now())fail(409,'This consultation is no longer available.');
      const invitation=await tx.consultationInvitation.findUnique({
        where:{consultationId_mechanicId:{consultationId:room.id,mechanicId}},select:{status:true},
      });
      if(!invitation||!['INVITED','ACCEPTED'].includes(invitation.status))fail(409,'This consultation invitation is no longer open.');
      pending=room;
    }
    if(communityQuestionId)await validateCommunityInvitation(tx,communityQuestionId,who.id,mechanicId);
    let vehicle: {id:string;make:string;model:string;year:number;fuel:string}|undefined;
    if(!pending){
      if(await tx.consultation.count({where:{customerId:who.id,createdAt:{gt:new Date(Date.now()-600_000)}}})>=5)
        fail(429,'Wait before starting another consultation.');
      const candidate=await tx.customerVehicle.findFirst({
        where:{id:requestedVehicle,customerId:who.id,archivedAt:null},
        orderBy:[{isActive:'desc'},{updatedAt:'desc'},{id:'desc'}],select:{id:true},
      });
      if(!candidate)fail(400,'Add a vehicle to your garage to start a consultation.');
      await tx.$queryRaw`SELECT "id" FROM "CustomerVehicle" WHERE "id"=${candidate.id} AND "customerId"=${who.id} FOR SHARE`;
      vehicle=await tx.customerVehicle.findFirst({
        where:{id:candidate.id,customerId:who.id,archivedAt:null},select:{id:true,make:true,model:true,year:true,fuel:true},
      })??undefined;
      if(!vehicle)fail(400,'Add a vehicle to your garage to start a consultation.');
    }
    await tx.$queryRaw`SELECT "id" FROM "MechanicProfile" WHERE "userId"=${mechanicId} FOR UPDATE`;
    if(!(await eligible(tx,mechanicId,pending?.specialization??null,false)))fail(409,'This mechanic cannot receive a new consultation right now.');
    if(pending){await activateConsultation(tx,pending,mechanicId);return {id:pending.id,reused:true};}
    if(!vehicle)fail(400,'Choose a vehicle from your garage.');
    const {id:vehicleId,...vehicleSnapshot}=vehicle;
    const clientKey='direct-chat:'+randomUUID();
    const question=communityQuestionId?await tx.expertQuestion.findUnique({
      where:{id:communityQuestionId},select:{body:true,category:true,specialization:true},
    }):null;
    const room=await tx.consultation.create({data:{
      customerId:who.id,vehicleId,vehicleSnapshot,clientKey,fingerprint:clientKey,communityQuestionId,
      category:question?.category??'UNKNOWN',specialization:question?.specialization??null,description:question?.body??'',
      expiresAt:new Date(Date.now()+minutes*60_000),invites:{create:{mechanicId}},
    },select:{id:true,customerId:true,vehicleId:true,vehicleSnapshot:true,description:true}});
    await activateConsultation(tx,room,mechanicId);
    return {id:room.id,reused:false};
  });
  res.status(result.reused?200:201).json({success:true,id:result.id});
});

router.get('/:id',async(req,res)=>{
  const who=await actor(res);
  const id=String(req.params.id);
  await expireConsultations();
  const room=await readRoom(prisma,id,who,'invite');
  const own=who.role==='MECHANIC'?await prisma.consultationInvitation.findUnique({
    where:{consultationId_mechanicId:{consultationId:id,mechanicId:who.id}},select:{status:true},
  }):null;
  const participant=who.role==='CUSTOMER'||room.request?.mechanicId===who.id;
  const openInvitation=room.status==='MATCHING'&&room.expiresAt.getTime()>Date.now()&&['INVITED','ACCEPTED'].includes(own?.status??'');
  const attachments=participant||openInvitation?await prisma.consultationMedia.findMany({
    where:{consultationId:id,messageId:null},select:mediaFields,orderBy:{createdAt:'asc'},
  }):[];
  const profiles=who.role==='CUSTOMER'&&room.status==='MATCHING'
    ?await candidates(prisma,id,room.specialization):[];
  const totals=who.role==='CUSTOMER'&&['MATCHING','UNMATCHED','EXPIRED'].includes(room.status)?await prisma.consultationInvitation.groupBy({
    by:['status'],where:{consultationId:id},_count:{_all:true},
  }):[];
  const other=participant&&room.requestId?peerId(room,who):undefined;
  const presence=other?await prisma.consultationPresence.findUnique({
    where:{consultationId_userId:{consultationId:id,userId:other}},select:{seenAt:true,typingUntil:true},
  }):null;
  const {customerId,customer,request,...details}=room;
  res.json({success:true,room:{
    ...details,vehicleId:who.role==='CUSTOMER'?details.vehicleId:null,
    requestId:participant?details.requestId:null,customer:participant?customer.fullName:null,
    mechanic:participant?request?.mechanic.fullName:null,
    description:participant||openInvitation?details.description:'',
    beganAt:participant||openInvitation?details.beganAt:null,
    report:participant?details.report:null,rating:participant?details.rating:null,feedback:participant?details.feedback:null,
    attachments,profiles,invitation:own?.status??null,self:who.id,selfRole:who.role,
    totals:Object.fromEntries(totals.map(row=>[row.status,row._count._all])),
    online:room.status==='ACTIVE'&&!!presence&&Date.now()-presence.seenAt.getTime()<10_000,
    typing:room.status==='ACTIVE'&&!!presence?.typingUntil&&presence.typingUntil.getTime()>Date.now(),
  }});
});

router.post('/:id/respond',async(req,res)=>{
  const who=await actor(res,'MECHANIC'),id=String(req.params.id);
  const response=choice(req.body?.response,['ACCEPTED','DECLINED','WITHDRAWN']);
  const status=await prisma.$transaction(async tx=>{
    const room=await readRoom(tx,id,who,'invite',true);
    if(await expireRoom(tx,room))return 'EXPIRED';
    if(room.status!=='MATCHING')fail(409,'This invitation has closed.');
    const where={consultationId_mechanicId:{consultationId:id,mechanicId:who.id}};
    const invite=await tx.consultationInvitation.findUniqueOrThrow({where});
    if(invite.status===response)return response;
    if(invite.status!==(response==='WITHDRAWN'?'ACCEPTED':'INVITED'))fail(409,'This invitation already has a response.');
    if(response==='ACCEPTED'){
      await tx.$queryRaw`SELECT "id" FROM "MechanicProfile" WHERE "userId"=${who.id} FOR UPDATE`;
      if(!(await eligible(tx,who.id,room.specialization,false)))fail(409,'You are unavailable for this consultation.');
    }
    await tx.consultationInvitation.update({where,data:{status:response}});
    if(response==='ACCEPTED')await notice(tx,room.customerId,'ACCEPTED',who.id);
    if(!(await tx.consultationInvitation.count({where:{consultationId:id,status:{in:['INVITED','ACCEPTED']}}}))){
      await tx.consultation.update({where:{id},data:{status:'UNMATCHED',closedAt:new Date()}});
      await notice(tx,room.customerId,'UNMATCHED');
    }
    return response;
  });
  res.json({success:true,status});
});

router.post('/:id/select',async(req,res)=>{
  const who=await actor(res,'CUSTOMER'),id=String(req.params.id),mechanicId=field(req.body?.mechanicId,1,100);
  const result=await prisma.$transaction(async tx=>{
    const room=await readRoom(tx,id,who,'private',true);
    if(room.status==='ACTIVE'&&room.request?.mechanicId===mechanicId)return {requestId:room.requestId};
    if(await expireRoom(tx,room))return {closed:true};
    if(room.status!=='MATCHING')fail(409,'This consultation is no longer matching.');
    const where={consultationId_mechanicId:{consultationId:id,mechanicId}};
    if((await tx.consultationInvitation.findUnique({where}))?.status!=='ACCEPTED')fail(409,'Choose a mechanic who accepted.');
    await tx.$queryRaw`SELECT "id" FROM "MechanicProfile" WHERE "userId"=${mechanicId} FOR UPDATE`;
    if(!(await eligible(tx,mechanicId,room.specialization,false))){
      await tx.consultationInvitation.update({where,data:{status:'UNAVAILABLE'}});
      if(!(await tx.consultationInvitation.count({where:{consultationId:id,status:{in:['INVITED','ACCEPTED']}}}))){
        await tx.consultation.update({where:{id},data:{status:'UNMATCHED',closedAt:new Date()}});
        await notice(tx,room.customerId,'UNMATCHED');
      }
      return {closed:true};
    }
    return activateConsultation(tx,room,mechanicId);
  });
  if(result.closed)fail(409,'The mechanic or consultation is no longer available.');
  res.json({success:true,...result});
});

router.post('/:id/close',async(req,res)=>{
  const who=await actor(res),id=String(req.params.id);
  const status=choice(req.body?.status,['CANCELLED','FAILED']);
  await prisma.$transaction(async tx=>{
    const room=await readRoom(tx,id,who,'private',true);
    if(await expireRoom(tx,room)||room.status===status)return;
    if(room.status!=='ACTIVE'&&!(who.role==='CUSTOMER'&&room.status==='MATCHING'&&status==='CANCELLED'))
      fail(409,'This consultation cannot be closed.');
    await tx.consultation.update({where:{id},data:{status,closedAt:new Date()}});
    await closeInvites(tx,id);
    if(room.requestId)await tx.serviceRequest.update({where:{id:room.requestId},data:{status:'CANCELLED',version:{increment:1}}});
    const callIds=(await tx.consultationCall.findMany({where:{consultationId:id,status:{in:['RINGING','ACTIVE']}},select:{id:true}})).map(c=>c.id);
    await tx.consultationCall.updateMany({where:{id:{in:callIds}},data:{status:'ENDED',endedAt:new Date()}});
    await tx.consultationSignal.deleteMany({where:{callId:{in:callIds}}});
    const peer=room.requestId?peerId(room,who):undefined;
    if(peer)await notice(tx,peer,status,who.id);
  });
  res.json({success:true});
});

router.post('/:id/report',async(req,res)=>{
  const who=await actor(res,'MECHANIC'),id=String(req.params.id),body=req.body;
  const content={
    diagnosis:field(body?.diagnosis,10,4000),causes:field(body?.causes,5,4000),
    actions:field(body?.actions,5,4000),limitations:field(body?.limitations,5,2000),
    severity:choice(body?.severity,['LOW','MODERATE','HIGH','CRITICAL']),
    driving:choice(body?.driving,['ADVISABLE','DO_NOT_DRIVE','ASSESSMENT']),
    outcome:choice(body?.outcome,outcomes),
  };
  const report=await prisma.$transaction(async tx=>{
    const room=await readRoom(tx,id,who,'private',true);
    requireActive(room);
    if(await tx.consultationCall.count({where:{consultationId:id,status:{in:['RINGING','ACTIVE']}}}))
      fail(409,'End the call before completing the consultation.');
    const written={...content,date:new Date().toISOString(),vehicle:room.vehicleSnapshot,
      mechanic:room.request!.mechanic.fullName,description:room.description,category:room.category,specialization:room.specialization};
    await tx.consultation.update({where:{id},data:{report:written,status:'COMPLETED',closedAt:new Date()}});
    await tx.serviceRequest.update({where:{id:room.requestId!},data:{status:'COMPLETED',version:{increment:1}}});
    await notice(tx,room.customerId,'COMPLETED',who.id);
    return written;
  });
  res.json({success:true,report});
});

router.post('/:id/review',async(req,res)=>{
  const who=await actor(res,'CUSTOMER'),id=String(req.params.id);
  const rating=req.body?.rating,feedback=field(req.body?.feedback,2,1000);
  if(!Number.isInteger(rating)||rating<1||rating>5)fail(400,'Choose a rating between one and five.');
  const result=await prisma.consultation.updateMany({where:{id,customerId:who.id,status:'COMPLETED',rating:null},data:{rating,feedback}});
  if(!result.count)fail(409,'A review is unavailable or already exists.');
  res.json({success:true});
});

router.use((err:unknown,_req:Request,res:Response,_next:NextFunction)=>{
  if(err instanceof MechanicError){res.status(err.status).json({success:false,message:err.message});return;}
  if((err as {code?:string}|null)?.code==='P2002'){
    res.status(409).json({success:false,message:'An active consultation or assignment already exists.'});return;
  }
  console.error('Consultation operation failed',{name:err instanceof Error?err.name:'unknown'});
  res.status(500).json({success:false,message:'Could not complete the consultation operation.'});
});
export default router;
