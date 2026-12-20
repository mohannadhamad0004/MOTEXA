import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import argon2 from 'argon2';
import {prisma} from '../dist/prisma.js';

const target = new URL(process.env.DATABASE_URL);
assert.ok(process.env.MOTEXA_ISOLATED_TEST === '1' && target.hostname === '127.0.0.1' &&
  target.port === '55439' && target.pathname === '/booking_concurrency', 'Use the dedicated booking test database');
const origins = (process.env.MOTEXA_BOOKING_TEST_ORIGINS ?? 'http://127.0.0.1:55187,http://127.0.0.1:55188').split(',');
assert.ok(origins.length === 2 && origins[0] !== origins[1] && origins.every(origin => {
  const url = new URL(origin);
  return url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.origin === origin;
}));

const workshop = '/api/service-requests';
const mobile = '/api/mobile-service';
const online = '/api/consultations';
const destination = {latitude:32.221, longitude:35.254};
const specialization = 'PETROL_ENGINES';

async function api(path, {who, method = 'GET', body, instance = 0, expected = 200} = {}) {
  const response = await fetch(origins[instance] + path, {
    method, headers:{'Content-Type':'application/json', ...(who && {Authorization:`Bearer ${who.token}`})},
    ...(body !== undefined && {body:JSON.stringify(body)}), signal:AbortSignal.timeout(20_000),
  });
  const data = response.headers.get('content-type')?.includes('application/json')
    ? await response.json() : {message:await response.text()};
  if (expected !== null) assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
  return {...data, http:response.status};
}
const post = (path, who, body, expected = 200, instance = 0) => api(path, {who, method:'POST', body, expected, instance});
const action = (who, row, action, expected = 200, instance = 0, note) =>
  post(`${workshop}/${row.id}/action`, who, {version:row.version, action, note}, expected, instance);
const cancel = (who, row, expected = 200) => post(`${workshop}/${row.id}/cancel`, who, {version:row.version}, expected);
const mobileAction = (who, row, action, expected = 200, details = {}) =>
  post(`${mobile}/requests/${row.id}/action`, who, {version:row.version, action, ...details}, expected);
const hoursFromNow = hours => new Date(Date.now() + hours * 3_600_000).toISOString();
const codeCounts = results => results.map(result => result.http).sort((a,b) => a-b);

