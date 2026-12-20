import assert from 'node:assert/strict';
import {test} from 'node:test';
import {containsCustomerName,hasPublicIdentifiers,normalizeWhatsAppNumber,whatsappClickToChat} from '../src/services/expert-community.js';

test('public text rejects common identifiers and allows diagnostic codes',()=>{
  for(const value of ['name@example.com','https://example.com','VIN 1M8GDM9AXKP042788','رقم اللوحة: ١٢٣-٤٥-٦٧٨',
    'Call ٠٥٠-١٢٣-٤٥٦٧','e428705a-67d7-4ef5-b1fd-f7f0bc5780dc','plate number ZX12RTH'])
    assert.ok(hasPublicIdentifiers(value),value);
  for(const value of ['Fault P0300 after a cold start','Replace a 12 V battery','2015 Toyota Corolla'])
    assert.equal(hasPublicIdentifiers(value),false,value);
  assert.ok(containsCustomerName('I am Samir, Haddad.','Samir Haddad'));
  assert.ok(containsCustomerName('الاسم عُمَر صالح','عمر صالح'));
});

test('WhatsApp link normalizes international numbers and safely encodes the message',()=>{
  assert.equal(normalizeWhatsAppNumber(' 00972 50-123-4567 '),'972501234567');
  for(const value of ['050-123-4567','+0123456789','+972501234567?text=spoof'])
    assert.equal(normalizeWhatsAppNumber(value),null,value);
  assert.throws(()=>whatsappClickToChat('972501234567/other'));
  const url=new URL(whatsappClickToChat('972501234567','فحص & timing #1'));
  assert.equal(url.origin,'https://wa.me');
  assert.equal(url.pathname,'/972501234567');
  assert.equal(url.searchParams.get('text'),'فحص & timing #1');
  assert.equal(url.hash,'');
});

