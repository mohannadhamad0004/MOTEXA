import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {createServer, request} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import jwt from 'jsonwebtoken';

test('service transactions survive rollback, contention and lost responses', {timeout:45000}, async t=>{
  assert.equal(process.env.MOTEXA_ISOLATED_TEST,'1');
  assert.equal(process.env.DATABASE_URL,'postgresql://qa@127.0.0.1:55439/motexa');
  process.env.JWT_SECRET=randomUUID();
  const {prisma:db}=await import('../dist/prisma.js');
  const token=actor=>jwt.sign({sessionVersion:actor.sessionVersion},process.env.JWT_SECRET,{
    subject:actor.id,jwtid:randomUUID(),algorithm:'HS256',expiresIn:'10m',
  });
  const nonce=randomUUID();
  const users=[];
  const user=async(role,extra={})=>{
    const row=await db.user.create({data:{role,status:'ACTIVE',email:randomUUID()+'@example.invalid',
      fullName:'Synthetic '+role,passwordHash:'unused',...extra}});
    users.push(row.id);
    return row;
  };
  let backend;
  const origin='http://127.0.0.1:55109';
  async function start(){
    backend=spawn(process.execPath,[fileURLToPath(new URL('../dist/server.js',import.meta.url))],{
      env:{...process.env,PORT:'55109',MOTEXA_BIND_HOST:'127.0.0.1',MOTEXA_INTELLIGENCE_MODE:'rules',
        MOTEXA_INTELLIGENCE_HYBRID:'0',MOTEXA_REQUIRE_TURN:'false'},stdio:'ignore',
    });
    for(let i=0;i<100;i++){
      if(backend.exitCode!==null)throw Error('Backend exited before startup');
      if(await fetch(origin+'/').then(()=>true,()=>false))return;
      await delay(50);
    }
    throw Error('Backend startup timed out');
  }
  async function stop(){
    if(!backend || backend.exitCode!==null || backend.signalCode!==null)return;
    const exited=once(backend,'exit');
    backend.kill();
    await exited;
  }
  async function send(actor,path,body,{method=body?'POST':'GET',base=origin}={}){
    const response=await fetch(base+'/api'+path,{method,headers:{
      authorization:'Bearer '+token(actor),'content-type':'application/json',
    },body:JSON.stringify(body),signal:AbortSignal.timeout(7000)});
    return {status:response.status,data:await response.json()};
  }
  const route='/service-requests';
  try{
    await start();
    const owner=await user('CUSTOMER');
    const mechanic=await user('MECHANIC',{mechanicProfile:{create:{verificationStatus:'VERIFIED',offersWorkshop:true}}});
    const vehicle=await db.customerVehicle.create({data:{customerId:owner.id,clientVehicleId:nonce,
      make:'Toyota',model:'Corolla',year:2020,fuel:'PETROL',isActive:true}});
    const diagnostic=await db.intelligenceCase.create({data:{ownerId:owner.id,vehicleId:vehicle.id,
      vehicleSnapshot:{make:'Toyota',model:'Corolla',year:2020}}});
    const turn=await db.intelligenceTurn.create({data:{caseId:diagnostic.id,revision:0,language:'en',
      message:'Synthetic vibration',status:'COMPLETE',report:{language:'en',generation:'rules',
        safety:{level:'MONITOR'},reportedSymptoms:['Synthetic vibration'],possibleCauses:[]}}});
    const consent=await send(owner,'/intelligence/cases/'+diagnostic.id+'/handoffs',{
      consent:true,turnId:turn.id,mode:'WORKSHOP',
    });
    assert.equal(consent.status,201);
    const handoffId=consent.data.handoff.id;
    const draft={intelligenceHandoffId:handoffId,mechanicId:mechanic.id,vehicleId:vehicle.id,mode:'WORKSHOP',title:nonce,
      description:'Synthetic intermittent vibration',vehicle:'Toyota Corolla',contactNumber:'0500000000',
      clientRequestId:randomUUID()};
    const lookup=()=>db.serviceRequest.findUnique({where:{customerId_clientRequestId:{
      customerId:owner.id,clientRequestId:draft.clientRequestId,
    }}});
    await t.test('notification insertion failure rolls back the request',async()=>{
      await db.$executeRawUnsafe(`CREATE FUNCTION qa_fail_service_notice() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN IF NEW.title = 'New service request' AND NEW.body = '${nonce}' THEN
          RAISE EXCEPTION 'synthetic notification persistence failure';
        END IF; RETURN NEW; END $$`);
      try{
        await db.$executeRawUnsafe('CREATE TRIGGER qa_fail_service_notice BEFORE INSERT ON "Notification" FOR EACH ROW EXECUTE FUNCTION qa_fail_service_notice()');
        try{
          assert.equal((await send(owner,route,draft)).status,500);
          assert.equal(await lookup(),null);
          assert.equal((await db.intelligenceHandoff.findUniqueOrThrow({where:{id:handoffId}})).requestId,null);
          assert.equal(await db.auditLog.count({where:{actorId:owner.id,action:'SERVICE_REQUEST_CREATED'}}),0);
        }finally{await db.$executeRawUnsafe('DROP TRIGGER qa_fail_service_notice ON "Notification"');}
      }finally{await db.$executeRawUnsafe('DROP FUNCTION qa_fail_service_notice()');}
    });
    let saved;
    await t.test('lost success response can be retried after a backend restart',async()=>{
      let completedStatus;
      const proxy=createServer((client,response)=>{
        const upstream=request(origin+client.url,{method:client.method,headers:client.headers},result=>{
          result.resume();
          result.once('end',()=>{completedStatus=result.statusCode;response.destroy();});
        });
        upstream.once('error',()=>response.destroy());
        client.pipe(upstream);
      });
      proxy.listen(0,'127.0.0.1');
      await once(proxy,'listening');
      try{
        await assert.rejects(send(owner,route,draft,{base:'http://127.0.0.1:'+proxy.address().port}),
          error=>error.cause?.code==='UND_ERR_SOCKET');
        assert.equal(completedStatus,201);
      }finally{
        const closed=once(proxy,'close');
        proxy.close();
        await closed;
      }
      saved=await lookup();
      assert.ok(saved);
      await stop();
      await start();
      const replay=await send(owner,route,draft);
      assert.equal(replay.status,201);
      assert.equal(replay.data.request.id,saved.id);
      assert.equal((await db.intelligenceHandoff.findUniqueOrThrow({where:{id:handoffId}})).requestId,saved.id);
      assert.equal(await db.notification.count({where:{serviceRequestId:saved.id,kind:'SERVICE_REQUEST_NEW'}}),1);
      assert.equal(await db.auditLog.count({where:{targetId:saved.id,action:'SERVICE_REQUEST_CREATED'}}),1);
    });
    assert.ok(saved);
    await t.test('vehicle archival preserves an existing request and rejects a new one',async()=>{
      const archived=await send(owner,'/customer/vehicles/'+vehicle.id,{version:vehicle.version},{method:'DELETE'});
      assert.equal(archived.status,200);
      assert.deepEqual(archived.data.vehicles,[]);
      assert.equal((await lookup()).vehicleId,vehicle.id);
      assert.equal((await lookup()).vehicle,saved.vehicle);
      assert.equal((await send(owner,route,{...draft,clientRequestId:randomUUID()})).status,404);
      assert.equal((await send(owner,route,draft)).data.request.id,saved.id);
    });
    await t.test('a late notification error undoes acceptance and its audit entry',async()=>{
      await db.$executeRawUnsafe(`CREATE FUNCTION qa_fail_service_accept() RETURNS trigger LANGUAGE plpgsql AS $qa$
        BEGIN IF NEW."serviceRequestId" = '${saved.id}' AND NEW.kind = 'SERVICE_REQUEST_ACCEPT' THEN
          RAISE EXCEPTION 'synthetic acceptance notification failure';
        END IF; RETURN NEW; END $qa$`);
      try{
        await db.$executeRawUnsafe('CREATE TRIGGER qa_fail_service_accept BEFORE INSERT ON "Notification" FOR EACH ROW EXECUTE FUNCTION qa_fail_service_accept()');
        try{
          const failed=await send(mechanic,route+'/'+saved.id+'/action',{action:'ACCEPT',version:0});
          assert.equal(failed.status,500);
          const unchanged=await lookup();
          assert.equal(unchanged.status,'NEW');
          assert.equal(unchanged.version,0);
          assert.equal(await db.auditLog.count({where:{targetId:saved.id,action:'SERVICE_REQUEST_ACCEPT'}}),0);
        }finally{await db.$executeRawUnsafe('DROP TRIGGER qa_fail_service_accept ON "Notification"');}
      }finally{await db.$executeRawUnsafe('DROP FUNCTION qa_fail_service_accept()');}
    });
    await t.test('simultaneous acceptance and cancellation reject a stale session',async()=>{
      const action=route+'/'+saved.id+'/action';
      const cancel=route+'/'+saved.id+'/cancel';
      const responses=await Promise.all([
        send(mechanic,action,{action:'ACCEPT',version:0}),
        send(owner,cancel,{version:0}),
      ]);
      assert.deepEqual(responses.map(result=>result.status).sort(),[200,409]);
      const current=await lookup();
      assert.equal(current.version,1);
      assert.equal(current.status,responses[0].status===200?'ACCEPTED':'CANCELLED');
      const restored=await send(owner,route+'/customer');
      const view=restored.data.requests.find(row=>row.id===saved.id);
      assert.equal(view.version,current.version);
      assert.equal(view.status,current.status);
      assert.equal((await send(owner,cancel,{version:0})).status,409);
      assert.equal(await db.notification.count({where:{serviceRequestId:saved.id,
        kind:{in:['SERVICE_REQUEST_ACCEPT','SERVICE_REQUEST_CANCELLED']}}}),1);
    });
  }finally{
    await stop();
    await db.serviceRequest.deleteMany({where:{customerId:{in:users}}});
    await db.auditLog.deleteMany({where:{actorId:{in:users}}});
    await db.user.deleteMany({where:{id:{in:users}}});
    await db.$disconnect();
  }
});

