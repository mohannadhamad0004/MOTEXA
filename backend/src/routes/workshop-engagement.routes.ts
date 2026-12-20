import {Router,type Response} from 'express';
import type {Prisma} from '../generated/prisma/client.js';
import {prisma} from '../prisma.js';
import {fail} from '../services/mechanic-policy.js';

const router=Router();
const readable=['ACCEPTED','IN_PROGRESS','COMPLETED'];
const active=['ACCEPTED','IN_PROGRESS'];
const sender={select:{id:true,fullName:true,role:true}} as const;

function participant(res:Response) {
  const {id,role}=res.locals.authUser;
  if(role!=='CUSTOMER'&&role!=='MECHANIC')fail(403,'This account cannot use workshop services.');
  return {id:id as string,role:role as 'CUSTOMER'|'MECHANIC'};
}
async function workshop(tx:Prisma.TransactionClient,id:string,who:ReturnType<typeof participant>) {
  const request=await tx.serviceRequest.findFirst({
    where:{id,mode:'WORKSHOP',...(who.role==='CUSTOMER'?{customerId:who.id}:{mechanicId:who.id})},
    select:{id:true,status:true,mechanicId:true,customerId:true},
  });
  if(!request)fail(404,'Workshop request not found.');
  return request;
}
function note(value:unknown,min:number,max:number) {
  if(typeof value!=='string'||value.trim().length<min||value.trim().length>max)
    fail(400,'Enter valid text.');
  return value.trim();
}
router.get('/:id/messages',async(req,res)=>{
  const who=participant(res),id=String(req.params.id);
  const request=await workshop(prisma,id,who);
  if(!readable.includes(request.status))fail(409,'This conversation is not available.');
  const before=typeof req.query.before==='string'?req.query.before:undefined;
  if(before&&!(await prisma.mechanicMessage.findFirst({where:{id:before,serviceRequestId:id},select:{id:true}})))
    fail(400,'Invalid conversation cursor.');
  const rows=await prisma.mechanicMessage.findMany({where:{serviceRequestId:id},include:{sender},
    orderBy:[{createdAt:'desc'},{id:'desc'}],take:51,...(before?{cursor:{id:before},skip:1}:{})});
  res.json({success:true,messages:rows.slice(0,50).reverse(),hasMore:rows.length>50});
});
router.post('/:id/messages',async(req,res)=>{
  const who=participant(res),id=String(req.params.id),body=note(req.body?.body,1,2000);
  const message=await prisma.$transaction(async tx=>{
    await workshop(tx,id,who);
    await tx.$queryRaw`SELECT "id" FROM "ServiceRequest" WHERE "id"=${id} FOR UPDATE`;
    const request=await workshop(tx,id,who);
    if(!active.includes(request.status))fail(409,'Messages can be sent while the workshop service is active.');
    if(await tx.mechanicMessage.count({where:{serviceRequestId:id,senderId:who.id,createdAt:{gte:new Date(Date.now()-60_000)}}})>=15)
      fail(429,'Wait before sending another message.');
    const profile=await tx.mechanicProfile.findUnique({where:{userId:request.mechanicId},select:{id:true}});
    if(!profile)fail(404,'Mechanic profile not found.');
    const saved=await tx.mechanicMessage.create({data:{serviceRequestId:id,profileId:profile.id,senderId:who.id,body},include:{sender}});
    await tx.notification.create({data:{userId:who.role==='CUSTOMER'?request.mechanicId:request.customerId,
      relatedUserId:who.id,serviceRequestId:id,kind:'SERVICE_REQUEST_MESSAGE',title:'New workshop message',body:'Open your service request to read the message.'}});
    return saved;
  });
  res.status(201).json({success:true,message});
});
router.post('/:id/review',async(req,res)=>{
  const who=participant(res),id=String(req.params.id);
  if(who.role!=='CUSTOMER')fail(403,'Only the customer can review a visit.');
  const rating=req.body?.rating,feedback=note(req.body?.feedback,2,1000);
  if(!Number.isInteger(rating)||rating<1||rating>5)fail(400,'Choose a rating from 1 to 5.');
  const {review,created}=await prisma.$transaction(async tx=>{
    const request=await workshop(tx,id,who);
    if(request.status!=='COMPLETED')fail(409,'Complete the visit before reviewing it.');
    const inserted=await tx.workshopReview.createMany({data:[{requestId:id,rating,feedback}],skipDuplicates:true});
    const saved=await tx.workshopReview.findUniqueOrThrow({where:{requestId:id}});
    if(saved.rating!==rating||saved.feedback!==feedback)fail(409,'This visit already has a different review.');
    if(inserted.count)await tx.notification.create({data:{userId:request.mechanicId,relatedUserId:who.id,serviceRequestId:id,
      kind:'SERVICE_REQUEST_REVIEW',title:'New workshop review',body:'Open the completed request to see the review.'}});
    return {review:saved,created:inserted.count===1};
  });
  res.status(created?201:200).json({success:true,review});
});
export default router;
