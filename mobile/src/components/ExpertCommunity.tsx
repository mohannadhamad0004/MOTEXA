import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ActivityIndicator,AppState,Keyboard,Pressable,TextInput,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Image} from 'expo-image';
import {LinearGradient} from 'expo-linear-gradient';
import {Text} from './MotexaVisual';
import {OwnerField} from './OwnerControls';
import {MechanicNote,useMechanicTheme} from './MechanicUI';
import {ServiceJourneyHeading,ServiceJourneyPanel} from './ServiceJourneyPanel';
import {ConsultationChoices} from './ConsultationReport';
import {categoryLabels,consultationKey,consultations,label,type Specialist,type Summary} from './consultation-api';
import {mechanicApi,mechanicSpecializations} from './mechanic-api';
import {mobileError} from './mobile-service-api';
import {communityBase} from './ExpertCommunityContact';
import {CommunityMembers} from './ExpertDirectory';
import CommunityPerspectives,{ConsultationBubble,ConsultationChat,type InstantPerspectives,type PerspectiveTranslations} from './CommunityPerspectives';
import type {MechanicConsultationView} from './OnlineConsultationWorkspace';

const questionsPath=communityBase+'/questions';
const specialties=Object.fromEntries(mechanicSpecializations.map(([id,en,ar])=>[id,[en,ar]])) as Record<string,[string,string]>;
type Question={id:string;title:string;category:string;specialization:string|null;createdAt:string;mine:boolean;replies:number};
type Entry={id:string;kind:'EXPERT_REPLY'|'FOLLOW_UP'|'EXPERT_ANSWER';body:string;createdAt:string};
type Expert=Pick<Specialist,'id'|'name'|'specializations'|'availability'|'experience'> & {whatsapp:boolean};
type Reply=Entry & {expert:Expert|null;mine:boolean;selected:boolean;followups:Entry[]};
type Feed={questions:(Question & {preview:string})[];next:string|null;total?:number};
type Thread={question:Question & {body:string};replies:Reply[];next:string|null};
type PublishedQuestion={id:string;question?:Omit<Thread['question'],'mine'|'replies'>;instant?:InstantPerspectives;instantByLanguage?:PerspectiveTranslations};
export type ExpertConsultationSeed={questionId?:string;expertId:string;name:string;category:string;specialization:string|null;description:string};
type ComposerTarget={kind:Entry['kind'];parentId?:string};
const rootReply:ComposerTarget={kind:'EXPERT_REPLY'};

function useCommunityQuery<T>(path:string){
 const [state,setState]=useState<{path:string;data?:T;failed:boolean}>();
 const [revision,refresh]=useState(0);
 useEffect(()=>{
  let live=true,running=false;
  async function poll(){
   if(!path||running||AppState.currentState==='background')return;
   running=true;
   try{
    const data=await mechanicApi<T>(path);
    if(live)setState({path,data,failed:false});
   }catch{
    if(live)setState(previous=>({path,data:previous?.path===path?previous.data:undefined,failed:true}));
   }finally{running=false;}
  }
  void poll();
  const timer=setInterval(()=>void poll(),4500);
  const app=AppState.addEventListener('change',state=>{if(state==='active')void poll();});
  return()=>{live=false;clearInterval(timer);app.remove();};
 },[path,revision]);
 return {data:state?.path===path?state.data:undefined,failed:state?.path===path&&state.failed,reload:()=>refresh(n=>n+1)};
}

function useCommunityWrite(){
 const {t}=useMechanicTheme();
 const pending=useRef(false),retry=useRef({payload:'',key:''});
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function save<T>(path:string,body:Record<string,unknown>,method:'POST'|'PUT'='POST'){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError('');
  const payload=path+JSON.stringify(body);
  if(payload!==retry.current.payload)retry.current={payload,key:consultationKey()};
  try{
   const result=await mechanicApi<T>(path,method,{...body,clientKey:retry.current.key});
   retry.current={payload:'',key:''};
   return result;
  }catch(e){setError(mobileError(e,t));}
  finally{pending.current=false;setBusy(false);}
 }
 return {save,busy,error};
}

