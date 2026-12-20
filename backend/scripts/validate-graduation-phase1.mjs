import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '../../mobile/node_modules/playwright/index.mjs';

const expected = 'postgresql://motexa_phase1@127.0.0.1:55501/motexa_academic';
if (process.env.DATABASE_URL !== expected || !process.env.MOTEXA_PHASE1_OUTPUT) throw Error('Select the isolated Phase 1 database.');
const root=resolve(process.env.MOTEXA_PHASE1_OUTPUT);
const {prisma}=await import('../src/prisma.ts');
const [{directory}]=await prisma.$queryRaw`SELECT current_setting('data_directory') AS directory`;
if(resolve(directory).toLowerCase()!==resolve(root,'pgdata').toLowerCase())throw Error('Unexpected database directory');
const {password}=JSON.parse(await readFile(resolve(root,'accounts-private.json'),'utf8'));
const base='http://localhost:55195', apiOrigin='http://127.0.0.1:55194';
const roleAccounts=[
 ['SUPER_ADMIN','super-admin','phase1-super','/admin'],
 ['ADMIN','mechanics-admin','phase1-admin-1','/mechanics-admin'],
 ['MECHANIC','mechanic','phase1-mechanic-1','/mechanic'],
 ['CUSTOMER','customer','phase1-owner-1','/customer'],
];
const report={database:expected.split('@')[1],at:new Date().toISOString(),checks:[],ui:[],tables:{},counts:{}};
const api=async(path,options={})=>{
 const res=await fetch(apiOrigin+'/api/'+path,options);
 return {status:res.status,data:await res.json()};
};
const headers=token=>({Authorization:'Bearer '+token});
const dbNow=new Date();
try{
 const schema=await readFile(resolve('backend/prisma/schema.prisma'),'utf8');
 for(const [,table] of schema.matchAll(/^model (\w+) \{/gm)){
   const [{count}]=await prisma.$queryRawUnsafe('SELECT COUNT(*)::int AS count FROM "'+table+'"');
   report.tables[table]=count;
 }
 report.total=Object.values(report.tables).reduce((a,b)=>a+b,0);
 report.counts.roles=await prisma.user.groupBy({by:['role','status'],_count:{_all:true}});
 report.counts.mechanics=await prisma.mechanicProfile.groupBy({by:['verificationStatus'],_count:{_all:true}});
 report.counts.invitations=await prisma.adminInvitation.groupBy({by:['status'],_count:{_all:true}});
 report.counts.services=await prisma.serviceRequest.groupBy({by:['mode','status'],_count:{_all:true}});
 report.counts.mobile=await prisma.mobileService.groupBy({by:['stage'],_count:{_all:true}});
 report.counts.consultation=await prisma.consultation.groupBy({by:['status'],_count:{_all:true}});
 report.counts.diagnosis=await prisma.intelligenceTurn.groupBy({by:['language','status'],_count:{_all:true}});
 report.counts.notifications={read:await prisma.notification.count({where:{readAt:{not:null}}}),unread:await prisma.notification.count({where:{readAt:null}})};
 report.counts.submitted=await prisma.mechanicProfile.groupBy({by:['verificationStatus'],where:{submittedAt:{not:null}},_count:{_all:true}});
 const demoMechanic=await prisma.user.findUniqueOrThrow({where:{email:'phase1-mechanic-1@example.invalid'}});
 const mainOwner=await prisma.user.findUniqueOrThrow({where:{email:'phase1-owner-1@example.invalid'}});
 report.counts.ownerRequests=await prisma.serviceRequest.groupBy({by:['status'],where:{customerId:mainOwner.id},_count:{_all:true}});
 report.counts.mechanicRequests=await prisma.serviceRequest.groupBy({by:['status'],where:{mechanicId:demoMechanic.id},_count:{_all:true}});
 report.counts.ocr=await prisma.$queryRaw`SELECT state, result->'verification'->>'recommendation' AS recommendation, count(*)::int AS count FROM "AcademicVerificationTask" GROUP BY 1,2 ORDER BY 1,2`;
 report.counts.reviews={workshop:report.tables.WorkshopReview,mobile:await prisma.mobileService.count({where:{rating:{not:null}}}),online:await prisma.consultation.count({where:{rating:{not:null}}})};
 const u=(where)=>prisma.user.count({where});
 report.dashboard={
  administrators:await u({role:'ADMIN',status:'ACTIVE'}),mechanics:await u({role:'MECHANIC'}),
  pendingMechanics:await prisma.mechanicProfile.count({where:{verificationStatus:'PENDING'}}),
  pendingInvitations:await prisma.adminInvitation.count({where:{status:'PENDING',expiresAt:{gt:dbNow}}}),
  partsProviders:await u({role:'PARTS_PROVIDER'}),towProviders:await u({role:'TOW_PROVIDER'}),
  suspendedAdministrators:await u({role:'ADMIN',status:'SUSPENDED'}),
  expiredInvitations:await prisma.adminInvitation.count({where:{status:'PENDING',expiresAt:{lte:dbNow}}}),
 };
 const tokens=new Map();
 for(const [role,,mail] of roleAccounts){
   const auth=await api('auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:mail+'@example.invalid',password})});
   report.checks.push({name:'Login '+role,http:auth.status,match:auth.status===200});
   if(auth.status===200)tokens.set(role,auth.data.accessToken);
 }
 const adminHeaders=headers(tokens.get('SUPER_ADMIN'));
 const {data}=await api('admin-management/dashboard',{headers:adminHeaders});
 report.dashboardApi=data.stats;
 for(const [key,value] of Object.entries(report.dashboard))report.checks.push({name:'Dashboard '+key,db:value,api:data.stats?.[key],match:value===data.stats?.[key]});
 for(const role of ['ADMIN','MECHANIC','CUSTOMER']){
   const denied=await api('admin-management/dashboard',{headers:headers(tokens.get(role))});
   report.checks.push({name:'Super Admin guard '+role,http:denied.status,match:denied.status===403});
 }
 const all=await api('admin-management/service-requests',{headers:adminHeaders});
 if(all.data.nextCursor){
   const next=await api('admin-management/service-requests?cursor='+all.data.nextCursor,{headers:adminHeaders});
   const ids=new Set(all.data.requests.map(x=>x.id));
   report.checks.push({name:'Requests pagination',first:ids.size,next:next.data.requests.length,match:ids.size===30&&next.data.requests.every(x=>!ids.has(x.id))});
 }
 for(const mode of ['WORKSHOP','ON_SITE','ONLINE']){
   const feed=await api('admin-management/service-requests?mode='+mode,{headers:adminHeaders});
   report.checks.push({name:'Request filter '+mode,match:feed.status===200&&Array.isArray(feed.data.requests)&&feed.data.requests.every(x=>x.mode===mode),visible:feed.data.requests?.length??0});
 }
 await writeFile(resolve(root,'validation.json'),JSON.stringify(report,null,2));
 const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args:['--no-sandbox']});
 try{
 for(const [role,screen,mail,target] of roleAccounts){
  const page=await browser.newPage({viewport:{width:1200,height:900},colorScheme:'light'});
  page.setDefaultTimeout(30000);
  try{
   await page.goto(base+'/auth/login?selectedRole='+screen,{waitUntil:'domcontentloaded',timeout:120000});
   await page.getByLabel('Email address',{exact:true}).fill(mail+'@example.invalid',{timeout:65000});
   await page.getByLabel('Password',{exact:true}).fill(password);
   await page.getByRole('button',{name:'Enter workspace'}).click();
   await page.waitForURL(url=>url.pathname===target||url.pathname.startsWith(target+'/'),{waitUntil:'domcontentloaded'});
   const loaded={SUPER_ADMIN:'Platform overview',ADMIN:'Question bank',MECHANIC:'Your service requests',CUSTOMER:'Explore service'}[role];
   await page.getByText(loaded,{exact:true}).first().waitFor();
   if(role==='SUPER_ADMIN')await page.getByText('Statistics from your platform',{exact:true}).waitFor();
   if(role==='ADMIN')await page.getByRole('button',{name:/^All mechanics: \d+$/}).waitFor();
   if(role==='MECHANIC')await page.getByText('Loading requests…',{exact:true}).waitFor({state:'hidden'});
   if(role==='CUSTOMER')await page.getByText('Getting everything ready',{exact:true}).waitFor({state:'hidden'});
   await page.waitForTimeout(900);
   const labels=await page.locator('[aria-label]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')));
   const english=(await page.locator('body').innerText()).slice(0,14500);
   let arabic=null,dark=null;
   if(role==='ADMIN'||role==='SUPER_ADMIN'){
     const toggle=page.getByRole('button',{name:/التبديل إلى العربية|Arabic|عربي/i}).first();
     if(await toggle.isVisible()){await toggle.click();await page.waitForTimeout(800);arabic=(await page.locator('body').innerText()).slice(0,7000);}
     const mode=page.getByRole('button',{name:/Use dark appearance|المظهر الداكن|داكن|ليلي|التبديل إلى الوضع/i}).first();
     if(await mode.isVisible()){await mode.click();await page.waitForTimeout(700);dark=(await page.locator('body').innerText()).slice(0,3000);}
   }
   const interactions=[];
   if(role==='ADMIN'){
     const apps=page.getByRole('button',{name:/^(Applications|الطلبات)$/}).first();
     if(await apps.isVisible()){
       await apps.click();await page.waitForTimeout(1200);
       interactions.push({kind:'applications',text:(await page.locator('body').innerText()).slice(0,6500)});
     }
   }
   if(role==='MECHANIC'){
     const requests=page.getByText('Manage requests',{exact:true}).first();
     if(await requests.isVisible()){await requests.click();await page.waitForTimeout(1100);interactions.push({kind:'requests',text:(await page.locator('body').innerText()).slice(0,6500)});}
   }
   if(role==='CUSTOMER'){
     const mine=page.getByRole('button',{name:'My requests',exact:true}).first();
     try {
       await mine.click({timeout:8000});await page.getByText('Current requests',{exact:true}).waitFor({timeout:8000});
       interactions.push({kind:'requests',text:(await page.locator('body').innerText()).slice(0,6500)});
     }catch(e){interactions.push({kind:'requests',error:e.message.split('\n')[0]});}
   }
   report.ui.push({role,ok:true,path:page.url().split('?')[0],english,arabic,dark,labels,interactions});
  }catch(e){report.ui.push({role,ok:false,error:e.message.split('\n')[0]});}
  finally{await page.close();}
 }
 }finally{await browser.close();}
}finally{
 await writeFile(resolve(root,'validation.json'),JSON.stringify(report,null,2));
 await prisma.$disconnect();
}

