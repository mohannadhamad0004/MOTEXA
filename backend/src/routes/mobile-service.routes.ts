import {indoorTrackingSession, isIndoorTrackingSession, permitsIndoorTracking} from '../services/indoor-tracking-policy.js';
import {attachHandoff,handoffId} from '../intelligence/service-handoff.js';
import {createHash, randomUUID} from 'node:crypto';
import {Router, type Request, type Response, type NextFunction} from 'express';
import type {Prisma} from '../generated/prisma/client.js';
import {prisma} from '../prisma.js';
import {requireAuth} from '../middleware/auth.middleware.js';
import {fail, MechanicError, SPECIALIZATIONS} from '../services/mechanic-policy.js';
import {linkConsultationHandoff} from '../services/consultation-policy.js';
import {prepareVehiclePhoto} from '../services/vehicle-photo.js';
import {
  assignedStatuses, openStatuses, destinationStages, clearPosition, clearDestination,
  metersBetween, mobileCoverageMeters, transition, type ParticipantRole, type Point,
} from '../services/mobile-service-policy.js';

const router = Router();
router.use(requireAuth, (_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
});

const waitMs = 10 * 60_000;
const positionLifetime = 30_000;
const maxDistance = mobileCoverageMeters;
const included = {
  consultationHandoff:{select:{consultationId:true}},
  customer: {select:{fullName:true}},
  mechanic: {select:{fullName:true,role:true,status:true,mechanicProfile:{select:{verificationStatus:true}}}},
  savedVehicle: {select:{make:true,model:true,year:true,fuel:true}},
  mobile: {include:{photos:{select:{id:true},orderBy:{id:'asc'}}}},
} satisfies Prisma.ServiceRequestInclude;
type Booking = Prisma.ServiceRequestGetPayload<{include:typeof included}>;
type Tx = Prisma.TransactionClient;

function actor(res: Response, expected?: ParticipantRole): {id:string; role:ParticipantRole} {
  const {id, role} = res.locals.authUser;
  if ((role !== 'CUSTOMER' && role !== 'MECHANIC') || (expected && role !== expected))
    fail(403, 'This action is unavailable for this account.');
  return {id, role};
}

function field(value: unknown, min: number, max: number) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max)
    fail(400, 'Review the required service details.');
  return value.trim();
}

function number(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
    fail(400, 'The location or numeric value is invalid.');
  return value;
}

function point(value: {latitude?:unknown; longitude?:unknown} | undefined): Point {
  return {latitude:number(value?.latitude,-90,90), longitude:number(value?.longitude,-180,180)};
}

function specialty(value: unknown) {
  if (!SPECIALIZATIONS.some(item => item === value)) fail(400, 'Choose a valid specialization.');
  return value as string;
}

function availableSince() {
  return new Date(Date.now() - 8 * 60 * 60_000);
}

function eligible(specialization?: string) {
  return {
    offersOnSite:true, verificationStatus:'VERIFIED',
    user:{role:'MECHANIC',status:'ACTIVE'},
    mobileAvailableAt:{gte:availableSince()},
    mobileLatitude:{not:null}, mobileLongitude:{not:null},
    ...(specialization ? {specializations:{has:specialization}} : {}),
  } satisfies Prisma.MechanicProfileWhereInput;
}

