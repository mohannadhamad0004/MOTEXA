import {Router} from 'express';
import type {Prisma} from '../generated/prisma/client.js';
import {prisma} from '../prisma.js';
import {actor,categories,choice,communityContact,communityExperts,field,specialties,type Tx} from '../services/consultation-policy.js';
import {containsCustomerName,hasPublicIdentifiers,normalizeWhatsAppNumber,whatsappClickToChat} from '../services/expert-community.js';
import {fail} from '../services/mechanic-policy.js';
import {communityPerspectives} from '../intelligence/community-perspectives.js';

export const expertCommunity = Router();
const router = expertCommunity;
const entries = ['EXPERT_REPLY','FOLLOW_UP','EXPERT_ANSWER'] as const;
const size = 15;
const questionFields = {id:true,title:true,body:true,category:true,specialization:true,createdAt:true} as const;
const entryFields = {id:true,kind:true,body:true,createdAt:true,selected:true} as const;

function publicText(input:unknown,min:number,max:number) {
  const value = field(input,min,max);
  if (hasPublicIdentifiers(value)) fail(400,'Remove contact details, links and vehicle identifiers before posting.');
  return value;
}

function pageBefore(value:unknown) {
  return value === undefined ? undefined : field(value,1,80);
}

async function lockQuestion(tx:Tx,id:string) {
  await tx.$queryRaw`SELECT "id" FROM "ExpertQuestion" WHERE "id"=${id} FOR UPDATE`;
  const row = await tx.expertQuestion.findUnique({where:{id},select:{customerId:true,customer:{select:{fullName:true}}}});
  if (!row) fail(404,'Discussion not found.');
  return row;
}

export async function validateCommunityInvitation(tx:Tx,id:string,customerId:string,mechanicId:string|undefined) {
  const question = await lockQuestion(tx,id);
  if (question.customerId!==customerId) fail(404,'Discussion not found.');
  const selected = await tx.expertEntry.findFirst({where:{questionId:id,selected:true},select:{authorId:true}});
  if (!selected||selected.authorId!==mechanicId) fail(409,'Choose the selected expert to continue privately.');
}

async function communityNotice(tx:Tx,userId:string,kind:string,title:string) {
  await tx.notification.create({data:{userId,kind:'CONSULTATION_COMMUNITY_'+kind,title,
    body:'Open MOTEXA Expert Community to view the discussion.'}});
}

router.get('/community/questions',async(req,res)=>{
  const who = await actor(res);
  const query = typeof req.query.q==='string' ? req.query.q.trim().slice(0,100) : '';
  const specialization = req.query.specialization===undefined ? undefined : choice(req.query.specialization,specialties);
  const before = pageBefore(req.query.before);
  const search = {contains:query,mode:'insensitive'} as const;
  const needsReply=req.query.needsReply==='true';
  if(needsReply&&who.role!=='MECHANIC')fail(403,'Mechanic access is required to view pending questions.');
  const where:Prisma.ExpertQuestionWhereInput = {
    specialization, ...(req.query.mine==='true' ? {customerId:who.id} : {}),
    ...(needsReply?{entries:{none:{kind:'EXPERT_REPLY',authorId:who.id}}}:{}),
    ...(query ? {OR:[{title:search},{body:search}]} : {}),
  };
  if (before && !await prisma.expertQuestion.findFirst({where:{...where,id:before},select:{id:true}}))
    fail(400,'Invalid discussion cursor.');
  const rowsPromise=prisma.expertQuestion.findMany({where,orderBy:[{createdAt:'desc'},{id:'desc'}],
    ...(before ? {cursor:{id:before},skip:1} : {}),take:size+1,
    select:{...questionFields,customerId:true,_count:{select:{entries:{where:{kind:'EXPERT_REPLY'}}}}}});
  const [rows,total]=await Promise.all([rowsPromise,needsReply?prisma.expertQuestion.count({where}):undefined]);
  const questions = rows.slice(0,size).map(({customerId,_count,body,...question})=>({
    ...question,preview:body.slice(0,180),mine:customerId===who.id,replies:_count.entries,
  }));
  res.json({success:true,questions,total,next:rows.length>size ? questions.at(-1)?.id : null});
});

