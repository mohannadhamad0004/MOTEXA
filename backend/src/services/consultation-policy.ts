import {consentedWhatsAppNumber} from './expert-community.js';
import type {Response} from 'express';
import type {Prisma} from '../generated/prisma/client.js';
import {prisma} from '../prisma.js';
import {fail,SPECIALIZATIONS} from './mechanic-policy.js';

export type Tx = Prisma.TransactionClient;
export type Actor = {id:string;role:'CUSTOMER'|'MECHANIC'};
export const assigned = ['ACCEPTED','IN_PROGRESS'];
export const mediaFields = {id:true,mime:true,size:true,duration:true} as const;
export const messageFields = {
  id:true,senderId:true,clientKey:true,body:true,createdAt:true,deliveredAt:true,readAt:true,
  attachments:{select:mediaFields},
} as const;

export function field(value:unknown,min:number,max:number) {
  if(typeof value!=='string'||value.trim().length<min||value.trim().length>max)fail(400,'Check the required details.');
  return value.trim();
}
export function choice<const T extends readonly string[]>(value:unknown, list:T):T[number] {
  if(typeof value!=='string'||!list.includes(value))fail(400,'Choose a valid option.');
  return value;
}
export const categories=['STARTING','ENGINE','ELECTRICAL','TRANSMISSION','HANDLING','UNKNOWN'] as const;
export const outcomes=['REMOTE','WORKSHOP','ON_SITE','ASSESSMENT'] as const;
export const specialties= SPECIALIZATIONS;
export const terminal=['COMPLETED','CANCELLED','FAILED','EXPIRED','UNMATCHED'];

export async function actor(res:Response,role?:Actor['role']):Promise<Actor> {
  const user=res.locals.authUser;
  if(!['CUSTOMER','MECHANIC'].includes(user.role)||(role&&user.role!==role))fail(403,'This account cannot access this workspace.');
  if(user.role==='MECHANIC' && !(await prisma.mechanicProfile.findFirst({
    where:{userId:user.id,verificationStatus:'VERIFIED'},select:{id:true},
  })))fail(403,'Mechanic approval is required.');
  return {id:user.id,role:user.role};
}
export function peerId(room:{customerId:string;request:{mechanicId:string}|null},who:Actor) {
  return who.role==='CUSTOMER'?room.request?.mechanicId:room.customerId;
}

const roomSelect={
  id:true,customerId:true,vehicleId:true,vehicleSnapshot:true,category:true,specialization:true,description:true,
  beganAt:true,expiresAt:true,createdAt:true,closedAt:true,status:true,requestId:true,report:true,rating:true,feedback:true,
  customer:{select:{fullName:true}},request:{select:{mechanicId:true,mechanic:{select:{fullName:true}}}},
} satisfies Prisma.ConsultationSelect;
export type Room = Prisma.ConsultationGetPayload<{select:typeof roomSelect}>;

export async function readRoom(tx:Tx,id:string,who:Actor,access:'private'|'invite'='private',lock=false) {
  const where:Prisma.ConsultationWhereInput={id,...(who.role==='CUSTOMER'?{customerId:who.id}:access==='invite'
    ?{invites:{some:{mechanicId:who.id}}}:{request:{mechanicId:who.id}})};
  if(!(await tx.consultation.findFirst({where,select:{id:true}})))fail(404,'Consultation not found.');
  if(lock)await tx.$queryRaw`SELECT "id" FROM "Consultation" WHERE "id"=${id} FOR UPDATE`;
  const room=await tx.consultation.findFirst({where,select:roomSelect});
  if(!room)fail(404,'Consultation not found.');
  return room;
}

export function requireActive(room:Room) {
  if(room.status!=='ACTIVE'||!room.requestId)fail(409,'This consultation is closed or is waiting for assignment.');
}
export function requireAssigned(room:Room) {
  if(!room.requestId)fail(409,'Wait for a mechanic to be selected.');
}

export async function notice(tx:Tx,userId:string,kind:string,senderId?:string) {
  const headlines:Record<string,string>={
    INVITED:'New online consultation invitation',ACCEPTED:'A mechanic accepted your consultation invitation',
    SELECTED:'You were selected for an online consultation',CLOSED:'Online consultation invitation closed',
    MESSAGE:'New consultation message',RINGING:'Incoming consultation call',MISSED:'Missed consultation call',
    COMPLETED:'Your consultation report is ready',CANCELLED:'Online consultation cancelled',
    FAILED:'Online consultation closed',EXPIRED:'Online consultation expired',UNMATCHED:'No mechanic available for the consultation',
  };
  await tx.notification.create({data:{userId,relatedUserId:senderId,kind:'CONSULTATION_'+kind,
    title:headlines[kind]??'Online consultation updated',body:'Open Online Consultation in MOTEXA for details.'}});
}

