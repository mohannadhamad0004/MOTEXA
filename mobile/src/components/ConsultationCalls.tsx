import {useEffect,useRef,useState,type ReactNode} from 'react';
import {LinearGradient} from 'expo-linear-gradient';
import {AppState,ScrollView,View} from 'react-native';
import {ConsultationAction} from './ConsultationAction';
import {ConsultationRingtone} from './ConsultationRingtone';
import {Text} from './MotexaVisual';
import {MechanicButton,MechanicNote,useMechanicTheme} from './MechanicUI';
import {OwnerButton} from './OwnerControls';
import {mechanicApi,MechanicApiError} from './mechanic-api';
import {ServiceJourneyHeading,ServiceJourneyPanel} from './ServiceJourneyPanel';
import {mobileError,mobileKey} from './mobile-service-api';
import {consultation,type Call} from './consultation-api';
import ConsultationPeer from './ConsultationPeer';
import type {PeerCommand,PeerEvent} from './consultation-peer';
import {allowConsultationCapture} from './consultation-permissions';

const inCall=['RINGING','ACTIVE'];
const callStates:Record<string,[string,string]>={
 RINGING:['Ringing','جارٍ الاتصال'],ACTIVE:['Connecting call','جارٍ توصيل المكالمة'],DECLINED:['Declined','مرفوضة'],
 MISSED:['Missed','فائتة'],ENDED:['Ended','انتهت'],FAILED:['Failed','فشلت'],
};
type Signal={id:number;type:string;payload:unknown};
type Page={calls:Call[];next:string|null};