test('booking across two API processes and twelve independently authenticated customers', {timeout:120_000}, async t => {
  const ids = [];
  const run = randomUUID();
  const password = `Fixture!${run}`;
  const passwordHash = await argon2.hash(password);
  async function account(role, label) {
    const email = `${run}-${label}@booking.invalid`;
    const user = await prisma.user.create({data:{email,passwordHash,role,status:'ACTIVE',emailVerifiedAt:new Date(),
      fullName:`Booking ${label}`, phoneNumber:'0590000043', ...(role === 'MECHANIC' && {mechanicProfile:{create:{
        verificationStatus:'VERIFIED',offersWorkshop:true,offersOnline:true,offersOnSite:true,city:'Nablus',
        workshopLatitude:destination.latitude,workshopLongitude:destination.longitude,specializations:[specialization],
      }}}),
    }});
    ids.push(user.id);
    const {accessToken:token} = await post('/api/auth/login', null, {email,password});
    const vehicle = role === 'CUSTOMER' ? await prisma.customerVehicle.create({data:{customerId:user.id,
      clientVehicleId:randomUUID(),make:'Toyota',model:'Corolla',year:2018,fuel:'PETROL',isActive:true,
    }}) : null;
    return {id:user.id,token,vehicleId:vehicle?.id};
  }
  const workshopDraft = (customer, mechanic, preferredVisitAt, extra = {}) => ({mechanicId:mechanic.id,
    clientRequestId:randomUUID(),mode:'WORKSHOP',title:'Inspect engine vibration',description:'Vibration when the car is idling.',
    vehicle:'Toyota Corolla',vehicleId:customer.vehicleId,contactNumber:'0590000043',preferredVisitAt,...extra,
  });
  const askWorkshop = async (customer, mechanic, time, instance = 0) =>
    (await post(workshop, customer, workshopDraft(customer,mechanic,time), 201, instance)).request;
  const mobileDraft = (customer, mechanic) => ({mechanicId:mechanic.id, vehicleId:customer.vehicleId,
    clientRequestId:randomUUID(),title:'Car cannot start',description:'Car is parked and does not start.',
    specialization,destination,address:'Test street, Nablus',
  });
  const onlineDraft = (customer, mechanic) => ({directMechanicId:mechanic.id,vehicleId:customer.vehicleId,
    clientKey:randomUUID(),category:'UNKNOWN',specialization,description:'Engine vibrates when the vehicle is idling.',
  });
  const search = customer => post(`${mobile}/mechanics/search`, customer, {destination,specialization});
  const listedMobile = async (customer, mechanic) => (await search(customer)).mechanics.some(row => row.userId === mechanic.id);
  const onlineState = async (customer, mechanic) => (await api(`${online}/mechanics`, {who:customer})).mechanics.find(row => row.id === mechanic.id)?.availability;
  const onlineAvailable = (who, available) => api(`${online}/availability`, {who,method:'PUT',body:{available}});
  const mobileAvailable = (who, available) => api(`${mobile}/availability`, {who,method:'PUT',body:{available,position:destination}});
  const notifyCount = (id, kind, userId) => prisma.notification.count({where:{serviceRequestId:id,kind,userId}});
  const currentAssignments = mechanic => prisma.serviceRequest.count({where:{mechanicId:mechanic.id,status:{in:['ACCEPTED','IN_PROGRESS']}}});

  try {
    const customers = await Promise.all(Array.from({length:12}, (_, index) => account('CUSTOMER',`customer-${index+1}`)));
    const [alice,bob,carol] = customers;
    const other = await account('MECHANIC','other-mechanic');

    await t.test('workshop queue, same and different preferences, duplicate actions, active service and authorization', async () => {
      const mechanic = await account('MECHANIC','workshop');
      const time = hoursFromNow(3);
      const requests = await Promise.all(customers.map((customer, index) =>
        askWorkshop(customer,mechanic,index < 2 ? time : hoursFromNow(index+5),index % 2)));
      assert.equal(new Set(requests.map(row => row.id)).size,12);
      assert.equal(requests[0].preferredVisitAt,requests[1].preferredVisitAt);
      assert.equal(new Set(requests.map(row => row.preferredVisitAt)).size,11);
      assert.ok(requests.every(row => row.status === 'NEW'));
      assert.equal((await api(`${workshop}/mechanic`, {who:mechanic})).counts.NEW,12);
      await api(`${workshop}/mechanic`, {expected:401});
      await api(`${workshop}/mechanic`, {who:alice,expected:403});
      await action(alice,requests[0],'ACCEPT',403);
      await action(other,requests[0],'ACCEPT',404);
      await cancel(bob,requests[0],404);
      await post(workshop,alice,{...workshopDraft(alice,mechanic,time),vehicleId:bob.vehicleId},404);
      const decisions = await Promise.all([...requests,requests[0]].map((row,index) => action(mechanic,row,'ACCEPT',null,index % 2)));
      assert.deepEqual(codeCounts(decisions),[200,...Array(12).fill(409)]);
      const winner = decisions.find(result => result.http === 200).request;
      assert.equal(await currentAssignments(mechanic),1);
      assert.equal(await notifyCount(winner.id,'SERVICE_REQUEST_ACCEPT',winner.customerId),1);
      assert.equal(await prisma.auditLog.count({where:{targetId:{in:requests.map(row => row.id)},action:'SERVICE_REQUEST_ACCEPT'}}),1);
      const [pending,distinct] = requests.filter(row => row.id !== winner.id && row.preferredVisitAt !== winner.preferredVisitAt);
      assert.equal((await action(mechanic,pending,'ACCEPT',409)).code,'MECHANIC_BUSY');
      const started = (await action(mechanic,winner,'START')).request;
      const activeIncoming = await askWorkshop(alice,mechanic,hoursFromNow(24));
      assert.equal(activeIncoming.status,'NEW');
      assert.equal((await action(mechanic,activeIncoming,'ACCEPT',409)).code,'MECHANIC_BUSY');
      assert.equal((await action(mechanic,started,'COMPLETE')).request.status,'COMPLETED');
      const accepted = (await action(mechanic,pending,'ACCEPT')).request;
      await assert.rejects(prisma.serviceRequest.update({where:{id:winner.id},data:{status:'ACCEPTED'}}), {code:'P2002'});
      const owner = customers.find(customer => customer.id === accepted.customerId);
      assert.equal((await cancel(owner,accepted)).request.status,'CANCELLED');
      assert.equal((await action(mechanic,distinct,'DECLINE',200,0,'Workshop unavailable')).request.status,'DECLINED');
      assert.equal(await currentAssignments(mechanic),0);
      const feed = await api(`${workshop}/customer`, {who:owner});
      assert.ok(feed.requests.length && feed.requests.every(row => row.customerId === owner.id));
      assert.equal(feed.requests.find(row => row.id === accepted.id).status,'CANCELLED');
      const inbox = await api('/api/customer/notifications',{who:owner});
      assert.ok(inbox.notifications.some(row => row.serviceRequestId === accepted.id && row.kind === 'SERVICE_REQUEST_ACCEPT'));
      assert.ok((await api(`${workshop}/mechanic`,{who:other})).requests.length === 0);
      await api(`${workshop}/${activeIncoming.id}/reschedule`,{who:alice,method:'POST',body:{preferredVisitAt:time},expected:404});
      assert.equal((await prisma.serviceRequest.findUniqueOrThrow({where:{id:activeIncoming.id}})).preferredVisitAt.toISOString(),activeIncoming.preferredVisitAt);
    });

    await t.test('workshop expiry is counted in the same dashboard category as its entries', async () => {
      const mechanic = await account('MECHANIC','expiry');
      const row = await askWorkshop(alice,mechanic,hoursFromNow(3));
      const cancelled = await askWorkshop(bob,mechanic,hoursFromNow(4));
      await cancel(bob,cancelled);
      await prisma.serviceRequest.update({where:{id:row.id},data:{responseExpiresAt:new Date(Date.now()-1000)}});
      const expiryRace = await Promise.all([0,1].map(i => action(mechanic,row,'ACCEPT',409,i)));
      assert.deepEqual(codeCounts(expiryRace),[409,409]);
      const feed = await api(`${workshop}/mechanic`,{who:mechanic});
      assert.equal(feed.requests.find(request => request.id === row.id).status,'EXPIRED');
      assert.equal(await notifyCount(row.id,'SERVICE_REQUEST_EXPIRED',alice.id),1);
      assert.equal(feed.counts.EXPIRED,1);
      assert.equal(feed.counts.CANCELLED,1);
    });

    await t.test('workshop retries return the persisted request after the mechanic stops offering it', async () => {
      const mechanic = await account('MECHANIC','retry');
      const draft = workshopDraft(alice,mechanic,hoursFromNow(3));
      const copies = await Promise.all(Array.from({length:12}, (_, i) => post(workshop,alice,draft,201,i%2)));
      const id = copies[0].request.id;
      assert.ok(copies.every(result => result.request.id === id));
      assert.equal(await notifyCount(id,'SERVICE_REQUEST_NEW',mechanic.id),1);
      await prisma.mechanicProfile.update({where:{userId:mechanic.id},data:{offersWorkshop:false}});
      await post(workshop,alice,{...draft, clientRequestId:randomUUID()},400);
      assert.equal((await post(workshop,alice,draft,201,1)).request.id,id);
      await post(workshop,alice,{...draft,title:'Different request details'},409);
      assert.equal(await notifyCount(id,'SERVICE_REQUEST_NEW',mechanic.id),1);
    });

    await t.test('stale mobile results, duplicate submission, competing customers, cancellation and expiry', async () => {
      const mechanic = await account('MECHANIC','mobile');
      await mobileAvailable(mechanic,true);
      assert.equal(await listedMobile(bob,mechanic),true);
      const attempts = await Promise.all(customers.map((customer,index) =>
        post(`${mobile}/requests`,customer,mobileDraft(customer,mechanic),null,index%2)));
      assert.deepEqual(codeCounts(attempts),[201,...Array(11).fill(409)]);
      const index = attempts.findIndex(result => result.http === 201);
      const row = attempts[index].request;
      const owner = customers[index];
      const outsider = customers[(index+1)%customers.length];
      assert.equal(await listedMobile(outsider,mechanic),false);
      await api(`${mobile}/requests/${row.id}`,{who:outsider,expected:404});
      await api(`${mobile}/requests/${row.id}`,{who:other,expected:404});
      await mobileAction(owner,row,'ACCEPT',403);
      assert.equal((await mobileAction(owner,row,'CANCEL')).request.status,'CANCELLED');
      assert.equal(await listedMobile(outsider,mechanic),true);
      const draft = mobileDraft(outsider,mechanic);
      const duplicates = await Promise.all([0,1].map(i => post(`${mobile}/requests`,outsider,draft,201,i)));
      assert.equal(duplicates[0].request.id,duplicates[1].request.id);
      const pending = duplicates[0].request;
      assert.equal(await notifyCount(pending.id,'MOBILE_SERVICE_NEW',mechanic.id),1);
      await prisma.mobileService.update({where:{requestId:pending.id},data:{expiresAt:new Date(Date.now()-1000)}});
      const timedOut = (await mobileAction(mechanic,pending,'ACCEPT')).request;
      assert.equal(timedOut.stage,'TIMED_OUT');
      assert.equal(timedOut.status,'CANCELLED');
      assert.equal(await notifyCount(timedOut.id,'MOBILE_SERVICE_TIMED_OUT',outsider.id),1);
      assert.equal(await listedMobile(outsider,mechanic),true);
    });

    await t.test('consultation invitations and simultaneous customer confirmations, expiry and restoration', async () => {
      const mechanic = await account('MECHANIC','online');
      await onlineAvailable(mechanic,true);
      const drafts = customers.map(customer => onlineDraft(customer,mechanic));
      const rooms = await Promise.all(customers.map((customer,i) => post(online,customer,drafts[i],201,i%2)));
      assert.equal(new Set(rooms.map(room => room.id)).size,12);
      assert.equal((await post(online,alice,drafts[0],201,1)).id,rooms[0].id);
      await api(`${online}/${rooms[0].id}`,{who:bob,expected:404});
      await post(`${online}/${rooms[0].id}/respond`,other,{response:'ACCEPTED'},404);
      const mechanicFeed = await api(`${online}/feed`,{who:mechanic});
      assert.equal(mechanicFeed.current.filter(row => rooms.some(room => room.id === row.id)).length,12);
      await Promise.all(rooms.map((room,i) => post(`${online}/${room.id}/respond`,mechanic,{response:'ACCEPTED'},200,i%2)));
      const decisions = await Promise.all(rooms.map((room,i) => post(`${online}/${room.id}/select`,customers[i],{mechanicId:mechanic.id},null,i%2)));
      assert.deepEqual(codeCounts(decisions),[200,...Array(11).fill(409)]);
      const winner = decisions.findIndex(result => result.http === 200);
      assert.equal(await currentAssignments(mechanic),1);
      assert.equal((await post(`${online}/${rooms[winner].id}/select`,customers[winner],{mechanicId:mechanic.id},200,1)).requestId,decisions[winner].requestId);
      assert.equal(await onlineState(alice,mechanic),'BUSY');
      await post(`${online}/${rooms[winner].id}/close`,customers[winner],{status:'CANCELLED'});
      assert.equal(await currentAssignments(mechanic),0);
      assert.equal(await onlineState(alice,mechanic),'AVAILABLE');
      const expiring = await post(online,carol,onlineDraft(carol,mechanic),201);
      await prisma.consultation.update({where:{id:expiring.id},data:{expiresAt:new Date(Date.now()-1000)}});
      assert.equal((await post(`${online}/${expiring.id}/respond`,mechanic,{response:'ACCEPTED'})).status,'EXPIRED');
      assert.equal((await prisma.consultation.findUniqueOrThrow({where:{id:expiring.id}})).status,'EXPIRED');
      const declined = await post(online,bob,onlineDraft(bob,mechanic),201);
      await post(`${online}/${declined.id}/respond`,mechanic,{response:'DECLINED'});
      assert.equal((await prisma.consultation.findUniqueOrThrow({where:{id:declined.id}})).status,'UNMATCHED');
    });

    await t.test('workshop, mobile and consultation confirmations compete for the same database slot', async () => {
      const mechanic = await account('MECHANIC','cross-mode');
      await onlineAvailable(mechanic,true);
      await mobileAvailable(mechanic,true);
      const visit = await askWorkshop(alice,mechanic,hoursFromNow(4));
      const site = (await post(`${mobile}/requests`,bob,mobileDraft(bob,mechanic),201)).request;
      const room = await post(online,carol,onlineDraft(carol,mechanic),201);
      await post(`${online}/${room.id}/respond`,mechanic,{response:'ACCEPTED'});
      const results = await Promise.all([
        action(mechanic,visit,'ACCEPT',null,1),
        post(`${mobile}/requests/${site.id}/action`,mechanic,{version:site.version,action:'ACCEPT'},null),
        post(`${online}/${room.id}/select`,carol,{mechanicId:mechanic.id},null,1),
      ]);
      assert.ok(results.every(result => [200,409].includes(result.http)));
      assert.equal(results.filter(result => result.requestId || result.request?.status === 'ACCEPTED').length,1);
      assert.equal(await currentAssignments(mechanic),1);
      assert.equal(await listedMobile(alice,mechanic),false);
      assert.equal(await onlineState(alice,mechanic),'BUSY');
      await post(`${mobile}/requests`,alice,mobileDraft(alice,mechanic),409,1);
      await post(`${online}/direct-chat`,alice,{mechanicId:mechanic.id,vehicleId:alice.vehicleId},409);
      const extra = await askWorkshop(bob,mechanic,hoursFromNow(5));
      assert.equal((await action(mechanic,extra,'ACCEPT',409)).code,'MECHANIC_BUSY');
    });
  } finally {
    const where = {OR:[{customerId:{in:ids}},{mechanicId:{in:ids}}]};
    const requests = await prisma.serviceRequest.findMany({where,select:{id:true}});
    await prisma.notification.deleteMany({where:{OR:[{userId:{in:ids}},{relatedUserId:{in:ids}}]}});
    await prisma.auditLog.deleteMany({where:{OR:[{actorId:{in:ids}},{targetId:{in:requests.map(row => row.id)}}]}});
    await prisma.consultation.deleteMany({where:{customerId:{in:ids}}});
    await prisma.serviceRequest.deleteMany({where});
    await prisma.user.deleteMany({where:{id:{in:ids}}});
    await prisma.$disconnect();
  }
});