async function lockMechanic(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "MechanicProfile" WHERE "userId"=${id} FOR UPDATE`;
}

async function booking(tx: Tx, id: string, who: ReturnType<typeof actor>, lock = false) {
  const ownerField = who.role === 'CUSTOMER' ? 'customerId' : 'mechanicId';
  if (lock) {
    if (who.role === 'CUSTOMER')
      await tx.$queryRaw`SELECT "id" FROM "ServiceRequest" WHERE "id"=${id} AND "customerId"=${who.id} AND "mobileWorkflow" FOR UPDATE`;
    else
      await tx.$queryRaw`SELECT "id" FROM "ServiceRequest" WHERE "id"=${id} AND "mechanicId"=${who.id} AND "mobileWorkflow" FOR UPDATE`;
  }
  const row = await tx.serviceRequest.findFirst({where:{id,[ownerField]:who.id,mobileWorkflow:true},include:included});
  if (!row?.mobile) fail(404, 'Mobile service request not found.');
  return {...row, mobile:row.mobile};
}

function canSharePosition(mechanic: Booking['mechanic']) {
  return mechanic.role === 'MECHANIC' && mechanic.status === 'ACTIVE' &&
    mechanic.mechanicProfile?.verificationStatus === 'VERIFIED';
}

function present(row: Booking, role: ParticipantRole) {
  const mobile = row.mobile!;
  const canSeeDestination = role === 'CUSTOMER' || destinationStages.includes(mobile.stage);
  const fresh = canSharePosition(row.mechanic) && mobile.stage === 'EN_ROUTE' && mobile.positionAt &&
    Date.now() - mobile.positionAt.getTime() <= positionLifetime;
  return {
    consultationHandoff:row.consultationHandoff,
    id:row.id, indoorAvailable:role==='MECHANIC'&&permitsIndoorTracking(), version:row.version, stage:mobile.stage, status:row.status, createdAt:row.createdAt,
    title:row.title, description:row.description, vehicle:row.vehicle, vehicleDetails:row.savedVehicle,
    customer:row.customer.fullName, mechanic:row.mechanic.fullName, specialization:mobile.specialization,
    address:canSeeDestination ? mobile.address : null,
    destination:canSeeDestination && mobile.latitude !== null && mobile.longitude !== null
      ? {latitude:mobile.latitude,longitude:mobile.longitude} : null,
    position:fresh ? {latitude:mobile.mechanicLatitude,longitude:mobile.mechanicLongitude,capturedAt:mobile.positionAt,...(isIndoorTrackingSession(mobile.travelToken)?{indoor:true}:{})} : null,
    expiresAt:mobile.expiresAt, note:row.decisionNote, diagnosis:mobile.diagnosis, proposal:mobile.proposal,
    progress:mobile.progress, progressNote:mobile.progressNote, completedAt:mobile.completedAt,
    rating:mobile.rating, review:mobile.review, photoIds:mobile.photos.map(photo => photo.id),
  };
}

async function notify(tx: Tx, row: Pick<Booking,'id'|'title'|'customerId'|'mechanicId'>, role: ParticipantRole, event: string) {
  const [userId,relatedUserId] = role === 'CUSTOMER'
    ? [row.customerId,row.mechanicId] : [row.mechanicId,row.customerId];
  await tx.notification.create({data:{
    userId, relatedUserId, serviceRequestId:row.id, kind:'MOBILE_SERVICE_'+event,
    title: event === 'ARRIVED' ? 'Mobile mechanic arrived' : event === 'MESSAGE'
      ? 'New mobile service message' : 'Mobile service update',
    body:row.title,
  }});
}

async function closePending(tx: Tx, row: Pick<Booking,'id'|'title'|'customerId'|'mechanicId'>, stage: 'UNAVAILABLE'|'TIMED_OUT') {
  const result = await tx.serviceRequest.updateMany({
    where:{id:row.id,status:'NEW',mobileWorkflow:true},
    data:{status:'CANCELLED',version:{increment:1}},
  });
  if (!result.count) return;
  await tx.mobileService.update({where:{requestId:row.id},data:{stage,...clearDestination,...clearPosition}});
  await notify(tx,row,'CUSTOMER',stage);
  await notify(tx,row,'MECHANIC',stage);
}

let sweep: Promise<void> | undefined;
let nextSweep = 0;
export function expireMobileRequests() {
  if (sweep) return sweep;
  if (Date.now() < nextSweep) return Promise.resolve();
  sweep = (async () => {
    const rows = await prisma.serviceRequest.findMany({
      where:{mobileWorkflow:true,status:'NEW',mobile:{expiresAt:{lte:new Date()}}},
      select:{id:true,title:true,customerId:true,mechanicId:true},take:100,
    });
    for (const row of rows) await prisma.$transaction(tx => closePending(tx,row,'TIMED_OUT'));
    await prisma.mechanicProfile.updateMany({
      where:{mobileAvailableAt:{lt:availableSince()}},
      data:{mobileAvailableAt:null,mobileLatitude:null,mobileLongitude:null},
    });
    nextSweep = Date.now() + 5000;
  })().finally(() => {sweep = undefined;});
  return sweep;
}

router.get('/availability', async (_req,res) => {
  const {id} = actor(res,'MECHANIC');
  const profile = await prisma.mechanicProfile.findUnique({where:{userId:id},select:{
    offersOnSite:true,verificationStatus:true,mobileAvailableAt:true,
  }});
  const allowed = profile?.verificationStatus === 'VERIFIED' && profile.offersOnSite;
  res.json({success:true,allowed:!!allowed,available:!!(allowed && profile.mobileAvailableAt && profile.mobileAvailableAt >= availableSince())});
});

router.put('/availability', async (req,res) => {
  const {id} = actor(res,'MECHANIC');
  const available = req.body?.available;
  if (typeof available !== 'boolean') fail(400,'Choose an availability setting.');
  const location = available ? point(req.body?.position) : null;
  await prisma.$transaction(async tx => {
    await lockMechanic(tx,id);
    const profile = await tx.mechanicProfile.findFirst({where:{
      userId:id,verificationStatus:'VERIFIED',user:{role:'MECHANIC',status:'ACTIVE'},
    }});
    if (!profile || (available && !profile.offersOnSite)) fail(403,'An approved mobile mechanic account is required.');
    await tx.mechanicProfile.update({where:{userId:id},data:{
      mobileAvailableAt:available ? new Date() : null,
      mobileLatitude:location?.latitude ?? null, mobileLongitude:location?.longitude ?? null,
    }});
    if (!available) {
      const pending = await tx.serviceRequest.findMany({
        where:{mechanicId:id,mobileWorkflow:true,status:'NEW'},
        select:{id:true,title:true,customerId:true,mechanicId:true},
      });
      for (const row of pending) await closePending(tx,row,'UNAVAILABLE');
    }
  });
  res.json({success:true,available});
});

router.post('/mechanics/search', async (req,res) => {
  actor(res,'CUSTOMER');
  const destination = point(req.body?.destination);
  const viewer = req.body?.origin == null ? destination : point(req.body.origin);
  const specialization = specialty(req.body?.specialization);
  await expireMobileRequests();
  const profiles = await prisma.mechanicProfile.findMany({
    where:{...eligible(specialization),user:{role:'MECHANIC',status:'ACTIVE',receivedServiceRequests:{none:{
      OR:[{status:{in:assignedStatuses}},{mobileWorkflow:true,status:'NEW'}],
    }}}},
    select:{userId:true,city:true,specializations:true,yearsOfExperience:true,experienceSummary:true,
      coverageAreas:true,mobileLatitude:true,mobileLongitude:true,user:{select:{fullName:true}}},
  });
  const coarse = ({latitude,longitude}:Point) => ({
    latitude:Math.round(latitude*100)/100,longitude:Math.round(longitude*100)/100,
  });
  const nearest = profiles.flatMap(({mobileLatitude,mobileLongitude,...profile}) => {
    const origin = {latitude:mobileLatitude!,longitude:mobileLongitude!};
    const travelMeters = metersBetween(destination, origin);
    if (travelMeters > maxDistance) return [];
    return [{profile, origin, meters:metersBetween(viewer, origin), travelMeters}];
  }).sort((a,b) => (a.meters-b.meters) || a.profile.userId.localeCompare(b.profile.userId))
    .map(({profile, origin, meters, travelMeters}) => {
      const distanceKm = Math.round(meters/1000);
      return {...profile, discoveryPoint:coarse(origin), distanceKm,
        estimatedMinutes:Math.round(travelMeters/1000)*2+5, available:true, verified:true};
    });
  const ratings = nearest.length ? await prisma.$queryRaw<Array<{mechanicId:string;rating:number;count:number}>>`
    SELECT r."mechanicId", ROUND(AVG(m."rating"), 1)::float8 AS rating, COUNT(*)::int AS count
    FROM "MobileService" m JOIN "ServiceRequest" r ON r."id"=m."requestId"
    WHERE m."rating" IS NOT NULL AND r."mechanicId" = ANY(${nearest.map(profile=>profile.userId)}::text[])
    GROUP BY r."mechanicId"` : [];
  const byMechanic = new Map(ratings.map(rating=>[rating.mechanicId,rating]));
  res.json({success:true,mechanics:nearest.map(profile => {
    const rating = byMechanic.get(profile.userId);
    return {...profile,rating:rating?.rating ?? null,ratingCount:rating?.count ?? 0};
  })});
});

router.post('/requests', async (req,res) => {
  const {id:customerId} = actor(res,'CUSTOMER');
  const body = req.body;
  const mechanicId = field(body?.mechanicId,1,100);
  const vehicleId = field(body?.vehicleId,1,100);
  const clientRequestId = field(body?.clientRequestId,8,80);
  const title = field(body?.title,3,120);
  const description = field(body?.description,5,2000);
  const address = field(body?.address ?? '',0,300);
  const specialization = specialty(body?.specialization);
  const destination = point(body?.destination);
  const source=body?.consultationSourceId===undefined?undefined:field(body.consultationSourceId,1,100);
  const assessment=handoffId(body?.intelligenceHandoffId);
  const rawPhotos: unknown = body?.photos ?? [];
  if (!Array.isArray(rawPhotos) || rawPhotos.length > 3 ||
      rawPhotos.some(photo => typeof photo !== 'string' || photo.length > 2400000))
    fail(400,'Choose up to three issue photos under 1.8 MB each.');
  const photos = await Promise.all(rawPhotos.map(prepareVehiclePhoto));
  if (photos.some(photo => !photo)) fail(400,'An issue photo was empty.');
  const fingerprint = createHash('sha256').update(JSON.stringify({
    mechanicId,vehicleId,title,description,address,specialization,destination,source,assessment,photos:photos.map(photo=>photo!.digest),
  })).digest('hex');
  await expireMobileRequests();
  const row = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${customerId} FOR NO KEY UPDATE`;
    const previous = await tx.serviceRequest.findUnique({where:{customerId_clientRequestId:{customerId,clientRequestId}},include:included});
    if (previous) {
      if (previous.mobile?.fingerprint !== fingerprint) fail(409,'This submission key already belongs to a different request.');
      return previous;
    }
    await lockMechanic(tx,mechanicId);
    const available = await tx.mechanicProfile.findFirst({
      where:{userId:mechanicId,...eligible(specialization)},select:{mobileLatitude:true,mobileLongitude:true},
    });
    if (!available || metersBetween(destination,{latitude:available.mobileLatitude!,longitude:available.mobileLongitude!}) > maxDistance)
      fail(409,'This mechanic is unavailable for this specialization or location.');
    if (await tx.serviceRequest.count({where:{customerId,mobileWorkflow:true,status:{in:openStatuses}}}))
      fail(409,'Open your current mobile service before requesting another.');
    if (await tx.serviceRequest.count({where:{mechanicId,OR:[{status:{in:assignedStatuses}},{mobileWorkflow:true,status:'NEW'}]}}))
      fail(409,'This mechanic is already handling another request.');
    await tx.$queryRaw`SELECT "id" FROM "CustomerVehicle" WHERE "id"=${vehicleId} AND "customerId"=${customerId} FOR SHARE`;
    const vehicle = await tx.customerVehicle.findFirst({where:{id:vehicleId,customerId,archivedAt:null}});
    if (!vehicle) fail(404,'Choose an active vehicle from your garage.');
    const created = await tx.serviceRequest.create({data:{
      customerId,mechanicId,clientRequestId,vehicleId,title,description,mode:'ON_SITE',mobileWorkflow:true,
      vehicle:vehicle.make+' '+vehicle.model+' · '+vehicle.year,contactNumber:'',
      mobile:{create:{address,...destination,specialization,fingerprint,expiresAt:new Date(Date.now()+waitMs),
        photos:{create:photos.map(photo=>({bytes:photo!.bytes}))}}},
    },include:included});
    await attachHandoff(tx,assessment,customerId,vehicleId,'ON_SITE',{requestId:created.id});
    await linkConsultationHandoff(tx,source,customerId,vehicleId,'ON_SITE',created.id);
    await notify(tx,created,'MECHANIC','NEW');
    await tx.auditLog.create({data:{actorId:customerId,targetId:created.id,action:'MOBILE_SERVICE_CREATED',details:{mechanicId}}});
    return created;
  });
  res.status(201).json({success:true,request:present(row,'CUSTOMER')});
});

