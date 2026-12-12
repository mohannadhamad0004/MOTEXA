import type {Prisma} from '../generated/prisma/client.js';
import {prisma} from '../prisma.js';

export const awaitingResponseMs=24*60*60_000;
const expiredDecision='WORKSHOP_RESPONSE_EXPIRED';

// Keep the existing persisted service status constraint and expose the reason to clients.
export function presentWorkshopExpiry<T extends {mode:string;status:string;decisionNote:string|null}>(row:T):T {
  return row.mode==='WORKSHOP'&&row.status==='CANCELLED'&&row.decisionNote===expiredDecision
    ?{...row,status:'EXPIRED',decisionNote:null}:row;
}
type Waiting={id:string;customerId:string;mechanicId:string;title:string};

export async function expireWorkshopRequest(tx:Prisma.TransactionClient,request:Waiting,now:Date) {
  const changed=await tx.serviceRequest.updateMany({
    where:{id:request.id,mode:'WORKSHOP',status:'NEW',responseExpiresAt:{lte:now}},
    data:{status:'CANCELLED',decisionNote:expiredDecision,version:{increment:1}},
  });
  if(!changed.count)return false;
  await tx.notification.create({data:{userId:request.customerId,relatedUserId:request.mechanicId,
    serviceRequestId:request.id,kind:'SERVICE_REQUEST_EXPIRED',title:'Workshop request expired',body:request.title}});
  return true;
}

let sweep:Promise<void>|undefined;
let nextSweep=0;
export function expireWorkshopRequests() {
  if(sweep)return sweep;
  if(Date.now()<nextSweep)return Promise.resolve();
  sweep=(async()=>{
    const now=new Date();
    const rows=await prisma.serviceRequest.findMany({
      where:{mode:'WORKSHOP',status:'NEW',responseExpiresAt:{lte:now}},
      select:{id:true,customerId:true,mechanicId:true,title:true},take:100,
      orderBy:{responseExpiresAt:'asc'},
    });
    for(const row of rows)await prisma.$transaction(tx=>expireWorkshopRequest(tx,row,now));
    nextSweep=Date.now()+5000;
  })().finally(()=>{sweep=undefined;});
  return sweep;
}

export async function workshopRatings(ids:string[]) {
  if(!ids.length)return new Map<string,{rating:number;ratingCount:number}>();
  const rows=await prisma.$queryRaw<{mechanicId:string;rating:number;ratingCount:number}[]>`
    SELECT s."mechanicId", round(avg(r."rating"),1)::float8 AS rating, count(*)::int AS "ratingCount"
    FROM "WorkshopReview" r JOIN "ServiceRequest" s ON s.id=r."requestId"
    WHERE s."mechanicId"=ANY(${ids}::text[]) GROUP BY s."mechanicId"`;
  return new Map(rows.map(row=>[row.mechanicId,row]));
}
