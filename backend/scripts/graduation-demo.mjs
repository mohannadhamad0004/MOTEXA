import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { cp, mkdir, readFile, stat, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const backend=fileURLToPath(new URL('../',import.meta.url));
const mobile=resolve(process.env.MOTEXA_DEMO_MOBILE_DIR??join(backend,'../mobile'));
const require=createRequire(join(backend,'package.json'));
const mobileRequire=createRequire(join(mobile,'package.json'));
const prismaCli=join(dirname(require.resolve('prisma/package.json')),'build/index.js');
const tsc=join(dirname(require.resolve('typescript/package.json')),'bin/tsc');
const expo=join(dirname(mobileRequire.resolve('expo/package.json')),'bin/cli');
const express=require('express');
const {hash}=require('argon2');
const {Client}=require('pg');
const args=process.argv.slice(2);
if(args.length>1||args.some(value=>!['--rules','--hybrid','--full'].includes(value))){
  throw new Error('Usage: node backend/scripts/graduation-demo.mjs [--rules|--hybrid|--full]');
}
const mode=args.includes('--full')?'full':args.includes('--hybrid')?'selective':'rules';
const webPort=Number(process.env.MOTEXA_DEMO_WEB_PORT??55287);
const pgBinary=(name)=>{
  const binary=name+(process.platform==='win32'?'.exe':'');
  return process.env.MOTEXA_DEMO_PG_BIN?join(process.env.MOTEXA_DEMO_PG_BIN,binary):binary;
};

async function port(preferred=0) {
  if(!Number.isSafeInteger(preferred)||preferred<0||preferred>65535)throw new Error('Invalid demo port.');
  const server=createServer();
  server.listen(preferred,'127.0.0.1');
  await once(server,'listening');
  const result=server.address().port;
  await new Promise((done,reject)=>server.close(error=>error?reject(error):done()));
  return result;
}
async function run(program,arguments_,cwd,env) {
  const child=spawn(program,arguments_,{cwd,env,stdio:'inherit',windowsHide:true});
  const [code,signal]=await once(child,'exit');
  if(code!==0)throw new Error(`${program} failed (${signal??code}).`);
}
async function waitForPostgres(url,child) {
  for(let attempt=0;attempt<80;attempt++){
    if(child.exitCode!==null||child.signalCode)throw new Error('The demo PostgreSQL process stopped.');
    const client=new Client({connectionString:url,connectionTimeoutMillis:250});
    try{await client.connect();await client.query('SELECT 1');return;}
    catch{await delay(200);}
    finally{await client.end().catch(()=>{});}
  }
  throw new Error('The private PostgreSQL instance did not become ready.');
}

if(!Number.isSafeInteger(webPort)||webPort<1||webPort>65535)throw new Error('Invalid demo web port.');
const buildParent=resolve(process.env.MOTEXA_DEMO_BUILD_ROOT??join(backend,'node_modules'));
const build=join(buildParent,'.motexa-graduation-'+webPort);
await mkdir(build,{recursive:true});
const reusableWeb=process.env.MOTEXA_DEMO_PREBUILT_WEB_DIR?.trim();
const web=reusableWeb?resolve(reusableWeb):join(build,'web');
const pgPort=await port();
const databaseUrl=`postgresql://graduation_local@127.0.0.1:${pgPort}/postgres`;
const pgData=join(build,'pgdata');
const env={...process.env,DATABASE_URL:databaseUrl,JITI_FS_CACHE:'false'};
let postgres;
let server;
let prisma;
let closing=false;
async function close(){
  if(closing)return;
  closing=true;
  if(server){
    server.closeAllConnections?.();
    await new Promise(done=>server.close(done));
  }
  await prisma?.$disconnect();
  if(postgres&&postgres.exitCode===null&&postgres.signalCode===null){
    const stopped=once(postgres,'exit').catch(()=>{});
    try{
      await run(pgBinary('pg_ctl'),['-D',pgData,'-m','fast','-w','stop'],build,env);
    }catch{postgres.kill();}
    await stopped;
  }
}
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>void close().catch(console.error));

