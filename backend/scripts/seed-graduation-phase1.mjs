import { randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hash } from 'argon2';
import { password as licenseFixturePassword, seedLicenseDemo } from './license-demo-fixtures.mjs';

const expected = 'postgresql://motexa_phase1@127.0.0.1:55501/motexa_academic';
if (process.env.DATABASE_URL !== expected || !process.env.MOTEXA_PHASE1_OUTPUT) {
  throw new Error('Set the exact Phase 1 loopback URL and the external MOTEXA_PHASE1_OUTPUT.');
}
const root = resolve(process.env.MOTEXA_PHASE1_OUTPUT);
const { prisma } = await import('../src/prisma.ts');
const { SPECIALIZATIONS } = await import('../src/services/mechanic-policy.ts');
const apiOrigin = 'http://127.0.0.1:55194';
const mailbox = resolve(root,'../Runtime/Mailbox');
const results = [];
const catalog = [];
const access = new Map();
const api = async (path, token, body, method = body ? 'POST' : 'GET') => {
  const res = await fetch(apiOrigin + '/api/' + path, {method, headers:{
    'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {}),
  }, ...(body ? {body:JSON.stringify(body)} : {}), signal:AbortSignal.timeout(45000)});
  const data = res.headers.get('content-type')?.includes('application/json') ? await res.json() : {};
  if (!res.ok) throw Error(method+' '+path+' '+res.status+' '+(data.message??data.code??''));
  return data;
};
const attempt = async (name, callback) => {
  try { const detail=await callback(); results.push({name,ok:true,detail}); }
  catch(e) { results.push({name,ok:false,error:e.message}); console.log(name,e.message); }
};
const date=(days)=>new Date(Date.now()-days*86400000);
const cities=[
  ['Ramallah',31.907,35.203,'مركز المدار لصيانة السيارات'],
  ['Nablus',32.222,35.259,'ورشة السنابل'],
  ['Bethlehem',31.705,35.202,'مركز المهد للميكانيك'],
  ['Hebron',31.533,35.099,'مركز الخليل لخدمة السيارات'],
  ['Jenin',32.461,35.300,'ورشة السهل'],
  ['Tulkarm',32.312,35.028,'مركز السرو لصيانة المركبات'],
];
const given=['ياسمين','رنا','نور','مريم','سارة','دانا','رامي','يوسف','فادي','تامر'];
const family=['نصار','حداد','سالم','عودة','خليل','عوض','الكرمي','منصور','قاسم','شهاب'];
const vehicles=[
 ['Toyota','Corolla',2021,'PETROL'],['BMW','320i',2019,'PETROL'],['Volkswagen','Golf',2018,'DIESEL'],
 ['Hyundai','Elantra',2022,'PETROL'],['Kia','Niro',2021,'HYBRID'],['Nissan','Leaf',2020,'ELECTRIC'],
 ['Audi','A4',2019,'PETROL'],['Ford','Focus',2017,'PETROL'],['Honda','Civic',2020,'PETROL'],
 ['Mercedes-Benz','C 200',2021,'PETROL'],
];
const ready = await api('ready');
if (!ready.success || ready.database !== 'ready') throw Error('Phase 1 API is not ready.');
const [{directory}] = await prisma.$queryRaw`SELECT current_setting('data_directory') AS directory`;
if (resolve(directory).toLowerCase() !== resolve(root,'pgdata').toLowerCase()) throw Error('Unexpected Phase 1 data directory.');
await mkdir(root,{recursive:true});
const passwordPath=resolve(root,'accounts-private.json');
let password;
try { password=JSON.parse(await readFile(passwordPath,'utf8')).password; }
catch(e){ if(e.code!=='ENOENT')throw e; password='Mx!'+randomBytes(18).toString('hex')+'Ab7'; await writeFile(passwordPath,JSON.stringify({password}),{flag:'wx'}); }
const passwordHash=await hash(password);
async function user(key, fullName, role, status='ACTIVE', days=0){
  const email=key+'@example.invalid';
  const row=await prisma.user.upsert({where:{email},update:{},create:{email,fullName,role,status,passwordHash,
    createdAt:date(days),emailVerifiedAt:date(days),phoneNumber:'0000000000'}});
  catalog.push({email,fullName,role,initialStatus:status});
  return row;
}
async function login(user){
  if(!access.has(user.id))access.set(user.id,(await api('auth/login',null,{email:user.email,password})).accessToken);
  return access.get(user.id);
}
async function waitUntil(fn, ms=50000){
  const until=Date.now()+ms;
  do { const value=await fn();if(value) return value;await new Promise(r=>setTimeout(r,600)); }while(Date.now()<until);
  throw Error('Timed out waiting for Phase 1 operation');
}
const account=(row,key)=>prisma.customerVehicle.findUniqueOrThrow({where:{customerId_clientVehicleId:{customerId:row.id,clientVehicleId:key}}});
try {
 const superAdmin=await user('phase1-super','نديم خليل','SUPER_ADMIN','ACTIVE',171);
 const admins=[];
 for(const [i,name] of ['ريما حداد','هالة منصور','سليم نصار','نور شهاب'].entries()){
   const row=await user('phase1-admin-'+(i+1),name,'ADMIN',i===3?'SUSPENDED':'ACTIVE',159-i*22);
   await prisma.adminPermission.createMany({data:[{adminId:row.id,permission:'MANAGE_MECHANICS'}],skipDuplicates:true});
   admins.push(row);
 }
 const mechanics=[];
 for(const [i,name] of ['سمير عودة','طارق منصور','أمين شهاب','كمال عوض','جمال نصار','فادي خليل','سائد بركات','رائد الكرمي','جواد سالم','مازن قاسم','عمر حداد','أحمد عودة','Bilal Nassar','ليث سالم','إياد شهاب','زكريا منصور','Samer Khalil','مروان قاسم'].entries()){
   const verificationStatus=i<12?'VERIFIED':['DRAFT','PENDING','NEEDS_COMPLETION','REJECTED','SUSPENDED','PENDING'][i-12];
   const status=verificationStatus==='SUSPENDED'?'SUSPENDED':verificationStatus==='REJECTED'?'REJECTED':verificationStatus==='VERIFIED'?'ACTIVE':'PENDING';
   const row=await user('phase1-mechanic-'+(i+1),name,'MECHANIC',status,167-i*8);
   const [city,latitude,longitude,workshop]=cities[i%cities.length];
   const submittedAt=verificationStatus==='DRAFT'?null:date(157-i*8);
   await prisma.mechanicProfile.upsert({where:{userId:row.id},update:{},create:{
     userId:row.id, verificationStatus,city,workshopName:workshop+(i>=6?' – '+name.split(' ')[0]:''),
     workshopAddress:'المنطقة الصناعية، '+city, workshopLatitude:latitude,workshopLongitude:longitude,
     phoneNumber:'0000000000',yearsOfExperience:4+i%13,specializations:[SPECIALIZATIONS[i%6]],
     mobileLatitude:latitude,mobileLongitude:longitude,mobileAvailableAt:i<10?new Date():null, offersWorkshop:i%5!==4,
     offersOnSite:i%6!==5,offersOnline:i%7!==6,submittedAt,submissionVersion:submittedAt?1:0,
     ...(verificationStatus==='REJECTED'?{reviewNotes:'الوثيقة المرفوعة لا تثبت التخصص المسجل.'}:{}),
     ...(verificationStatus==='NEEDS_COMPLETION'?{reviewNotes:'يرجى إضافة صورة واضحة لشهادة المهنة.'}:{}),
   }});
   if(i<12) await prisma.consultationAvailability.upsert({where:{mechanicId:row.id},update:{},create:{mechanicId:row.id,available:i<10}});
   mechanics.push(row);
 }
 const owners=[];
 for(let i=0;i<40;i++){
   const name=i<38?given[i%10]+' '+family[(i+Math.floor(i/10)*3)%10]:['Maya Salim','Omar Nasser'][i-38];
   const row=await user('phase1-owner-'+(i+1),name,'CUSTOMER','ACTIVE',165-i*4);
   const carCount=i===1?0:i===0?4:i<27?2:1;
   await prisma.customerVehicle.createMany({skipDuplicates:true,data:Array.from({length:carCount},(_,j)=>{
      const [make,model,year,fuel]=vehicles[(i+j*3)%vehicles.length];
      return {customerId:row.id,clientVehicleId:'phase1-car-'+(j+1),make,model,year,fuel,
        isActive:j===0,mileageKm:36000+i*1840+j*13000,createdAt:date(160-i*4)};
   })});
   owners.push(row);
 }
 let st,at;
 await attempt('super-login',async()=>{st=await login(superAdmin);return 'authenticated'});
 await attempt('mechanics-admin-login',async()=>{at=await login(admins[0]);return 'authenticated'});
 for(const [i,name] of ['سناء الرنتيسي','ليان سعافين','منى حمدان','أحمد الدويك','هدى أبو عيشة','لؤي الخطيب','ديما عبد الهادي','ريم مسعود','أمجد العزة','ريهام محسن','باسل الحاج','يارا أبو غزالة'].entries()){
   await attempt('invitation-'+(i+1),async()=>{
     const email='phase1-invite-'+(i+1)+'@example.invalid';
     let inv=await prisma.adminInvitation.findFirst({where:{email}});
     if(!inv){await api('admin-invitations',st,{email,fullName:name,permission:'MANAGE_MECHANICS'});inv=await prisma.adminInvitation.findFirstOrThrow({where:{email}});}
     if(i>=8&&i<10&&inv.status==='PENDING') await api('admin-invitations/'+inv.id+'/revoke',st,{},'PATCH');
     if(i>=10&&inv.expiresAt>new Date()){
       await prisma.adminInvitation.update({where:{id:inv.id},data:{createdAt:date(18+i),expiresAt:date(17+i)}});
       await prisma.auditLog.updateMany({where:{targetId:inv.id,action:'ADMIN_INVITATION_CREATED'},data:{createdAt:date(18+i)}});
     }
     return (await prisma.adminInvitation.findUniqueOrThrow({where:{id:inv.id}})).status;
   });
 }
 for(const index of [1,2]){
   await attempt('activate-invitation-'+index,async()=>{
     const email='phase1-invite-'+index+'@example.invalid';
     const existing=await prisma.user.findUnique({where:{email}});
     if(existing){catalog.push({email,fullName:existing.fullName,role:'ADMIN',initialStatus:existing.status});return 'already activated';}
     async function mail(subject){
       for(const file of (await readdir(mailbox)).filter(name=>name.endsWith('.eml')).sort().reverse()){
         const message=(await readFile(resolve(mailbox,file),'utf8')).replace(/=\r?\n/g,'');
         if(message.includes('To: '+email)&&message.includes('Subject: MOTEXA | '+subject))return message;
       }
     }
     const invitation=await waitUntil(()=>mail('Administrator Invitation'));
     const token=invitation.match(/55195\/auth\/admin-activation\?token=(?:3D)?([a-f0-9]{64})/)?.[1];
     if(!token)throw Error('Local Phase 1 invitation link could not be decoded');
     await api('auth/admin/request-otp',null,{token});
     const message=await waitUntil(()=>mail('Administrator Verification Code'));
     const otp=message.match(/(?:^|\r?\n)(\d{6})(?:\r?\n|$)/)?.[1];
     if(!otp)throw Error('Local Phase 1 OTP message could not be decoded');
     const proof=await api('auth/admin/verify-otp',null,{token,otp});
     const activated=await api('auth/admin/activate',null,{token,password,activationProof:proof.activationProof});
     catalog.push({email,fullName:activated.user.fullName,role:'ADMIN',initialStatus:'ACTIVE'});
     return activated.user.role;
   });
 }
 await attempt('admin-status-cycle',async()=>{
   const event=await prisma.auditLog.findFirst({where:{targetId:admins[1].id,action:'ADMIN_ACCOUNT_REACTIVATED'}});
   if(!event){
     await api('admin-invitations/'+admins[1].id+'/status',st,{status:'SUSPENDED'},'PATCH');
     await api('admin-invitations/'+admins[1].id+'/status',st,{status:'ACTIVE'},'PATCH');
   }
   return 'active';
 });
 for(const prefix of ['phase1-scan','phase1-ready']){
   await attempt(prefix,async()=>{
     let fixture=await prisma.user.findMany({where:{email:{startsWith:prefix+'-'}}});
     if(fixture.length===0){
       await seedLicenseDemo(apiOrigin,resolve('docs/mechanic-verification'),resolve(root,prefix),prefix);
       fixture=await prisma.user.findMany({where:{email:{startsWith:prefix+'-'}}});
     }
     if(fixture.length!==8)throw Error('The fixture set contains '+fixture.length+' of 8 accounts');
     if(prefix==='phase1-scan'){
       const profiles=await prisma.mechanicProfile.findMany({where:{userId:{in:fixture.map(row=>row.id)}},orderBy:{userId:'asc'}});
       for(let i=0;i<profiles.length;i+=4){
         const group=profiles.slice(i,i+4);
         const existing=await prisma.academicVerificationTask.count({where:{userId:{in:group.map(row=>row.userId)}}});
         if(!existing)await api('mechanics/admin/academic-verification/batches',at,{targets:group.map(({userId,submissionVersion})=>({userId,submissionVersion}))});
       }
       await waitUntil(async()=>await prisma.academicVerificationTask.count({where:{userId:{in:fixture.map(row=>row.id)},state:'DONE'}})===8,100000);
     }
     return fixture.length;
   });
 }
 const repairs={diagnosis:'مراجعة فنية في سيناريو تدريبي للأعراض المبلّغ عنها وقراءات الفحص.',proposal:'فحص التوصيلات وقياس القراءات وتوثيق نتيجة إعادة الفحص.'};
 const jobTitles=['فحص رجفة المحرك','ضوضاء عند الالتفاف','تحذير البطارية بعد التشغيل','ضعف استجابة دواسة الوقود','استمرار صوت المروحة','اهتزاز في سرعة متوسطة'];
 const symptom=['الرجفة أوضح عند الوقوف وتخف بعد ارتفاع حرارة المحرك.','صوت قصير من الأمام عند الالتفاف ببطء.','تظهر إشارة البطارية للحظات بعد بدء التشغيل.','تأخر ملحوظ عند التسارع على طريق صاعد.','المروحة تبقى تعمل مدة أطول من المعتاد بعد إطفاء المركبة.','يظهر الاهتزاز عند سرعة محددة ويخف عند تخفيف السرعة.'];
 for(let i=0;i<36;i++){
   await attempt('workshop-'+(i+1),async()=>{
     const owner=owners[i===1?37:i%5===0?0:i], mech=mechanics[[0,1,2,3][i%4]], key='phase1-workshop-'+(i+1);
     const vehicle=await account(owner,'phase1-car-1');
     let row=await prisma.serviceRequest.findUnique({where:{customerId_clientRequestId:{customerId:owner.id,clientRequestId:key}}});
     if(row){
       if(row.status==='COMPLETED' && !(await prisma.workshopReview.findUnique({where:{requestId:row.id}}))) {
         await api('service-requests/'+row.id+'/review',await login(owner),{rating:3+i%3,feedback:'شرح فريق الورشة نتيجة الفحص وأبلغني بوقت الاستلام.'});
       }
       return row.status;
     }
     const ct=await login(owner),mt=await login(mech);
     row=(await api('service-requests',ct,{mechanicId:mech.id,clientRequestId:key,mode:'WORKSHOP',title:jobTitles[i%6],description:symptom[i%6],vehicle:vehicle.make+' '+vehicle.model,vehicleId:vehicle.id,contactNumber:'0000000000'})).request;
     const act=async (action,note)=>{row=(await api('service-requests/'+row.id+'/action',mt,{version:row.version,action,note})).request;};
     if(i<18){
       for(const action of ['ACCEPT','START','COMPLETE'])await act(action);
       await api('service-requests/'+row.id+'/review',ct,{rating:3+i%3,feedback:['كان الموعد مناسبًا وشرحت الورشة نتيجة الفحص.','التواصل واضح، واحتجت قليلًا من الانتظار قبل بدء الخدمة.','تسلمت المركبة مع توضيح ما تم فحصه.'][i%3]});
     }else if(i<22) await act('DECLINE','لا يتوفر موعد مناسب لهذا الفحص اليوم.');
     else if(i<26) row=(await api('service-requests/'+row.id+'/cancel',ct,{version:row.version})).request;
     else if(i===34||i===35){await act('ACCEPT');if(i===35)await act('START');}
     return row.status;
   });
 }
 for(let i=0;i<8;i++){
   await attempt('mobile-'+(i+1),async()=>{
     const owner=owners[12+i],mech=mechanics[[4,10][i%2]],key='phase1-mobile-'+(i+1);
     if(await prisma.serviceRequest.findUnique({where:{customerId_clientRequestId:{customerId:owner.id,clientRequestId:key}}}))return 'existing';
     const ct=await login(owner),mt=await login(mech),vehicle=await account(owner,'phase1-car-1');
     const [city,latitude,longitude]=cities[[4,10][i%2]%6],position={latitude,longitude};
     await api('mobile-service/availability',mt,{available:true,position},'PUT');
     let row=(await api('mobile-service/requests',ct,{mechanicId:mech.id,vehicleId:vehicle.id,clientRequestId:key,
       title:'مركبة متوقفة – '+city,description:'السيارة متوقفة في مكان آمن ولا تستجيب عند محاولة التشغيل.',destination:position,
       address:'نقطة لقاء تجريبية قرب المنطقة الصناعية، '+city,specialization:SPECIALIZATIONS[[4,10][i%2]%6]})).request;
     const act=async(action,token=mt,data={})=>{row=(await api('mobile-service/requests/'+row.id+'/action',token,{action,version:row.version,...data})).request;};
     if(i<4){
       await act('ACCEPT');await act('DEPART');await act('ARRIVE');await act('CONFIRM_ARRIVAL',ct);await act('PROPOSE',mt,repairs);
       await act('APPROVE',ct);await act('START_REPAIR');await act('FINISH');await act('CONFIRM_COMPLETION',ct);
       await act('REVIEW',ct,{rating:3+i%3,review:'وصل الميكانيكي إلى نقطة اللقاء وشرح نتيجة الفحص.'});
     } else if(i===4)await act('DECLINE',mt,{note:'المركبة تحتاج وقت فحص لا يتوفر في هذه الجولة.'});
     else if(i===5)await act('CANCEL',ct);
     else if(i===6)await act('ACCEPT');
     return row.stage;
   });
 }
 for(let i=0;i<12;i++){
   await attempt('consultation-'+(i+1),async()=>{
     const owner=owners[i===0?0:22+i],mech=mechanics[i===9?0:i===11?1:8+i%2],key='phase1-consultation-'+(i+1);
     if(await prisma.consultation.findUnique({where:{customerId_clientKey:{customerId:owner.id,clientKey:key}}}))return 'existing';
     const ct=await login(owner),mt=await login(mech),vehicle=await account(owner,'phase1-car-1');
     const room=await api('consultations',ct,{clientKey:key,vehicleId:vehicle.id,category:'UNKNOWN',directMechanicId:mech.id,description:symptom[i%6]});
     const path='consultations/'+room.id;
     if(i===9)await api(path+'/respond',mt,{response:'DECLINED'});
     else if(i===8)await api(path+'/close',ct,{status:'CANCELLED'});
     else if(i!==11){
       await api(path+'/respond',mt,{response:'ACCEPTED'});
       if(i!==10){
         await api(path+'/select',ct,{mechanicId:mech.id});
         const messages=[symptom[i%6],'هل تظهر العلامة عند التشغيل البارد أم بعد القيادة؟','لاحظتها بعد الاستعمال المعتاد، ولا تظهر في كل مرة.','سجل الظروف التي تظهر فيها وتجنب محاولة تكرار المشكلة إذا بدا الوضع غير آمن.'];
         for(const [j,body] of messages.entries())await api(path+'/messages',j%2?mt:ct,{clientKey:key+'-message-'+j,body});
         if(i<7){
           await api(path+'/report',mt,{diagnosis:repairs.diagnosis,causes:'أكثر من احتمال بحسب ظروف ظهور العرض.',actions:repairs.proposal,limitations:'المحادثة لا تعوض معاينة المركبة.',severity:'MODERATE',driving:'ASSESSMENT',outcome:'WORKSHOP'});
           await api(path+'/review',ct,{rating:3+i%3,feedback:'ساعدني النقاش على تحديد ما يجب وصفه للورشة.'});
         }
       }
     }
     return (await prisma.consultation.findUniqueOrThrow({where:{id:room.id}})).status;
   });
 }
 const prompts=[
  'السيارة بترج وهي واقفة، خصوصًا أول ما أشغلها.',
  'حرارة المحرك وصلت الأحمر وأنا ماشي.',
  'البريك بالكاد بخفف السرعة والسيارة بعدها ماشية.',
  'بسمع طقطقة من جهة اليمين لما ألف ببطء.',
  'السيارة واقفة بمكان آمن، وفي صوت تكتكة بس أحاول أشغلها.',
  'لمبة البطارية بتضوي وتختفي لما أدعس بنزين.',
  'ناقل الحركة بتأخر قبل ما ينقل من الأول للثاني.',
  'في ريحة بنزين واضحة قبل تشغيل السيارة.',
  'في رجّة عالدركسيون بعد تبديل الإطارات الأمامية.',
  'المكيف بنفخ هواء دافي وفي نفس الوقت بدال الفرامل بنبض.',
  'متى أفحص ضغط الإطارات؟',
  'السيارة مش مثل العادة.',
  'The engine overheated and the temperature gauge went into the red.',
  'The steering wheel vibrates only around 55 mph after a tire change.',
  'The transmission hesitates before shifting into second gear.',
  'The car cranks but will not start. It is safely parked.',
  'I heard a clunk when turning left at parking speed.',
  'I need to check the recommended tire pressure.',
  'The battery light stays on after the engine starts.',
  'There is a sweet smell and a small puddle near the front bumper.',
  'The brake pedal pulses under light braking but feels firm.',
  'The steering began to feel heavy after a warning appeared.',
  'There is a humming noise from the rear axle at road speed.',
  'The engine briefly loses power when accelerating uphill.',
 ];
 for(const [i,message] of prompts.entries()){
   await attempt('diagnosis-'+(i+1),async()=>{
     const owner=i<12?owners[0]:owners[3], vehicle=await account(owner,'phase1-car-1');
     const old=await prisma.intelligenceTurn.findFirst({where:{message,diagnosticCase:{ownerId:owner.id}},select:{status:true}});
     if(old)return old.status;
     const token=await login(owner);
     const data=await api('intelligence/diagnose',token,{message,language:i<12?'ar':'en',...(i===10||i===17?{}:{vehicleId:vehicle.id})});
     return data.report?.generation??data.generation??'stored';
   });
 }
 await attempt('professional-question-drafts',async()=>{
   const drafts=JSON.parse(await readFile(resolve('backend/prisma/data/mechanic-questions.v3.ar.json'),'utf8'));
   await prisma.mechanicQuestion.createMany({data:drafts.map(row=>({...row,active:false,reviewStatus:'DRAFT',createdById:admins[0].id})),skipDuplicates:true});
   return drafts.length;
 });
 for(const i of [28,29]){
   await attempt('structured-workshop-'+i,async()=>{
     const owner=owners[i],mech=mechanics[i%4];
     const request=await prisma.serviceRequest.findUniqueOrThrow({where:{customerId_clientRequestId:{customerId:owner.id,clientRequestId:'phase1-workshop-'+(i+1)}}});
     const ct=await login(owner),mt=await login(mech),path='service-requests/'+request.id;
     if(request.status==='NEW')await api(path+'/action',mt,{action:'ACCEPT',version:request.version});
     let row=await api(path+'/repair',mt);
     const act=async (token,action,body={})=>{row=await api(path+'/repair',token,{action,version:row.version,...body});};
     if(!row.repair)await act(mt,'BEGIN',{confirmArrival:true});
     if(row.repair.stage==='DIAGNOSING')await act(mt,'PROPOSE',repairs);
     if(i===28){
       if(row.repair.stage==='AWAITING_APPROVAL')await act(ct,'APPROVE');
       if(row.repair.stage==='APPROVED')await act(mt,'START_REPAIR');
       if(row.repair.stage==='REPAIRING')await act(mt,'FINISH');
       if(row.repair.stage==='AWAITING_COMPLETION')await act(ct,'CONFIRM');
       if(row.repair.stage==='COMPLETED'&&!(await prisma.workshopReview.findUnique({where:{requestId:request.id}})))
         await api(path+'/review',ct,{rating:5,feedback:'ظهر تحديث حالة الفحص والمقترح قبل الموافقة.'});
     }
     return row.repair.stage;
   });
 }
 await attempt('diagnosis-follow-up',async()=>{
   const message='الرجفة تختفي بعد الإحماء ولا تظهر أثناء السير بسرعة ثابتة.';
   const previous=await prisma.intelligenceTurn.findFirstOrThrow({where:{message:prompts[0],diagnosticCase:{ownerId:owners[0].id}}});
   if(!(await prisma.intelligenceTurn.findFirst({where:{caseId:previous.caseId,message}}))){
     await api('intelligence/diagnose',await login(owners[0]),{conversationId:previous.caseId,message,language:'ar'});
   }
   return await prisma.intelligenceTurn.count({where:{caseId:previous.caseId}});
 });
 await attempt('notification-read',async()=>{
   const target=await prisma.notification.findFirst({where:{userId:owners[0].id},orderBy:{createdAt:'asc'}});
   if(target&&!target.readAt)await api('customer/notifications/'+target.id+'/read',await login(owners[0]),{});
   return !!target;
 });
 for(const [i,topic] of [
  ['طقطقة عند الالتفاف','تظهر طقطقة قصيرة قرب مقدمة السيارة في موقف ضيق عند الالتفاف ببطء.'],
  ['رجفة على سرعة ثابتة','أشعر برجفة في عجلة القيادة على الطريق السريع وتخف عندما أخفض السرعة.'],
  ['ضعف هواء التكييف','يخرج الهواء أدفأ من المعتاد عند الوقوف في الازدحام بينما يتحسن أثناء السير.'],
 ].entries()){
   await attempt('expert-community-'+i,async()=>{
     const ct=await login(owners[3+i]),mt=await login(mechanics[7]),path='consultations/community/questions';
     const key='phase1-expert-'+i;
     const previous=await prisma.expertQuestion.findUnique({where:{customerId_clientKey:{customerId:owners[3+i].id,clientKey:key}}});
     const id=previous?.id??(await api(path,ct,{clientKey:key,title:topic[0],body:topic[1],category:'UNKNOWN',publicConsent:true,perspectiveLanguage:'ar'})).id;
     await api(path+'/'+id+'/entries',mt,{kind:'EXPERT_REPLY',publicConsent:true,clientKey:key+'-reply',
       body:'سجّل ظروف ظهور المشكلة وتكرارها وأي تغيّر حديث في المركبة. يمكن للمختص تضييق الاحتمالات عند الفحص.'});
     return (await api(path+'/'+id+'/perspectives?language=ar',ct)).perspectives?.length??0;
   });
 }
 await attempt('workshop-intelligence-handoff',async()=>{
   const owner=owners[3],mech=mechanics[0],vehicle=await account(owner,'phase1-car-1'),key='phase1-workshop-shared-assessment';
   const prior=await prisma.serviceRequest.findUnique({where:{customerId_clientRequestId:{customerId:owner.id,clientRequestId:key}},include:{intelligenceHandoff:true}});
   if(prior)return {status:prior.status,linked:!!prior.intelligenceHandoff};
   const ct=await login(owner);
   const message='The brake pedal pulses during light braking, and the air conditioning blows warm air.';
   if(!(await prisma.intelligenceTurn.findFirst({where:{message,diagnosticCase:{ownerId:owner.id}}})))
     await api('intelligence/diagnose',ct,{message,language:'en',vehicleId:vehicle.id});
   const turn=await prisma.intelligenceTurn.findFirstOrThrow({where:{message,diagnosticCase:{ownerId:owner.id}}});
   const {handoff}=await api('intelligence/cases/'+turn.caseId+'/handoffs',ct,{turnId:turn.id,mode:'WORKSHOP',consent:true});
   const created=await api('service-requests',ct,{mechanicId:mech.id,clientRequestId:key,mode:'WORKSHOP',
     title:'فحص نبض الفرامل وضعف التكييف',description:message,vehicle:vehicle.make+' '+vehicle.model,vehicleId:vehicle.id,
     contactNumber:'0000000000',intelligenceHandoffId:handoff.id});
   const result=await api('intelligence/handoffs/service/'+created.request.id,await login(mech));
   if(!result.handoff)throw Error('The mechanic did not receive the shared assessment.');
   return {status:created.request.status,linked:true};
 });
 await attempt('role-guard',async()=>{
   const response=await fetch(apiOrigin+'/api/admin-management/dashboard',{headers:{Authorization:'Bearer '+at}});
   if(response.status!==403)throw Error('Expected 403, got '+response.status);
   return response.status;
 });
 await attempt('unverified-mechanic-guard',async()=>{
   const owner=owners[0],vehicle=await account(owner,'phase1-car-1');
   const response=await fetch(apiOrigin+'/api/service-requests',{method:'POST',headers:{Authorization:'Bearer '+await login(owner),'Content-Type':'application/json'},
     body:JSON.stringify({mechanicId:mechanics[13].id,clientRequestId:'phase1-negative-unverified',mode:'WORKSHOP',title:'فحص صوت',description:'صوت خفيف عند التشغيل.',vehicle:'Toyota Corolla',vehicleId:vehicle.id,contactNumber:'0000000000'})});
   if(![400,403,404,409].includes(response.status))throw Error('Unexpected status '+response.status);
   return response.status;
 });
} finally {
 const fixtureSets=[];
 for(const group of ['phase1-scan','phase1-ready']){
   try { fixtureSets.push({group,accounts:JSON.parse(await readFile(resolve(root,group,'accounts.json'),'utf8'))}); }
   catch(error){ if(error.code!=='ENOENT')throw error; }
 }
 await writeFile(passwordPath,JSON.stringify({password,accounts:catalog,ocr:{password:licenseFixturePassword,sets:fixtureSets}},null,2));
 await writeFile(resolve(root,'seed-results.json'),JSON.stringify(results,null,2));
 await prisma.$disconnect();
}

