import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {mock,test} from 'node:test';
import express from 'express';
import {prisma} from '../dist/prisma.js';
import {accessToken} from '../dist/services/auth-session.service.js';
import {hashOtp} from '../dist/services/otp.service.js';

const database = new URL(process.env.DATABASE_URL);
assert.ok(process.env.MOTEXA_ISOLATED_TEST === '1' && database.hostname === '127.0.0.1' &&
  database.port === '55439' && database.pathname === '/motexa', 'Use the isolated administrator test database');
process.env.OTP_HASH_SECRET = randomBytes(32).toString('hex');
process.env.JWT_SECRET = randomBytes(32).toString('hex');
process.env.ADMIN_ACTIVATION_URL = 'https://example.invalid/activate';

const mail = [];
let delivery;
mock.module(new URL('../dist/services/email.service.js',import.meta.url).href,{exports:{
  sendAdminInvitationEmail: async message => {
    mail.push(message.to);
    if(delivery?.address===message.to){
      delivery.started.resolve();
      await delivery.release.promise;
      throw new Error('Isolated mail delivery failure');
    }
  },
  sendAdminOtpEmail: async () => { assert.fail('The verification fixture should not send an OTP email'); },
}});
const {default:auth} = await import('../dist/routes/auth.routes.js');
const {default:otpRoutes} = await import('../dist/routes/admin-otp.routes.js');
const {default:invitations} = await import('../dist/routes/admin-invitations.routes.js');