router.get('/updates', async (_req,res) => {
  const {id} = actor(res);
  const notice = await prisma.notification.findFirst({
    where:{userId:id,serviceRequestId:{not:null},readAt:null,kind:{startsWith:'MOBILE_SERVICE_'}},
    select:{id:true,kind:true,serviceRequestId:true},orderBy:[{createdAt:'desc'},{id:'desc'}],
  });
  res.json({success:true,notice});
});

router.get('/requests/active', async (_req,res) => {
  const who = actor(res);
  await expireMobileRequests();
  const row = await prisma.serviceRequest.findFirst({
    where:{
      ...(who.role === 'CUSTOMER' ? {customerId:who.id} : {mechanicId:who.id}),
      mobileWorkflow:true,status:{in:openStatuses},
    },
    orderBy:{createdAt:'desc'},include:included,
  });
  res.json({success:true,request:row ? present(row,who.role) : null});
});

router.get('/requests/:id', async (req,res) => {
  const who = actor(res);
  await expireMobileRequests();
  const row = await booking(prisma,String(req.params.id),who);
  const notice = await prisma.notification.findFirst({
    where:{serviceRequestId:row.id,userId:who.id,readAt:null},
    select:{id:true,kind:true},orderBy:{createdAt:'desc'},
  });
  res.json({success:true,request:present(row,who.role),notice});
});

