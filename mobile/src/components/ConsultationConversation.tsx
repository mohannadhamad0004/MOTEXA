import {useEffect,useRef,useState} from 'react';
import {AppState,View} from 'react-native';
import {Text} from './MotexaVisual';
import {MechanicButton,MechanicNote,useMechanicTheme} from './MechanicUI';
import {OwnerButton,OwnerField} from './OwnerControls';
import {JourneyState} from './design-system';
import {ServiceJourneyHeading,ServiceJourneyPanel} from './ServiceJourneyPanel';
import {ReviewMessage} from './MechanicReviewElements';
import {mechanicApi} from './mechanic-api';
import {mobileError} from './mobile-service-api';
import {consultation,consultationKey,mediaPath,type Media,type Message,type Room} from './consultation-api';
import {ConsultationAttachment,MediaComposer} from './ConsultationMedia';

type Page={messages:Message[];next:string|null};
export function ConsultationConversation({room,callOpen}:{room:Room;callOpen:boolean}){
 const {t,ar,muted,align,border,soft}=useMechanicTheme();
 const base=consultation(room.id),path=base+'/messages';
 const [messages,setMessages]=useState<Message[]>([]),[next,setNext]=useState<string|null>(null);
 const [started,setStarted]=useState(false),[opened,setOpened]=useState(true);
 const [draft,setDraft]=useState(''),[media,setMedia]=useState<Media[]>([]);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[offline,setOffline]=useState(false);
 const writable=room.status==='ACTIVE';
 const cursor=useRef({older:false,next:null as string|null});
 const typing=useRef(0),operation=useRef(false),key=useRef({content:'',key:''});
 const merge=(current:Message[],incoming:Message[])=>Array.from(new Map([...current,...incoming].map(msg=>[msg.id,msg])).values())
  .sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
 useEffect(()=>{
  let live=true,running=false;
  async function poll(){
   if(running||AppState.currentState==='background')return;
   running=true;
   try{
    const data=await mechanicApi<Page>(path);
    if(!live)return;
    setStarted(true);setMessages(current=>merge(current,data.messages));setOffline(false);
    if(!cursor.current.older){cursor.current.next=data.next;setNext(data.next);}
    if(writable){
      const incoming=data.messages.filter(msg=>msg.senderId!==room.self);
      await mechanicApi(base+'/presence','POST',{
        typing:opened&&Date.now()-typing.current<4200,
        delivered:incoming.filter(msg=>!msg.deliveredAt).map(msg=>msg.id),
        read:opened?incoming.filter(msg=>!msg.readAt).map(msg=>msg.id):[],
      });
    }
   }catch{if(live)setOffline(true);}
   finally{running=false;}
  }
  const first=setTimeout(()=>void poll(),0);
  const timer=writable?setInterval(()=>void poll(),2200):undefined;
  return()=>{live=false;clearTimeout(first);clearInterval(timer);};
 },[base,opened,path,room.self,writable]);

 async function loadOlder(){
  if(!cursor.current.next||operation.current)return;
  operation.current=true;setBusy(true);
  try{
   const data=await mechanicApi<Page>(path+'?before='+encodeURIComponent(cursor.current.next));
   cursor.current={older:true,next:data.next};setNext(data.next);setMessages(value=>merge(value,data.messages));
  }catch(e){setError(mobileError(e,t));}
  finally{operation.current=false;setBusy(false);}
 }

 async function send(){
  if(operation.current||(!draft.trim()&&!media.length))return;
  operation.current=true;setBusy(true);setError('');
  const payload={body:draft.trim(),mediaIds:media.map(item=>item.id)};
  const content=JSON.stringify(payload);
  if(key.current.content!==content)key.current={content,key:consultationKey()};
  try{
   const data=await mechanicApi<{message:Message}>(path,'POST',{...payload,clientKey:key.current.key});
   setMessages(current=>merge(current,[data.message]));setDraft('');setMedia([]);typing.current=0;
  }catch(e){setError(mobileError(e,t));}
  finally{setBusy(false);operation.current=false;}
 }

 return <ServiceJourneyPanel padding={12}>
  <ServiceJourneyHeading icon="chatbubble-ellipses-outline" title={t('Private consultation messages','رسائل الاستشارة الخاصة')}/>
  <View style={{alignSelf:ar?'flex-end':'flex-start'}}><OwnerButton compact secondary label={opened?t('Hide messages','أخفِ الرسائل'):t('Open messages','افتح الرسائل')} onPress={()=>setOpened(v=>!v)}/></View>
  {writable&&!offline&&<View style={{alignSelf:ar?'flex-end':'flex-start',borderRadius:12,
    backgroundColor:soft,paddingHorizontal:9,paddingVertical:4}}>
    <Text accessibilityLiveRegion="polite" style={{color:muted,textAlign:align,fontSize:12,lineHeight:18}}>
      {room.typing?t('Typing…','يكتب الآن…'):room.online?t('Online','متصل'):t('Away','غير متصل')}
    </Text>
  </View>}
  {offline&&<MechanicNote error>{t('Messages disconnected. Saved messages will sync when you reconnect.','انقطع اتصال الرسائل. ستتزامن الرسائل المحفوظة عند عودة الاتصال.')}</MechanicNote>}
  {opened&&<>
    {!started&&!offline&&<JourneyState kind="loading" title={t('Loading messages…','جارٍ تحميل الرسائل…')}/>}
    {!writable&&offline&&<MechanicButton secondary label={t('Retry messages','أعد تحميل الرسائل')} onPress={()=>setOpened(false)}/>}
    {started&&!messages.length&&<MechanicNote>{t('No messages yet.','لا توجد رسائل بعد.')}</MechanicNote>}
    {!!next&&<MechanicButton secondary busy={busy} label={t('Load older messages','تحميل الرسائل الأقدم')} onPress={()=>void loadOlder()}/>}
    {messages.map(msg=>{
      const mine=msg.senderId===room.self;
      const stamp=new Date(msg.createdAt).toLocaleTimeString(ar?'ar':'en',{hour:'numeric',minute:'2-digit'});
      return <View key={msg.id} style={{gap:6}}>
        <ReviewMessage sender={mine?t('You','أنت'):((room.selfRole==='MECHANIC'?room.customer:room.mechanic)??t('Participant','المشارك'))} body={msg.body}
          time={stamp+(mine?' · '+(msg.readAt?t('Read','مقروءة'):msg.deliveredAt?t('Delivered','مستلمة'):t('Sent','مُرسلة')):'')} mine={mine}/>
        {msg.attachments.map(item=><ConsultationAttachment key={item.id} path={mediaPath(base,item.id)} media={item}/>)}
      </View>;
    })}
    {writable&&<View style={{gap:9,borderTopWidth:1,borderColor:border,paddingTop:12}}>
      <OwnerField compact icon="chatbubble-outline" label={t('Message','الرسالة')} value={draft} onChangeText={value=>{typing.current=Date.now();setDraft(value);}} editable={!busy} maxLength={3000} multiline/>
      <MediaComposer media={media} onChange={setMedia} disabled={busy} allowRecording={!callOpen}/>
      <OwnerButton tone="copper" label={t('Send message','أرسل الرسالة')} busy={busy} disabled={!draft.trim()&&!media.length} onPress={()=>void send()}/>
    </View>}
  </>}
  {!!error&&<MechanicNote error>{error}</MechanicNote>}
 </ServiceJourneyPanel>;
}