test('community routes enforce ownership, retry-safe replies, private projection and WhatsApp consent',async()=>{
  process.env.DATABASE_URL='postgresql://test:test@127.0.0.1:1/never_connect';
  const {expertCommunity,validateCommunityInvitation}=await import('../src/routes/expert-community.routes.js');
  const {prisma}=await import('../src/prisma.js');
  const {MechanicError}=await import('../src/services/mechanic-policy.js');
  type StoredEntry={id:string;questionId:string;authorId:string;kind:string;body:string;parentId:string|null;clientKey:string;selected:boolean;createdAt:Date};
  const saved:StoredEntry[]=[];
  const notifications:Record<string,unknown>[]=[];
  const customer={id:'owner-identity',role:'CUSTOMER'};
  const outsider={id:'another-customer',role:'CUSTOMER'};
  const first={id:'expert-1',role:'MECHANIC'};
  const second={id:'expert-2',role:'MECHANIC'};
  const guest={id:'unverified',role:'MECHANIC'};
  const question={customerId:customer.id,customer:{fullName:'Private Customer'},id:'question',title:'Cold start trouble',
    body:'The engine misfires after it starts.',category:'ENGINE',specialization:null,createdAt:new Date(),_count:{entries:0}};
  let consent:string|null='972501234567';
  let phone='+972501234567';
  function profile(id:string){
    return {userId:id,offersOnline:true,verificationStatus:'VERIFIED',phoneNumber:phone,specializations:['ENGINE'],
      submissionVersion:1,tests:[],user:{role:'MECHANIC',status:'ACTIVE',fullName:'Verified Expert',
        consultationAvailability:{available:true,whatsappConsentNumber:consent}}};
  }
  const publicEntry=(entry:StoredEntry)=>({
    id:entry.id,kind:entry.kind,body:entry.body,createdAt:entry.createdAt,selected:entry.selected,
  });
  let postedQuestion: Record<string,unknown>|undefined;
  const db={
    $queryRaw:async()=>[],
    mechanicProfile:{
      findFirst:async({where}:{where:{userId:string}})=>where.userId===guest.id?null:{id:where.userId},
      findUnique:async({where}:{where:{userId:string}})=>profile(where.userId),
      findMany:async({where}:{where:{userId:{in:string[]}}})=>where.userId.in.map(profile),
    },
    serviceRequest:{findMany:async()=>[]},
    user:{findUniqueOrThrow:async()=>question.customer},
    expertQuestion:{
      findUnique:async({where}:{where:{id?:string;customerId_clientKey?:{clientKey:string}}})=>where.customerId_clientKey
        ? postedQuestion?.clientKey===where.customerId_clientKey.clientKey?postedQuestion:null
        : where.id===question.id?question:null,
      create:async({data}:{data:Record<string,unknown>})=>{
        postedQuestion={...data,id:'posted-question',createdAt:new Date()};
        return postedQuestion;
      },
    },
    expertEntry:{
      findFirst:async({where,select}:{where:{id?:string;questionId:string;selected?:boolean};select:{followups?:unknown}})=>{
        const entry=saved.find(row=>row.questionId===where.questionId&&
          (where.id===undefined||row.id===where.id)&&(where.selected===undefined||row.selected===where.selected));
        if(entry&&select.followups)return {...publicEntry(entry),authorId:entry.authorId,
          followups:saved.filter(child=>child.parentId===entry.id).map(publicEntry)};
        return entry?{...entry,_count:{followups:saved.filter(row=>row.parentId===entry.id&&row.kind==='FOLLOW_UP').length}}:null;
      },
      findMany:async()=>saved.filter(row=>row.kind==='EXPERT_REPLY').map(row=>({
        ...publicEntry(row),authorId:row.authorId,followups:saved.filter(child=>child.parentId===row.id).map(publicEntry),
      })),
      findUnique:async({where:{questionId_authorId_clientKey:key}}:{where:{questionId_authorId_clientKey:Pick<StoredEntry,'questionId'|'authorId'|'clientKey'>}})=>
        saved.find(row=>row.questionId===key.questionId&&row.authorId===key.authorId&&row.clientKey===key.clientKey),
      create:async({data}:{data:Omit<StoredEntry,'id'|'selected'|'createdAt'>})=>{
        const entry={...data,id:String(saved.length+1),selected:false,createdAt:new Date()};
        saved.push(entry);
        question._count.entries=saved.filter(row=>row.kind==='EXPERT_REPLY').length;
        return entry;
      },
      updateMany:async()=>{ for(const row of saved)row.selected=false; },
      update:async({where}:{where:{id:string}})=>{saved.find(row=>row.id===where.id)!.selected=true;},
    },
    consultationAvailability:{upsert:async({update}:{update:{whatsappConsentNumber:string|null}})=>{consent=update.whatsappConsentNumber;}},
    notification:{create:async({data}:{data:Record<string,unknown>})=>{notifications.push(data);}},
  };
  for(const [name,value] of Object.entries(db))Object.defineProperty(prisma,name,{value,configurable:true});
  let transactions=Promise.resolve();
  Object.defineProperty(prisma,'$transaction',{configurable:true,value:(fn:(tx:typeof db)=>Promise<unknown>)=>{
    const current=transactions.then(()=>fn(db));
    transactions=current.then(()=>undefined,()=>undefined);
    return current;
  }});

  async function call(method:string,path:string,user:{id:string;role:string},body?:Record<string,unknown>,id=question.id){
    const route=expertCommunity.stack.find(layer=>layer.route?.path===path&&layer.route.stack.some(item=>item.method===method))?.route;
    let result:unknown;
    const response={locals:{authUser:user},status:()=>response,json:(value:unknown)=>{result=value;}};
    const handler=route?.stack.find(layer=>layer.method===method)?.handle;
    assert.ok(handler);
    await handler({params:{id},query:{},body},response,()=>{});
    return result;
  }
  const publication={title:'A knocking sound over bumps',body:'I hear a knocking sound when crossing bumps.',
    category:'HANDLING',publicConsent:true,clientKey:'question-key-1',perspectiveLanguage:'en'};
  const posted=await call('post','/community/questions',customer,publication) as {
    success:boolean;id:string;instant:{language:string;data:{perspectives:{text:string}[]}};
    instantByLanguage:Record<'ar'|'en',{perspectives:{text:string}[]}>;
  };
  assert.equal(posted.success,true);
  assert.equal(posted.instant.language,'en');
  assert.deepEqual(posted.instant.data,posted.instantByLanguage.en);
  assert.equal(posted.instantByLanguage.en.perspectives.length,3);
  assert.equal(posted.instantByLanguage.ar.perspectives.length,3);
  assert.ok(posted.instantByLanguage.en.perspectives.every(reply=>!/[\p{Script=Arabic}]/u.test(reply.text)));
  assert.ok(posted.instantByLanguage.ar.perspectives.every(reply=>/\p{Script=Arabic}/u.test(reply.text)));
  assert.deepEqual(await call('post','/community/questions',customer,publication),posted);

  const write='/community/questions/:id/entries';
  const select='/community/questions/:id/select';
  const follow={kind:'FOLLOW_UP',body:'What should I inspect first?',clientKey:'followup-1',publicConsent:true,parentId:'1'};
  const reply={kind:'EXPERT_REPLY',body:'Start by inspecting the spark plugs.',clientKey:'response-1',publicConsent:true};
  const deny=(request:Promise<unknown>,status:number)=>assert.rejects(request,error=>error instanceof MechanicError&&error.status===status);
  await deny(call('post',write,guest,reply),403);
  await deny(call('post',write,first,{...reply,body:'Contact me at +972 50 123 4567'}),400);
  await Promise.all([call('post',write,first,reply),call('post',write,second,reply),call('post',write,first,reply)]);
  assert.equal(saved.length,2);
  assert.equal(notifications.length,2);
  await deny(call('post',write,outsider,follow),404);
  await deny(call('post',write,customer,{...follow,parentId:'missing'}),404);
  await call('post',write,customer,follow);
  assert.equal(notifications.at(-1)?.userId,first.id);
  assert.equal(notifications.at(-1)?.relatedUserId,undefined);
  await deny(call('post',write,second,{...follow,kind:'EXPERT_ANSWER'}),403);
  await call('post',write,first,{...follow,kind:'EXPERT_ANSWER',clientKey:'answer-1'});
  await deny(call('post',select,outsider,{replyId:'1'}),404);
  await call('post',select,customer,{replyId:'1'});
  await call('post',select,customer,{replyId:'2'});
  assert.deepEqual(saved.filter(row=>row.selected).map(row=>row.authorId),[second.id]);
  const tx=db as unknown as Parameters<typeof validateCommunityInvitation>[0];
  await deny(validateCommunityInvitation(tx,question.id,outsider.id,second.id),404);
  await deny(validateCommunityInvitation(tx,question.id,customer.id,first.id),409);
  await validateCommunityInvitation(tx,question.id,customer.id,second.id);

  const thread=JSON.stringify(await call('get','/community/questions/:id',outsider));
  assert.ok(thread.includes('spark plugs'));
  for(const value of [customer.id,question.customer.fullName,phone,consent!,reply.clientKey,follow.clientKey]) assert.ok(!thread.includes(value),value);

  const contact='/community/experts/:id/whatsapp';
  await deny(call('post',contact,first,{},second.id),403);
  await deny(call('post',contact,customer,{message:'Hello'},first.id),400);
  assert.deepEqual(await call('post',contact,customer,{},first.id),{success:true,url:'https://wa.me/972501234567'});
  phone='+972501234568';
  await deny(call('post',contact,customer,{},first.id),404);
  const settings='/community/whatsapp-consent';
  await deny(call('put',settings,customer,{enabled:true}),403);
  assert.deepEqual(await call('put',settings,first,{enabled:true}),{success:true,enabled:true});
  const prefilled=await call('post',contact,customer,{message:'Hello',shareMessage:true},first.id) as {url:string};
  assert.equal(new URL(prefilled.url).searchParams.get('text'),'Hello');
  await call('put',settings,first,{enabled:false});
  await deny(call('post',contact,customer,{},first.id),404);
});