router.post('/requests/:id/notifications/read', async (req,res) => {
  const who = actor(res);
  const row = await booking(prisma,String(req.params.id),who);
  const id = field(req.body?.id,1,100);
  await prisma.notification.updateMany({
    where:{serviceRequestId:row.id,userId:who.id,readAt:null,createdAt:{lte:(
      await prisma.notification.findFirst({where:{id,userId:who.id,serviceRequestId:row.id},select:{createdAt:true}})
    )?.createdAt ?? new Date(0)}},
    data:{readAt:new Date()},
  });
  res.json({success:true});
});

router.post('/requests/:id/action', async (req,res) => {
  const who = actor(res);
  const action = field(req.body?.action,1,40);
  const version = number(req.body?.version,0,2147483647);
  if (!Number.isInteger(version)) fail(400,'Refresh the request before updating.');
  const id = String(req.params.id);
  const result = await prisma.$transaction(async tx => {
    if (action === 'ACCEPT') {
      if (who.role !== 'MECHANIC') fail(403,'Only the selected mechanic can accept.');
      await lockMechanic(tx,who.id);
    }
    const row = await booking(tx,id,who,true);
    const service = row.mobile;
    if (row.version !== version) fail(409,'The request changed. Refresh and try again.');
    if (service.stage === 'PENDING' && service.expiresAt.getTime() <= Date.now()) {
      await closePending(tx,row,'TIMED_OUT');
      return {row:await booking(tx,id,who)};
    }
    const next = transition(action,who.role,service.stage);
    if (!next) fail(409,'This action is unavailable at the current stage.');
    if (action === 'ACCEPT') {
      const profile = await tx.mechanicProfile.findFirst({where:{userId:who.id,...eligible(service.specialization)}});
      const busy = await tx.serviceRequest.count({where:{mechanicId:who.id,status:{in:assignedStatuses}}});
      if (!profile || busy) {
        await closePending(tx,row,'UNAVAILABLE');
        return {row:await booking(tx,id,who)};
      }
    }

    const [stage,status] = next;
    const changes: Prisma.MobileServiceUpdateInput = {stage};
    let decisionNote: string | undefined;
    if (action === 'DECLINE' || action === 'CANCEL' || action === 'REJECT')
      decisionNote = field(req.body?.note ?? '',action === 'DECLINE' ? 3 : 0,500);
    if (action === 'ARRIVE') {
      if (isIndoorTrackingSession(service.travelToken)&&permitsIndoorTracking()&&
        (!service.positionAt||service.mechanicLatitude!==service.latitude||service.mechanicLongitude!==service.longitude))
        fail(409,'Finish the indoor route before confirming arrival.');
      if (process.env.NODE_ENV === 'production') {
        const {latitude,longitude,mechanicLatitude,mechanicLongitude,positionAt}=service;
        if(latitude===null||longitude===null||mechanicLatitude===null||mechanicLongitude===null||
          !positionAt||Date.now()-positionAt.getTime()>positionLifetime||
          metersBetween({latitude,longitude},{latitude:mechanicLatitude,longitude:mechanicLongitude})>200)
          fail(409,'Confirm arrival near the customer with a recent GPS location.');
      }
      Object.assign(changes,clearPosition);
    }
    if (action === 'CONFIRM_ARRIVAL') Object.assign(changes,clearDestination);
    if (status === 'CANCELLED' || status === 'DECLINED' || status === 'COMPLETED')
      Object.assign(changes,clearPosition,clearDestination);
    if (action === 'PROPOSE') {
      changes.diagnosis = field(req.body?.diagnosis,5,2000);
      changes.proposal = field(req.body?.proposal,5,2000);
    }
    if (action === 'PROGRESS') {
      const progress = number(req.body?.progress,service.progress,99);
      if (!Number.isInteger(progress)) fail(400,'Enter a whole progress percentage.');
      changes.progress = progress;
      changes.progressNote = field(req.body?.note,2,500);
    }
    if (action === 'FINISH') {
      changes.progress = 100;
      Object.assign(changes,clearPosition,clearDestination);
    }
    if (action === 'CONFIRM_COMPLETION') changes.completedAt = new Date();
    if (action === 'REVIEW') {
      if (service.rating !== null) fail(409,'This completed service already has a review.');
      const rating = number(req.body?.rating,1,5);
      if (!Number.isInteger(rating)) fail(400,'Choose a rating from 1 to 5.');
      changes.rating = rating;
      changes.review = field(req.body?.review,2,1000);
    }
    const updated = await tx.serviceRequest.update({where:{id},data:{
      status,version:{increment:1},...(decisionNote !== undefined ? {decisionNote} : {}),mobile:{update:changes},
    },include:included});
    await notify(tx,updated,who.role === 'CUSTOMER' ? 'MECHANIC' : 'CUSTOMER',action === 'ARRIVE' ? 'ARRIVED' : action);
    await tx.auditLog.create({data:{actorId:who.id,targetId:id,action:'MOBILE_SERVICE_'+action,details:{from:service.stage,to:stage}}});
    return {row:updated};
  });
  res.json({success:true,request:present(result.row,who.role)});
});