try{
  const app=express();
  let ready=false;
  app.use((_req,res,next)=>{
    if(ready){next();return;}
    res.status(503).send('MOTEXA graduation demo is preparing its web bundle.');
  });
  server=app.listen(webPort,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+webPort;
  console.log('Preparing the isolated graduation database and build.');
  await Promise.all([
    cp(join(backend,'src'),join(build,'src'),{recursive:true}),
    cp(join(backend,'prisma'),join(build,'prisma'),{recursive:true}),
    cp(join(backend,'prisma.config.ts'),join(build,'prisma.config.ts')),
    cp(join(backend,'tsconfig.json'),join(build,'tsconfig.json')),
    writeFile(join(build,'package.json'),JSON.stringify({private:true,type:'module'})),
  ]);
  if(!(await stat(join(pgData,'PG_VERSION')).catch(error=>{
    if(error.code!=='ENOENT')throw error;
    return null;
  }))){
    await run(pgBinary('initdb'),['-D',pgData,'-U','graduation_local','--auth=trust','--encoding=UTF8','--locale=C'],build,env);
  }
  if(closing)throw new Error('Demo startup was stopped.');
  postgres=spawn(pgBinary('postgres'),['-D',pgData,'-h','127.0.0.1','-p',String(pgPort)],{
    cwd:build,env,stdio:['ignore','inherit','inherit'],windowsHide:true,
  });
  await once(postgres,'spawn');
  await waitForPostgres(databaseUrl,postgres);
  await run(process.execPath,[prismaCli,'migrate','deploy'],build,env);
  await run(process.execPath,[prismaCli,'generate'],build,env);
  await run(process.execPath,[tsc,'-p',join(build,'tsconfig.json')],build,env);

  if(!reusableWeb){
    await run(process.execPath,[expo,'export','--platform','web','--clear','--max-workers','2','--output-dir',web],mobile,
      {...env,EXPO_PUBLIC_API_URL:origin,EXPO_NO_DOTENV:'1',EXPO_OFFLINE:'1',EXPO_NO_TELEMETRY:'1'});
  }
  const scriptDir=join(web,'_expo','static','js','web');
  const scriptNames=(await readdir(scriptDir)).filter(name=>name.startsWith('entry-')&&name.endsWith('.js'));
  if(!(await Promise.all(scriptNames.map(name=>readFile(join(scriptDir,name),'utf8'))))
    .some(content=>content.includes(origin)))throw new Error('Expo bundled a different API origin. The demo will not serve stale web assets.');

  Object.assign(process.env,{
    DATABASE_URL:databaseUrl,JWT_SECRET:randomBytes(48).toString('hex'),
    MOTEXA_INTELLIGENCE_MODE:mode,MOTEXA_INTELLIGENCE_HYBRID:'0',
    MOTEXA_OLLAMA_MODEL:'qwen3:4b',MOTEXA_OLLAMA_URL:process.env.MOTEXA_DEMO_OLLAMA_URL??'http://127.0.0.1:11434',
    MOTEXA_INTELLIGENCE_METRICS:process.env.MOTEXA_INTELLIGENCE_METRICS??'1',
    MOTEXA_SESSION_RENEWAL_ENABLED:'true',
  });
  delete process.env.RESEND_API_KEY;
  const load=path=>import(pathToFileURL(join(build,'dist',path+'.js')).href);
  ({prisma}=await load('prisma'));
  const {SPECIALIZATIONS}=await load('services/mechanic-policy');
  const password='Motexa-Graduation-2026!';
  const passwordHash=await hash(password);
  const customer=await prisma.user.upsert({where:{email:'graduation-owner@example.invalid'},update:{passwordHash},create:{
    email:'graduation-owner@example.invalid',fullName:'MOTEXA Demo Owner',role:'CUSTOMER',
    status:'ACTIVE',passwordHash,phoneNumber:'0000000000',
  }});
  const mechanic=await prisma.user.upsert({where:{email:'graduation-mechanic@example.invalid'},update:{passwordHash},create:{
    email:'graduation-mechanic@example.invalid',fullName:'MOTEXA Demo Mechanic',role:'MECHANIC',
    status:'ACTIVE',passwordHash,phoneNumber:'0000000000',
    mechanicProfile:{create:{verificationStatus:'VERIFIED',offersWorkshop:true,specializations:SPECIALIZATIONS,
      city:'Ramallah',workshopName:'Graduation Demo Workshop',workshopAddress:'Synthetic demonstration address',
      workshopLatitude:31.9,workshopLongitude:35.2,yearsOfExperience:5,phoneNumber:'0000000000'}},
  }});
  await prisma.mechanicProfile.update({where:{userId:mechanic.id},data:{
    offersOnline:true,offersOnSite:true,mobileAvailableAt:new Date(),mobileLatitude:31.9,mobileLongitude:35.2,
  }});
  await prisma.consultationAvailability.upsert({where:{mechanicId:mechanic.id},update:{available:true},
    create:{mechanicId:mechanic.id,available:true}});
  await prisma.customerVehicle.createMany({skipDuplicates:true,data:[
    {clientVehicleId:'demo-petrol',make:'Toyota',model:'Corolla',year:2021,fuel:'PETROL',transmission:'CVT',drivetrain:'FWD',isActive:true,mileageKm:56000},
    {clientVehicleId:'demo-diesel',make:'Volkswagen',model:'Golf',year:2018,fuel:'DIESEL',engineType:'TURBO',transmission:'MANUAL',drivetrain:'FWD',mileageKm:98000},
    {clientVehicleId:'demo-hybrid',make:'Toyota',model:'Prius Prime',year:2021,fuel:'PHEV',transmission:'POWER_SPLIT',drivetrain:'FWD',mileageKm:49000},
    {clientVehicleId:'demo-electric',make:'Tesla',model:'Model 3',year:2022,fuel:'ELECTRIC',transmission:'SINGLE_SPEED',drivetrain:'RWD',mileageKm:38000},
  ].map(vehicle=>({...vehicle,customerId:customer.id}))});

  app.use(express.json({limit:'8mb'}));
  app.use((req,res,next)=>{
    if(req.method==='POST'&&(/^\/api\/auth\/(?:register|password-reset|admin|mechanic)(?:\/|$)/u.test(req.path)||
      /^\/api\/customer\/register(?:\/|$)/u.test(req.path))){
      res.status(403).json({success:false,message:'Use the supplied graduation demonstration accounts.'});return;
    }
    next();
  });
  // Demo coordinates keep the customer workshop search usable offline.
  app.get('/api/customer/workshop-city',(req,res)=>{
    const point={ramallah:{latitude:31.9,longitude:35.2},nablus:{latitude:32.22,longitude:35.26}}[req.query.city];
    if(!point||typeof point.latitude!=='number'){res.status(400).json({success:false,message:'Choose a listed city.'});return;}
    res.json({success:true,point});
  });
  for(const [prefix,file] of Object.entries({auth:'auth',customer:'customer',intelligence:'intelligence',
    'service-requests':'mechanic-service-requests',mechanics:'mechanics','mechanic-workflow':'mechanic-workflow',
    workshop:'workshop','mobile-service':'mobile-service',consultations:'consultation'})){
    app.use('/api/'+prefix,(await load('routes/'+file+'.routes')).default);
  }
  app.get('/api/ready',(_req,res)=>res.json({success:true,demo:true,mode}));
  app.use((await load('middleware/request-observability')).unexpectedErrorHandler());
  app.use(express.static(web,{extensions:['html']}));
  app.get('/graduation',(_req,res)=>res.redirect('/auth/login?selectedRole=customer'));
  ready=true;
  console.log('\nGraduation demo: '+origin+'/graduation');
  console.log('Intelligence after login: '+origin+'/customer/?screen=intelligence');
  console.log('Synthetic accounts: graduation-owner@example.invalid and graduation-mechanic@example.invalid');
  console.log('Demo password: '+password);
  console.log('Persistent local database directory: '+pgData);
}catch(error){
  console.error(error instanceof Error?error.message:error);
  process.exitCode=1;
  await close();
}