export function ConsultationCalls({id,self,writable,onLive,compact=false,identity}:{
 id:string;self:string;writable:boolean;onLive:(live:boolean)=>void;compact?:boolean;identity?:ReactNode;
}){
 const {t,ar,align,muted,border,soft,row,surface}=useMechanicTheme();
 const path=consultation(id)+'/calls';
 const [page,setPage]=useState<Page>({calls:[],next:null});
 const [earlier,setEarlier]=useState<Page>({calls:[],next:null});
 const [history,setHistory]=useState(false),[busy,setBusy]=useState(false),[fault,setFault]=useState('');
 const [joined,setJoined]=useState<string|null>(null);
 const acting=useRef(false);
 const changes=useRef(0);
 const live=page.calls.find(call=>inCall.includes(call.status));
 const next=earlier.calls.length?earlier.next:page.next;

 useEffect(()=>{
  let running=false,alive=true;
  async function poll(){
   if(running||acting.current||(AppState.currentState&&AppState.currentState!=='active'))return;
   const revision=changes.current;
   running=true;
   try {
    const result=await mechanicApi<Page>(path);
    if(alive&&!acting.current&&revision===changes.current)setPage(result);
   }
   catch{}
   finally{running=false;}
  }
  void poll();
  const timer=setInterval(()=>void poll(),1800);
  const foreground=AppState.addEventListener('change',state=>{if(state==='active')void poll();});
  return()=>{alive=false;clearInterval(timer);foreground.remove();};
 },[path]);
 const callOpen=!!live;
 useEffect(()=>{onLive(callOpen);},[callOpen,onLive]);

 function update(call:Call){
  changes.current++;
  setPage(current=>({...current,calls:[call,...current.calls.filter(item=>item.id!==call.id)]}));
 }

 async function perform(kind?:Call['kind'],action?:string){
  if(acting.current)return;
  acting.current=true;changes.current++;setBusy(true);setFault('');
  try{
   if(kind||action==='ACCEPT'||action==='JOIN'){
    const video=(kind??live?.kind)==='VIDEO';
    if(!(await allowConsultationCapture(video))){
     setFault(t('Allow the required camera or microphone access and try again.','اسمح بالوصول إلى الكاميرا أو الميكروفون وحاول مجددًا.'));
     return;
    }
   }
   if(action==='JOIN'&&live){setJoined(live.id);return;}
   const result=kind?await mechanicApi<{call:Call}>(path,'POST',{kind})
    :live&&await mechanicApi<{call:Call}>(path+'/'+live.id+'/action','POST',{action});
   if(result){
    update(result.call);
    setJoined(kind||action==='ACCEPT'?result.call.id:null);
   }
  }catch(e){setFault(mobileError(e,t));}
  finally{setBusy(false);acting.current=false;}
 }

 async function older(){
  if(!next||busy)return;
  setBusy(true);
  try{
    const result=await mechanicApi<Page>(path+'?before='+encodeURIComponent(next));
    setEarlier(current=>({next:result.next,calls:[...current.calls,...result.calls]}));
  }catch(e){setFault(mobileError(e,t));}
  finally{setBusy(false);}
 }

 const latestIds=new Set(page.calls.map(call=>call.id));
 const logs=[...page.calls,...earlier.calls.filter(call=>!latestIds.has(call.id))];
 const mode=(call:Call)=>call.kind==='VIDEO'?t('Video call','مكالمة فيديو'):t('Audio call','مكالمة صوتية');
 const callDetails=<>
  <ServiceJourneyHeading icon="call-outline" title={t('Consultation calls','مكالمات الاستشارة')}/>
  {!compact&&writable&&!live&&<View style={{flexDirection:row,flexWrap:'wrap',gap:7}}>
    <View style={{flexGrow:1,flexBasis:115}}><OwnerButton compact secondary busy={busy}
     label={t('Audio call','مكالمة صوتية')} onPress={()=>void perform('AUDIO')}/></View>
    <View style={{flexGrow:1,flexBasis:115}}><OwnerButton compact tone="copper" disabled={busy}
     label={t('Video call','مكالمة فيديو')} onPress={()=>void perform('VIDEO')}/></View>
  </View>}
  {writable&&live?.status==='RINGING'&&<>
    <ConsultationRingtone key={live.id} incoming={live.callerId!==self}/>
    <View style={{backgroundColor:soft,borderRadius:14,padding:10,borderWidth:1,borderColor:border}}>
      <Text accessibilityLiveRegion="polite" style={{textAlign:align,color:muted,fontWeight:'600',lineHeight:22}}>
        {live.callerId===self?t('Ringing the other participant…','جارٍ الاتصال بالطرف الآخر…'):t('Incoming ','مكالمة واردة · ')+mode(live)}
      </Text>
    </View>
    {live.callerId===self?<MechanicButton secondary busy={busy} label={t('Cancel call','ألغِ المكالمة')} onPress={()=>void perform(undefined,'END')}/>
      :<>
        <MechanicButton busy={busy} label={t('Answer call','رد على المكالمة')} onPress={()=>void perform(undefined,'ACCEPT')}/>
        <MechanicButton secondary disabled={busy} label={t('Decline call','ارفض المكالمة')} onPress={()=>void perform(undefined,'DECLINE')}/>
      </>}
  </>}
  {writable&&live?.status==='ACTIVE'&&<>
    {joined===live.id?<PeerSession key={live.id} call={live} self={self} path={path+'/'+live.id}
      onUpdate={update} onFail={()=>void perform(undefined,'FAIL')}/>
      :<MechanicButton busy={busy} label={t('Rejoin call','انضم مجددًا للمكالمة')} onPress={()=>void perform(undefined,'JOIN')}/>}
    <MechanicButton secondary disabled={busy} label={t('End call','أنه المكالمة')} onPress={()=>void perform(undefined,'END')}/>
  </>}
  {!compact&&<MechanicButton secondary label={history?t('Hide call history','أخفِ سجل المكالمات'):t('Call history','سجل المكالمات')} onPress={()=>setHistory(value=>!value)}/>}
  {history&&<>
    {!logs.length&&<MechanicNote>{t('No calls yet.','لا توجد مكالمات بعد.')}</MechanicNote>}
    {logs.map(call=><View key={call.id} style={{gap:3,borderBottomWidth:1,borderColor:border,paddingBottom:8}}>
      <Text style={{textAlign:align,color:muted,fontWeight:'600',lineHeight:22}}>
        {mode(call)+' · '+(callStates[call.status]?t(...callStates[call.status]):call.status)}
      </Text>
      <Text style={{textAlign:align,color:muted,fontSize:12,lineHeight:18}}>
        {new Date(call.createdAt).toLocaleString(ar?'ar':'en')}
        {call.answeredAt&&call.endedAt?' · '+duration(call.answeredAt,new Date(call.endedAt).getTime()):''}
      </Text>
    </View>)}
    {!!next&&<MechanicButton secondary busy={busy} label={t('Load older calls','تحميل المكالمات الأقدم')} onPress={()=>void older()}/>}
  </>}
  {!!fault&&<MechanicNote error>{fault}</MechanicNote>}
 </>;
 if(!compact)return <ServiceJourneyPanel highlighted={!!live} padding={12}>{callDetails}</ServiceJourneyPanel>;
 return <View style={{backgroundColor:surface,borderBottomWidth:1,borderColor:border}}>
  <LinearGradient colors={['#201713','#3C291F']} start={{x:0,y:0}} end={{x:1,y:0.4}}
    style={{direction:'ltr',flexDirection:row,alignItems:'center',gap:5,paddingHorizontal:10,paddingVertical:10}}>
    {identity}
    {writable&&!live&&<>
      <ConsultationAction variant="header" icon="call-outline" label={t('Audio call','مكالمة صوتية')}
        disabled={busy} onPress={()=>void perform('AUDIO')}/>
      <ConsultationAction variant="header" icon="videocam-outline" label={t('Video call','مكالمة فيديو')}
        disabled={busy} onPress={()=>void perform('VIDEO')}/>
    </>}
    <ConsultationAction variant="header" icon={history?'close-outline':'ellipsis-horizontal'}
      label={history?t('Hide call history','أخفِ سجل المكالمات'):t('Call history','سجل المكالمات')}
      onPress={()=>setHistory(value=>!value)}/>
  </LinearGradient>
  {(!!live||history||!!fault)&&<ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled"
    style={{maxHeight:230}} contentContainerStyle={{gap:8,padding:10}}>{callDetails}</ScrollView>}
 </View>;
}