router.post('/requests/:id/tracking/:operation', async (req,res) => {
  const who = actor(res,'MECHANIC');
  const id = String(req.params.id);
  const result = await prisma.$transaction(async tx => {
    await lockMechanic(tx,who.id);
    const {mobile,mechanic} = await booking(tx,id,who,true);
    if (!canSharePosition(mechanic)) fail(403,'The mechanic must be active and approved.');
    if (mobile.stage !== 'EN_ROUTE') fail(409,'Location sharing has ended.');
    const operation = req.params.operation;
    if (operation === 'resume') {
      const indoor = req.body?.indoor === true;
      if (indoor && !permitsIndoorTracking()) fail(403,'Indoor tracking is unavailable.');
      const token = indoorTrackingSession(randomUUID(), indoor);
      await tx.mobileService.update({where:{requestId:id},data:{...clearPosition,travelToken:token}});
      return {token};
    }
    if (!mobile.travelToken || mobile.travelToken !== req.body?.token)
      fail(409,'The tracking session has changed.');
    if (operation === 'pause') {
      await tx.mobileService.update({where:{requestId:id},data:clearPosition});
      return {};
    }
    if (operation !== 'position') fail(404,'Unknown tracking operation.');
    if(req.body?.indoor===true&&!permitsIndoorTracking())fail(403,'Indoor tracking is unavailable.');
    const position = point(req.body);
    const capturedAt = number(req.body?.capturedAt,Date.now()-positionLifetime,Date.now()+5000);
    const accuracy = req.body?.accuracy;
    if (accuracy != null) number(accuracy,0,200);
    const prior = mobile.positionAt?.getTime();
    if (prior && capturedAt <= prior) return {accepted:false};
    if (prior && capturedAt - prior < 2500) return {accepted:false};
    await tx.mobileService.update({where:{requestId:id},data:{
      mechanicLatitude:position.latitude,mechanicLongitude:position.longitude,positionAt:new Date(capturedAt),
    }});
    return {accepted:true};
  });
  res.json({success:true,...result});
});