test('administrator activation and invitation authorization with persisted state', {timeout:30_000}, async t => {
  const app = express();
  app.use(express.json());
  app.use('/api/auth',auth);
  app.use('/api/auth/admin',otpRoutes);
  app.use('/api/admin-invitations',invitations);
  const server = app.listen(0,'127.0.0.1');
  const emails = [];
  const invitationIds = [];
  const email = () => {
    const value = `${randomUUID()}@admin-boundary.invalid`;
    emails.push(value);
    return value;
  };
  const password = 'ActivationFixture!42';
  const permission = 'MANAGE_MECHANICS';

  try {
    await once(server,'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    const admin = await prisma.user.create({data:{email:email(),role:'SUPER_ADMIN',status:'ACTIVE',
      fullName:'Administrator fixture',passwordHash:'unused'}});
    const department = await prisma.user.create({data:{email:email(),role:'ADMIN',status:'ACTIVE',
      fullName:'Department fixture',passwordHash:'unused'}});
    const actor = user => accessToken(user,process.env.JWT_SECRET);
    async function post(path, body, token, method='POST') {
      const response = await fetch(origin+path,{method,body:JSON.stringify(body),signal:AbortSignal.timeout(12_000),
        headers:{'content-type':'application/json',...(token && {authorization:`Bearer ${token}`})}});
      return {status:response.status,body:await response.json()};
    }
    async function fixture(code) {
      const token = randomBytes(32).toString('hex');
      const invitation = await prisma.adminInvitation.create({data:{email:email(),permission,fullName:'Invitee fixture',
        invitedById:admin.id,tokenHash:createHash('sha256').update(token).digest('hex'),expiresAt:new Date(Date.now()+120_000)}});
      invitationIds.push(invitation.id);
      const otp = await prisma.adminInvitationOtp.create({data:{invitationId:invitation.id,
        codeHash:hashOtp(invitation.id,code),expiresAt:new Date(Date.now()+120_000),maxAttempts:5}});
      return {invitation,token,code,otp};
    }
    const verify = (token,otp) => post('/api/auth/admin/verify-otp',{token,otp});
    const activate = (token,activationProof) => post('/api/auth/admin/activate',{token,activationProof,password});

    await t.test('the verified invitation still rejects an incorrect code and replays the correct result',async()=>{
      const {token,code,otp} = await fixture('372106');
      const verified = await verify(token,code);
      assert.equal(verified.status,200);
      assert.equal((await verify(token,'372107')).status,400);
      assert.equal((await prisma.adminInvitationOtp.findUniqueOrThrow({where:{id:otp.id}})).attempts,1);
      const retry = await verify(token,code);
      assert.equal(retry.status,200);
      assert.match(verified.body.activationProof,/^[a-f0-9]{64}$/);
      assert.equal(retry.body.activationProof,verified.body.activationProof);
    });

    await t.test('the activation request must present proof tied to its own current verified challenge',async()=>{
      const first = await fixture('420742');
      const second = await fixture('306653');
      const firstProof = await verify(first.token,first.code);
      const secondProof = await verify(second.token,second.code);
      assert.equal(firstProof.status,200);
      assert.equal(secondProof.status,200);
      assert.equal((await activate(first.token)).status,403);
      assert.equal((await activate(second.token,firstProof.body.activationProof)).status,403);
      await prisma.adminInvitationOtp.create({data:{invitationId:first.invitation.id,
        codeHash:hashOtp(first.invitation.id,'150946'),createdAt:new Date(first.otp.createdAt.getTime()+1),
        expiresAt:new Date(Date.now()+120_000),maxAttempts:5}});
      const renewed = await verify(first.token,'150946');
      assert.equal(renewed.status,200);
      assert.notEqual(renewed.body.activationProof,firstProof.body.activationProof);
      assert.equal((await activate(first.token,firstProof.body.activationProof)).status,403);
      assert.equal(await prisma.user.count({where:{email:{in:[first.invitation.email,second.invitation.email]}}}),0);
      assert.equal((await prisma.adminInvitationOtp.findUniqueOrThrow({where:{id:second.otp.id}})).consumedAt,null);
      const accepted = await activate(second.token,secondProof.body.activationProof);
      assert.equal(accepted.status,201);
      const user = await prisma.user.findUniqueOrThrow({where:{email:second.invitation.email},include:{adminPermissions:true}});
      assert.equal(user.role,'ADMIN');
      assert.deepEqual(user.adminPermissions.map(entry=>entry.permission),[permission]);
      assert.equal((await activate(second.token,secondProof.body.activationProof)).status,400);
      assert.equal(await prisma.auditLog.count({where:{targetId:user.id,action:'ADMIN_INVITATION_ACCEPTED'}}),1);
    });

    await t.test('activation rejects a password above the sign-in limit without consuming the invitation',async()=>{
      const {token,code,invitation,otp} = await fixture('216643');
      const verified = await verify(token,code);
      assert.equal(verified.status,200);
      const response = await post('/api/auth/admin/activate',{token,activationProof:verified.body.activationProof,
        password:password+'a'.repeat(1025-password.length)});
      assert.equal(response.status,400);
      assert.equal((await prisma.adminInvitation.findUniqueOrThrow({where:{id:invitation.id}})).status,'PENDING');
      assert.equal((await prisma.adminInvitationOtp.findUniqueOrThrow({where:{id:otp.id}})).consumedAt,null);
      assert.equal((await activate(token,verified.body.activationProof)).status,201);
    });

    await t.test('only one live invitation and delivery are produced when two administrators submit the same email',async()=>{
      const otherAdmin = await prisma.user.create({data:{email:email(),role:'SUPER_ADMIN',status:'ACTIVE',
        fullName:'Second administrator fixture',passwordHash:'unused'}});
      const destination = email();
      const payload = {email:destination,permission,fullName:'Parallel invitee fixture'};
      const url = '/api/admin-invitations';
      assert.equal((await post(url,payload,actor(department))).status,403);
      const held = Promise.withResolvers();
      const unlock = Promise.withResolvers();
      const barrier = prisma.$transaction(async tx=>{
        const [{pid}] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
        await tx.$executeRaw`LOCK TABLE "AdminInvitation" IN SHARE MODE`;
        held.resolve(pid);
        await unlock.promise;
      },{timeout:8000});
      void barrier.catch(held.reject);
      const pid = await held.promise;
      const requests = Promise.all([
        post(url,payload,actor(admin)),
        post(url,{...payload,email:destination.toUpperCase(),permission:'MANAGE_TOWING'},actor(otherAdmin)),
      ]);
      void requests.catch(()=>{});
      try {
        const deadline = Date.now()+1000;
        while(Date.now()<deadline) {
          const [{waiting}] = await prisma.$queryRaw`
            SELECT COUNT(*)::int AS waiting FROM pg_stat_activity a WHERE ${pid} = ANY(pg_blocking_pids(a.pid))`;
          if(waiting>=2)break;
          await delay(20);
        }
      } finally {
        unlock.resolve();
        await barrier;
      }
      const results = await requests;
      assert.deepEqual(results.map(result=>result.status).sort(),[201,409]);
      const saved = await prisma.adminInvitation.findMany({where:{email:destination,status:'PENDING'}});
      assert.equal(saved.length,1);
      assert.equal(mail.filter(address=>address===destination).length,1);
      assert.equal(await prisma.auditLog.count({where:{targetId:saved[0].id,action:'ADMIN_INVITATION_CREATED'}}),1);
      assert.equal(saved[0].permission,results.find(result=>result.status===201).body.invitation.permission);
    });

    await t.test('a delivery failure preserves an invitation revoked while delivery was pending',async()=>{
      const address = email();
      const pending = {address,started:Promise.withResolvers(),release:Promise.withResolvers()};
      delivery = pending;
      const url = '/api/admin-invitations';
      const request = post(url,{email:address,permission,fullName:'Revoked invitee fixture'},actor(admin));
      void request.catch(()=>{});
      let id;
      try {
        await Promise.race([pending.started.promise,request.then(()=>assert.fail('Delivery did not start'))]);
        const invited = await prisma.adminInvitation.findFirstOrThrow({where:{email:address}});
        id = invited.id;
        invitationIds.push(id);
        assert.equal((await post(`${url}/${id}/revoke`,{},actor(admin),'PATCH')).status,200);
      } finally {
        pending.release.resolve();
        await request;
        delivery = undefined;
      }
      assert.equal((await request).status,502);
      assert.equal((await prisma.adminInvitation.findUnique({where:{id}}))?.status,'REVOKED');
      assert.equal(await prisma.auditLog.count({where:{targetId:id,action:'ADMIN_INVITATION_REVOKED'}}),1);
    });
  } finally {
    const closed = once(server,'close');
    server.close();
    await closed;
    const invites = await prisma.adminInvitation.findMany({where:{email:{in:emails}},select:{id:true}});
    const users = await prisma.user.findMany({where:{email:{in:emails}},select:{id:true}});
    await prisma.auditLog.deleteMany({where:{OR:[{targetId:{in:[...invitationIds,...invites.map(row=>row.id)]}},
      {actorId:{in:users.map(row=>row.id)}}]}});
    await prisma.adminInvitation.deleteMany({where:{email:{in:emails}}});
    await prisma.user.deleteMany({where:{email:{in:emails}}});
    await prisma.$disconnect();
  }
});