function Action({label:caption,icon,onPress,selected=false,disabled=false}:{label:string;icon?:keyof typeof Ionicons.glyphMap;
 onPress:()=>void;selected?:boolean;disabled?:boolean}){
 const m=useMechanicTheme();
 return <Pressable accessibilityRole="button" accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress}
  style={({pressed})=>({minHeight:44,paddingHorizontal:10,paddingVertical:6,borderRadius:12,borderWidth:1,
   borderColor:selected?m.bronze:m.border,backgroundColor:m.soft,alignItems:'center',flexDirection:m.row,gap:6,
   opacity:disabled?.48:pressed?.7:1})}>
   {!!icon&&<Ionicons name={icon} size={16} color={m.bronze}/>}
   <Text style={{color:m.ink,fontSize:13,lineHeight:20,fontWeight:selected?'700':'600',textAlign:m.align,flexShrink:1}}>{caption}</Text>
 </Pressable>;
}

function Actions({children}:{children:ReactNode}){
 const {row}=useMechanicTheme();
 return <View style={{direction:'ltr',flexDirection:row,flexWrap:'wrap',alignItems:'center',gap:6}}>{children}</View>;
}

function Copy({children,muted=false}:{children:ReactNode;muted?:boolean}){
 const m=useMechanicTheme();
 return <Text style={{color:muted?m.muted:m.ink,textAlign:m.align,writingDirection:m.ar?'rtl':'ltr',fontSize:muted?12:14,lineHeight:muted?19:23}}>{children}</Text>;
}

function PrivacyConsent({value,onChange,disabled,onGlass=false}:{value:boolean;onChange:()=>void;disabled:boolean;onGlass?:boolean}){
 const m=useMechanicTheme(),{t}=m;
 return <Pressable accessibilityRole="checkbox" accessibilityState={{checked:value,disabled}} disabled={disabled}
  onPress={onChange} style={{minHeight:44,flexDirection:m.row,alignItems:'center',gap:8,direction:'ltr'}}>
   <Ionicons name={value?'checkbox-outline':'square-outline'} size={22} color={m.bronze}/>
   <Text style={{flex:1,color:onGlass?'#FFF6E8':m.ink,textAlign:m.align,fontSize:13,lineHeight:21}}>
    {t('I removed names, contact details, addresses, VINs and plate numbers.',
      'أزلت الأسماء وبيانات الاتصال والعناوين وأرقام الهياكل واللوحات.')}
   </Text>
 </Pressable>;
}

function ChoiceFilter({value,onChange,disabled=false}:{value:string;onChange:(value:string)=>void;disabled?:boolean}){
 const {t}=useMechanicTheme();
 const [expanded,setExpanded]=useState(false);
 return <>
  <Actions><Action icon="options-outline" selected={!!value} disabled={disabled}
   label={value?label(specialties,value,t):t('All specialties','جميع الاختصاصات')} onPress={()=>setExpanded(open=>!open)}/></Actions>
  {expanded&&<ConsultationChoices options={{ALL:[t('All specialties','جميع الاختصاصات'),t('All specialties','جميع الاختصاصات')],...specialties}}
    value={value||'ALL'} onChange={next=>{onChange(next==='ALL'?'':next);setExpanded(false);}} disabled={disabled}/>}
 </>;
}

export function useCommunityInbox(enabled=true){
 const feed=useCommunityQuery<Feed>(enabled?questionsPath+'?needsReply=true':'');
 return {...feed,total:feed.data?.total??feed.data?.questions.length};
}

export function useMechanicConsultationHome(enabled:boolean){
 const community=useCommunityInbox(enabled);
 const inbox=useCommunityQuery<{current:Summary[]}>(enabled?consultations+'/feed':'');
 const pending=inbox.data?.current.filter(item=>item.invites.some(invite=>invite.status==='INVITED')).length;
 const active=inbox.data?.current.filter(item=>item.status==='ACTIVE'&&item.invites.some(invite=>invite.status==='SELECTED')).length;
 return {community,pending,active,refresh:()=>{community.reload();inbox.reload();}};
}

