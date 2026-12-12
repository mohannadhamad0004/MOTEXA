import {isDeepStrictEqual} from 'node:util';
import {Router,type Response} from 'express';
import type {Prisma} from '../generated/prisma/client.js';
import {prisma} from '../prisma.js';
import {fail} from '../services/mechanic-policy.js';
import {
  actor,attachmentIds,attach,choice,field,mediaFields,messageFields,notice,peerId,readRoom,requireActive,requireAssigned,
  type Actor,type Tx,
} from '../services/consultation-policy.js';
import {prepareConsultationMedia} from '../services/consultation-media.js';
import {consultationIceServers,turnIsConfigured} from '../services/consultation-turn.js';

export const consultationCommunications=Router();
const router=consultationCommunications;
const consultationId=(value:unknown)=>String(value);
const openCalls=['RINGING','ACTIVE'];
const callFields={id:true,callerId:true,kind:true,status:true,createdAt:true,answeredAt:true,endedAt:true} as const;
let activeProbes=0;

router.post('/media',async(req,res)=>{
  const who=await actor(res);
  const recent=await prisma.consultationMedia.count({where:{uploaderId:who.id,createdAt:{gte:new Date(Date.now()-60_000)}}});
  if(recent>=8||activeProbes>=4)fail(429,'Wait briefly before uploading more media.');
  activeProbes++;
  try {
    const media=await prepareConsultationMedia(req.body?.mime,req.body?.base64);
    const data=await prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${who.id} FOR NO KEY UPDATE`;
      if(await tx.consultationMedia.count({where:{uploaderId:who.id,consultationId:null}})>=12)
        fail(429,'Use your pending attachments or wait for them to expire.');
      return tx.consultationMedia.create({data:{uploaderId:who.id,...media},select:mediaFields});
    });
    res.status(201).json({success:true,media:data});
  } finally {activeProbes--;}
});

async function canReadMedia(who:Actor,id:string){
  const room=await readRoom(prisma,id,who,'invite');
  if(who.role==='CUSTOMER'||room.request?.mechanicId===who.id)return true;
  if(room.status!=='MATCHING'||room.expiresAt.getTime()<=Date.now())fail(404,'Attachment not found.');
  const invite=await prisma.consultationInvitation.findUnique({
    where:{consultationId_mechanicId:{consultationId:id,mechanicId:who.id}},select:{status:true},
  });
  if(!['INVITED','ACCEPTED'].includes(invite?.status??''))fail(404,'Attachment not found.');
  return false;
}

async function sendMedia(res:Response,id:string,mediaId:string,conversation:boolean){
  const media=await prisma.consultationMedia.findFirst({where:{
    id:mediaId,consultationId:id,...(conversation?{}:{messageId:null}),
  },select:{mime:true,bytes:true}});
  if(!media)fail(404,'Attachment not found.');
  res.set('X-Content-Type-Options','nosniff');
  res.json({success:true,mime:media.mime,base64:Buffer.from(media.bytes).toString('base64')});
}

router.get('/:id/media/:mediaId',async(req,res)=>{
  const who=await actor(res),id=String(req.params.id);
  const privateAccess=await canReadMedia(who,id);
  await sendMedia(res,id,String(req.params.mediaId),privateAccess);
});

async function handoff(who:Actor,id:string){
  const row=await prisma.consultationHandoff.findFirst({
    where:{requestId:id,request:who.role==='CUSTOMER'?{customerId:who.id}
      :{mechanicId:who.id,status:{in:['ACCEPTED','IN_PROGRESS','COMPLETED']}}},
    select:{consultation:{select:{id:true,category:true,description:true,report:true,
      attachments:{where:{messageId:null},select:mediaFields}}}},
  });
  if(!row)fail(404,'Consultation handoff not found.');
  return row.consultation;
}
router.get('/handoff/:requestId',async(req,res)=>{
  const who=await actor(res);
  const {id:_,...context}=await handoff(who,String(req.params.requestId));
  res.json({success:true,context});
});
router.get('/handoff/:requestId/media/:mediaId',async(req,res)=>{
  const who=await actor(res);
  const context=await handoff(who,String(req.params.requestId));
  await sendMedia(res,context.id,String(req.params.mediaId),false);
});

router.get('/:id/messages',async(req,res)=>{
  const who=await actor(res),id=String(req.params.id);
  const room=await readRoom(prisma,id,who);requireAssigned(room);
  const before=typeof req.query.before==='string'?req.query.before:undefined;
  if(before&&!(await prisma.consultationMessage.findFirst({where:{id:before,consultationId:id},select:{id:true}})))
    fail(400,'Invalid message cursor.');
  const rows=await prisma.consultationMessage.findMany({where:{consultationId:id},select:messageFields,
    orderBy:[{createdAt:'desc'},{id:'desc'}],take:51,...(before?{cursor:{id:before},skip:1}:{}),
  });
  const messages=rows.slice(0,50).reverse();
  res.json({success:true,messages,next:rows.length>50?messages[0]?.id:null});
});

router.post('/:id/messages',async(req,res)=>{
  const who=await actor(res),id=String(req.params.id);
  const body=field(req.body?.body??'',0,3000),clientKey=field(req.body?.clientKey,8,80);
  const ids=attachmentIds(req.body?.mediaIds);
  if(!body&&!ids.length)fail(400,'Write a message or attach media.');
  const message=await prisma.$transaction(async tx=>{
    const room=await readRoom(tx,id,who,'private',true);
    const previous=await tx.consultationMessage.findUnique({
      where:{consultationId_senderId_clientKey:{consultationId:id,senderId:who.id,clientKey}},select:messageFields,
    });
    if(previous){
      const prior=new Set(previous.attachments.map(a=>a.id));
      if(previous.body!==body||prior.size!==ids.length||ids.some(mediaId=>!prior.has(mediaId)))fail(409,'Message key already used.');
      return previous;
    }
    requireActive(room);
    if(await tx.consultationMessage.count({where:{consultationId:id,senderId:who.id,createdAt:{gte:new Date(Date.now()-60_000)}}})>=20)
      fail(429,'Wait before sending another message.');
    const created=await tx.consultationMessage.create({data:{consultationId:id,senderId:who.id,clientKey,body},select:{id:true}});
    await attach(tx,ids,who.id,id,created.id);
    await notice(tx,peerId(room,who)!,'MESSAGE',who.id);
    return tx.consultationMessage.findUniqueOrThrow({where:{id:created.id},select:messageFields});
  });
  res.status(201).json({success:true,message});
});

router.post('/:id/presence',async(req,res)=>{
  const who=await actor(res),id=String(req.params.id);
  const typing=req.body?.typing===true;
  const delivered=attachmentIds(req.body?.delivered,50);
  const read=attachmentIds(req.body?.read,50);
  await prisma.$transaction(async tx=>{
    const room=await readRoom(tx,id,who);
    requireActive(room);
    const now=new Date();
    const presence={seenAt:now,typingUntil:typing?new Date(now.getTime()+5000):null};
    await tx.consultationPresence.upsert({
      where:{consultationId_userId:{consultationId:id,userId:who.id}},
      create:{consultationId:id,userId:who.id,...presence},update:presence,
    });
    if(delivered.length||read.length)await tx.consultationMessage.updateMany({
      where:{id:{in:[...delivered,...read]},consultationId:id,senderId:{not:who.id},deliveredAt:null},
      data:{deliveredAt:now},
    });
    if(read.length)await tx.consultationMessage.updateMany({
      where:{id:{in:read},consultationId:id,senderId:{not:who.id},readAt:null},data:{readAt:now},
    });
  });
  res.json({success:true});
});

function iceServers(who:Actor){
  if (process.env.MOTEXA_REQUIRE_TURN==='true'&&!turnIsConfigured()) {
    fail(503,'Consultation calls are temporarily unavailable.');
  }
  return consultationIceServers(who.id);
}
router.get('/:id/calls/config',async(req,res)=>{
  const who=await actor(res);
  requireActive(await readRoom(prisma,String(req.params.id),who));
  const servers=iceServers(who);
  res.set('Cache-Control','private, no-store').json({success:true,iceServers:servers,
    relayConfigured:servers.some(server=>server.urls.some(url=>/^turns?:/.test(url)))});
});
router.get('/:id/calls',async(req,res)=>{
  const who=await actor(res),id=String(req.params.id);
  requireAssigned(await readRoom(prisma,id,who));
  const before=typeof req.query.before==='string'?req.query.before:undefined;
  if(before&&!(await prisma.consultationCall.findFirst({where:{id:before,consultationId:id},select:{id:true}})))fail(400,'Invalid call cursor.');
  const rows=await prisma.consultationCall.findMany({where:{consultationId:id},orderBy:[{createdAt:'desc'},{id:'desc'}],select:callFields,take:21,
    ...(before?{cursor:{id:before},skip:1}:{}),
  });
  res.json({success:true,calls:rows.slice(0,20),next:rows.length>20?rows[19].id:null});
});
router.post('/:id/calls',async(req,res)=>{
  const who=await actor(res),id=String(req.params.id),kind=choice(req.body?.kind,['AUDIO','VIDEO']);
  const call=await prisma.$transaction(async tx=>{
    const room=await readRoom(tx,id,who,'private',true);requireActive(room);
    iceServers(who);
    const existing=await tx.consultationCall.findFirst({where:{consultationId:id,status:{in:openCalls}},select:callFields});
    if(existing)fail(409,'A call is already open.');
    if(await tx.consultationCall.count({where:{consultationId:id,callerId:who.id,createdAt:{gte:new Date(Date.now()-60_000)}}})>=5)
      fail(429,'Wait before starting another call.');
    const created=await tx.consultationCall.create({data:{consultationId:id,callerId:who.id,kind},select:callFields});
    await notice(tx,peerId(room,who)!,'RINGING',who.id);
    return created;
  });
  res.status(201).json({success:true,call});
});
async function checkedCall(tx:Tx,id:string,callId:string,who:Actor,lock=false){
  const room=await readRoom(tx,id,who,'private',lock);requireAssigned(room);
  const call=await tx.consultationCall.findFirst({where:{id:callId,consultationId:id},select:callFields});
  if(!call)fail(404,'Call not found.');
  return {room,call};
}
router.post('/:id/calls/:callId/action',async(req,res)=>{
  const who=await actor(res),id=String(req.params.id),callId=String(req.params.callId);
  const action=choice(req.body?.action,['ACCEPT','DECLINE','END','FAIL']);
  const call=await prisma.$transaction(async tx=>{
    const {room,call:current}=await checkedCall(tx,id,callId,who,true);
    requireActive(room);
    if(!openCalls.includes(current.status))return current;
    const timed=current.status==='RINGING'&&Date.now()-current.createdAt.getTime()>=45_000;
    if(!timed&&['ACCEPT','DECLINE'].includes(action)&&(current.callerId===who.id||current.status!=='RINGING'))
      fail(409,'Only the receiving participant can answer an incoming call.');
    const status=timed?'MISSED':action==='ACCEPT'?'ACTIVE':action==='DECLINE'?'DECLINED'
      :action==='FAIL'?'FAILED':'ENDED';
    const updated=await tx.consultationCall.updateMany({where:{id:callId,status:current.status},data:{
      status,...(status==='ACTIVE'?{answeredAt:new Date()}:{endedAt:new Date()}),
    }});
    if(updated.count&&status!=='ACTIVE')await tx.consultationSignal.deleteMany({where:{callId}});
    if(updated.count&&status==='MISSED'){
      const receiver=current.callerId===room.customerId?room.request!.mechanicId:room.customerId;
      await notice(tx,receiver,'MISSED',current.callerId);
    }
    return tx.consultationCall.findUniqueOrThrow({where:{id:callId},select:callFields});
  });
  res.json({success:true,call});
});
router.get('/:id/calls/:callId/signals',async(req,res)=>{
  const who=await actor(res),id=String(req.params.id),callId=String(req.params.callId);
  const after=Number(req.query.after??0);
  if(!Number.isInteger(after)||after<0||after>2147483647)fail(400,'Invalid signaling cursor.');
  const {call}=await checkedCall(prisma,id,callId,who);
  const signals=call.status==='ACTIVE'?await prisma.consultationSignal.findMany({where:{
    callId,senderId:{not:who.id},id:{gt:after},
  },orderBy:{id:'asc'},take:100,select:{id:true,type:true,payload:true}}):[];
  res.json({success:true,call,signals});
});
router.post('/:id/calls/:callId/signals',async(req,res)=>{
  const who=await actor(res),id=consultationId(req.params.id),callId=consultationId(req.params.callId);
  const type=choice(req.body?.type,['OFFER','ANSWER','ICE','RESTART']);
  const deliveryId=req.body?.deliveryId;
  if(deliveryId!==undefined&&(typeof deliveryId!=='string'||!/^[a-z0-9-]{12,64}$/.test(deliveryId)))
    fail(400,'Invalid signaling delivery ID.');
  const raw=req.body?.payload;
  const generation=type==='RESTART'?null:field(raw?.generation,8,60);
  if(generation&&!/^[a-zA-Z0-9-]+$/.test(generation))fail(400,'Invalid signaling generation.');
  let payload:Prisma.InputJsonObject={};
  if(type==='OFFER'||type==='ANSWER'){
    const sdp=field(raw?.sdp,5,30000);
    if(!sdp.startsWith('v=0'))fail(400,'Invalid call description.');
    payload={type:type.toLowerCase(),sdp:sdp+'\r\n',generation};
  }
  if(type==='ICE'){
    const candidate=field(raw?.candidate,1,2048);
    const index=raw?.sdpMLineIndex;
    if(index!=null&&(!Number.isInteger(index)||index<0||index>32))fail(400,'Invalid ICE candidate index.');
    if(raw?.sdpMid==null&&index==null)fail(400,'Invalid ICE candidate');
    payload={candidate,generation,sdpMLineIndex:index??null,sdpMid:raw?.sdpMid==null?null:field(raw.sdpMid,1,48),
      usernameFragment:raw?.usernameFragment==null?null:field(raw.usernameFragment,1,128)};
  }
  const storedPayload=deliveryId?{...payload,deliveryId}:payload;
  await prisma.$transaction(async tx=>{
    const {room,call}=await checkedCall(tx,id,callId,who,true);requireActive(room);
    if(call.status!=='ACTIVE')fail(409,'Answer the call before exchanging signals.');
    const caller=call.callerId===who.id;
    if((type==='OFFER'&&!caller)||(['ANSWER','RESTART'].includes(type)&&caller))fail(403,'This participant cannot send that signal.');
    if(deliveryId){
      const previous=await tx.consultationSignal.findFirst({where:{
        callId,senderId:who.id,payload:{path:['deliveryId'],equals:deliveryId},
      },select:{type:true,payload:true}});
      if(previous){
        if(previous.type!==type||!isDeepStrictEqual(previous.payload,storedPayload))fail(409,'Signaling delivery ID already used.');
        return;
      }
    }
    const recent=await tx.consultationSignal.count({where:{callId,senderId:who.id,createdAt:{gte:new Date(Date.now()-60_000)}}});
    if(recent>=180)fail(429,'Too many signaling events.');
    await tx.consultationSignal.create({data:{callId,senderId:who.id,type,payload:storedPayload}});
  });
  res.status(201).json({success:true});
});
