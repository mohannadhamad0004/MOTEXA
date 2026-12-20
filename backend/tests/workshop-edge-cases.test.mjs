import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {test} from 'node:test';
import argon2 from 'argon2';
import express from 'express';
import {prisma} from '../dist/prisma.js';
import auth from '../dist/routes/auth.routes.js';
import requests from '../dist/routes/mechanic-service-requests.routes.js';
import workshop from '../dist/routes/workshop.routes.js';

const database = new URL(process.env.DATABASE_URL);
assert.ok(process.env.MOTEXA_ISOLATED_TEST === '1' && database.hostname === '127.0.0.1' &&
  database.port === '55439' && database.pathname === '/motexa', 'Use the isolated workshop test database');

test('workshop review retries and repair authorization under concurrency', {timeout:30_000}, async t => {
  const app = express();
  app.use(express.json());
  app.use('/auth',auth);
  app.use('/requests',requests);
  app.use('/workshop',workshop);
  const server = app.listen(0,'127.0.0.1');
  const userIds = [];

  try {
    await once(server,'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    const password = randomUUID();
    const passwordHash = await argon2.hash(password);

    async function post(path, body, token) {
      const response = await fetch(base+path, {method:'POST',headers:{'Content-Type':'application/json',
        ...(token && {Authorization:`Bearer ${token}`})},body:JSON.stringify(body),signal:AbortSignal.timeout(12_000)});
      return {status:response.status, data:await response.json()};
    }
    async function account(role) {
      const email = `${randomUUID()}@workshop-edges.invalid`;
      const user = await prisma.user.create({data:{email,passwordHash,role,status:'ACTIVE',fullName:`Workshop ${role}`,
        ...(role === 'MECHANIC' && {mechanicProfile:{create:{verificationStatus:'VERIFIED',offersWorkshop:true,
          workshopLatitude:32.221,workshopLongitude:35.254}}}),
      }});
      userIds.push(user.id);
      const login = await post('/auth/login',{email,password});
      assert.equal(login.status,200);
      return {id:user.id,token:login.data.accessToken};
    }
    const owner = await account('CUSTOMER');
    const mechanic = await account('MECHANIC');
    const foreign = await account('CUSTOMER');
    const mechanicAction = (row,action,staff = mechanic) => post(`/requests/${row.id}/action`,{action,version:row.version},staff.token);
    async function acceptedRequest(staff = mechanic) {
      const response = await post('/requests',{mechanicId:staff.id,clientRequestId:randomUUID(),mode:'WORKSHOP',
        title:'Inspect an unusual noise',description:'Check intermittent noise when the vehicle idles.',
        vehicle:'Toyota Corolla',contactNumber:'0590000000'},owner.token);
      assert.equal(response.status,201);
      const accepted = await mechanicAction(response.data.request,'ACCEPT',staff);
      assert.equal(accepted.status,200);
      return accepted.data.request;
    }

    await t.test('concurrent identical review retries return one saved review and one notification',async()=>{
      const row = await acceptedRequest();
      const started = await mechanicAction(row,'START');
      assert.equal(started.status,200);
      assert.equal((await mechanicAction(started.data.request,'COMPLETE')).status,200);
      const path = `/requests/${row.id}/review`;
      const payload = {rating:4,feedback:'The service was completed.'};
      const responses = await Promise.all(Array.from({length:10},()=>post(path,payload,owner.token)));
      assert.equal(responses.filter(response=>response.status === 201).length,1);
      assert.ok(responses.every(response=>[200,201].includes(response.status)),JSON.stringify(responses.map(response=>response.status)));
      const saved = await prisma.workshopReview.findUniqueOrThrow({where:{requestId:row.id}});
      assert.ok(responses.every(({data})=>data.review.createdAt === saved.createdAt.toISOString()&&
        data.review.rating === saved.rating&&data.review.feedback === saved.feedback));
      assert.equal((await post(path,{...payload,rating:2},owner.token)).status,409);
      assert.equal((await post(path,payload,foreign.token)).status,404);
      assert.equal(await prisma.notification.count({where:{serviceRequestId:row.id,kind:'SERVICE_REQUEST_REVIEW'}}),1);
    });

    async function duringSuspension(staff, invoke) {
      const ready = Promise.withResolvers();
      const release = Promise.withResolvers();
      const suspension = prisma.$transaction(async tx=>{
        const [{pid}] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
        await tx.mechanicProfile.update({where:{userId:staff.id},data:{verificationStatus:'SUSPENDED'}});
        ready.resolve(pid);
        await release.promise;
      },{timeout:10_000});
      void suspension.catch(ready.reject);
      const pid = await ready.promise;
      const action = invoke();
      let completed = false;
      void action.then(()=>{completed=true;},()=>{completed=true;});
      let foundWaiter = false;
      try {
        const until = Date.now()+5000;
        while (!completed && !foundWaiter && Date.now()<until) {
          const [{waiting}] = await prisma.$queryRaw`
            SELECT EXISTS (SELECT 1 FROM pg_stat_activity a WHERE ${pid} = ANY(pg_blocking_pids(a.pid))) AS waiting`;
          foundWaiter = waiting;
          if (!waiting) await delay(20);
        }
      } finally {
        release.resolve();
        await suspension;
      }
      return {attempted:await action,foundWaiter};
    }

    await t.test('an in-flight suspension wins over a repair start already waiting on that decision',async()=>{
      const row = await acceptedRequest();
      const path = `/requests/${row.id}/repair`;
      const payload = {action:'BEGIN',version:row.version,confirmArrival:true};
      const {attempted,foundWaiter} = await duringSuspension(mechanic,()=>post(path,payload,mechanic.token));
      assert.equal(attempted.status,403,`repair status ${attempted.status}, observed database wait: ${foundWaiter}`);
      assert.ok(foundWaiter,'repair eligibility must serialize with the suspension write');
      assert.equal(await prisma.workshopRepair.count({where:{requestId:row.id}}),0);
      assert.equal(await prisma.notification.count({where:{serviceRequestId:row.id,kind:'WORKSHOP_REPAIR_BEGIN'}}),0);
      await prisma.mechanicProfile.update({where:{userId:mechanic.id},data:{verificationStatus:'VERIFIED'}});
      const began = await post(path,payload,mechanic.token);
      assert.equal(began.status,200);
      assert.equal(began.data.repair.stage,'DIAGNOSING');
      assert.equal((await post(path,payload,mechanic.token)).status,409);
    });

    await t.test('a customer location update cannot cross an in-flight suspension and can still stop sharing',async()=>{
      const staff = await account('MECHANIC');
      const row = await acceptedRequest(staff);
      const path = `/workshop/requests/${row.id}`;
      const start = await post(`${path}/start`,{sharing:true},owner.token);
      assert.equal(start.status,200);
      const {session} = start.data;
      const point = {session,sequence:1,latitude:32.221,longitude:35.254,accuracy:10,capturedAt:Date.now()};
      assert.equal((await post(`${path}/point`,point,foreign.token)).status,404);
      const {attempted,foundWaiter} = await duringSuspension(staff,()=>post(`${path}/point`,point,owner.token));
      assert.equal(attempted.status,409,`location update status ${attempted.status}, observed database wait: ${foundWaiter}`);
      assert.ok(foundWaiter,'location sharing must serialize with the suspension write');
      assert.equal((await prisma.workshopJourney.findUniqueOrThrow({where:{requestId:row.id}})).positionAt,null);
      assert.equal((await post(`${path}/stop`,{session},owner.token)).status,200);
      assert.equal((await prisma.workshopJourney.findUniqueOrThrow({where:{requestId:row.id}})).sharing,false);
    });
  } finally {
    const closed = once(server,'close');
    server.close();
    await closed;
    await prisma.notification.deleteMany({where:{userId:{in:userIds}}});
    await prisma.auditLog.deleteMany({where:{actorId:{in:userIds}}});
    await prisma.serviceRequest.deleteMany({where:{customerId:{in:userIds}}});
    await prisma.user.deleteMany({where:{id:{in:userIds}}});
    await prisma.$disconnect();
  }
});