export function MechanicConsultationHome({onOpenInbox,consultations}:{
 onOpenInbox:(view:MechanicConsultationView)=>void;consultations:ReturnType<typeof useMechanicConsultationHome>;
}){
 const m=useMechanicTheme(),{t}=m;
 const {pending,active,community}=consultations;
 const number=new Intl.NumberFormat(m.ar?'ar':'en');
 const shortcuts=[
  {view:'chats',icon:'chatbubble-ellipses-outline',label:t('Open chats','المحادثات الجارية'),value:active},
  {view:'community',icon:'people-outline',label:t('Questions to answer','أسئلة المجتمع'),value:community.total},
 ] as const;
 return <View testID="mechanic-home-consultations" style={{gap:8}}>
  <Pressable accessibilityRole="button" testID="mechanic-home-consultation-inbox"
   onPress={()=>onOpenInbox('requests')} style={({pressed})=>({position:'relative',overflow:'hidden',minHeight:196,
    borderRadius:25,backgroundColor:'#261C16',padding:17,justifyContent:'space-between',gap:17,opacity:pressed?.88:1})}>
   <Image accessible={false} source={require('../../assets/images/mechanic-diagnostics-fatih.jpg')} contentFit="cover"
    style={{position:'absolute',inset:0,width:'100%',height:'100%'}}/>
   <LinearGradient pointerEvents="none" colors={['#201611F7','#241912D9','#24191238']}
    start={{x:m.ar?1:0,y:.55}} end={{x:m.ar?0:1,y:.25}} style={{position:'absolute',inset:0}}/>
   <Text accessibilityRole="header" style={{color:'#FFF7E8',textAlign:m.align,fontSize:22,lineHeight:32,fontWeight:'700'}}>
    {t('Online consultations','الاستشارات أونلاين')}
   </Text>
   <View style={{flexDirection:m.row,alignItems:'flex-end',justifyContent:'space-between',gap:12}}>
    <View style={{flex:1,gap:1}}>
     <Text style={{color:'#FFF7E8',textAlign:m.align,fontSize:45,lineHeight:51,fontWeight:'700',fontVariant:['tabular-nums']}}>
      {pending===undefined?'—':number.format(pending)}
     </Text>
     <Text style={{color:'#F7DABB',textAlign:m.align,fontSize:13,lineHeight:21,fontWeight:'600'}}>
      {t('Requests awaiting your reply','طلبات بانتظار ردّك')}
     </Text>
    </View>
    <View style={{width:43,height:43,borderRadius:22,backgroundColor:'#F1C99E',alignItems:'center',justifyContent:'center'}}>
     <Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={21} color="#2B1C11"/>
    </View>
   </View>
  </Pressable>
  <View style={{flexDirection:m.row,gap:8}}>
   {shortcuts.map(({view,icon,label,value})=><Pressable key={view} accessibilityRole="button"
    testID={'mechanic-home-consultation-'+view} onPress={()=>onOpenInbox(view)}
    style={({pressed})=>({flex:1,minWidth:0,minHeight:84,padding:10,gap:6,borderRadius:16,borderWidth:1,
      borderColor:m.border,backgroundColor:pressed?m.soft:m.surface})}>
    <View style={{flexDirection:m.row,alignItems:'center',justifyContent:'space-between',gap:7}}>
     <Ionicons name={icon} size={19} color={m.bronze}/>
     <Text style={{color:m.ink,fontSize:22,lineHeight:27,fontWeight:'700'}}>{value===undefined?'—':number.format(value)}</Text>
    </View>
    <Text style={{color:m.ink,textAlign:m.align,fontSize:12,lineHeight:18,fontWeight:'600'}}>{label}</Text>
   </Pressable>)}
  </View>
 </View>;
}

type CommunityInboxActions={onOpen:(id:string)=>void;onViewAll:()=>void};

export function CommunityInbox(props:CommunityInboxActions){
 const feed=useCommunityInbox();
 return <CommunityInboxCard {...props} feed={feed}/>;
}