router.get('/requests/:id/photos/:photoId', async (req,res) => {
  const who = actor(res);
  const row = await booking(prisma,String(req.params.id),who);
  const photo = await prisma.mobileIssuePhoto.findFirst({
    where:{id:String(req.params.photoId),requestId:row.id},select:{bytes:true},
  });
  if (!photo) fail(404,'Issue photo not found.');
  res.json({success:true,photo:{dataUri:'data:image/jpeg;base64,'+Buffer.from(photo.bytes).toString('base64')}});
});

const sender = {select:{id:true,fullName:true,role:true}} as const;
router.get('/requests/:id/messages', async (req,res) => {
  const who = actor(res);
  const row = await booking(prisma,String(req.params.id),who);
  const before = typeof req.query.before === 'string' ? req.query.before : undefined;
  if (before && !(await prisma.mechanicMessage.findFirst({where:{id:before,serviceRequestId:row.id},select:{id:true}})))
    fail(400,'Invalid conversation cursor.');
  const messages = await prisma.mechanicMessage.findMany({
    where:{serviceRequestId:row.id},include:{sender},
    orderBy:[{createdAt:'desc'},{id:'desc'}],take:101,
    ...(before ? {cursor:{id:before},skip:1} : {}),
  });
  res.json({success:true,messages:messages.slice(0,100).reverse(),hasMore:messages.length>100});
});

