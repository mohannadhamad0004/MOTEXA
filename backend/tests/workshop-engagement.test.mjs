import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {test} from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import {prisma} from '../dist/prisma.js';
import requests from '../dist/routes/mechanic-service-requests.routes.js';
import customer from '../dist/routes/customer.routes.js';
import mechanics from '../dist/routes/mechanics.routes.js';
import workshop from '../dist/routes/workshop.routes.js';

const target=new URL(process.env.DATABASE_URL);
assert.ok(process.env.MOTEXA_ISOLATED_TEST==='1'&&target.hostname==='127.0.0.1'&&target.port==='55439'
 &&target.pathname==='/motexa','This test requires the isolated MOTEXA test database.');

test('workshop expiry, private messages, review, customer inbox and approved profile',async()=>{
 const app=express();app.use(express.json());app.use('/requests',requests);app.use('/customer',customer);app.use('/mechanics',mechanics);app.use('/workshop',workshop);
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port, ids=[];
 async function account(role,profile){
  const user=await prisma.user.create({data:{role,fullName:'Workshop fixture',status:'ACTIVE',email:randomUUID()+'@fixture.invalid',
    passwordHash:'fixture',...(profile?{mechanicProfile:{create:profile}}:{})}});
  ids.push(user.id);
  return {...user,token:jwt.sign({sessionVersion:0},process.env.JWT_SECRET,{subject:user.id,expiresIn:'10m'})};
 }
 async function api(user,path,method='GET',body,expected=200){
  const response=await fetch(url+path,{method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+user.token},
   ...(body?{body:JSON.stringify(body)}:{})});
  const json=await response.json();assert.equal(response.status,expected,path+' '+JSON.stringify(json));return json;
 }
 try{
  const owner=await account('CUSTOMER'), outsider=await account('CUSTOMER');
  const mechanic=await account('MECHANIC',{verificationStatus:'VERIFIED',offersWorkshop:true,workshopLatitude:32.221,workshopLongitude:35.254,specializations:['PETROL_ENGINES']});
  const draft={mode:'WORKSHOP',title:'Workshop follow-up',description:'Inspect a noise at idle',vehicle:'Toyota Corolla',
   contactNumber:'0590000000',mechanicId:mechanic.id};
  const request=async()=> (await api(owner,'/requests','POST',{...draft,clientRequestId:randomUUID()},201)).request;
  const action=async(row,action,expected=200)=>api(mechanic,'/requests/'+row.id+'/action','POST',{action,version:row.version},expected);
  const expiring=await request();assert.ok(Date.parse(expiring.responseExpiresAt)>Date.now());
  await prisma.serviceRequest.update({where:{id:expiring.id},data:{responseExpiresAt:new Date(Date.now()-1000)}});
  await action(expiring,'ACCEPT',409);
  assert.equal((await prisma.serviceRequest.findUniqueOrThrow({where:{id:expiring.id}})).status,'CANCELLED');
  assert.equal((await api(owner,'/requests/customer')).requests.find(row=>row.id===expiring.id).status,'EXPIRED');
  const expired=(await api(owner,'/customer/notifications')).notifications.find(row=>row.kind==='SERVICE_REQUEST_EXPIRED');
  assert.equal(expired.serviceRequestId,expiring.id);
  await api(outsider,'/customer/notifications/'+expired.id+'/read','POST',{});
  assert.equal((await prisma.notification.findUniqueOrThrow({where:{id:expired.id}})).readAt,null);
  await api(owner,'/customer/notifications/'+expired.id+'/read','POST',{});
  assert.ok((await prisma.notification.findUniqueOrThrow({where:{id:expired.id}})).readAt);

  let booked=await request();
  const path='/requests/'+booked.id;
  await api(owner,path+'/messages','GET',null,409);
  booked=(await action(booked,'ACCEPT')).request;
  await api(outsider,path+'/messages','GET',null,404);
  await api(owner,path+'/messages','POST',{body:'I will arrive in ten minutes.'},201);
  await api(mechanic,path+'/messages','POST',{body:'Your appointment is ready.'},201);
  assert.equal((await api(owner,path+'/messages')).messages.length,2);
  await api(owner,path+'/review','POST',{rating:5,feedback:'Great service.'},409);
  booked=(await action(booked,'START')).request;
  await action(booked,'COMPLETE');
  await api(owner,path+'/messages','POST',{body:'Cannot send after completion.'},409);
  await api(owner,path+'/review','POST',{rating:5,feedback:'Great service.'},201);
  await api(owner,path+'/review','POST',{rating:3,feedback:'Duplicate.'},409);
  assert.equal((await api(owner,'/customer/mechanics/'+mechanic.id+'?mode=WORKSHOP')).mechanic.rating,5);

  let guided=await request();
  guided=(await action(guided,'ACCEPT')).request;
  const repairPath='/requests/'+guided.id+'/repair';
  await api(outsider,repairPath,'GET',null,404);
  const step=async (by,action,body={},expected=200)=>{
   const current=await api(by,repairPath);
   return api(by,repairPath,'POST',{action,version:current.version,...body},expected);
  };
  await step(mechanic,'BEGIN',{},409);
  const journey='/workshop/requests/'+guided.id;
  const previousIds=process.env.NODE_ENV;
  try {
   process.env.NODE_ENV='production';
   await api(owner,journey+'/test-arrive','POST',{},404);
   process.env.NODE_ENV='development';
   await api(outsider,journey+'/test-arrive','POST',{},404);
   assert.equal((await api(owner,journey)).indoorAvailable,true);
   const live=await api(owner,journey+'/start','POST',{sharing:true,indoor:true});
   const fix={session:live.session,sequence:1,latitude:32.22,longitude:35.253,accuracy:10,capturedAt:Date.now(),indoor:true};
   await api(owner,journey+'/point','POST',fix);
   assert.equal((await api(mechanic,journey)).location.longitude,fix.longitude);
   await api(owner,journey+'/point','POST',fix);
   await api(owner,journey+'/point','POST',{...fix,longitude:35.252},409);
   await api(owner,journey+'/test-arrive','POST',{});
   await api(owner,journey+'/test-arrive','POST',{});
   assert.equal((await api(mechanic,journey)).state,'ARRIVED');
   assert.equal(await prisma.notification.count({where:{serviceRequestId:guided.id,kind:'WORKSHOP_CUSTOMER_ARRIVED'}}),1);
  } finally {
   if(previousIds===undefined)delete process.env.NODE_ENV;
   else process.env.NODE_ENV=previousIds;
  }
  await step(mechanic,'BEGIN');
  guided=(await api(owner,'/requests/customer')).requests.find(row=>row.id===guided.id);
  await action(guided,'COMPLETE',409);
  await step(mechanic,'PROPOSE',{diagnosis:'Loose electrical connector',proposal:'Secure and retest the connector'});
  await step(mechanic,'APPROVE',{},409);
  await step(owner,'APPROVE');
  await step(mechanic,'START_REPAIR');
  await step(mechanic,'PROGRESS',{progress:55,progressNote:'Connector secured'});
  await step(mechanic,'PROGRESS',{progress:30,progressNote:'Invalid regression'},400);
  await step(mechanic,'FINISH');
  assert.equal((await api(owner,repairPath)).repair.stage,'AWAITING_COMPLETION');
  await step(owner,'CONFIRM');
  assert.equal((await api(owner,repairPath)).status,'COMPLETED');
  await api(owner,'/requests/'+guided.id+'/review','POST',{rating:5,feedback:'Repair confirmed.'},201);
  assert.equal((await api(owner,'/requests/customer')).requests.find(row=>row.id===guided.id).status,'COMPLETED');

  await api(mechanic,'/mechanics/me/service-profile','PATCH',{
    experienceSummary:'Servicing petrol engines and diagnostics.',phoneNumber:'0590000000',coverageAreas:[],
  });
  await api(mechanic,'/mechanics/me/service-profile','PATCH',{verificationStatus:'SUSPENDED'},400);
  assert.equal((await prisma.mechanicProfile.findUniqueOrThrow({where:{userId:mechanic.id}})).verificationStatus,'VERIFIED');
 }finally{
  const closed=once(server,'close');server.close();await closed;
  await prisma.serviceRequest.deleteMany({where:{customerId:{in:ids}}});
  await prisma.auditLog.deleteMany({where:{actorId:{in:ids}}});
  await prisma.user.deleteMany({where:{id:{in:ids}}});
  await prisma.$disconnect();
 }
});