function CommunityInboxCard({onOpen,onViewAll,feed}:CommunityInboxActions&{feed:ReturnType<typeof useCommunityInbox>}){
 const m=useMechanicTheme(),{t}=m;
 const {total}=feed;
 const count=total===undefined?'': ' · '+new Intl.NumberFormat(m.ar?'ar':'en').format(total);
 return <ServiceJourneyPanel highlighted padding={13}>
  <ServiceJourneyHeading icon="chatbubbles-outline"
    title={t('Community questions to answer','أسئلة المجتمع بانتظار ردّك')+count}/>
  <QueryState data={feed.data} failed={feed.failed} reload={feed.reload}/>
  {feed.data?.questions.slice(0,3).map(question=><Pressable key={question.id}
    accessibilityRole="button" accessibilityLabel={t('Open question: ','افتح السؤال: ')+question.title}
    onPress={()=>onOpen(question.id)} style={({pressed})=>({flexDirection:m.row,alignItems:'center',
     minHeight:52,padding:10,borderRadius:13,borderWidth:1,borderColor:m.border,backgroundColor:pressed?m.soft:m.surface,gap:8})}>
    <View style={{flex:1,minWidth:0,gap:3}}>
     <Text style={{color:m.ink,textAlign:m.align,fontSize:14,lineHeight:22,fontWeight:'700'}} numberOfLines={2}>{question.title}</Text>
     {question.preview!==question.title&&<Text numberOfLines={2} style={{color:m.muted,textAlign:m.align,fontSize:12,lineHeight:19}}>{question.preview}</Text>}
    </View>
    <Ionicons name={m.ar?'chevron-back':'chevron-forward'} size={18} color={m.bronze}/>
   </Pressable>)}
  {total===0&&<Copy muted>{t('You have no unanswered community questions.','ما في أسئلة عامة بانتظار ردّك.')}</Copy>}
  <Actions><Action icon="people-outline" label={t('View community','افتح المجتمع')} onPress={onViewAll}/></Actions>
 </ServiceJourneyPanel>;
}

export default function ExpertCommunity({mechanic,thread,onThread,onConsult,canConsult,onFindExperts}:{mechanic:boolean;thread:string;
 onThread:(id:string)=>void;onConsult:(seed:ExpertConsultationSeed)=>void;canConsult:boolean;onFindExperts:()=>void}){
 const m=useMechanicTheme(),{t}=m;
 const [filterOpen,setFilterOpen]=useState(false),[search,setSearch]=useState(''),[query,setQuery]=useState('');
 const [published,setPublished]=useState<PublishedQuestion>();
 const [specialty,setSpecialty]=useState(''),[mine,setMine]=useState(false);
 const [pages,setPages]=useState<string[]>([]);
 useEffect(()=>{
  const timer=setTimeout(()=>{setQuery(search.trim());setPages([]);},300);
  return()=>clearTimeout(timer);
 },[search]);
 const before=pages.at(-1);
 const path=questionsPath+'?q='+encodeURIComponent(query)+(specialty?'&specialization='+encodeURIComponent(specialty):'')
  +(mine?'&mine=true':'')+(before?'&before='+encodeURIComponent(before):'');
 const feed=useCommunityQuery<Feed>(thread?'':path);
 if(thread)return <Discussion key={thread} id={thread} mechanic={mechanic} onBack={()=>onThread('')} onConsult={onConsult}
  canConsult={canConsult} onFindExperts={onFindExperts} publication={published?.id===thread?published:undefined}/>;
 return <View style={{gap:14}} testID="mechanic-community-feed">
  {!mechanic&&<QuestionComposer open={question=>{setPublished(question);onThread(question.id);}}/>}
  {!mechanic&&<CommunityMembers/>}
  <View style={{gap:8}}>
   <Text accessibilityRole="header" style={{textAlign:m.align,color:m.ink,fontSize:19,lineHeight:27,fontWeight:'700'}}>
    {t('Community questions','أسئلة المجتمع')}
   </Text>
   <Actions>
    <Action icon="search-outline" selected={filterOpen} label={t('Search and filter','بحث وتصفية')} onPress={()=>setFilterOpen(value=>!value)}/>
    {!mechanic&&<Action icon="bookmark-outline" selected={mine} label={t('My questions','أسئلتي')}
      onPress={()=>{setMine(!mine);setPages([]);}}/>}
   </Actions>
   {filterOpen&&<ServiceJourneyPanel padding={12}>
    <OwnerField compact icon="search-outline" label={t('Search discussions','ابحث في النقاشات')} value={search} onChangeText={setSearch}
      placeholder={t('Try brakes or battery','جرّب الفرامل أو البطارية')} maxLength={100}/>
    <ChoiceFilter value={specialty} onChange={value=>{setSpecialty(value);setPages([]);}}/>
   </ServiceJourneyPanel>}
  </View>
  <QueryState data={feed.data} failed={feed.failed} reload={feed.reload}/>
  {feed.data?.questions.length===0&&<MechanicNote>{query||specialty||mine
    ?t('No questions match these filters.','لا توجد أسئلة مطابقة.')
    :t('No questions have been posted yet.','ما في أسئلة منشورة لحد الآن.')}</MechanicNote>}
  {feed.data?.questions.map(question=><ServiceJourneyPanel key={question.id} padding={12}>
   <Pressable accessibilityRole="button" accessibilityLabel={question.title} onPress={()=>onThread(question.id)}
    style={({pressed})=>({gap:5,opacity:pressed?.7:1})}>
    <View style={{flexDirection:m.row,alignItems:'center',gap:8}}>
     <Text style={{flex:1,color:m.bronze,fontSize:12,lineHeight:18,textAlign:m.align,fontWeight:'700'}}>{questionTag(question,t)}</Text>
     <Ionicons name={m.ar?'chevron-back':'chevron-forward'} size={17} color={m.bronze}/>
    </View>
    <Text style={{fontSize:17,lineHeight:24,color:m.ink,textAlign:m.align,fontWeight:'700'}}>{question.title}</Text>
    {question.preview!==question.title&&<Text numberOfLines={2} style={{fontSize:13,lineHeight:20,color:m.muted,textAlign:m.align}}>{question.preview}</Text>}
    <Copy muted>{replyCount(question.replies,m.ar)}{' · '}{day(question.createdAt,m.ar)}</Copy>
   </Pressable>
  </ServiceJourneyPanel>)}
  <Pages pages={pages} setPages={setPages} next={feed.data?.next}/>
 </View>;
}

