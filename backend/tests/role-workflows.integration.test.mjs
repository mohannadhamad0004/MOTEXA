import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp, writeFile, unlink, rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import express from 'express';
import {once} from 'node:events';

test('role workflows in disposable local PostgreSQL', async t => {
  assert.equal(process.env.MOTEXA_ISOLATED_TEST, '1');
  assert.equal(process.env.DATABASE_URL, 'postgresql://qa@127.0.0.1:55439/motexa');
  process.env.JWT_SECRET = randomUUID();
  const dir = process.env.MECHANIC_DOCUMENT_DIR = await mkdtemp(join(tmpdir(),'motexa-docs-'));
  const files=[];
  t.after(async()=>{ for(const file of files) await unlink(file); await rmdir(dir); });
  const {prisma: db} = await import('../dist/prisma.js');
  const {accessToken} = await import('../dist/services/auth-session.service.js');
  const app = express();
  app.use(express.json());
  for (const name of ['customer','mechanics','mechanic-service-requests']) {
    app.use('/'+name, (await import('../dist/routes/'+name+'.routes.js')).default);
  }
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async () => { server.close(); await db.$disconnect(); });
  async function call(user,path,body) {
    const response = await fetch('http://127.0.0.1:'+server.address().port+path,{
      method:body?'POST':'GET', body:JSON.stringify(body),
      headers:{authorization:'Bearer '+accessToken(user,process.env.JWT_SECRET),'content-type':'application/json'},
      signal:AbortSignal.timeout(8000)
    });
    return {status:response.status, data:await response.json()};
  }
  async function check(expected,...args) {
    const {status,data} = await call(...args);
    assert.equal(status,expected,args[0].role+' '+args[1]+' '+data.message);
    return data;
  }
  const [owner,other,tech,peer,admin,parts,root,supplier,tow] = await Promise.all(
    ['CUSTOMER','CUSTOMER','MECHANIC','MECHANIC','ADMIN','ADMIN','SUPER_ADMIN','PARTS_PROVIDER','TOW_PROVIDER']
    .map(role=>db.user.create({data:{role,status:'ACTIVE',email:randomUUID()+'@example.invalid',
      fullName:'Synthetic '+role,passwordHash:'unused'}})));
  await db.adminPermission.createMany({data:[
    {adminId:admin.id,permission:'MANAGE_MECHANICS'},{adminId:parts.id,permission:'MANAGE_SPARE_PARTS'}]});
  const vehicle = await db.customerVehicle.create({data:{customerId:owner.id,clientVehicleId:randomUUID(),
    make:'Toyota',model:'Corolla',year:2020,fuel:'PETROL'}});
  await t.test('garage selection stays with its owner',async()=>{
    const path='/customer/vehicles/'+vehicle.id+'/select';
    for(const actor of [tech,admin,root,supplier,tow]) await check(403,actor,'/customer/vehicles');
    await check(404,other,path,{});
    assert.deepEqual((await check(200,other,'/customer/vehicles')).vehicles,[]);
    assert.equal((await check(200,owner,path,{})).vehicle.isActive,true);
  });
  const past = new Date(Date.now()-60000);
  const profile = await db.mechanicProfile.create({data:{userId:tech.id,submissionVersion:1,
    city:'Test',phoneNumber:'0500000000',specializations:['ENGINE'],yearsOfExperience:5,
    experienceSummary:'Synthetic experience',offersOnline:true,offersWorkshop:false,offersOnSite:false,
    submittedAt:past,interviewResult:'PASSED',interviewedAt:past,interviewedById:admin.id}});
  await db.auditLog.create({data:{actorId:admin.id,targetId:profile.id,action:'MECHANIC_INTERVIEW_PASSED'}});
  await db.mechanicProfile.create({data:{userId:peer.id,verificationStatus:'VERIFIED'}});
  for(const kind of ['IDENTITY','CERTIFICATE']){
    const storageKey=randomUUID();
    await writeFile(join(dir,storageKey),kind);
    files.push(join(dir,storageKey));
    const doc=await db.mechanicDocument.create({data:{profileId:profile.id,kind,storageKey,
      fileName:'fixture.pdf',size:kind.length,mimeType:'application/pdf'}});
    await t.test(kind+' visibility',async()=>{
      const path='/mechanics/documents/'+doc.id;
      for(const actor of [peer,owner,parts,supplier,tow]) await check(403,actor,path);
      for(const actor of [tech,admin,root])
        assert.equal((await check(200,actor,path)).document.base64,Buffer.from(kind).toString('base64'));
    });
  }
  const request=await db.serviceRequest.create({data:{customerId:owner.id,mechanicId:tech.id,
    clientRequestId:randomUUID(),mode:'WORKSHOP',title:'Test',description:'Synthetic request',
    vehicle:'Corolla',issuePhotoBytes:Buffer.from('fixture'),contactNumber:'0500000000'}});
  const path='/mechanic-service-requests/'+request.id+'/action';
  const accept={action:'ACCEPT',version:0};
  const decision='/mechanics/admin/'+tech.id+'/decision';
  const body=action=>({action,submissionVersion:1,notes:'Synthetic review'});
  const state=async()=> (await db.mechanicProfile.findUniqueOrThrow({where:{id:profile.id}})).verificationStatus;
  async function race(...calls){
    assert.deepEqual((await Promise.all(calls)).map(r=>r.status).sort(),[200,409]);
  }
  await check(403,tech,path,accept);
  await check(404,peer,path,accept);
  for(const actor of [owner,tech,parts,supplier,tow]) await check(403,actor,decision,body('APPROVE'));
  await check(200,admin,decision,body('REJECT'));
  assert.equal(await state(),'REJECTED');
  await check(403,tech,path,accept);
  const resetPending = () => db.mechanicProfile.update({where:{id:profile.id},data:{verificationStatus:'PENDING'}});
  await resetPending();
  await race(call(admin,decision,body('APPROVE')),call(root,decision,body('REJECT')));
  if(await state()==='REJECTED'){
    await check(403,tech,path,accept);
    await resetPending();
    await check(200,admin,decision,body('APPROVE'));
  }
  assert.equal(await state(),'VERIFIED');
  await race(call(admin,decision,body('SUSPEND')),call(root,decision,body('SUSPEND')));
  assert.equal(await state(),'SUSPENDED');
  await check(403,tech,path,accept);
  await check(200,root,decision,body('REACTIVATE'));
  await race(call(tech,path,accept),call(tech,path,accept));
  await t.test('request photo stays with the assigned pair',async()=>{
    const photo='/mechanic-service-requests/'+request.id+'/photo';
    for(const actor of [owner,tech]) await check(200,actor,photo);
    for(const actor of [other,peer]) await check(404,actor,photo);
  });
  const saved=await db.serviceRequest.findUniqueOrThrow({where:{id:request.id}});
  assert.equal(saved.version,1);
  assert.equal(saved.status,'ACCEPTED');
});