export async function closeInvites(tx:Tx,id:string,selected?:string) {
  const pending=await tx.consultationInvitation.findMany({
    where:{consultationId:id,status:{in:['INVITED','ACCEPTED']},...(selected?{mechanicId:{not:selected}}:{})},
    select:{mechanicId:true},
  });
  if(!pending.length)return;
  await tx.consultationInvitation.updateMany({
    where:{consultationId:id,mechanicId:{in:pending.map(i=>i.mechanicId)}},data:{status:'CLOSED'},
  });
  await tx.notification.createMany({data:pending.map(i=>({
    userId:i.mechanicId,kind:'CONSULTATION_CLOSED',title:'Online consultation invitation closed',body:'Open Online Consultation in MOTEXA for details.',
  }))});
}

export async function expireRoom(tx:Tx,room:Room) {
  if(room.status!=='MATCHING'||room.expiresAt.getTime()>Date.now())return false;
  await tx.consultation.update({where:{id:room.id},data:{status:'EXPIRED',closedAt:new Date()}});
  await closeInvites(tx,room.id);
  await notice(tx,room.customerId,'EXPIRED');
  return true;
}

const profileFields={
  userId:true,verificationStatus:true,specializations:true,yearsOfExperience:true,experienceSummary:true,city:true,
  submissionVersion:true,offersOnline:true,phoneNumber:true,user:{select:{fullName:true,status:true,role:true, consultationAvailability:{select:{available:true,whatsappConsentNumber:true}}}},
  tests:{select:{submissionVersion:true,attempt:true,reviewedAt:true,assessment:true},orderBy:{attempt:'desc'}},
} satisfies Prisma.MechanicProfileSelect;
type Profile = Prisma.MechanicProfileGetPayload<{select:typeof profileFields}>;

function approvedFor(profile:Profile,specialization:string|null) {
  const assessment=profile.tests.find(test=>test.submissionVersion===profile.submissionVersion);
  return profile.offersOnline&&profile.verificationStatus==='VERIFIED'&&profile.user.status==='ACTIVE'&&profile.user.role==='MECHANIC'
    && (specialization?profile.specializations.includes(specialization):profile.specializations.length>0)
    && (!assessment||!!assessment.reviewedAt&&assessment.assessment==='PASSED');
}

function qualified(profile:Profile,specialization:string|null) {
  return approvedFor(profile,specialization)&&!!profile.user.consultationAvailability?.available;
}

export async function eligible(tx:Tx,id:string,specialization:string|null,requireMatchingAvailability=true) {
  const profile=await tx.mechanicProfile.findUnique({where:{userId:id},select:profileFields});
  if(!profile||!approvedFor(profile,specialization))return false;
  if(requireMatchingAvailability&&!profile.user.consultationAvailability?.available)return false;
  return !(await tx.serviceRequest.count({where:{mechanicId:id,status:{in:assigned}}}));
}

async function metrics(tx:Tx,ids:string[]) {
  if(!ids.length)return new Map<string,{rating:number|null;ratingCount:number;completed:number}>();
  const rows=await tx.$queryRaw<{mechanicId:string;rating:number|null;ratingCount:number;completed:number}[]>`
    SELECT r."mechanicId", ROUND(AVG(c."rating"),1)::float8 AS rating,
      COUNT(c."rating")::int AS "ratingCount", COUNT(*)::int AS completed
    FROM "Consultation" c JOIN "ServiceRequest" r ON c."requestId"=r."id"
    WHERE c."status"='COMPLETED' AND r."mechanicId"=ANY(${ids}::text[]) GROUP BY r."mechanicId"`;
  return new Map(rows.map(row=>[row.mechanicId,row]));
}

export async function rank(tx:Tx,specialization:string|null) {
  const profiles=await tx.mechanicProfile.findMany({
    where:{verificationStatus:'VERIFIED',offersOnline:true,...(specialization?{specializations:{has:specialization}}:{}),
      user:{status:'ACTIVE',role:'MECHANIC',consultationAvailability:{available:true},receivedServiceRequests:{none:{status:{in:assigned}}}}},
    select:profileFields,
  });
  const candidates=profiles.filter(profile=>qualified(profile,specialization));
  const ratings=await metrics(tx,candidates.map(p=>p.userId));
  return candidates.sort((a,b)=>(ratings.get(b.userId)?.rating??0)-(ratings.get(a.userId)?.rating??0)
    ||(ratings.get(b.userId)?.ratingCount??0)-(ratings.get(a.userId)?.ratingCount??0)
    ||(b.yearsOfExperience??0)-(a.yearsOfExperience??0)
    ||(specialization?0:b.specializations.length-a.specializations.length)||a.userId.localeCompare(b.userId)).slice(0,5);
}

async function busyMechanics(tx:Tx,ids:string[]) {
  if(!ids.length)return new Set<string>();
  return new Set((await tx.serviceRequest.findMany({
    where:{mechanicId:{in:ids},status:{in:assigned}},select:{mechanicId:true},
  })).map(row=>row.mechanicId));
}