function QueryState({data,failed,reload}:{data:unknown;failed:boolean;reload:()=>void}){
 const {t}=useMechanicTheme();
 if(failed)return <View style={{gap:4}}>
  <MechanicNote error>{t('Could not refresh the community.','تعذّر تحديث المجتمع.')}</MechanicNote>
  <Actions><Action label={t('Retry','أعد المحاولة')} onPress={reload}/></Actions>
 </View>;
 return !data?<MechanicNote>{t('Loading discussions…','جارٍ تحميل النقاشات…')}</MechanicNote>:null;
}

function Pages({pages,setPages,next}:{pages:string[];setPages:(pages:string[])=>void;next?:string|null}){
 const {t}=useMechanicTheme();
 if(!pages.length&&!next)return null;
 return <Actions>
  {!!pages.length&&<Action label={t('Newer','الأحدث')} onPress={()=>setPages(pages.slice(0,-1))}/>}
  {!!next&&<Action label={t('Older','الأقدم')} onPress={()=>setPages([...pages,next])}/>}
 </Actions>;
}

function questionTag(question:Question,t:(en:string,ar:string)=>string){
 return question.specialization?label(specialties,question.specialization,t):label(categoryLabels,question.category,t);
}
function day(date:string,ar:boolean){
 return new Date(date).toLocaleDateString(ar?'ar':'en',{day:'numeric',month:'short'});
}
function replyCount(count:number,ar:boolean){
 const number=new Intl.NumberFormat(ar?'ar':'en').format(count);
 return ar?'الردود · '+number:number+(count===1?' expert reply':' expert replies');
}

