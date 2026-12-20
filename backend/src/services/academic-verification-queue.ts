import {randomUUID} from 'node:crypto';
import {prisma} from '../prisma.js';
import {academicQueueEnabled,eligibleForAcademicQueue,reviewAcademicLicense,sharedAcademicDemoUserIds} from './mechanic-academic-verification.js';
import {fail} from './mechanic-policy.js';

export const academicQueueSelectionLimit=4;
const maxAttempts=3;
const queueLock=64020195;
type Target={userId:string;submissionVersion:number};
type Claimed=Target&{id:string;reviewerId:string;leaseToken:string};
type BatchRow={id:string;createdAt:Date};
type ItemRow=Target&{id:string;applicantName:string;state:string;result:unknown};

export async function createAcademicBatch(reviewerId:string,targets:Target[]){
  return prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(${queueLock})) AS guard`;
    const backlog=await tx.$queryRaw<{count:number}[]>`
      SELECT count(*)::int AS count FROM "AcademicVerificationTask" WHERE "state"<>'DONE'`;
    if(backlog[0].count+targets.length>100)fail(429,'The academic queue is full. Try again later.');
    const profiles=await tx.mechanicProfile.findMany({
      where:{userId:{in:targets.map(target=>target.userId)}},
      select:{userId:true,submissionVersion:true,submittedAt:true,verificationStatus:true,
        user:{select:{email:true,status:true,fullName:true}}},
    });
    const batchId=randomUUID();
    await tx.$executeRaw`INSERT INTO "AcademicVerificationBatch" ("id","reviewerId") VALUES (${batchId},${reviewerId})`;
    let inserted=0;
    for(const [position,target] of targets.entries()){
      const profile=profiles.find(item=>item.userId===target.userId);
      if(!profile?.submittedAt||profile.submissionVersion!==target.submissionVersion||!eligibleForAcademicQueue(profile))
        fail(409,'One or more academic applications are no longer eligible. Refresh the list.');
      inserted+=await tx.$executeRaw`
        INSERT INTO "AcademicVerificationTask" ("id","batchId","userId","submissionVersion","applicantName","position")
        VALUES (${randomUUID()},${batchId},${target.userId},${target.submissionVersion},${profile.user.fullName},${position})
        ON CONFLICT ("userId","submissionVersion") DO NOTHING`;
    }
    if(inserted!==targets.length)fail(409,'A selected application is already queued or has been examined.');
    return batchId;
  });
}

export async function queuedAcademicVersions(userIds:string[]){
  if(!userIds.length)return new Set<string>();
  const rows=await prisma.$queryRaw<Target[]>`
    SELECT "userId","submissionVersion" FROM "AcademicVerificationTask"
    WHERE "userId"=ANY(${userIds}::text[])`;
  return new Set(rows.map(row=>row.userId+':'+row.submissionVersion));
}

export async function readAcademicBatches(reviewerId:string,batchId?:string){
  const batches=batchId?await prisma.$queryRaw<BatchRow[]>`
    SELECT "id","createdAt" FROM "AcademicVerificationBatch" WHERE "reviewerId"=${reviewerId} AND "id"=${batchId}`:
    await prisma.$queryRaw<BatchRow[]>`
    WITH recent AS (
      SELECT "id" FROM "AcademicVerificationBatch" WHERE "reviewerId"=${reviewerId}
      ORDER BY "createdAt" DESC,"id" DESC LIMIT 10
    )
    SELECT b."id",b."createdAt" FROM "AcademicVerificationBatch" b
    WHERE b."reviewerId"=${reviewerId} AND (b."id" IN (SELECT "id" FROM recent) OR EXISTS (
      SELECT 1 FROM "AcademicVerificationTask" t WHERE t."batchId"=b."id" AND t."state"<>'DONE'))
    ORDER BY b."createdAt" DESC,b."id" DESC`;
  return Promise.all(batches.map(async batch=>({
    ...batch,items:await prisma.$queryRaw<ItemRow[]>`
      SELECT "id","userId","submissionVersion","applicantName","state","result"
      FROM "AcademicVerificationTask" WHERE "batchId"=${batch.id} ORDER BY "position"`,
  })));
}

async function claim(){
  const demoIds=sharedAcademicDemoUserIds();
  return prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(${queueLock})) AS guard`;
    await tx.$executeRaw`
      UPDATE "AcademicVerificationTask" SET "state"='DONE',"finishedAt"=now(),
        "result"='{"decision":"UNAVAILABLE"}'::jsonb,"leaseToken"=NULL,"leaseUntil"=NULL
      WHERE "state"='RUNNING' AND "leaseUntil"<now() AND "attempts">=${maxAttempts}
        AND (${!demoIds} OR "userId"=ANY(${demoIds??[]}::text[]))`;
    // Keep one OCR worker across all processes using this academic database.
    const token=randomUUID();
    const [row]=await tx.$queryRaw<Claimed[]>`
      WITH next AS (
        SELECT t."id",b."reviewerId" FROM "AcademicVerificationTask" t
        JOIN "AcademicVerificationBatch" b ON b."id"=t."batchId"
        WHERE (t."state"='QUEUED' OR (t."state"='RUNNING' AND t."leaseUntil"<now()))
          AND (${!demoIds} OR t."userId"=ANY(${demoIds??[]}::text[]))
          AND NOT EXISTS (SELECT 1 FROM "AcademicVerificationTask" live
            WHERE live."state"='RUNNING' AND live."leaseUntil">=now()
              AND (${!demoIds} OR live."userId"=ANY(${demoIds??[]}::text[])))
        ORDER BY b."createdAt",t."position",t."id" LIMIT 1 FOR UPDATE OF t SKIP LOCKED
      )
      UPDATE "AcademicVerificationTask" t SET "state"='RUNNING',"attempts"=t."attempts"+1,
        "leaseToken"=${token},"leaseUntil"=now()+interval '90 seconds'
      FROM next WHERE t."id"=next."id"
      RETURNING t."id",t."userId",t."submissionVersion",t."leaseToken",next."reviewerId"`;
    return row;
  });
}

export async function processAcademicQueueItem(){
  if(!academicQueueEnabled())return false;
  const task=await claim();
  if(!task)return false;
  // The verifier records the decision and completes the queue item in the same transaction.
  await reviewAcademicLicense(task,task.reviewerId,{id:task.id,token:task.leaseToken});
  return true;
}

export function startAcademicVerificationWorker(){
  if(!academicQueueEnabled())return;
  let running=false;
  const tick=async()=>{
    if(running)return;
    running=true;
    try{
      for(let processed=0;processed<4;processed++){
        if(!await processAcademicQueueItem())break;
      }
    }
    catch(error){console.error('Academic queue worker failed',{name:error instanceof Error?error.name:'unknown'});}
    finally{running=false;}
  };
  void tick();
  setInterval(()=>void tick(),1000).unref();
}