function specialist(profile:Profile,specialization:string|null,busy:Set<string>,
  stats:{rating:number|null;ratingCount:number;completed:number}|undefined,acceptedInvitation=false) {
  const availability=!approvedFor(profile,specialization)?'UNAVAILABLE'
    :busy.has(profile.userId)?'BUSY'
    :!acceptedInvitation&&!profile.user.consultationAvailability?.available?'OFFLINE':'AVAILABLE';
  return {id:profile.userId,name:profile.user.fullName,city:profile.city,specializations:profile.specializations,
    experience:profile.yearsOfExperience,summary:profile.experienceSummary,verified:profile.verificationStatus==='VERIFIED',
    whatsapp:!!approvedFor(profile,specialization)&&!!consentedWhatsAppNumber(profile.phoneNumber,profile.user.consultationAvailability?.whatsappConsentNumber),
    availability,available:availability==='AVAILABLE',
    rating:stats?.rating??null,ratingCount:stats?.ratingCount??0,completed:stats?.completed??0};
}

export async function communityExperts(tx:Tx,ids:string[],specialization:string|null) {
  if(!ids.length)return [];
  const profiles=await tx.mechanicProfile.findMany({where:{userId:{in:ids}},select:profileFields});
  const approved=profiles.filter(profile=>profile.verificationStatus==='VERIFIED'&&profile.user.status==='ACTIVE'&&profile.user.role==='MECHANIC');
  const busy=await busyMechanics(tx,approved.map(profile=>profile.userId));
  return approved.map(profile=>specialist(profile,specialization,busy,undefined));
}

export async function communityContact(tx:Tx,id:string) {
  const profile=await tx.mechanicProfile.findUnique({where:{userId:id},select:profileFields});
  if(!profile||!approvedFor(profile,null))return null;
  return consentedWhatsAppNumber(profile.phoneNumber,profile.user.consultationAvailability?.whatsappConsentNumber);
}
export async function mechanicDirectory(tx:Tx,specialization:string|null,expertId?:string,community=false) {
  const profiles=await tx.mechanicProfile.findMany({
    where:{userId:expertId,verificationStatus:'VERIFIED',offersOnline:true,user:{status:'ACTIVE',role:'MECHANIC',
      ...(community?{NOT:{email:{endsWith:'@motexa.test',mode:'insensitive' as const}}}:{})},
      specializations:specialization?{has:specialization}:{isEmpty:false}},
    select:profileFields,
  });
  const approved=profiles.filter(profile=>approvedFor(profile,specialization));
  const ids=approved.map(profile=>profile.userId);
  const [ratings,busy]=await Promise.all([metrics(tx,ids),busyMechanics(tx,ids)]);
  return approved.map(profile=>specialist(profile,specialization,busy,ratings.get(profile.userId)))
    .sort((a,b)=>Number(b.available)-Number(a.available)||(b.rating??0)-(a.rating??0)
      ||b.ratingCount-a.ratingCount||a.name.localeCompare(b.name)||a.id.localeCompare(b.id)).slice(0,50);
}

export async function candidates(tx:Tx,id:string,specialization:string|null) {
  const invites=await tx.consultationInvitation.findMany({
    where:{consultationId:id,status:{in:['ACCEPTED','SELECTED']}},
    select:{mechanicId:true,status:true,mechanic:{select:{mechanicProfile:{select:profileFields},
      consultationAvailability:{select:{avatar:true}}}}},orderBy:{createdAt:'asc'},
  });
  const ids=invites.map(invite=>invite.mechanicId);
  const [ratings,busy]=await Promise.all([metrics(tx,ids),busyMechanics(tx,ids)]);
  return invites.flatMap(invite=>{
    const p=invite.mechanic.mechanicProfile;
    if(!p)return [];
    const avatar=invite.mechanic.consultationAvailability?.avatar;
    return [{...specialist(p,specialization,busy,ratings.get(p.userId),true),
      avatar:avatar?'data:image/jpeg;base64,'+Buffer.from(avatar).toString('base64'):null,status:invite.status}];
  });
}

export async function linkConsultationHandoff(tx:Tx,source:unknown,customerId:string,vehicleId:string|null,mode:string,requestId:string) {
  if(source===undefined)return;
  const id=field(source,1,100);
  const room=await tx.consultation.findFirst({where:{id,customerId,status:'COMPLETED'},select:{vehicleId:true,report:true}});
  if(!room||room.vehicleId!==vehicleId||!(mode==='WORKSHOP'||mode==='ON_SITE')
    ||(room.report as {outcome?:string}|null)?.outcome!==mode)fail(400,'This consultation cannot be shared with that booking.');
  await tx.consultationHandoff.create({data:{consultationId:id,requestId}});
}

export function attachmentIds(value:unknown,max=3) {
  if(value===undefined)return [];
  if(!Array.isArray(value)||value.length>max)fail(400,'Choose fewer attachments.');
  const ids=value.map(id=>field(id,1,100));
  if(new Set(ids).size!==ids.length)fail(400,'Duplicate attachment.');
  return ids;
}

export async function attach(tx:Tx,ids:string[],uploaderId:string,consultationId:string,messageId?:string) {
  if(!ids.length)return;
  const claimed=await tx.consultationMedia.updateMany({
    where:{id:{in:ids},uploaderId,consultationId:null,messageId:null,createdAt:{gte:new Date(Date.now()-60*60_000)}},
    data:{consultationId,messageId},
  });
  if(claimed.count!==ids.length)fail(400,'An attachment expired or is unavailable. Upload it again.');
}