function duration(start:string,end:number){
 const seconds=Math.max(0,Math.floor((end-new Date(start).getTime())/1000));
 return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
function PeerSession({call,self,path,onUpdate,onFail}:{call:Call;self:string;path:string;onUpdate:(call:Call)=>void;onFail:()=>void}){
 const {t,row,align,ink,soft}=useMechanicTheme();
 const [command,setCommand]=useState<PeerCommand|null>(null);
 const [ready,setReady]=useState(false),[speaker,setSpeaker]=useState(false),[state,setState]=useState('connecting');
 const [error,setError]=useState(''),[mic,setMic]=useState(false),[camera,setCamera]=useState(true),[play,setPlay]=useState(false);
 const [now,setNow]=useState(()=>Date.now()),[network,setNetwork]=useState(false),[revision,setRevision]=useState(0);
 const [signalFailed,setSignalFailed]=useState(false);
 const signalEpoch=useRef(0);
 const [engineKey,setEngineKey]=useState(0);
 const cursor=useRef(0), signals=useRef(Promise.resolve());
 const alive=useRef(true), callbacks=useRef({onUpdate,onFail});
 useEffect(()=>{callbacks.current={onUpdate,onFail};},[onUpdate,onFail]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
   const timer=setInterval(()=>setNow(Date.now()),1000);
   return()=>clearInterval(timer);
 },[]);
 useEffect(()=>{
   if(!ready)return;
   let active=true,running=false;
   async function poll(){
    if(running||(AppState.currentState&&AppState.currentState!=='active'))return;
    running=true;
    try{
      const data=await mechanicApi<{signals:Signal[];call:Call}>(path+'/signals?after='+cursor.current);
      if(!active)return;
      setNetwork(false);
      if(data.call.status!=='ACTIVE'){callbacks.current.onUpdate(data.call);return;}
      if(data.signals.length){
        cursor.current=data.signals.at(-1)!.id;
        setCommand({action:'signals',signals:data.signals});
      }
    }catch{if(active)setNetwork(true);}
    finally{running=false;}
   }
   void poll();
   const timer=setInterval(()=>void poll(),850);
   const foreground=AppState.addEventListener('change',state=>{if(state==='active')void poll();});
   return()=>{active=false;clearInterval(timer);foreground.remove();};
 },[path,ready,revision]);

 async function onEvent(event:PeerEvent){
   if(event.event==='ready'){
     setSpeaker(event.speaker===true);
     try {
       const {iceServers}=await mechanicApi<{iceServers:unknown[]}>(path.replace(/\/[^/]+$/,'')+'/config');
       if(alive.current)setCommand({action:'start',caller:call.callerId===self,video:call.kind==='VIDEO',iceServers});
     }catch(e){if(alive.current){setError(mobileError(e,t));setState('failed');}}
   }
   if(event.event==='started')setReady(true);
   if(event.event==='signal'){
     const message={type:event.type,payload:event.payload,deliveryId:mobileKey()};
     const epoch=signalEpoch.current;
     const current=()=>alive.current&&signalEpoch.current===epoch;
     const send=async()=>{
       for(let attempt=0;attempt<3&&current();attempt++){
         try{
           await mechanicApi(path+'/signals','POST',message,false,3500);
           return;
         }catch(error){
           const transient=error instanceof MechanicApiError&&(error.status===0||error.status>=500);
           if(!transient||attempt===2){
             if(current())setSignalFailed(true);
             return;
           }
           await new Promise<void>(resolve=>setTimeout(resolve,300*(attempt+1)));
         }
       }
     };
     signals.current=signals.current.then(send,send);
   }
   if(event.event==='state'&&typeof event.state==='string')setState(event.state);
   if(event.event==='mic')setMic(event.muted===true);
   if(event.event==='camera')setCamera(event.camera===true);
   if(event.event==='autoplay')setPlay(true);
   if(event.event==='error'){
     if(event.code==='permission'){
       setError(t('Camera or microphone access was denied.','تم رفض إذن الكاميرا أو الميكروفون.'));
       setState('failed');
     }else if(event.code==='start'||event.code==='engine'){
       setError(t('Could not start audio or video on this device.','تعذّر تشغيل الصوت أو الفيديو على هذا الجهاز.'));
       setState('failed');
     }else if(event.code==='speaker')setError(t('Audio output selection is unavailable.','اختيار مخرج الصوت غير متاح.'));
     else setError(t('A media control could not be applied.','تعذّر تنفيذ التحكم في الوسائط.'));
   }
 }
 const interrupted=network||signalFailed;
 const connected=state==='connected'&&!interrupted;
 return <View style={{gap:9}}>
  <View style={{direction:'ltr',flexDirection:row,alignItems:'center',gap:8,padding:9,borderRadius:12,backgroundColor:soft}}>
    <Text accessibilityLiveRegion="polite" style={{flex:1,textAlign:align,color:ink,lineHeight:22,fontWeight:'600'}}>
      {connected?t('Connected','متصلة'):state==='failed'?t('Connection failed','فشل الاتصال')
        :interrupted||state==='disconnected'?t('Connection interrupted','انقطع الاتصال'):t('Connecting media…','جارٍ توصيل الوسائط…')}
    </Text>
    {!!call.answeredAt&&<Text style={{color:ink,fontVariant:['tabular-nums']}}>{duration(call.answeredAt,now)}</Text>}
  </View>
  <ConsultationPeer key={engineKey} command={command} visible={call.kind==='VIDEO'} label={t('Consultation call media','وسائط مكالمة الاستشارة')}
    onEvent={event=>void onEvent(event)}/>
  {ready&&<View style={{direction:'ltr',flexDirection:row,flexWrap:'wrap',gap:6}}>
    <OwnerButton compact secondary label={mic?t('Unmute mic','ألغِ كتم الميكروفون'):t('Mute mic','اكتم الميكروفون')} onPress={()=>setCommand({action:'mic'})}/>
    {call.kind==='VIDEO'&&<>
      <OwnerButton compact secondary label={camera?t('Camera off','أوقف الكاميرا'):t('Camera on','شغّل الكاميرا')} onPress={()=>setCommand({action:'camera'})}/>
      <OwnerButton compact secondary label={t('Switch camera','بدّل الكاميرا')} onPress={()=>setCommand({action:'flip'})}/>
    </>}
    {speaker&&<OwnerButton compact secondary label={t('Audio output','مخرج الصوت')} onPress={()=>setCommand({action:'speaker'})}/>}
  </View>}
  {play&&<MechanicButton secondary label={t('Play call audio','شغّل صوت المكالمة')} onPress={()=>{setPlay(false);setCommand({action:'play'});}}/>}
  {!connected&&(interrupted||['failed','disconnected'].includes(state))&&<>
    <MechanicButton secondary label={t('Reconnect media','أعد توصيل الوسائط')} onPress={()=>{
      signalEpoch.current++;signals.current=Promise.resolve();
      setError('');setNetwork(false);setSignalFailed(false);setState('connecting');
      if(ready){setCommand({action:'retry'});setRevision(value=>value+1);}
      else{setCommand(null);cursor.current=0;setEngineKey(value=>value+1);}
    }}/>
    <MechanicButton secondary label={t('End failed call','أنه المكالمة المتعثرة')} onPress={onFail}/>
  </>}
  {!!error&&<MechanicNote error>{error}</MechanicNote>}
 </View>;
}
