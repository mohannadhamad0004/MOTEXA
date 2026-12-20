import 'dotenv/config';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {test} from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import sharp from 'sharp';
import mobileRoutes from '../dist/routes/mobile-service.routes.js';
import legacyRoutes from '../dist/routes/mechanic-service-requests.routes.js';
import workflowRoutes from '../dist/routes/mechanic-workflow.routes.js';
import customerRoutes from '../dist/routes/customer.routes.js';
import {prisma} from '../dist/prisma.js';

test('both roles complete a persisted mobile repair and enforce ownership, eligibility and travel privacy', {timeout:90_000}, async () => {
 const app=express();
 app.use(express.json({limit:'8mb'}));
 app.use('/mobile',mobileRoutes);
 app.use('/requests',legacyRoutes);
 app.use('/workflow',workflowRoutes);
 app.use('/customer',customerRoutes);
 app.use('/mechanics',(await import('../dist/routes/mechanics.routes.js')).default);
 let server,base;
 const ids=[];
 async function start(){
  server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  base='http://127.0.0.1:'+server.address().port;
 }
 async function stop(){
  if(!server)return;
  const closed=once(server,'close');
  server.close();
  await closed;
  server=undefined;
 }
 async function user(role,profile){
  const row=await prisma.user.create({data:{
   role,status:'ACTIVE',fullName:role+' fixture',email:randomUUID()+'@mobile.invalid',passwordHash:'unused',
   ...(profile?{mechanicProfile:{create:profile}}:{}),
  }});
  ids.push(row.id);
  return {...row,token:jwt.sign({sessionVersion:0},process.env.JWT_SECRET,{subject:row.id,algorithm:'HS256',expiresIn:'10m'})};
 }
 async function api(who,path,method='GET',body){
  const response=await fetch(base+path,{
   method,headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.token}:{})},
   ...(body===undefined?{}:{body:JSON.stringify(body)}),
  });
  return {status:response.status,body:await response.json(),cache:response.headers.get('cache-control')};
 }
 const location={latitude:32.22,longitude:35.26};
 const roadsideFix={latitude:32.225,longitude:35.26};
 const specialization='PETROL_ENGINES';
 const profile={offersOnSite:true,offersOnline:true,offersWorkshop:true,verificationStatus:'VERIFIED',specializations:[specialization]};
 const service='/mobile/requests';
 const search={specialization,destination:location};
 const available=(who,on=true)=>api(who,'/mobile/availability','PUT',{available:on,position:location});
 const details=(who,id)=>api(who,service+'/'+id);
 const action=(who,request,name,data={})=>api(who,service+'/'+request.id+'/action','POST',{version:request.version,action:name,...data});
 const track=(who,request,name,data={})=>api(who,service+'/'+request.id+'/tracking/'+name,'POST',data);
 async function step(who,request,name,expected,data){
  const result=await action(who,request,name,data);
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.equal(result.body.request.stage,expected);
  return result.body.request;
 }
 try {
  await start();
  const customer=await user('CUSTOMER'), outsider=await user('CUSTOMER');
  const mechanic=await user('MECHANIC',profile), alternate=await user('MECHANIC',profile);
  const wrong=await user('MECHANIC',{...profile,specializations:['SUSPENSION']});
  const unverified=await user('MECHANIC',{...profile,verificationStatus:'PENDING'});
  const photo=(await sharp({create:{width:160,height:160,channels:3,background:'#aa5500'}}).jpeg().toBuffer()).toString('base64');
  const vehicle=await api(customer,'/customer/vehicles','POST',{clientVehicleId:randomUUID(),make:'Toyota',model:'Corolla',year:2018,fuel:'PETROL'});
  assert.equal(vehicle.status,201,JSON.stringify(vehicle.body));
  const vehicleId=vehicle.body.vehicle.id;
  const otherVehicle=await prisma.customerVehicle.create({data:{customerId:outsider.id,clientVehicleId:randomUUID(),make:'Kia',model:'Rio',year:2018,fuel:'PETROL'}});
  assert.equal((await api(null,'/mobile/mechanics/search','POST',search)).status,401);
  assert.equal((await available(customer)).status,403);
  assert.equal((await available(unverified)).status,403);
  for(const who of [mechanic,alternate,wrong]) assert.equal((await available(who)).status,200);
  const directory=(await api(customer,'/mobile/mechanics/search','POST',search)).body.mechanics;
  assert.deepEqual(new Set(directory.filter(m=>ids.includes(m.userId)).map(m=>m.userId)),new Set([mechanic.id,alternate.id]));
  assert.ok(directory.every(m=>!('mobileLatitude' in m)&&!('mobileLongitude' in m)));
  const draft={...search,vehicleId,mechanicId:mechanic.id,clientRequestId:randomUUID(),title:'Engine issue',description:'Engine stopped as I pulled over.',address:'Beside the shop',photos:[photo,photo]};
  assert.equal((await api(customer,service,'POST',{...draft,vehicleId:otherVehicle.id})).status,404);
  assert.equal((await api(customer,service,'POST',{...draft,mechanicId:wrong.id})).status,409);
  const results=await Promise.all([
   api(customer,service,'POST',draft),
   api(customer,service,'POST',draft),
  ]);
  assert.deepEqual(results.map(x=>x.status),[201,201]);
  let current=results[0].body.request;
  assert.equal(results[1].body.request.id,current.id);
  assert.equal((await api(outsider,service,'POST',{...draft,vehicleId:otherVehicle.id,clientRequestId:randomUUID()})).status,409);
  assert.equal((await api(customer,service,'POST',{...draft,mechanicId:alternate.id,clientRequestId:randomUUID()})).status,409);
  assert.equal((await details(outsider,current.id)).status,404);
  assert.equal((await details(alternate,current.id)).status,404);
  const pending=await details(mechanic,current.id);
  assert.equal(pending.cache,'private, no-store');
  assert.equal(pending.body.request.destination,null);
  assert.equal(pending.body.request.address,null);
  assert.equal(pending.body.request.vehicleDetails.fuel,'PETROL');
  assert.equal(pending.body.notice.kind,'MOBILE_SERVICE_NEW');
  assert.equal((await api(outsider,service+'/'+current.id+'/photos/'+current.photoIds[0])).status,404);
  assert.match((await api(mechanic,service+'/'+current.id+'/photos/'+current.photoIds[0])).body.photo.dataUri,/^data:image\/jpeg;base64,/);
  assert.equal((await action(customer,current,'ACCEPT')).status,403);
  assert.equal((await api(mechanic,'/requests/'+current.id+'/action','POST',{action:'ACCEPT',version:current.version})).status,409);
  assert.equal((await api(customer,'/requests/'+current.id+'/cancel','POST',{version:current.version})).status,409);

  current=await step(mechanic,current,'ACCEPT','ACCEPTED');
  assert.deepEqual(current.destination,location);
  assert.equal((await action(mechanic,{...current,version:0},'DEPART')).status,409);
  assert.equal((await api(customer,service+'/'+current.id+'/messages','POST',{body:'I am beside the shop.'})).status,201);
  assert.equal((await api(mechanic,service+'/'+current.id+'/messages','POST',{body:'I am heading there.'})).status,201);
  assert.equal((await api(outsider,service+'/'+current.id+'/messages')).status,404);
  assert.equal((await api(mechanic,service+'/'+current.id+'/messages')).body.messages.length,2);
  const application=await api(mechanic,'/workflow/applications/'+mechanic.id+'/messages');
  assert.equal(application.status,200,JSON.stringify(application.body));
  assert.deepEqual(application.body.messages,[]);
  current=await step(mechanic,current,'DEPART','EN_ROUTE');
  assert.equal((await track(customer,current,'resume')).status,403);
  const first=(await track(mechanic,current,'resume')).body.token;
  const token=(await track(mechanic,current,'resume')).body.token;
  assert.notEqual(first,token);
  const priorIndoorIds=process.env.NODE_ENV;
  try {
    process.env.NODE_ENV='production';
    const synthetic={...roadsideFix,token,capturedAt:Date.now(),accuracy:8,indoor:true};
    assert.equal((await track(mechanic,current,'position',synthetic)).status,403);
    process.env.NODE_ENV='development';
    assert.equal((await details(mechanic,current.id)).body.request.indoorAvailable,true);
    assert.equal((await details(customer,current.id)).body.request.indoorAvailable,false);
    assert.equal((await track(outsider,current,'position',synthetic)).status,403);
    assert.equal((await track(mechanic,current,'position',synthetic)).status,200);
    assert.equal((await details(customer,current.id)).body.request.position.latitude,roadsideFix.latitude);
    assert.equal((await track(mechanic,current,'position',synthetic)).body.accepted,false);
  } finally {
    if(priorIndoorIds===undefined)delete process.env.NODE_ENV;
    else process.env.NODE_ENV=priorIndoorIds;
  }

  assert.equal((await track(mechanic,current,'position',{...roadsideFix,token:first,capturedAt:Date.now()})).status,409);
  assert.equal((await track(mechanic,current,'position',{...roadsideFix,token,capturedAt:Date.now(),accuracy:8})).status,200);
  assert.equal((await details(customer,current.id)).body.request.position.latitude,roadsideFix.latitude);
  await prisma.mobileService.update({where:{requestId:current.id},data:{positionAt:new Date(Date.now()-31_000)}});
  assert.equal((await details(customer,current.id)).body.request.position,null);
  assert.equal((await track(mechanic,current,'position',{...roadsideFix,token,capturedAt:Date.now(),accuracy:8})).status,200);
  await stop();
  await start();
  assert.equal((await api(customer,service+'/active')).body.request.id,current.id);
  assert.equal((await api(mechanic,service+'/active')).body.request.id,current.id);
  assert.equal((await track(mechanic,current,'pause',{token})).status,200);
  assert.equal((await details(customer,current.id)).body.request.position,null);
  const resumed=(await track(mechanic,current,'resume')).body.token;
  assert.equal((await track(mechanic,current,'position',{...location,token:resumed,capturedAt:Date.now(),accuracy:8})).status,200);
  current=await step(mechanic,current,'ARRIVE','ARRIVED');
  const arrival=await details(customer,current.id);
  assert.equal(arrival.body.request.position,null);
  assert.equal(arrival.body.notice.kind,'MOBILE_SERVICE_ARRIVED');
  assert.equal((await api(customer,'/mobile/updates')).body.notice.id,arrival.body.notice.id);
  assert.equal((await api(outsider,'/mobile/updates')).body.notice,null);
  assert.equal((await api(customer,service+'/'+current.id+'/notifications/read','POST',{id:arrival.body.notice.id})).status,200);
  assert.equal((await details(customer,current.id)).body.notice,null);
  assert.equal((await track(mechanic,current,'position',{...location,token:resumed,capturedAt:Date.now()})).status,409);
  current=await step(customer,current,'CONFIRM_ARRIVAL','DIAGNOSING');
  assert.equal((await details(mechanic,current.id)).body.request.destination,null);
  assert.equal((await action(mechanic,current,'START_REPAIR')).status,409);
  current=await step(mechanic,current,'PROPOSE','AWAITING_APPROVAL',{diagnosis:'Loose battery terminal',proposal:'Clean and tighten the battery terminal'});
  current=await step(customer,current,'APPROVE','APPROVED');
  current=await step(mechanic,current,'START_REPAIR','REPAIRING');
  current=await step(mechanic,current,'PROGRESS','REPAIRING',{progress:60,note:'Terminal cleaned'});
  assert.equal((await details(customer,current.id)).body.request.progress,60);
  assert.equal((await action(mechanic,current,'PROGRESS',{progress:40,note:'Backward'})).status,400);
  current=await step(mechanic,current,'FINISH','AWAITING_COMPLETION');
  assert.equal(current.status,'IN_PROGRESS');
  current=await step(customer,current,'CONFIRM_COMPLETION','COMPLETED');
  current=await step(customer,current,'REVIEW','COMPLETED',{rating:5,review:'Quick, clear repair.'});
  assert.equal((await action(customer,current,'REVIEW',{rating:1,review:'Duplicate'})).status,409);
  const saved=(await api(customer,'/requests/customer')).body.requests.find(row=>row.id===current.id);
  assert.equal(saved.status,'COMPLETED');
  assert.equal(saved.vehicleId,vehicleId);
  assert.equal(saved.mobile.stage,'COMPLETED');
  assert.equal(current.destination,null);
  const rated=(await api(customer,'/mobile/mechanics/search','POST',search)).body.mechanics.find(p=>p.userId===mechanic.id);
  assert.equal(rated.rating,5);
  assert.equal(rated.ratingCount,1);

  async function rebook() {
   const result=await api(customer,service,'POST',{...draft,photos:[],clientRequestId:randomUUID()});
   assert.equal(result.status,201,JSON.stringify(result.body));
   return result.body.request;
  }
  current=await rebook();
  await step(mechanic,current,'DECLINE','DECLINED',{note:'Unable to travel'});
  current=await rebook();
  await prisma.mobileService.update({where:{requestId:current.id},data:{expiresAt:new Date(Date.now()-1000)}});
  const timed=await action(mechanic,current,'ACCEPT');
  assert.equal(timed.body.request.stage,'TIMED_OUT');
  current=await rebook();
  assert.equal((await available(mechanic,false)).status,200);
  assert.equal((await details(customer,current.id)).body.request.stage,'UNAVAILABLE');
  assert.equal((await available(mechanic)).status,200);
  current=await rebook();
  current=await step(mechanic,current,'ACCEPT','ACCEPTED');
  current=await step(mechanic,current,'DEPART','EN_ROUTE');
  const suspendedToken=(await track(mechanic,current,'resume')).body.token;
  assert.equal((await track(mechanic,current,'position',{...location,token:suspendedToken,capturedAt:Date.now()})).status,200);
  const reviewer=await user('SUPER_ADMIN');
  const {submissionVersion}=await prisma.mechanicProfile.findUniqueOrThrow({where:{userId:mechanic.id}});
  const decide=action=>api(reviewer,'/mechanics/admin/'+mechanic.id+'/decision','POST',{
   action,submissionVersion,notes:'Synthetic tracking review',
  });
  try {
   assert.equal((await decide('SUSPEND')).status,200);
   const suspended=await prisma.mobileService.findUniqueOrThrow({where:{requestId:current.id}});
   assert.equal(suspended.positionAt,null);
   assert.equal(suspended.travelToken,null);
   assert.equal((await details(customer,current.id)).body.request.position,null);
   assert.equal((await track(mechanic,current,'position',{...location,token:suspendedToken,capturedAt:Date.now()})).status,403);
   assert.equal((await track(mechanic,current,'resume',{})).status,403);
  } finally {
   assert.equal((await decide('REACTIVATE')).status,200);
  }
  const cancellingToken=(await track(mechanic,current,'resume')).body.token;
  await step(customer,current,'CANCEL','CANCELLED');
  const cancelled=await prisma.mobileService.findUniqueOrThrow({where:{requestId:current.id}});
  assert.equal(cancelled.travelToken,null);
  assert.equal(cancelled.positionAt,null);
  assert.equal((await details(customer,current.id)).body.request.position,null);
  assert.equal((await track(mechanic,current,'position',{...location,token:cancellingToken,capturedAt:Date.now()})).status,409);
  current=await rebook();
  for(const [who,name,stage,data] of [
   [mechanic,'ACCEPT','ACCEPTED'],[mechanic,'DEPART','EN_ROUTE'],[mechanic,'ARRIVE','ARRIVED'],
   [customer,'CONFIRM_ARRIVAL','DIAGNOSING'],[mechanic,'PROPOSE','AWAITING_APPROVAL',{diagnosis:'Loose battery terminal',proposal:'Secure battery hardware'}],
   [customer,'REJECT','REPAIR_REJECTED'],
  ]) current=await step(who,current,name,stage,data);
  assert.equal((await action(mechanic,current,'START_REPAIR')).status,409);
 } finally {
  await stop();
  await prisma.serviceRequest.deleteMany({where:{customerId:{in:ids}}});
  await prisma.auditLog.deleteMany({where:{actorId:{in:ids}}});
  await prisma.user.deleteMany({where:{id:{in:ids}}});
  await prisma.$disconnect();
 }
});
