import assert from 'node:assert/strict';
import {once} from 'node:events';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import sharp from 'sharp';
import consultationRoutes from '../dist/routes/consultation.routes.js';
import requestRoutes from '../dist/routes/mechanic-service-requests.routes.js';
import {prisma} from '../dist/prisma.js';

const testTarget=new URL(process.env.DATABASE_URL);
assert.ok(process.env.MOTEXA_ISOLATED_TEST==='1'&&['127.0.0.1','localhost'].includes(testTarget.hostname)
  &&testTarget.port==='55439','Run only against the isolated MOTEXA test database.');

test('both consultation roles, concurrent assignment, private communications and report handoff', {timeout:90_000}, async()=>{
 const ids=[];
 let server,base;
 const app=express();
 app.use('/api/intelligence',express.json(),(await import('../dist/routes/intelligence.routes.js')).default);
 app.use(express.json({limit:'8mb'}));
 app.use('/api/consultations',consultationRoutes);
 app.use('/api/service-requests',requestRoutes);
 const root='/api/consultations';
 async function start(){
  server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  base='http://127.0.0.1:'+server.address().port;
 }
 async function stop(){
  if(!server)return;
  const closed=once(server,'close');server.close();await closed;server=null;
 }
 async function api(user,path,method='GET',body,expected=200){
  const result=await fetch(base+path,{method,headers:{
    'Content-Type':'application/json',...(user?{Authorization:'Bearer '+user.token}:{}),
  },...(body!==undefined?{body:JSON.stringify(body)}:{})});
  const data=await result.json();
  if(expected!=null)assert.equal(result.status,expected,path+' '+JSON.stringify(data));
  return {status:result.status,data,cache:result.headers.get('cache-control')};
 }
 async function user(role,profile){
  const row=await prisma.user.create({data:{role,status:'ACTIVE',fullName:role+' fixture',
    email:randomUUID()+'@consultation.invalid',passwordHash:'unused',...(profile?{mechanicProfile:{create:profile}}:{})}});
  ids.push(row.id);
  return {...row,token:jwt.sign({sessionVersion:0},process.env.JWT_SECRET,{subject:row.id,algorithm:'HS256',expiresIn:'10m'})};
 }
 async function car(owner){
  return prisma.customerVehicle.create({data:{customerId:owner.id,clientVehicleId:randomUUID(),make:'Toyota',model:'Corolla',year:2018,fuel:'PETROL'}});
 }
 const profile={verificationStatus:'VERIFIED',specializations:['PETROL_ENGINES'],offersOnline:true,offersWorkshop:true,offersOnSite:true,submissionVersion:1};
 const description='The engine loses power when moving uphill.';
 const report={diagnosis:'The engine may be losing cylinder compression.',causes:'Several mechanical causes are possible.',
   severity:'HIGH',actions:'Arrange a workshop inspection.',driving:'ASSESSMENT',limitations:'No physical inspection was possible.',outcome:'WORKSHOP'};
 const enable=(who,available=true)=>api(who,root+'/availability','PUT',{available});
 const get=(who,id,expected=200)=>api(who,root+'/'+id,'GET',undefined,expected);
 const respond=(who,id,response='ACCEPTED',expected=200)=>api(who,root+'/'+id+'/respond','POST',{response},expected);
 const select=(who,id,mechanic,expected=200)=>api(who,root+'/'+id+'/select','POST',{mechanicId:mechanic.id},expected);
 const close=(who,id,status='CANCELLED')=>api(who,root+'/'+id+'/close','POST',{status});
 async function draft(owner,vehicle,opts={},expected=201){
  return api(owner,root,'POST',{clientKey:randomUUID(),vehicleId:vehicle.id,category:'ENGINE',
    specialization:'PETROL_ENGINES',description,...opts},expected);
 }
 try{
  await start();
  const c1=await user('CUSTOMER'),c2=await user('CUSTOMER'),outsider=await user('CUSTOMER');
  const v1=await car(c1),v2=await car(c2);
  const eligible=[];
  for(let index=0;index<7;index++){
    const mechanic=await user('MECHANIC',{...profile,yearsOfExperience:10-index});
    eligible.push(mechanic);
    await enable(mechanic);
  }
  const [m1,m2,m3,...others]=eligible;
  const wrong=await user('MECHANIC',{...profile,specializations:['SUSPENSION'],yearsOfExperience:20});
  const failed=await user('MECHANIC',{...profile,yearsOfExperience:20});
  const unverified=await user('MECHANIC',{...profile,verificationStatus:'PENDING',yearsOfExperience:20});
  const occupied=await user('MECHANIC',{...profile,yearsOfExperience:20});
  for(const mechanic of [wrong,failed,occupied])await enable(mechanic);
  await api(unverified,root+'/availability','PUT',{available:true},403);
  const failedProfile=await prisma.mechanicProfile.findUnique({where:{userId:failed.id}});
  await prisma.mechanicTest.create({data:{profileId:failedProfile.id,submissionVersion:1,attempt:1,
    assignedById:'fixture',assessment:'FAILED',submittedAt:new Date(),reviewedAt:new Date()}});
  await prisma.serviceRequest.create({data:{customerId:outsider.id,mechanicId:occupied.id,mode:'ON_SITE',
    title:'Occupied',description:'Conflicting active mobile service.',vehicle:'Toyota',contactNumber:'',
    clientRequestId:randomUUID(),status:'IN_PROGRESS'}});

  await api(null,root+'/feed','GET',undefined,401);
  await draft(c1,v2,{},404);
  await api(c1,root+'/media','POST',{mime:'image/png',base64:Buffer.from('not a valid image').toString('base64')},400);
  const photo=(await sharp({create:{width:160,height:160,channels:3,background:'#654321'}}).jpeg().toBuffer()).toString('base64');
  const photoId=(await api(c1,root+'/media','POST',{mime:'image/jpeg',base64:photo},201)).data.media.id;
  await draft(c2,v2,{mediaIds:[photoId]},400);
  const key=randomUUID();
  const id1=(await draft(c1,v1,{clientKey:key,mediaIds:[photoId]})).data.id;
  assert.equal((await draft(c1,v1,{clientKey:key,mediaIds:[photoId]})).data.id,id1);
  await draft(c1,v1,{},409);
  const id2=(await draft(c2,v2)).data.id;
  const invited=await prisma.consultationInvitation.findMany({where:{consultationId:id1}});
  assert.deepEqual(new Set(invited.map(item=>item.mechanicId)),new Set(eligible.slice(0,5).map(item=>item.id)));
  for(const who of [wrong,failed,unverified,occupied,others[2]]){
   if(who===unverified)await get(who,id1,403);else await get(who,id1,404);
  }
  const preview=await get(m1,id1);
  assert.equal(preview.cache,'private, no-store');
  assert.equal(preview.data.room.customer,null);
  assert.equal(preview.data.room.vehicleId,null);
  assert.equal(preview.data.room.description,description);
  const mediaPath=root+'/'+id1+'/media/'+photoId;
  assert.equal((await api(m1,mediaPath)).data.mime,'image/jpeg');
  await api(outsider,mediaPath,'GET',undefined,404);
  await api(m1,root+'/'+id1+'/messages','GET',undefined,404);
  await select(c1,id1,m1,409);
  await Promise.all([respond(m1,id1),respond(m2,id1),respond(m1,id2),respond(m3,id1,'DECLINED')]);
  assert.equal((await get(c1,id1)).data.room.profiles.length,2);
  assert.equal((await get(m2,id1)).data.room.invitation,'ACCEPTED');

  const assignments=await Promise.all([select(c1,id1,m1,null),select(c2,id2,m1,null)]);
  assert.deepEqual(assignments.map(item=>item.status).sort(),[200,409]);
  const c=assignments[0].status===200?c1:c2;
  const id=c===c1?id1:id2;
  const requestId=assignments.find(item=>item.status===200).data.requestId;
  await select(c,id,m1);
  if(c===c1){
   assert.equal((await get(m2,id)).data.room.invitation,'CLOSED');
   await api(m2,mediaPath,'GET',undefined,404);
  }
  await api(m1,'/api/service-requests/'+requestId+'/action','POST',{action:'COMPLETE',version:0},409);
  await api(c,root+'/'+id+'/report','POST',report,403);
  await api(m1,root+'/'+id+'/report','POST',{...report,diagnosis:''},400);
  await api(outsider,root+'/'+id+'/messages','POST',{body:'Unauthorized',clientKey:randomUUID()},404);

  const messagePath=root+'/'+id+'/messages';
  const message={body:'Could you send more details?',clientKey:randomUUID()};
  const [original,retry]=await Promise.all([
    api(m1,messagePath,'POST',message,201),
    api(m1,messagePath,'POST',message,201),
  ]);
  const first=original.data.message;
  assert.equal(retry.data.message.id,first.id);
  assert.equal(await prisma.consultationMessage.count({where:{consultationId:id,clientKey:message.clientKey}}),1);
  assert.equal((await api(m1,messagePath,'POST',message,201)).data.message.id,first.id);
  await api(m1,messagePath,'POST',{...message,body:'Conflict'},409);
  const inbox=(await api(c,root+'/feed')).data;
  assert.equal(inbox.unread[id],1);
  const replyMedia=(await api(c,root+'/media','POST',{mime:'image/jpeg',base64:photo},201)).data.media;
  const reply=(await api(c,messagePath,'POST',{body:'Here is the dashboard.',clientKey:randomUUID(),mediaIds:[replyMedia.id]},201)).data.message;
  assert.equal(reply.attachments[0].id,replyMedia.id);
  await api(c,root+'/'+id+'/presence','POST',{typing:true,delivered:[first.id],read:[first.id]});
  assert.equal((await get(m1,id)).data.room.typing,true);
  assert.ok((await api(m1,messagePath)).data.messages[0].readAt);
  assert.ok((await api(m1,root+'/'+id+'/media/'+replyMedia.id)).data.base64);

  const calls=root+'/'+id+'/calls';
  const init=(await api(c,calls,'POST',{kind:'VIDEO'},201)).data.call;
  await api(m1,calls,'POST',{kind:'AUDIO'},409);
  await api(c,calls+'/'+init.id+'/action','POST',{action:'ACCEPT'},409);
  await api(outsider,calls+'/'+init.id+'/signals','GET',undefined,404);
  await api(m1,calls+'/'+init.id+'/action','POST',{action:'ACCEPT'});
  const signal={type:'OFFER',payload:{sdp:'v=0\r\ns=-',generation:randomUUID()}};
  await api(m1,calls+'/'+init.id+'/signals','POST',signal,403);
  await api(c,calls+'/'+init.id+'/signals','POST',signal,201);
  const received=(await api(m1,calls+'/'+init.id+'/signals')).data.signals;
  assert.equal(received[0].payload.generation,signal.payload.generation);
  await api(m1,root+'/'+id+'/report','POST',report,409);
  await api(m1,calls+'/'+init.id+'/action','POST',{action:'END'});
  assert.equal((await api(c,calls)).data.calls[0].status,'ENDED');
  assert.equal(await prisma.consultationSignal.count({where:{callId:init.id}}),0);
  const rejected=(await api(m1,calls,'POST',{kind:'AUDIO'},201)).data.call;
  await api(c,calls+'/'+rejected.id+'/action','POST',{action:'DECLINE'});
  const missed=(await api(c,calls,'POST',{kind:'AUDIO'},201)).data.call;
  await prisma.consultationCall.update({where:{id:missed.id},data:{createdAt:new Date(Date.now()-46_000)}});
  assert.equal((await api(m1,calls+'/'+missed.id+'/action','POST',{action:'ACCEPT'})).data.call.status,'MISSED');

  await stop();await start();
  assert.equal((await api(c,messagePath)).data.messages.length,2);
  assert.equal((await get(c,id)).data.room.status,'ACTIVE');
  const closingMessage={body:'Final observation',clientKey:randomUUID()};
  const [send]=await Promise.all([
    api(c,messagePath,'POST',closingMessage,null),
    api(m1,root+'/'+id+'/report','POST',report,200),
  ]);
  assert.ok([201,409].includes(send.status));
  assert.equal(await prisma.consultationMessage.count({where:{consultationId:id,clientKey:closingMessage.clientKey}}),
    send.status===201?1:0);
  if(send.status===201)
    assert.equal((await api(c,messagePath,'POST',closingMessage,201)).data.message.id,send.data.message.id);
  const completed=(await get(c,id)).data.room;
  assert.equal(completed.status,'COMPLETED');
  assert.equal(completed.report.vehicle.make,'Toyota');
  assert.equal(completed.report.description,description);
  assert.equal((await prisma.serviceRequest.findUniqueOrThrow({where:{id:requestId}})).status,'COMPLETED');
  await api(m1,messagePath,'POST',{body:'Closed',clientKey:randomUUID()},409);
  await api(c,root+'/'+id+'/review','POST',{rating:5,feedback:'Thorough and professional'});
  await api(c,root+'/'+id+'/review','POST',{rating:5,feedback:'Duplicate'},409);
  const workshop=(await api(c,'/api/service-requests','POST',{
    vehicleId:c===c1?v1.id:v2.id,mechanicId:m1.id,mode:'WORKSHOP',title:'Engine workshop inspection',
    description,vehicle:'Toyota Corolla',contactNumber:'0590000000',clientRequestId:randomUUID(),consultationSourceId:id,
  },201)).data.request;
  await api(m1,root+'/handoff/'+workshop.id,'GET',undefined,404);
  await api(m1,'/api/service-requests/'+workshop.id+'/action','POST',{action:'ACCEPT',version:workshop.version});
  assert.equal((await api(m1,root+'/handoff/'+workshop.id)).data.context.report.outcome,'WORKSHOP');
  await api(outsider,root+'/handoff/'+workshop.id,'GET',undefined,404);
  await close(c===c1?c2:c1,c===c1?id2:id1);
  const diagnosticVehicle=await car(c);
  const diagnostic=await prisma.intelligenceCase.create({data:{ownerId:c.id,vehicleId:diagnosticVehicle.id,
    vehicleSnapshot:{make:'Toyota',model:'Corolla',year:2018,fuel:'PETROL'}}});
  const turn=await prisma.intelligenceTurn.create({data:{caseId:diagnostic.id,revision:0,language:'en',
    message:'Synthetic observation',status:'COMPLETE',report:{language:'en',generation:'rules',
      safety:{level:'MONITOR'},reportedSymptoms:['Synthetic observation'],possibleCauses:[]}}});
  const intelligence='/api/intelligence';
  const offer=intelligence+'/cases/'+diagnostic.id+'/handoffs';
  const share={turnId:turn.id,mode:'WORKSHOP',consent:true};
  const shared=intelligence+'/handoffs/service/'+workshop.id;
  await api(outsider,intelligence+'/cases/'+diagnostic.id,'GET',undefined,404);
  await api(outsider,offer,'POST',share,404);
  await api(c,offer,'POST',{...share,consent:false},400);
  assert.equal(await prisma.intelligenceHandoff.count({where:{turnId:turn.id}}),0);
  assert.equal((await api(m1,shared)).data.handoff,null);
  const {id:handoffId}=(await api(c,offer,'POST',share,201)).data.handoff;
  assert.equal((await api(m1,shared)).data.handoff,null,'Consent alone does not attach a report');
  const {attachHandoff}=await import('../dist/intelligence/service-handoff.js');
  await prisma.$transaction(tx=>attachHandoff(tx,handoffId,c.id,diagnosticVehicle.id,'WORKSHOP',{requestId:workshop.id}));
  assert.equal((await api(m1,shared)).data.handoff.symptoms,'Synthetic observation');
  assert.equal((await api(m2,shared)).data.handoff,null);
  await prisma.mechanicProfile.update({where:{userId:m1.id},data:{verificationStatus:'SUSPENDED'}});
  assert.equal((await api(m1,shared)).data.handoff,null);
  await prisma.mechanicProfile.update({where:{userId:m1.id},data:{verificationStatus:'VERIFIED'}});
  await prisma.serviceRequest.update({where:{id:workshop.id},data:{status:'CANCELLED'}});
  assert.equal((await api(m1,shared)).data.handoff,null);
  await prisma.customerVehicle.update({where:{id:diagnosticVehicle.id},data:{archivedAt:new Date()}});
  await api(c,offer,'POST',share,409);
  await prisma.intelligenceCase.delete({where:{id:diagnostic.id}});
  const expired=(await draft(c1,v1,{category:'UNKNOWN',specialization:null})).data.id;
  await prisma.consultation.update({where:{id:expired},data:{expiresAt:new Date(Date.now()-1000)}});
  await select(c1,expired,m1,409);
  assert.equal((await get(c1,expired)).data.room.status,'EXPIRED');

  const direct=(owner,mechanic,expected,vehicleId)=>api(owner,root+'/direct-chat','POST',{mechanicId:mechanic.id,vehicleId},expected);
  await direct(m2,m3,403);
  await direct(c1,unverified,409);
  await direct(c1,occupied,409);
  await direct(c1,m2,400,v2.id);
  const opens=await Promise.all([direct(c1,m2,null),direct(c1,m2,null)]);
  assert.deepEqual(opens.map(item=>item.status).sort(),[200,201]);
  const chatId=opens[0].data.id;
  assert.equal(opens[1].data.id,chatId);
  assert.equal((await get(m2,chatId)).data.room.status,'ACTIVE');
  await get(outsider,chatId,404);
  await direct(c1,m3,409);
  const fresh=await api(c1,root+'/'+chatId+'/messages','POST',{body:'The private chat is open.',clientKey:randomUUID()},201);
  await api(m2,root+'/'+chatId+'/messages','POST',{body:'I can see your message.',clientKey:randomUUID()},201);
  const directFeed=(await api(m2,root+'/feed')).data;
  const card=directFeed.current.find(item=>item.id===chatId);
  assert.equal(card.peerName,c1.fullName);
  assert.equal(card.lastMessage.body,'I can see your message.');
  assert.equal(directFeed.unread[chatId],1);
  assert.equal((await api(c1,root+'/'+chatId+'/messages')).data.messages[0].id,fresh.data.message.id);
  const pcm=Buffer.alloc(44+16000);
  pcm.write('RIFF',0);pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVEfmt ',8);
  pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);
  pcm.writeUInt32LE(16000,24);pcm.writeUInt32LE(32000,28);pcm.writeUInt16LE(2,32);pcm.writeUInt16LE(16,34);
  pcm.write('data',36);pcm.writeUInt32LE(pcm.length-44,40);
  const pdf=Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Count 0 /Kids [] >>\nendobj\n%%EOF\n');
  const validator=process.env.MOTEXA_FFPROBE_PATH;
  delete process.env.MOTEXA_FFPROBE_PATH;
  let audio,document;
  try{
   await api(c1,root+'/media','POST',{mime:'application/pdf',base64:pcm.toString('base64')},400);
   await api(c1,root+'/media','POST',{mime:'audio/wav',base64:pcm.subarray(0,44).toString('base64')},400);
   audio=(await api(c1,root+'/media','POST',{mime:'audio/wav',base64:pcm.toString('base64')},201)).data.media;
   document=(await api(c1,root+'/media','POST',{mime:'application/pdf',base64:pdf.toString('base64')},201)).data.media;
  }finally{
   if(validator!==undefined)process.env.MOTEXA_FFPROBE_PATH=validator;
  }
  assert.equal(audio.duration,.5);
  const attached=await api(c1,root+'/'+chatId+'/messages','POST',{clientKey:randomUUID(),mediaIds:[audio.id,document.id]},201);
  assert.deepEqual(new Set(attached.data.message.attachments.map(media=>media.mime)),new Set(['audio/wav','application/pdf']));
  for(const [item,bytes] of [[audio,pcm],[document,pdf]]){
   const download=root+'/'+chatId+'/media/'+item.id;
   assert.deepEqual(Buffer.from((await api(m2,download)).data.base64,'base64'),bytes);
   await api(outsider,download,'GET',undefined,404);
  }
  const ringing=(await api(c1,root+'/'+chatId+'/calls','POST',{kind:'AUDIO'},201)).data.call;
  assert.deepEqual((await api(m2,root+'/feed')).data.incomingCall,{id:ringing.id,consultationId:chatId,kind:'AUDIO'});
  assert.equal((await api(c1,root+'/feed')).data.incomingCall,null);
  assert.equal((await api(outsider,root+'/feed')).data.incomingCall,null);
  await api(m2,root+'/'+chatId+'/calls/'+ringing.id+'/action','POST',{action:'ACCEPT'});
  assert.equal((await api(m2,root+'/feed')).data.incomingCall,null);
  await api(c1,root+'/'+chatId+'/calls/'+ringing.id+'/action','POST',{action:'END'});
  await close(c1,chatId);
  const pending=(await draft(c2,v2,{directMechanicId:m3.id})).data.id;
  assert.equal((await direct(c2,m3,200)).data.id,pending);
  assert.equal((await get(m3,pending)).data.room.status,'ACTIVE');
 }finally{
  await stop();
  await prisma.consultationHandoff.deleteMany({where:{consultation:{customerId:{in:ids}}}});
  await prisma.consultation.deleteMany({where:{customerId:{in:ids}}});
  await prisma.serviceRequest.deleteMany({where:{customerId:{in:ids}}});
  await prisma.auditLog.deleteMany({where:{actorId:{in:ids}}});
  await prisma.user.deleteMany({where:{id:{in:ids}}});
  await prisma.$disconnect();
 }
});
