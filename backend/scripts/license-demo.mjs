import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { seedLicenseDemo, password } from './license-demo-fixtures.mjs';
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

const data=await mkdtemp(join(tmpdir(),'motexa-license-db-'));
const buildParent=resolve(process.env.MOTEXA_DEMO_BUILD_ROOT??join(backend,'node_modules'));
await mkdir(buildParent,{recursive:true});
const build=await mkdtemp(join(buildParent,'.motexa-license-'));
const reusableWeb=process.env.MOTEXA_DEMO_PREBUILT_WEB_DIR?.trim();
const web=reusableWeb?resolve(reusableWeb):join(build,'web');
const pgPort=await port();
const databaseUrl=`postgresql://license_local@127.0.0.1:${pgPort}/motexa_academic`;
const pgData=join(data,'pgdata');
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
  console.log('Preparing temporary graduation database and build.');
  await Promise.all([
    cp(join(backend,'src'),join(build,'src'),{recursive:true}),
    cp(join(backend,'prisma'),join(build,'prisma'),{recursive:true}),
    cp(join(backend,'prisma.config.ts'),join(build,'prisma.config.ts')),
    cp(join(backend,'tsconfig.json'),join(build,'tsconfig.json')),
    writeFile(join(build,'package.json'),JSON.stringify({private:true,type:'module'})),
  ]);
  await run(pgBinary('initdb'),['-D',pgData,'-U','license_local','--auth=trust','--encoding=UTF8','--locale=C'],build,env);
  if(closing)throw new Error('Demo startup was stopped.');
  postgres=spawn(pgBinary('postgres'),['-D',pgData,'-h','127.0.0.1','-p',String(pgPort)],{
    cwd:build,env,stdio:['ignore','inherit','inherit'],windowsHide:true,
  });
  await once(postgres,'spawn');
  const bootstrapUrl=new URL(databaseUrl);
  bootstrapUrl.pathname='/postgres';
  await waitForPostgres(bootstrapUrl.href,postgres);
  const bootstrap=new Client({connectionString:bootstrapUrl.href});
  await bootstrap.connect();
  try{await bootstrap.query('CREATE DATABASE motexa_academic');}finally{await bootstrap.end();}
  await run(process.execPath,[prismaCli,'migrate','deploy'],build,env);
  await run(process.execPath,[prismaCli,'generate'],build,env);
  await run(process.execPath,[tsc,'-p',join(build,'tsconfig.json')],build,env);

  const app=express();
  let ready=false;
  app.use((req,res,next)=>{
    if(ready){next();return;}
    res.status(503).send('MOTEXA graduation demo is preparing its web bundle.');
  });
  server=app.listen(Number(process.env.MOTEXA_DEMO_WEB_PORT??55192),'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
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
    NODE_ENV:'development', MOTEXA_ACADEMIC_VERIFICATION:'1', MOTEXA_ACADEMIC_QUEUE:'1',
    MOTEXA_ACADEMIC_ROOT:resolve(backend,'../docs/mechanic-verification'),
    MECHANIC_DOCUMENT_DIR:join(data,'uploads'),
    MOTEXA_SESSION_RENEWAL_ENABLED:'true',
  });
  delete process.env.RESEND_API_KEY;
  const load=path=>import(pathToFileURL(join(build,'dist',path+'.js')).href);
  ({prisma}=await load('prisma'));
  const passwordHash=await hash(password);
  await prisma.user.create({data:{
    email:'license-admin@motexa-academic.invalid',fullName:'Mechanics Demo Administrator',role:'ADMIN',
    status:'ACTIVE',passwordHash,adminPermissions:{create:{permission:'MANAGE_MECHANICS'}},
  }});
  app.use(express.json({limit:'8mb'}));
  for(const [prefix,file] of Object.entries({auth:'auth','auth/mechanic':'mechanic-registration',
    mechanics:'mechanics','mechanic-workflow':'mechanic-workflow',
    'service-requests':'mechanic-service-requests',consultations:'consultation'})){
    app.use('/api/'+prefix,(await load('routes/'+file+'.routes')).default);
  }
  app.get('/api/ready',(_req,res)=>res.json({success:true,demo:'license'}));
  app.use((await load('middleware/request-observability')).unexpectedErrorHandler());
  app.use(express.static(web,{extensions:['html']}));
  app.get('/license-demo',(_req,res)=>res.redirect('/auth/login?selectedRole=mechanics-admin'));
  ready=true;
  const fixtures=await seedLicenseDemo(origin,resolve(backend,'../docs/mechanic-verification'),join(data,'fixtures'));
  await writeFile(join(data,'accounts.json'),JSON.stringify(fixtures,null,2));
  app.use('/license-fixtures',express.static(join(data,'fixtures'),{dotfiles:'deny',index:false}));
  (await load('services/academic-verification-queue')).startAcademicVerificationWorker();
  console.log('Mechanics Admin: '+origin+'/license-demo');
  console.log('Test images: '+join(data,'fixtures'));
  console.log('Demo password: '+password);
  console.log(JSON.stringify(fixtures));
}catch(error){
  console.error(error instanceof Error?error.message:error);
  process.exitCode=1;
  await close();
}