function QuestionComposer({open}:{open:(question:PublishedQuestion)=>void}){
 const m=useMechanicTheme(),{t}=m;
 const [body,setBody]=useState(''),[category,setCategory]=useState('UNKNOWN');
 const [specialization,setSpecialization]=useState(''),[consent,setConsent]=useState(false);
 const [details,setDetails]=useState(false);
 const {save,busy,error}=useCommunityWrite();
 const clean=body.trim();
 async function publish(){
  const oneLine=clean.replace(/\s+/g,' ');
  const title=oneLine.length>86?oneLine.slice(0,85).trimEnd()+'…':oneLine;
  const result=await save<PublishedQuestion>(questionsPath,{title,body:clean,category,
    specialization:specialization||null,publicConsent:consent,perspectiveLanguage:m.ar?'ar':'en'});
  if(result){Keyboard.dismiss();open(result);}
 }
 const canSend=consent&&clean.length>=20;
 return <ConsultationChat>
  <ConsultationBubble>
   <Text style={{color:'#FFF6E8',fontSize:13,lineHeight:22,textAlign:m.align}}>
    {t('Tell us what you noticed and when it happens. Your question goes to the mechanic community.',
      'احكِ لنا شو لاحظت ومتى بتظهر المشكلة. سؤالك بيننشر لكل مجتمع الميكانيكيين.')}
   </Text>
  </ConsultationBubble>
  {busy&&<ConsultationBubble outgoing>
   <Text style={{color:'#2A1B12',fontSize:13,lineHeight:22,textAlign:m.align}}>{clean}</Text>
  </ConsultationBubble>}
  {!busy&&<View style={{flexDirection:m.row,alignItems:'flex-end',gap:7}}>
   <TextInput accessibilityLabel={t('Your question','سؤالك')} value={body} onChangeText={setBody}
    placeholder={t('Write your message…','اكتب رسالتك…')} placeholderTextColor="#795A41"
    maxLength={2000} multiline style={{flex:1,minWidth:0,minHeight:44,maxHeight:122,backgroundColor:'#E8C49C',
     borderRadius:15,paddingHorizontal:12,paddingVertical:10,fontSize:14,lineHeight:22,color:'#2A1B12',
     textAlign:m.align,writingDirection:m.ar?'rtl':'ltr'}}/>
   <Pressable accessibilityRole="button" accessibilityLabel={t('Send to the community','أرسل للمجتمع')}
    accessibilityState={{disabled:!canSend}} disabled={!canSend} onPress={()=>void publish()}
    style={({pressed})=>({width:44,height:44,borderRadius:22,backgroundColor:'#E8C49C',
     alignItems:'center',justifyContent:'center',opacity:!canSend?.55:pressed?.8:1})}>
    <Ionicons name={m.ar?'arrow-back':'send'} size={18} color="#2A1B12"/>
   </Pressable>
  </View>}
  {!!clean&&!busy&&<>
   <Actions><Action icon="options-outline" label={t('Add a specialty (optional)','أضف اختصاصًا (اختياري)')}
    selected={details} disabled={busy} onPress={()=>setDetails(value=>!value)}/></Actions>
   {details&&<>
    <ConsultationChoices options={categoryLabels} value={category} onChange={setCategory} disabled={busy}/>
    <ChoiceFilter value={specialization} onChange={setSpecialization} disabled={busy}/>
   </>}
   <PrivacyConsent value={consent} onChange={()=>setConsent(!consent)} disabled={busy} onGlass/>
   {clean.length<20&&<Text style={{color:'#F0D9BD',fontSize:12,lineHeight:20,textAlign:m.align}}>
    {t('Use at least 20 characters to describe the problem.','اكتب ٢٠ حرفًا على الأقل لوصف المشكلة.')}
   </Text>}
  </>}
  {!!error&&<MechanicNote error>{error}</MechanicNote>}
  {busy&&<ConsultationBubble><View style={{flexDirection:m.row,alignItems:'center',gap:8}}>
    <ActivityIndicator size="small" color="#F0D9BD"/>
    <Text accessibilityLiveRegion="polite" style={{color:'#FFF6E8',fontSize:13,lineHeight:21,textAlign:m.align}}>
     {t('Sending your question…','جارٍ إرسال سؤالك…')}
    </Text>
  </View></ConsultationBubble>}
 </ConsultationChat>;
}