router.post('/requests/:id/messages', async (req,res) => {
  const who = actor(res);
  const body = field(req.body?.body,1,2000);
  const message = await prisma.$transaction(async tx => {
    const row = await booking(tx,String(req.params.id),who,true);
    if (!assignedStatuses.includes(row.status)) fail(409,'Messaging is available while the service is assigned.');
    const profile = await tx.mechanicProfile.findUnique({where:{userId:row.mechanicId},select:{id:true}});
    if (!profile) fail(404,'The mechanic profile is unavailable.');
    if (await tx.mechanicMessage.count({where:{
      serviceRequestId:row.id,senderId:who.id,createdAt:{gte:new Date(Date.now()-60_000)},
    }}) >= 15) fail(429,'Please wait before sending more messages.');
    const created = await tx.mechanicMessage.create({data:{
      profileId:profile.id,serviceRequestId:row.id,senderId:who.id,body,
    },include:{sender}});
    await notify(tx,row,who.role === 'CUSTOMER' ? 'MECHANIC' : 'CUSTOMER','MESSAGE');
    return created;
  });
  res.status(201).json({success:true,message});
});

router.use((error:unknown,_req:Request,res:Response,_next:NextFunction) => {
  if (error instanceof MechanicError) {res.status(error.status).json({success:false,message:error.message});return;}
  if ((error as {code?:string}|null)?.code === 'P2002') {
    res.status(409).json({success:false,message:'This customer or mechanic already has an active request.'});return;
  }
  console.error('Mobile mechanic operation failed',{name:error instanceof Error ? error.name : 'unknown'});
  res.status(500).json({success:false,message:'Could not complete the mobile mechanic operation.'});
});

export default router;
