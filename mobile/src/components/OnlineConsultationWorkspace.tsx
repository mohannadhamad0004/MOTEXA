import ExpertCommunity,{CommunityInbox,type ExpertConsultationSeed} from './ExpertCommunity';
import {Ionicons} from '@expo/vector-icons';
import ExpertDirectory from './ExpertDirectory';
import type {IntelligenceServiceSeed,ServiceHandoff} from './intelligence-api';
import IntelligenceServiceReport from './IntelligenceServiceReport';
import MechanicIntelligenceFeedback from './MechanicIntelligenceFeedback';
import {type ReactNode,useEffect,useRef,useState} from 'react';
import {AppState,Image,KeyboardAvoidingView,Modal,Platform,Pressable,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {HeroReveal,Text,useReducedMotion} from './MotexaVisual';
import {MechanicField,MechanicNote,useMechanicTheme} from './MechanicUI';
import {JourneyState} from './design-system';
import {ServiceJourneyHeading,ServiceJourneyPanel,ServiceJourneySteps} from './ServiceJourneyPanel';
import {OwnerButton as MechanicButton,OwnerSurface} from './OwnerControls';
import {OwnerLine} from './OwnerUI';
import {mechanicApi,mechanicSpecializations} from './mechanic-api';
import {mobileError} from './mobile-service-api';
import type {OwnerVehicle} from './OwnerTypes';
import {
 categoryLabels,consultation,consultationKey,consultationLabels,consultations,label,mediaPath,
 type Handoff,type Media,type Room,type Specialist,type Summary,type VehicleInfo,
} from './consultation-api';
import {ConsultationAttachment,MediaComposer,chooseConsultationAvatar} from './ConsultationMedia';
import {ConsultationChoices,ConsultationReview,ReportEditor,ReportView} from './ConsultationReport';
import {ConsultationConversation} from './ConsultationConversation';
import {ConsultationCalls} from './ConsultationCalls';
import {ConsultationRingtone} from './ConsultationRingtone';

type Feed={current:Summary[];history:Summary[];unread:Record<string,number>;next:string|null;incomingCall?:{id:string;kind:'AUDIO'|'VIDEO';consultationId:string}|null};
export type MechanicConsultationView='all'|'requests'|'chats'|'community';
const vehicleText=(car:VehicleInfo)=>car.make+' '+car.model+' · '+car.year;
const specialtyOptions=Object.fromEntries(mechanicSpecializations.map(([id,en,ar])=>[id,[en,ar]])) as Record<string,[string,string]>;

export default function OnlineConsultationWorkspace({mechanic=false,vehicles=[],initialId,initialMechanicView='all',onGarage,onHandoff,onHistoryChange,assessment,serviceSeed,onAssessmentUsed,onCommunityNavigate}:{
 mechanic?:boolean;vehicles?:OwnerVehicle[];initialId?:string;initialMechanicView?:MechanicConsultationView;onGarage?:()=>void;onHandoff?:(handoff:Handoff)=>void;
 onHistoryChange?:()=>void;assessment?:ServiceHandoff;serviceSeed?:IntelligenceServiceSeed;onAssessmentUsed?:()=>void;onCommunityNavigate?:()=>void;
}){
 const theme=useMechanicTheme(),{t,ink,align,ar}=theme;
 const [id,setId]=useState(initialId??''),[compose,setCompose]=useState(!!serviceSeed&&!mechanic&&!initialId),[history,setHistory]=useState(false);
 const [tab,setTab]=useState<'experts'|'community'|'private'>(mechanic&&initialMechanicView==='community'?'community':mechanic||assessment||initialId?'private':'experts');
 const [view,setView]=useState<'all'|'requests'|'chats'>(initialMechanicView==='community'?'all':initialMechanicView);
 const [thread,setThread]=useState('');
 const [opening,setOpening]=useState(false),[openError,setOpenError]=useState(''),[settings,setSettings]=useState(false);
 const openingLock=useRef(false);
 const [feed,setFeed]=useState<Feed|null>(null),[offline,setOffline]=useState(false);
 const [older,setOlder]=useState<Summary[]>([]),[cursor,setCursor]=useState<string|null|undefined>();
 const [loading,setLoading]=useState(false),[revision,setRevision]=useState(0);
 useEffect(()=>{
  if(id||compose)return;
  let live=true,working=false;
  async function poll(){
   if(working||AppState.currentState==='background')return;
   working=true;
   try{
    const result=await mechanicApi<Feed>(consultations+'/feed');
    if(live){setFeed(result);setOffline(false);}
   }catch{if(live)setOffline(true);}
   finally{working=false;}
  }
  void poll();const timer=setInterval(()=>void poll(),3200);
  return()=>{live=false;clearInterval(timer);};
 },[id,compose,revision]);
 const next=cursor===undefined?feed?.next:cursor;
 async function more(){
  if(!next||loading)return;
  setLoading(true);
  try{
   const data=await mechanicApi<Feed>(consultations+'/feed?before='+encodeURIComponent(next));
   setOlder(current=>[...current,...data.history]);setCursor(data.next);
  }catch{setOffline(true);}
  finally{setLoading(false);}
 }
 async function openChat(mechanicId:string,communityQuestionId?:string){
  if(openingLock.current)return;
  const vehicle=vehicles.find(item=>item.isActive)??vehicles[0];
  openingLock.current=true;setOpening(true);setOpenError('');
  try{
    const result=await mechanicApi<{id:string}>(consultations+'/direct-chat','POST',{
      mechanicId,communityQuestionId,vehicleId:vehicle?.id,
    });
    setId(result.id);setTab('private');onHistoryChange?.();onCommunityNavigate?.();
  }catch(e){setOpenError(mobileError(e,t));}
  finally{openingLock.current=false;setOpening(false);}
 }
 if(id)return <ConsultationDetail key={id} id={id} mechanic={mechanic} onBack={()=>{setId('');onHistoryChange?.();}} onChange={onHistoryChange} onHandoff={onHandoff}/>;
 if(compose)return <ConsultationDraft vehicles={vehicles} assessment={assessment} serviceSeed={serviceSeed}
  onBack={()=>{onAssessmentUsed?.();setCompose(false);onCommunityNavigate?.();}} onGarage={onGarage}
  onOpen={id=>{onAssessmentUsed?.();setTab('private');setCompose(false);setId(id);}}/>;
 function list(items:Summary[]){
  return [...items].sort((a,b)=>(b.lastMessage?.createdAt??b.createdAt).localeCompare(a.lastMessage?.createdAt??a.createdAt)).map(item=>{
   const unread=feed?.unread[item.id]??0;
   const status=mechanic&&item.invites[0]?.status!=='SELECTED'?item.invites[0]?.status??item.status:item.status;
   const title=item.peerName??vehicleText(item.vehicleSnapshot);
   const last=item.lastMessage;
   const emphasized=mechanic&&(status==='INVITED'||unread>0);
   return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={title}
      accessibilityHint={t('Opens this consultation','يفتح هذه الاستشارة')} onPress={()=>setId(item.id)}
      style={({pressed})=>({flexDirection:theme.row,gap:11,alignItems:'center',minHeight:72,padding:10,
        borderWidth:1,borderColor:emphasized?theme.bronze:theme.border,borderRadius:17,
        backgroundColor:pressed?theme.soft:theme.surface})}>
    <View style={{width:44,height:44,borderRadius:15,backgroundColor:theme.soft,alignItems:'center',justifyContent:'center'}}>
      <Ionicons name={mechanic&&status==='INVITED'?'mail-outline':item.peerName?'person-outline':'chatbubble-outline'} size={20} color={theme.bronze}/>
    </View>
    <View style={{flex:1,minWidth:0,gap:3}}>
      <Text numberOfLines={1} style={{color:ink,textAlign:align,fontSize:16,fontWeight:'700'}}>{title}</Text>
      <Text numberOfLines={1} style={{color:theme.muted,textAlign:align,fontSize:13,lineHeight:19}}>
        {last?(last.body||t('Attachment','مرفق')):mechanic?label(categoryLabels,item.category,t):label(consultationLabels,status,t)}
      </Text>
      {mechanic&&<Text style={{color:theme.bronze,textAlign:align,fontSize:11,lineHeight:18,fontWeight:'600'}}>
        {status==='INVITED'?t('Awaiting your response','بانتظار ردّك'):label(consultationLabels,status,t)}
      </Text>}
    </View>
    <View style={{gap:4,alignItems:'center'}}>
      <Text style={{fontSize:10,color:theme.muted}}>{new Date(last?.createdAt??item.createdAt).toLocaleTimeString(ar?'ar':'en',{hour:'numeric',minute:'2-digit'})}</Text>
      {!!unread&&<Text accessibilityLabel={t('Unread messages','رسائل غير مقروءة')+' '+number.format(unread)}
        style={{backgroundColor:theme.soft,color:theme.bronze,fontWeight:'700',borderRadius:9,paddingHorizontal:6}}>{number.format(unread)}</Text>}
    </View>
   </Pressable>;
  });
 }
 const current=feed?.current??[];
 const incoming=feed?.incomingCall;
 const privateCount=current.length;
 const number=new Intl.NumberFormat(ar?'ar':'en');
 const waiting=current.filter(item=>item.status==='MATCHING');
 const active=current.filter(item=>item.status!=='MATCHING');
 const groups=[
  {key:'requests',title:t('Consultation requests','طلبات الاستشارة'),items:waiting},
  {key:'chats',title:t('Active consultations','الاستشارات الجارية'),items:active},
 ].filter(group=>view==='all'||group.key===view);
 const inboxTabs=[
  {key:'all',label:t('All','الكل')},
  {key:'requests',label:t('Requests','الطلبات')},
  {key:'chats',label:t('Chats','المحادثات')},
 ] as const;
 const activeCount=privateCount?' · '+new Intl.NumberFormat(ar?'ar':'en').format(privateCount):'';
 const past=Array.from(new Map([...(feed?.history??[]),...older].map(item=>[item.id,item])).values());
 const tabs:{key:typeof tab;caption:string}[]=[{key:'community',caption:t('Community','المجتمع')}];
 if(!mechanic)tabs.push({key:'experts',caption:t('Experts','الخبراء')});
 tabs.push({key:'private',caption:(mechanic?t('Incoming requests','الطلبات الواردة'):t('Private','الاستشارات الخاصة'))+activeCount});
 return <View style={{direction:'ltr',gap:14}} testID="online-consultation-workspace">
  {(!mechanic||tab==='community')&&<View style={{gap:12}}>
    {!mechanic&&<ServiceJourneyHeading icon="chatbubbles-outline" title={t('Online consultations','الاستشارات الأونلاين')}/>}
    {mechanic&&tab==='community'&&<MechanicButton compact secondary label={t('Back to chats','العودة للمحادثات')} onPress={()=>setTab('private')}/>}
    {!mechanic&&<View accessibilityRole="tablist" style={{flexDirection:theme.row,flexWrap:'wrap',gap:5,padding:4,borderRadius:16,backgroundColor:theme.soft}}>
      {tabs.map(({key,caption})=><Pressable key={key} accessibilityRole="tab" accessibilityState={{selected:key===tab}}
        onPress={()=>setTab(key)} style={({pressed})=>({flexGrow:1,minHeight:42,paddingHorizontal:8,paddingVertical:8,
          justifyContent:'center',alignItems:'center',borderRadius:12,borderWidth:1,borderColor:key===tab?theme.bronze:'transparent',
          backgroundColor:key===tab?theme.surface:'transparent',opacity:pressed?.7:1})}>
        <Text style={{textAlign:'center',color:key===tab?theme.ink:theme.muted,fontSize:12,lineHeight:20,fontWeight:'700'}}>{caption}</Text>
      </Pressable>)}
    </View>}
  </View>}
  {incoming&&!offline&&<ServiceJourneyPanel highlighted padding={12}>
    <ConsultationRingtone key={incoming.id} incoming/>
    <ServiceJourneyHeading icon="call-outline"
      title={incoming.kind==='VIDEO'?t('Incoming video call','مكالمة فيديو واردة'):t('Incoming voice call','مكالمة صوتية واردة')}
      subtitle={current.find(item=>item.id===incoming.consultationId)?.peerName??undefined}/>
    <MechanicButton tone="copper" label={t('Open incoming call','افتح المكالمة الواردة')} onPress={()=>setId(incoming.consultationId)}/>
  </ServiceJourneyPanel>}
  {opening&&<JourneyState kind="loading" title={t('Opening conversation…','جارٍ فتح المحادثة…')}/>}
  {!!openError&&<MechanicNote error>{openError}</MechanicNote>}
  {openError&&!vehicles.length&&!!onGarage&&<MechanicButton compact secondary label={t('Open my garage','افتح مرآبي')} onPress={onGarage}/>}
  {tab==='experts'?<ExpertDirectory onRequest={profile=>void openChat(profile.id)}/>:tab==='community'?<ExpertCommunity mechanic={mechanic} thread={thread} onThread={id=>{setThread(id);onCommunityNavigate?.();}}
    canConsult={!!feed&&!offline&&!opening} onFindExperts={()=>{setTab('experts');onCommunityNavigate?.();}}
    onConsult={seed=>void openChat(seed.expertId,seed.questionId)}/>:<>
  {mechanic&&<View accessibilityRole="tablist" style={{flexDirection:theme.row,gap:4,padding:4,borderRadius:15,backgroundColor:theme.soft}}>
    {inboxTabs.map(item=><Pressable key={item.key} accessibilityRole="tab" accessibilityState={{selected:view===item.key}}
      onPress={()=>setView(item.key)} style={{flex:1,minHeight:44,justifyContent:'center',alignItems:'center',
        paddingHorizontal:4,borderRadius:11,backgroundColor:view===item.key?theme.surface:'transparent'}}>
      <Text style={{color:view===item.key?ink:theme.muted,textAlign:'center',fontSize:12,lineHeight:19,fontWeight:view===item.key?'700':'500'}}>{item.label}</Text>
    </Pressable>)}
  </View>}
  {!mechanic&&<MechanicButton compact tone="copper" arrow label={t('Find a specialist','ابحث عن مختص')}
    disabled={!feed||offline||feed.current.length>0} onPress={()=>setCompose(true)}/>}
  {offline&&<>
   <MechanicNote error>{t('Live updates unavailable. Your consultation is saved.','التحديثات المباشرة غير متاحة. استشارتك محفوظة.')}</MechanicNote>
   <MechanicButton secondary label={t('Retry','حاول مجددًا')} onPress={()=>setRevision(value=>value+1)}/>
  </>}
  {!feed&&!offline&&<JourneyState kind="loading" title={t('Loading consultations…','جارٍ تحميل الاستشارات…')}/>}

  {mechanic?groups.filter(group=>group.items.length>0).map(group=><View key={group.title} style={{gap:8}}>
    <Text accessibilityRole="header" style={{color:ink,textAlign:align,fontSize:16,lineHeight:24,fontWeight:'700'}}>
      {group.title+' · '+number.format(group.items.length)}
    </Text>
    {list(group.items)}
  </View>):list(current)}
  {feed&&(mechanic?groups.every(group=>!group.items.length):!current.length)&&<JourneyState kind="empty"
    title={mechanic&&view==='chats'?t('No active chats','ما في محادثات جارية'):mechanic
    ?t('No direct consultation requests','ما في طلبات استشارة خاصة حاليًا'):t('No active consultation','لا توجد استشارة جارية')}/>}
  {mechanic&&<CommunityInbox onOpen={question=>{setThread(question);setTab('community');onCommunityNavigate?.();}}
    onViewAll={()=>{setThread('');setTab('community');onCommunityNavigate?.();}}/>}
  {mechanic&&<MechanicButton compact secondary label={settings?t('Hide availability','أخفِ التوفّر'):t('Availability settings','إعدادات التوفّر')} onPress={()=>setSettings(value=>!value)}/>}
  {mechanic&&settings&&<ConsultationAvailability/>}
  <MechanicButton secondary label={history?t('Hide history','أخفِ السجل'):t('Consultation history','سجل الاستشارات')} onPress={()=>setHistory(v=>!v)}/>
  {history&&<>
    {!past.length&&<MechanicNote>{t('No previous consultations.','لا توجد استشارات سابقة.')}</MechanicNote>}
    {list(past)}
    {!!next&&<MechanicButton secondary busy={loading} label={t('Load more consultations','تحميل المزيد من الاستشارات')} onPress={()=>void more()}/>}
  </>}
  </>}
 </View>;
}

function ConsultationAvailability(){
 const {t}=useMechanicTheme();
 const [data,setData]=useState<{allowed:boolean;available:boolean;occupied:boolean;hasAvatar:boolean}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const path=consultations+'/availability';
 useEffect(()=>{
  let live=true;
  async function poll(){
   try{const result=await mechanicApi<NonNullable<typeof data>>(path);if(live)setData(result);}
   catch{if(live)setError('load');}
  }
  void poll();
  return()=>{live=false;};
 },[path,retry]);
 async function change(kind:'toggle'|'avatar'|'remove'){
  if(!data||busy)return;
  setBusy(true);setError('');
  try{
   const avatar=kind==='avatar'?await chooseConsultationAvatar():undefined;
   if(kind==='avatar'&&!avatar)return;
   await mechanicApi(path,'PUT',{available:kind==='toggle'?!data.available:data.available,avatar,removeAvatar:kind==='remove'});
   setRetry(n=>n+1);
  }catch(e){setError(mobileError(e,t));}
  finally{setBusy(false);}
 }
 if(!data)return <MechanicNote error={!!error}>{error?t('Could not load availability.','تعذّر تحميل التوفر.'):t('Loading availability…','جارٍ تحميل التوفر…')}</MechanicNote>;
 return <OwnerSurface>
  <OwnerLine label={t('Consultation availability','التوفر للاستشارات')} value={data.available?t('Accepting invitations','أستقبل الدعوات'):t('Unavailable','غير متاح')}/>
  <OwnerLine label={t('Service occupancy','حالة إشغال الخدمة')} value={data.occupied?t('Assigned to a service','مرتبط بخدمة جارية'):t('Free','متفرغ')}/>
  {!data.allowed?<MechanicNote>{t('Online service is unavailable on your approved profile.','الخدمة الأونلاين غير متاحة في ملفك المعتمد.')}</MechanicNote>
    :<>
      <MechanicButton secondary busy={busy} label={data.available?t('Turn off automatic matching','أوقف المطابقة التلقائية'):t('Enable automatic matching','فعّل المطابقة التلقائية')} onPress={()=>void change('toggle')}/>
      <MechanicButton secondary disabled={busy} label={t('Set consultation profile photo','حدد صورة الملف للاستشارة')} onPress={()=>void change('avatar')}/>
      {data.hasAvatar&&<MechanicButton secondary disabled={busy} label={t('Remove consultation profile photo','أزل صورة الملف للاستشارة')} onPress={()=>void change('remove')}/>}
    </>}
  {!!error&&<MechanicNote error>{error==='load'?t('Could not refresh availability.','تعذّر تحديث التوفر.'):error}</MechanicNote>}
 </OwnerSurface>;
}

function ConsultationSpecialistCard({profile,action,disabled,onPress}:{profile:Specialist;action:string;disabled:boolean;onPress:()=>void}){
 const m=useMechanicTheme();
 const {t}=m;
 const availability={
  AVAILABLE:t('Available now','متاح الآن'),OFFLINE:t('Offline','غير متصل'),
  BUSY:t('In another service','مشغول بخدمة أخرى'),UNAVAILABLE:t('Unavailable','غير متاح'),
 };
 return <ServiceJourneyPanel>
  <View style={{flexDirection:m.row,alignItems:'center',gap:12}}>
   {profile.avatar&&<Image source={{uri:profile.avatar}} accessibilityLabel={profile.name} style={{width:38,height:38,borderRadius:13}}/>}
   <View style={{flex:1,gap:4}}>
    <Text style={{fontSize:m.ar?18:24,lineHeight:28,fontFamily:m.ar?undefined:'MotexaCormorant',textAlign:m.align,color:m.ink}}>{profile.name}</Text>
    {profile.verified&&<Text style={{textAlign:m.align,color:m.muted}}>{t('Verified specialist','مختص معتمد')}{profile.city?' · '+profile.city:''}</Text>}
   </View>
  </View>
  <View style={{flexDirection:m.row,alignItems:'center',gap:8}}>
   <View style={{width:8,height:8,borderRadius:4,backgroundColor:profile.available?m.bronze:m.muted}}/>
   <Text style={{textAlign:m.align,color:m.ink}}>{availability[profile.availability]}</Text>
  </View>
  {profile.status&&<OwnerLine label={t('Response','الرد')} value={label(consultationLabels,profile.status,t)}/>}
  <OwnerLine label={t('Specialties','الاختصاصات')} value={profile.specializations.map(key=>label(specialtyOptions,key,t)).join(' · ')}/>
  <OwnerLine label={t('Rating','التقييم')} value={profile.rating===null?t('No reviews yet','لا توجد مراجعات بعد'):String(profile.rating)+'/5 · '+profile.ratingCount}/>
  {profile.experience!==null&&<OwnerLine label={t('Years of experience','سنوات الخبرة')} value={String(profile.experience)}/>}
  {!!profile.status&&<OwnerLine label={t('Completed consultations','الاستشارات المكتملة')} value={String(profile.completed)}/>}
  {profile.status&&profile.summary&&<Text style={{textAlign:m.align,color:m.ink}}>{profile.summary}</Text>}
  <MechanicButton compact label={action} disabled={disabled} onPress={onPress}/>
 </ServiceJourneyPanel>;
}

function SpecialistGrid({profiles,render}:{profiles:Specialist[];render:(profile:Specialist)=>ReactNode}){
 const {row}=useMechanicTheme();
 if(!profiles.length)return null;
 return <View style={{flexDirection:row,flexWrap:'wrap',gap:12}}>
  {profiles.map(profile=><HeroReveal key={profile.id}
   style={{flexGrow:1,flexBasis:260,minWidth:0}}>{render(profile)}</HeroReveal>)}
 </View>;
}

function ConsultationDraft({vehicles,onBack,onGarage,onOpen,assessment,expert,serviceSeed}:{vehicles:OwnerVehicle[];expert?:ExpertConsultationSeed;assessment?:ServiceHandoff;serviceSeed?:IntelligenceServiceSeed;onBack:()=>void;onGarage?:()=>void;onOpen:(id:string)=>void}){
 const {t}=useMechanicTheme();
 const [vehicleId,setVehicle]=useState(assessment?.vehicleId??serviceSeed?.vehicleId??vehicles.find(car=>car.isActive)?.id??''),[category,setCategory]=useState(expert?.category??(serviceSeed?'UNKNOWN':''));
 const [specialization,setSpecialty]=useState(expert?.specialization??assessment?.draft?.specialty??serviceSeed?.specialty??''),[description,setDescription]=useState(expert?.description??(assessment?t('Private Intelligence assessment available once matched.','يتاح تقييم موتكسا الخاص بعد اختيار الميكانيكي.'):'')),[date,setDate]=useState('');
 const [media,setMedia]=useState<Media[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [mode,setMode]=useState<'broadcast'|'direct'>(expert?'direct':'broadcast');
 const [preferredId,setPreferredId]=useState(expert?.expertId??'');
 const [directory,setDirectory]=useState<Specialist[]|null>(null),[directoryOffline,setDirectoryOffline]=useState(false);
 const canMatch=!!specialization||category==='UNKNOWN';
 const filters=[specialization?'specialization='+encodeURIComponent(specialization):'',expert?'expertId='+encodeURIComponent(expert.expertId):''].filter(Boolean);
 const directoryPath=canMatch?consultations+'/mechanics'+(filters.length?'?'+filters.join('&'):''):'';
 const preferred=directory?.find(profile=>profile.id===preferredId);
 const canInvite=(profile:Specialist|undefined)=>profile?.availability==='AVAILABLE'||profile?.availability==='OFFLINE';
 const idempotency=useRef({body:'',key:''}),running=useRef(false);
 useEffect(()=>{
  if(mode!=='direct'||!directoryPath)return;
  let active=true,loading=false;
  async function refresh(){
   if(loading||AppState.currentState==='background')return;
   loading=true;
   try{
    const result=await mechanicApi<{mechanics:Specialist[]}>(directoryPath);
    if(active){setDirectory(result.mechanics);setDirectoryOffline(false);}
   }catch{if(active)setDirectoryOffline(true);}
   finally{loading=false;}
  }
  void refresh();
  const timer=setInterval(()=>void refresh(),4000);
  return()=>{active=false;clearInterval(timer);};
 },[directoryPath,mode]);
 function resetDirectory(){
  setPreferredId(expert?.expertId??'');setDirectory(null);setDirectoryOffline(false);
 }
 const [today]=useState(()=>Date.now());
 const began=date.trim()?new Date(date.trim()+'T00:00:00'):null;
 const validDate=!began||(/^\d{4}-\d{2}-\d{2}$/.test(date.trim())&&Number.isFinite(began.valueOf())
   &&began.getTime()<=today&&began.getDate()===Number(date.trim().slice(-2)));
 async function submit(){
  if(running.current||!canMatch||mode==='direct'&&(!canInvite(preferred)||directoryOffline))return;
  running.current=true;setBusy(true);setError('');
  const data={vehicleId,category,specialization:specialization||null,description:description.trim(),beganAt:began?.toISOString(),
    ...(assessment?{intelligenceHandoffId:assessment.id}:{}),...(expert?.questionId?{communityQuestionId:expert.questionId}:{}),mediaIds:media.map(item=>item.id),...(mode==='direct'?{directMechanicId:preferredId}:{})};
  const body=JSON.stringify(data);
  if(idempotency.current.body!==body)idempotency.current={body,key:consultationKey()};
  try{
   const result=await mechanicApi<{id:string}>(consultations,'POST',{...data,clientKey:idempotency.current.key});
   onOpen(result.id);
  }catch(e){setError(mobileError(e,t));}
  finally{setBusy(false);running.current=false;}
 }
 return <View style={{gap:12}}>
  <MechanicButton secondary label={expert?.questionId?t('Back to discussion','العودة إلى النقاش'):t('Back to consultations','العودة إلى الاستشارات')} onPress={onBack}/>
  <OwnerSurface>
   {!!expert&&<ServiceJourneyHeading icon="lock-closed-outline" title={t('Send a consultation request','أرسل طلب استشارة')} subtitle={expert.name}/>}
   <MechanicNote>{t('Select the vehicle you want help with.','اختر المركبة التي تحتاج إلى المساعدة بشأنها.')}</MechanicNote>
   {vehicles.map(vehicle=><MechanicButton key={vehicle.id} secondary={vehicle.id!==vehicleId}
     label={vehicleText(vehicle)} onPress={()=>setVehicle(vehicle.id)} disabled={busy||!!assessment&&vehicle.id!==assessment.vehicleId}/>)}
   {!vehicles.length&&<MechanicButton label={t('Open my garage','افتح مرآبي')} onPress={()=>onGarage?.()}/>}
  </OwnerSurface>
  {!!vehicleId&&<OwnerSurface>
   <MechanicNote>{t('What kind of problem are you experiencing?','ما نوع المشكلة التي تواجهها؟')}</MechanicNote>
   <ConsultationChoices options={categoryLabels} value={category} onChange={value=>{if(value!==category){setCategory(value);setSpecialty('');resetDirectory();}}} disabled={busy}/>
   {!!category&&<>
    <MechanicNote>{category==='UNKNOWN'?t('Specialization is optional for an unknown problem.','الاختصاص اختياري للمشكلة غير المعروفة.')
      :t('Choose the required specialization.','اختر الاختصاص المطلوب.')}</MechanicNote>
    <ConsultationChoices options={specialtyOptions} value={specialization} onChange={value=>{if(value!==specialization){setSpecialty(value);resetDirectory();}}} disabled={busy}/>
    {assessment&&<MechanicNote>{t('Invited mechanics can see the description below. The Intelligence assessment stays private until you select a mechanic.','يمكن للميكانيكيين المدعوين رؤية الوصف أدناه. يبقى تقييم موتكسا خاصاً حتى تختار ميكانيكياً.')}</MechanicNote>}
    <MechanicField label={t('Describe the problem','صِف المشكلة')} value={description} onChangeText={setDescription} editable={!busy} maxLength={4000} multiline/>
    <MechanicField label={t('When did it start? (YYYY-MM-DD, optional)','متى بدأت؟ (YYYY-MM-DD، اختياري)')} value={date}
      onChangeText={setDate} editable={!busy} maxLength={10}/>
    {!validDate&&<MechanicNote error>{t('Enter a valid date in the past.','أدخل تاريخًا صحيحًا في الماضي.')}</MechanicNote>}
    <MediaComposer media={media} onChange={setMedia} disabled={busy}/>
    {!expert&&<ConsultationChoices options={{
      broadcast:['Broadcast request','أرسل طلبًا للمختصين'],direct:['Invite one mechanic','ادعُ ميكانيكيًا واحدًا'],
    }} value={mode} onChange={value=>{if(value!==mode){resetDirectory();setMode(value==='direct'?'direct':'broadcast');}}} disabled={busy}/>}
    {mode==='direct'&&canMatch&&<>
     <ServiceJourneyHeading icon="people-outline" title={t('Verified online specialists','مختصون معتمدون للاستشارة')}/>
     {directoryOffline&&<MechanicNote error>{t('Availability could not be refreshed. Retrying…','تعذّر تحديث التوفر. جارٍ إعادة المحاولة…')}</MechanicNote>}
     {!directory&&!directoryOffline&&<MechanicNote>{t('Checking availability…','جارٍ التحقق من التوفر…')}</MechanicNote>}
     {!!expert&&!!directory&&!preferred&&<MechanicNote error>{t('This expert is unavailable for this specialty.','هذا الخبير غير متاح لهذا الاختصاص.')}</MechanicNote>}
     {!expert&&directory?.length===0&&<MechanicNote>{t('No verified specialists match this specialty.','لا يوجد مختصون معتمدون يطابقون هذا الاختصاص.')}</MechanicNote>}
     <SpecialistGrid profiles={directory??[]} render={profile=><ConsultationSpecialistCard profile={profile}
      action={preferredId===profile.id?t('Chosen specialist','المختص المختار'):t('Choose specialist','اختر المختص')}
      disabled={preferredId===profile.id||!canInvite(profile)||busy||directoryOffline} onPress={()=>setPreferredId(profile.id)}/>}/>
    </>}
    <MechanicButton busy={busy} disabled={!validDate||!canMatch||description.trim().length<10||mode==='direct'&&(!canInvite(preferred)||directoryOffline)}
      label={mode==='direct'?t('Send direct invitation','أرسل دعوة مباشرة'):t('Broadcast to available specialists','أرسل الطلب للمختصين المتاحين')}
      onPress={()=>void submit()}/>
   </>}
  </OwnerSurface>}
  {!!error&&<MechanicNote error>{error}</MechanicNote>}
 </View>;
}

export function ConsultationDetail({id,mechanic,onBack,onChange,onHandoff}:{
 id:string;mechanic:boolean;onBack?:()=>void;onChange?:()=>void;onHandoff?:(handoff:Handoff)=>void;
}){
 const {t,ar,canvas}=useMechanicTheme();
 const reduced=useReducedMotion();
 const [room,setRoom]=useState<Room|null>(null),[busy,setBusy]=useState(false);
 const [offline,setOffline]=useState(false),[error,setError]=useState(''),[callOpen,setCallOpen]=useState(false);
 const [closing,setClosing]=useState(false),[revision,setRevision]=useState(0);
 const [showChat,setShowChat]=useState(true);
 const latest=useRef(''),operation=useRef(false),changed=useRef(onChange);
 const base=consultation(id);
 useEffect(()=>{changed.current=onChange;},[onChange]);
 useEffect(()=>{
  let live=true,running=false;
  async function check(){
   if(running||operation.current||AppState.currentState==='background')return;
   running=true;
   try{
    const data=await mechanicApi<{room:Room}>(base);
    if(live){setRoom(data.room);setOffline(false);
      if(latest.current&&latest.current!==data.room.status)changed.current?.();
      latest.current=data.room.status;}
   }catch{if(live)setOffline(true);}
   finally{running=false;}
  }
  void check();const timer=setInterval(()=>void check(),2300);
  return()=>{live=false;clearInterval(timer);};
 },[base,revision]);

 async function perform(path:string,body:unknown){
  if(operation.current)return;
  operation.current=true;setBusy(true);setError('');
  try{await mechanicApi(base+path,'POST',body);setClosing(false);changed.current?.();}
  catch(e){setError(mobileError(e,t));}
  finally{setBusy(false);operation.current=false;setRevision(n=>n+1);}
 }
 if(!room)return <OwnerSurface>
   <MechanicNote error={offline}>{offline?t('Could not load the consultation. Retrying…','تعذّر تحميل الاستشارة. جارٍ إعادة المحاولة…')
    :t('Loading consultation…','جارٍ تحميل الاستشارة…')}</MechanicNote>
   {onBack&&<MechanicButton secondary label={t('Back to consultations','العودة إلى الاستشارات')} onPress={onBack}/>}
 </OwnerSurface>;
 const invite=mechanic&&room.status==='MATCHING'?room.invitation:null;
 const privateRoom=!!room.requestId;
 const active=privateRoom&&room.status==='ACTIVE';
 const canClose=active||!mechanic&&room.status==='MATCHING';
 const labels=consultationLabels;
 return <View style={{gap:12}} testID="online-consultation-detail">
  {onBack&&<MechanicButton secondary label={t('Back to consultations','العودة إلى الاستشارات')} onPress={onBack}/>}
  {privateRoom&&<MechanicButton tone="copper" label={t('Open conversation','افتح المحادثة')} onPress={()=>setShowChat(true)}/>}
  {privateRoom&&<Modal visible={showChat} animationType={reduced?'none':'slide'} presentationStyle="fullScreen"
    onRequestClose={()=>{if(!callOpen)setShowChat(false);}}>
    <SafeAreaView style={{flex:1,backgroundColor:canvas}}>
      <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
        <View style={{width:'100%',maxWidth:860,alignSelf:'center',flex:1,minHeight:0}}>
          <ConsultationConversation key={room.id} room={room} callOpen={callOpen} onDetails={()=>setShowChat(false)}
            renderHeader={identity=><ConsultationCalls compact identity={identity} id={id} self={room.self} writable={active} onLive={setCallOpen}/> }/>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>}
  <ServiceJourneyPanel>
   <ServiceJourneyHeading icon="car-sport-outline" title={vehicleText(room.vehicleSnapshot)}
    subtitle={label(labels,mechanic&&!privateRoom&&room.invitation?room.invitation:room.status,t)}/>
   {['MATCHING','ACTIVE','COMPLETED'].includes(room.status)&&<ServiceJourneySteps
    steps={[t('Specialist','المختص'),t('Consultation','الاستشارة'),t('Report','التقرير')]}
    current={room.status==='MATCHING'?0:room.status==='ACTIVE'?1:2}/>}
  </ServiceJourneyPanel>
  <OwnerSurface>
   <OwnerLine label={t('Problem category','نوع المشكلة')} value={label(categoryLabels,room.category,t)}/>
   <OwnerLine label={t('Specialization','الاختصاص')} value={room.specialization?label(specialtyOptions,room.specialization,t):t('General matching','مطابقة عامة')}/>
   {!!room.description&&<OwnerLine label={t('Problem description','وصف المشكلة')} value={room.description}/>}
   {!!room.beganAt&&<OwnerLine label={t('Problem began','بداية المشكلة')} value={new Date(room.beganAt).toLocaleDateString(ar?'ar':'en')}/>}
   <OwnerLine label={t('Requested at','وقت الطلب')} value={new Date(room.createdAt).toLocaleString(ar?'ar':'en')}/>
   {room.status==='MATCHING'&&<OwnerLine label={t('Invitation expires','انتهاء الدعوة')} value={new Date(room.expiresAt).toLocaleString(ar?'ar':'en')}/>}
   {privateRoom&&<OwnerLine label={mechanic?t('Customer','العميل'):t('Mechanic','الميكانيكي')} value={(mechanic?room.customer:room.mechanic)??''}/>}
   {room.attachments.map(media=><ConsultationAttachment key={media.id} path={mediaPath(base,media.id)} media={media}/>)}
   {invite==='INVITED'&&<>
    <MechanicButton busy={busy} disabled={offline} label={t('Accept consultation','اقبل الاستشارة')} onPress={()=>void perform('/respond',{response:'ACCEPTED'})}/>
    <MechanicButton secondary disabled={busy||offline} label={t('Decline invitation','ارفض الدعوة')} onPress={()=>void perform('/respond',{response:'DECLINED'})}/>
   </>}
   {invite==='ACCEPTED'&&<>
    <MechanicNote>{t('The customer will choose one of the mechanics who accepted.','سيختار العميل واحدًا من الميكانيكيين الذين قبلوا الدعوة.')}</MechanicNote>
    <MechanicButton secondary disabled={busy||offline} label={t('Withdraw acceptance','اسحب الموافقة')} onPress={()=>void perform('/respond',{response:'WITHDRAWN'})}/>
   </>}
  </OwnerSurface>
  {!mechanic&&room.status==='MATCHING'&&<>
   {!room.profiles.length&&<MechanicNote>{t('Invitations sent. Mechanics will appear here as they accept.','أُرسلت الدعوات. سيظهر الميكانيكيون هنا عند قبولها.')}</MechanicNote>}
   <SpecialistGrid profiles={room.profiles} render={profile=><ConsultationSpecialistCard profile={profile}
    action={t('Select this mechanic','اختر هذا الميكانيكي')} disabled={!profile.available||!profile.verified||busy||offline}
    onPress={()=>void perform('/select',{mechanicId:profile.id})}/>}/>
  </>}
  {!mechanic&&Object.keys(room.totals).length>0&&<OwnerSurface>
   <ServiceJourneyHeading icon="chatbubble-ellipses-outline" title={t('Invitation responses','ردود الدعوات')}/>
   {Object.entries(room.totals).map(([status,count])=><OwnerLine key={status}
    label={label(labels,status,t)} value={String(count)}/>)}
  </OwnerSurface>}
  {offline&&<MechanicNote error>{t('Connection lost. Reconnecting to your saved consultation…','انقطع الاتصال. جارٍ إعادة الاتصال بالاستشارة المحفوظة…')}</MechanicNote>}
  {mechanic&&room.requestId&&<IntelligenceServiceReport key={room.requestId} serviceId={room.requestId}/>}
  {mechanic&&room.requestId&&room.status==='COMPLETED'&&<MechanicIntelligenceFeedback serviceId={room.requestId}/>}
  {mechanic&&active&&!callOpen&&<ReportEditor busy={busy||offline} submit={body=>void perform('/report',body)}/>}
  {room.report&&<ReportView report={room.report}/>}
  {room.status==='COMPLETED'&&(room.rating!==null||!mechanic)&&<ConsultationReview room={room} busy={busy||offline}
   submit={body=>void perform('/review',body)} onHandoff={mechanic?undefined:onHandoff}/>}
  {canClose&&<OwnerSurface>
   {closing?<>
    <MechanicNote>{t('Close this consultation? Existing messages and history will remain available.','هل تريد إغلاق هذه الاستشارة؟ ستظل الرسائل والسجل متاحَين.')}</MechanicNote>
    <MechanicButton busy={busy} disabled={offline} label={t('Confirm cancellation','أكّد الإلغاء')} onPress={()=>void perform('/close',{status:'CANCELLED'})}/>
    {active&&<MechanicButton secondary disabled={busy||offline} label={t('Close due to a failure','أغلق الاستشارة بسبب تعذّر الخدمة')} onPress={()=>void perform('/close',{status:'FAILED'})}/>}
    <MechanicButton secondary label={t('Keep consultation open','أبقِ الاستشارة مفتوحة')} onPress={()=>setClosing(false)}/>
   </>:<MechanicButton secondary label={t('Cancel consultation','ألغِ الاستشارة')} onPress={()=>setClosing(true)}/>}
  </OwnerSurface>}
  {!!error&&<MechanicNote error>{error}</MechanicNote>}
 </View>;
}