function Discussion({id,mechanic,onBack,onConsult,canConsult,onFindExperts,publication}:{id:string;mechanic:boolean;onBack:()=>void;
 onConsult:(seed:ExpertConsultationSeed)=>void;canConsult:boolean;onFindExperts:()=>void;publication?:PublishedQuestion}){
 const m=useMechanicTheme(),{t}=m;
 const [target,setTarget]=useState<ComposerTarget|null>(null),[pages,setPages]=useState<string[]>([]);
 const path=questionsPath+'/'+encodeURIComponent(id);
 const before=pages.at(-1);
 const thread=useCommunityQuery<Thread>(path+(before?'?before='+encodeURIComponent(before):''));
 const {save,busy,error}=useCommunityWrite();
 const postedQuestion=publication?.question;
 const data=thread.data??(postedQuestion?{question:{...postedQuestion,mine:true,replies:0},replies:[],next:null}:undefined);

 function add(target:ComposerTarget){
  setTarget(target);
 }
 function posted(){
  if(target?.kind==='EXPERT_REPLY')setPages([]);
  setTarget(null);thread.reload();
 }
 return <View style={{gap:14}}>
  <Actions><Action icon={m.ar?'arrow-forward':'arrow-back'} label={t('Discussions','النقاشات')} onPress={onBack}/></Actions>
  <QueryState data={data} failed={thread.failed} reload={thread.reload}/>
  {data&&<>
   {!mechanic&&<ConsultationChat>
    <ConsultationBubble outgoing>
     <View style={{flexDirection:m.row,alignItems:'flex-end',gap:6}}>
      <Text selectable style={{flexShrink:1,color:'#2A1B12',fontSize:14,lineHeight:22,textAlign:m.align}}>{data.question.body}</Text>
      <Ionicons name="checkmark-done" size={15} color="#725037"/>
     </View>
    </ConsultationBubble>
    <CommunityPerspectives path={path} initial={publication?.instant} translations={publication?.instantByLanguage}/>
   </ConsultationChat>}
   {mechanic&&<ServiceJourneyPanel highlighted padding={14}>
    <ServiceJourneyHeading icon="chatbubble-ellipses-outline" title={data.question.title} subtitle={questionTag(data.question,t)}/>
    {data.question.body!==data.question.title&&<Copy>{data.question.body}</Copy>}
    <Copy muted>{replyCount(data.question.replies,m.ar)}{' · '}{day(data.question.createdAt,m.ar)}</Copy>
    {mechanic&&!target&&<Actions><Action icon="create-outline" label={t('Write a technical reply','اكتب ردًا فنيًا')}
     onPress={()=>add(rootReply)}/></Actions>}
   </ServiceJourneyPanel>}
   {target?.kind==='EXPERT_REPLY'&&<EntryComposer path={path} target={target} close={()=>setTarget(null)} posted={posted}/>}
   {!!error&&<MechanicNote error>{error}</MechanicNote>}
   <View style={{gap:7}}>
    <Text accessibilityRole="header" style={{textAlign:m.align,color:m.ink,fontSize:17,lineHeight:25,fontWeight:'700'}}>
      {t('Mechanic replies','ردود الميكانيكيين')}
    </Text>
    {!mechanic&&<Actions><Action icon="people-outline" label={t('Contact a mechanic','تواصل مع ميكانيكي')} onPress={onFindExperts}/></Actions>}
   </View>
   {data.replies.map(reply=>{
    const expert=reply.expert;
    const mayAnswer=mechanic&&reply.mine&&reply.followups.some(item=>item.kind==='FOLLOW_UP');
    const question=data.question;
    const canChat=question.mine&&!!expert&&canConsult&&!busy&&!thread.failed;
    async function startChat(){
      if(!expert||!canChat)return;
      if(!reply.selected){
        if(!await save(path+'/select',{replyId:reply.id}))return;
        setPages([]);thread.reload();
      }
      onConsult({questionId:id,expertId:expert.id,name:expert.name,category:question.category,
        specialization:expert.specializations.includes(question.specialization??'')?question.specialization:(expert.specializations[0]??null),
        description:question.body});
    }
    return <ServiceJourneyPanel key={reply.id} highlighted={reply.selected} padding={12}>
     <ExpertIdentity expert={expert} selected={reply.selected} onPress={canChat?()=>void startChat():undefined}/>
     <Copy>{reply.body}</Copy>
     {reply.followups.map(item=><View key={item.id} style={{gap:3,borderStartWidth:2,borderColor:m.border,paddingStart:10,
      direction:m.ar?'rtl':'ltr',paddingVertical:3}}>
      <Copy muted>{item.kind==='FOLLOW_UP'?t('Customer follow-up','متابعة من العميل'):t('Expert answer','إجابة الخبير')}{' · '}{day(item.createdAt,m.ar)}</Copy>
      <Copy>{item.body}</Copy>
     </View>)}
     {target?.parentId===reply.id?<EntryComposer path={path} target={target} close={()=>setTarget(null)} posted={posted}/>:<Actions>
      {data.question.mine&&!!expert&&<Action label={t('Ask a follow-up','اطرح سؤال متابعة')} icon="return-down-forward-outline"
       onPress={()=>add({kind:'FOLLOW_UP',parentId:reply.id})}/>}
      {mayAnswer&&<Action label={t('Answer follow-up','أجب عن المتابعة')} icon="create-outline"
       onPress={()=>add({kind:'EXPERT_ANSWER',parentId:reply.id})}/>}
      {data.question.mine&&!!expert&&<Action label={t('Open private chat','افتح محادثة خاصة')} icon="chatbubble-outline"
       disabled={!canChat} onPress={()=>void startChat()}/>}
     </Actions>}
    </ServiceJourneyPanel>;
   })}
   {!data.replies.length&&<MechanicNote>{t('No expert replies yet.','لا توجد ردود من الخبراء بعد.')}</MechanicNote>}
   <Pages pages={pages} setPages={setPages} next={data.next}/>
  </>}
 </View>;
}