router.post('/community/questions',async(req,res)=>{
  const who = await actor(res,'CUSTOMER');
  if (req.body?.publicConsent!==true) fail(400,'Confirm that the question is safe to share.');
  const title = publicText(req.body?.title,8,100);
  const body = publicText(req.body?.body,20,2000);
  const category = choice(req.body?.category,categories);
  const specialization = req.body?.specialization==null ? null : choice(req.body.specialization,specialties);
  const clientKey = field(req.body?.clientKey,8,80);
  const language:unknown = req.body?.perspectiveLanguage;
  if(language!==undefined&&language!=='ar'&&language!=='en')fail(400,'Choose a reply language.');
  const question = await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${who.id} FOR NO KEY UPDATE`;
    const previous = await tx.expertQuestion.findUnique({where:{customerId_clientKey:{customerId:who.id,clientKey}},select:questionFields});
    if (previous) {
      if (previous.title!==title||previous.body!==body||previous.category!==category||previous.specialization!==specialization)
        fail(409,'This submission key is already used.');
      return previous;
    }
    const customer = await tx.user.findUniqueOrThrow({where:{id:who.id},select:{fullName:true}});
    if (containsCustomerName(title+' '+body,customer.fullName)) fail(400,'Remove your name before posting.');
    return tx.expertQuestion.create({data:{customerId:who.id,title,body,category,specialization,clientKey},select:questionFields});
  });
  if(language===undefined){res.status(201).json({success:true,id:question.id});return;}
  const [ar,en]=await Promise.all([
    communityPerspectives(question.body,question.category,'ar',false),
    communityPerspectives(question.body,question.category,'en',false),
  ]);
  const instantByLanguage={ar,en};
  res.status(201).json({success:true,id:question.id,question,
    instant:{language,data:instantByLanguage[language]},instantByLanguage});
});

router.get('/community/questions/:id/perspectives',async(req,res)=>{
  await actor(res,'CUSTOMER');
  const language=req.query.language;
  if(language!=='ar'&&language!=='en')fail(400,'Choose a reply language.');
  const question=await prisma.expertQuestion.findUnique({
    where:{id:field(req.params.id,1,80)},select:{body:true,category:true},
  });
  if(!question)fail(404,'Discussion not found.');
  res.setHeader('Cache-Control','private, no-store');
  res.json({success:true,...await communityPerspectives(question.body,question.category,language)});
});

router.get('/community/questions/:id',async(req,res)=>{
  const who = await actor(res);
  const questionId = String(req.params.id);
  const before = pageBefore(req.query.before);
  const question = await prisma.expertQuestion.findUnique({where:{id:questionId},select:{...questionFields,customerId:true,
    _count:{select:{entries:{where:{kind:'EXPERT_REPLY'}}}}}});
  if (!question) fail(404,'Discussion not found.');
  const roots = {questionId,kind:'EXPERT_REPLY'};
  if (before && !await prisma.expertEntry.findFirst({where:{...roots,id:before},select:{id:true}}))
    fail(400,'Invalid reply cursor.');
  const select = {...entryFields,authorId:true,followups:{orderBy:[{createdAt:'asc' as const},{id:'asc' as const}],select:entryFields}};
  const [rows,selected] = await Promise.all([
    prisma.expertEntry.findMany({where:roots,select,orderBy:[{createdAt:'desc'},{id:'desc'}],
      ...(before ? {cursor:{id:before},skip:1} : {}),take:size+1}),
    !before ? prisma.expertEntry.findFirst({where:{...roots,selected:true},select}) : null,
  ]);
  const page = rows.slice(0,size);
  const visible = selected ? [selected,...page.filter(row=>row.id!==selected.id)] : page;
  const experts = await communityExperts(prisma,[...new Set(visible.map(row=>row.authorId))],null);
  const byId = new Map(experts.map(expert=>[expert.id,expert]));
  const replies = visible.map(({authorId,...reply})=>{
    const expert = byId.get(authorId);
    return {...reply,mine:authorId===who.id,expert:expert ? {
      id:expert.id,name:expert.name,specializations:expert.specializations,availability:expert.availability,
      experience:expert.experience,whatsapp:who.role==='CUSTOMER'&&expert.whatsapp,
    } : null};
  });
  const {id,title,body,category,specialization,createdAt,customerId,_count} = question;
  res.json({success:true,question:{id,title,body,category,specialization,createdAt,mine:who.id===customerId,replies:_count.entries},replies,
    next:rows.length>size ? page.at(-1)?.id : null});
});

router.post('/community/questions/:id/entries',async(req,res)=>{
  const who = await actor(res);
  const questionId = String(req.params.id);
  const kind = choice(req.body?.kind,entries);
  if (who.role!==(kind==='FOLLOW_UP'?'CUSTOMER':'MECHANIC')) fail(403,'This action is unavailable.');
  if (req.body?.publicConsent!==true) fail(400,'Confirm that the reply is safe to share.');
  const body = publicText(req.body?.body,kind==='EXPERT_REPLY'?20:5,2000);
  const parentId = kind==='EXPERT_REPLY' ? null : field(req.body?.parentId,1,80);
  const clientKey = field(req.body?.clientKey,8,80);
  const id = await prisma.$transaction(async tx=>{
    const question = await lockQuestion(tx,questionId);
    if (kind==='FOLLOW_UP'&&question.customerId!==who.id) fail(404,'Discussion not found.');
    const parent = parentId ? await tx.expertEntry.findFirst({where:{id:parentId,questionId,kind:'EXPERT_REPLY'},
      select:{authorId:true,_count:{select:{followups:{where:{kind:'FOLLOW_UP'}}}}}}) : null;
    if (parentId&&!parent) fail(404,'Reply not found.');
    if (kind==='EXPERT_ANSWER'&&(parent?.authorId!==who.id||!parent._count.followups)) fail(403,'This follow-up belongs to another expert.');
    const previous = await tx.expertEntry.findUnique({where:{questionId_authorId_clientKey:{questionId,authorId:who.id,clientKey}},
      select:{id:true,kind:true,body:true,parentId:true}});
    if (previous) {
      if (previous.kind!==kind||previous.body!==body||previous.parentId!==parentId) fail(409,'This submission key is already used.');
      return previous.id;
    }
    if (containsCustomerName(body,question.customer.fullName)) fail(400,'Remove the customer name before posting.');
    const row = await tx.expertEntry.create({data:{questionId,authorId:who.id,kind,body,parentId,clientKey},select:{id:true}});
    const target = kind==='FOLLOW_UP' ? parent!.authorId : question.customerId;
    await communityNotice(tx,target,kind,kind==='FOLLOW_UP'?'A customer asked a follow-up question':'An expert replied to your vehicle question');
    return row.id;
  });
  res.status(201).json({success:true,id});
});

router.post('/community/questions/:id/select',async(req,res)=>{
  const who = await actor(res,'CUSTOMER');
  const id = String(req.params.id);
  const replyId = field(req.body?.replyId,1,80);
  await prisma.$transaction(async tx=>{
    const question = await lockQuestion(tx,id);
    if (question.customerId!==who.id) fail(404,'Discussion not found.');
    const reply = await tx.expertEntry.findFirst({where:{id:replyId,questionId:id,kind:'EXPERT_REPLY'},select:{selected:true,authorId:true}});
    if (!reply) fail(404,'Reply not found.');
    const stillVerified = await tx.mechanicProfile.findFirst({
      where:{userId:reply.authorId,verificationStatus:'VERIFIED',user:{role:'MECHANIC',status:'ACTIVE'}},select:{id:true},
    });
    if (!stillVerified) fail(409,'This expert is no longer verified.');
    if (reply.selected) return;
    await tx.expertEntry.updateMany({where:{questionId:id,selected:true},data:{selected:false}});
    await tx.expertEntry.update({where:{id:replyId},data:{selected:true}});
    await communityNotice(tx,reply.authorId,'SELECTED','A customer selected your expert reply');
  });
  res.json({success:true});
});

router.get('/community/whatsapp-consent',async(_req,res)=>{
  const who = await actor(res,'MECHANIC');
  const profile = await prisma.mechanicProfile.findUnique({where:{userId:who.id},
    select:{offersOnline:true,phoneNumber:true,user:{select:{consultationAvailability:{select:{whatsappConsentNumber:true}}}}}});
  const number = normalizeWhatsAppNumber(profile?.phoneNumber);
  res.json({success:true,eligible:!!profile?.offersOnline&&!!number,enabled:!!number&&number===profile?.user.consultationAvailability?.whatsappConsentNumber});
});

router.put('/community/whatsapp-consent',async(req,res)=>{
  const who = await actor(res,'MECHANIC');
  const enabled = req.body?.enabled;
  if (typeof enabled!=='boolean') fail(400,'Choose a WhatsApp consent setting.');
  await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "id" FROM "MechanicProfile" WHERE "userId"=${who.id} FOR UPDATE`;
    const profile = await tx.mechanicProfile.findUnique({where:{userId:who.id},select:{offersOnline:true,phoneNumber:true,verificationStatus:true}});
    const number = normalizeWhatsAppNumber(profile?.phoneNumber);
    if (enabled&&(!profile?.offersOnline||profile.verificationStatus!=='VERIFIED'||!number))
      fail(409,'Use an approved online profile with an international contact number including its country code.');
    const whatsappConsentNumber = enabled ? number : null;
    await tx.consultationAvailability.upsert({where:{mechanicId:who.id},
      create:{mechanicId:who.id,whatsappConsentNumber},update:{whatsappConsentNumber}});
  });
  res.json({success:true,enabled});
});

router.post('/community/experts/:id/whatsapp',async(req,res)=>{
  await actor(res,'CUSTOMER');
  const id = field(req.params.id,1,80);
  const message = req.body?.message===undefined ? undefined : field(req.body.message,1,300);
  if (message&&req.body?.shareMessage!==true) fail(400,'Confirm that you want to share this message with WhatsApp.');
  const number = await communityContact(prisma,id);
  if (!number) fail(404,'WhatsApp contact is unavailable.');
  res.json({success:true,url:whatsappClickToChat(number,message)});
});