function ExpertIdentity({expert,selected,onPress}:{expert:Expert|null;selected:boolean;onPress?:()=>void}){
 const m=useMechanicTheme(),{t}=m;
 const availability={AVAILABLE:t('Available now','متاح الآن'),BUSY:t('Busy','مشغول'),
  OFFLINE:t('Offline','غير متصل'),UNAVAILABLE:t('Unavailable','غير متاح')};
 const details=expert?[availability[expert.availability],...expert.specializations.slice(0,2).map(key=>label(specialties,key,t))].join(' · '):'';
 const profile=<View style={{flexDirection:m.row,direction:'ltr',alignItems:'center',gap:9}}>
  <View style={{width:34,height:34,borderRadius:11,backgroundColor:m.soft,alignItems:'center',justifyContent:'center'}}>
   <Ionicons name={expert?'shield-checkmark-outline':'person-outline'} color={m.bronze} size={18}/>
  </View>
  <View style={{flex:1,gap:2}}>
   <Copy>{expert?.name??t('Community contributor','مشارك في المجتمع')}{expert?' · '+t('Verified','معتمد'):''}</Copy>
   {!!details&&<Copy muted>{details}</Copy>}
   {selected&&<Copy muted>{t('Selected by customer','اختاره العميل')}</Copy>}
  </View>
 </View>;
 return onPress&&expert?<Pressable accessibilityRole="button" accessibilityLabel={expert.name} onPress={onPress}>{profile}</Pressable>:profile;
}

function EntryComposer({path,target,close,posted}:{path:string;target:ComposerTarget;close:()=>void;posted:()=>void}){
 const {t}=useMechanicTheme();
 const {save,busy,error}=useCommunityWrite();
 const [body,setBody]=useState(''),[consent,setConsent]=useState(false);
 const root=target.kind==='EXPERT_REPLY';
 const caption=target.kind==='FOLLOW_UP'?t('Follow-up question','سؤال متابعة'):t('Technical reply','الرد الفني');
 async function publish(){
  if(await save(path+'/entries',{...target,body,publicConsent:consent}))posted();
 }
 return <ServiceJourneyPanel padding={12}>
  <OwnerField compact label={caption} value={body} onChangeText={setBody} maxLength={2000} multiline editable={!busy}/>
  <PrivacyConsent value={consent} onChange={()=>setConsent(!consent)} disabled={busy}/>
  {!!error&&<MechanicNote error>{error}</MechanicNote>}
  <Actions>
   <Action icon="send-outline" label={busy?t('Publishing…','جارٍ النشر…'):t('Publish','انشر')}
    disabled={busy||!consent||body.trim().length<(root?20:5)} onPress={()=>void publish()}/>
   <Action label={t('Cancel','إلغاء')} disabled={busy} onPress={close}/>
  </Actions>
 </ServiceJourneyPanel>;
}

export function ExpertWhatsAppConsent(){
 const {t}=useMechanicTheme(),path=communityBase+'/whatsapp-consent';
 const {data,failed,reload}=useCommunityQuery<{eligible:boolean;enabled:boolean}>(path);
 const {save,busy,error}=useCommunityWrite();
 return <ServiceJourneyPanel padding={12}>
  <ServiceJourneyHeading icon="logo-whatsapp" title={t('WhatsApp contact','التواصل عبر واتساب')}/>
  <QueryState data={data} failed={failed} reload={reload}/>
  {!!data&&<>
   <Copy muted>{data.eligible?t('Allow customers to open WhatsApp using the contact number from your application. You can withdraw permission at any time.',
    'اسمح للعملاء بفتح واتساب باستخدام رقم التواصل من طلبك. يمكنك سحب الإذن في أي وقت.'):
    t('An international contact number with country code is required.','يلزم رقم اتصال دولي يتضمن رمز الدولة.')}</Copy>
   <Actions><Action icon={data.enabled?'checkmark-circle-outline':'logo-whatsapp'} selected={data.enabled}
    label={data.enabled?t('Disable WhatsApp contact','عطّل التواصل عبر واتساب'):t('Allow WhatsApp contact','اسمح بالتواصل عبر واتساب')}
    disabled={busy||failed||!data.eligible&&!data.enabled}
    onPress={()=>void save(path,{enabled:!data.enabled},'PUT').then(result=>{if(result)reload();})}/></Actions>
  </>}
  {!!error&&<MechanicNote error>{error}</MechanicNote>}
 </ServiceJourneyPanel>;
}

