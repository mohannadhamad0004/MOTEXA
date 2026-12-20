import {Fragment,useEffect,useRef,useState,type ReactNode} from 'react';
import {AppState,ScrollView,StyleSheet,View} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import TextInput from './PremiumTextInput';
import {ConsultationAction} from './ConsultationAction';
import {Ionicons} from '@expo/vector-icons';
import {Text,useReducedMotion} from './MotexaVisual';
import {MechanicButton,MechanicNote,useMechanicTheme} from './MechanicUI';
import {JourneyState} from './design-system';
import {mechanicApi} from './mechanic-api';
import {mobileError} from './mobile-service-api';
import {consultation,consultationKey,mediaPath,type Media,type Message,type Room} from './consultation-api';
import {ConsultationAttachment,MediaComposer} from './ConsultationMedia';

type Page={messages:Message[];next:string|null};
export function ConsultationConversation({room,callOpen,onDetails,renderHeader}:{
 room:Room;callOpen:boolean;onDetails:()=>void;renderHeader:(identity:ReactNode)=>ReactNode;
}){
 const m=useMechanicTheme(),{t,ar,muted,align,border,soft}=m;
 const reduced=useReducedMotion();
 const list=useRef<ScrollView>(null);
 const nearBottom=useRef(true),position=useRef(0),contentHeight=useRef(0);
 const anchor=useRef<{height:number;y:number}|null>(null);
 const visibleLatest=useRef<string|undefined>(undefined);
 const [hasNew,setHasNew]=useState(false);
 const peer=(room.selfRole==='MECHANIC'?room.customer:room.mechanic)??t('Participant','المشارك');
 const initials=peer.trim().split(/s+/).slice(0,2).map(word=>word.charAt(0)).join('');
 const base=consultation(room.id),path=base+'/messages';
 const [messages,setMessages]=useState<Message[]>([]),[next,setNext]=useState<string|null>(null);
 const [started,setStarted]=useState(false),[revision,setRevision]=useState(0);
 const [draft,setDraft]=useState(''),[media,setMedia]=useState<Media[]>([]);
 const [mediaBusy,setMediaBusy]=useState(false),[inputHeight,setInputHeight]=useState(44);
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
        typing:Date.now()-typing.current<4200,
        delivered:incoming.filter(msg=>!msg.deliveredAt).map(msg=>msg.id),
        read:nearBottom.current?incoming.filter(msg=>!msg.readAt).map(msg=>msg.id):[],
      });
    }
   }catch{if(live)setOffline(true);}
   finally{running=false;}
  }
  const first=setTimeout(()=>void poll(),0);
  const timer=writable?setInterval(()=>void poll(),2200):undefined;
  return()=>{live=false;clearTimeout(first);clearInterval(timer);};
 },[base,path,revision,room.self,writable]);

 async function loadOlder(){
  if(!cursor.current.next||operation.current)return;
  operation.current=true;setBusy(true);
  try{
   const data=await mechanicApi<Page>(path+'?before='+encodeURIComponent(cursor.current.next));
   if(data.messages.length&&!nearBottom.current)anchor.current={height:contentHeight.current,y:position.current};
   cursor.current={older:true,next:data.next};setNext(data.next);setMessages(value=>merge(value,data.messages));
  }catch(e){setError(mobileError(e,t));}
  finally{operation.current=false;setBusy(false);}
 }

 async function send(){
  if(!writable||mediaBusy||operation.current||(!draft.trim()&&!media.length))return;
  operation.current=true;setBusy(true);setError('');
  const payload={body:draft.trim(),mediaIds:media.map(item=>item.id)};
  const content=JSON.stringify(payload);
  if(key.current.content!==content)key.current={content,key:consultationKey()};
  try{
   const data=await mechanicApi<{message:Message}>(path,'POST',{...payload,clientKey:key.current.key});
   key.current={content:'',key:''};
   nearBottom.current=true;setHasNew(false);
   setMessages(current=>merge(current,[data.message]));setDraft('');setMedia([]);setInputHeight(44);typing.current=0;
  }catch(e){setError(mobileError(e,t));}
  finally{setBusy(false);operation.current=false;}
 }

 const latest=messages.at(-1)?.id;
 useEffect(()=>{
  if(!latest||visibleLatest.current===latest)return;
  if(visibleLatest.current&&!nearBottom.current)setHasNew(true);
  visibleLatest.current=latest;
 },[latest]);

 function jumpToLatest(){
  nearBottom.current=true;
  list.current?.scrollToEnd({animated:!reduced});
  setHasNew(false);
 }

 return <View style={{flex:1,minHeight:0,backgroundColor:m.canvas}} testID="motexa-consultation-thread">
  {renderHeader(<View style={{flex:1,minWidth:0,flexDirection:m.row,alignItems:'center',gap:7}}>
    <ConsultationAction variant="header" icon={ar?'arrow-forward':'arrow-back'} label={t('Consultation details','تفاصيل الاستشارة')}
      disabled={callOpen} onPress={onDetails}/>
    <LinearGradient colors={['#F2D5AF','#BF8D5E']} start={{x:0,y:0}} end={{x:1,y:1}}
      style={{width:38,height:38,borderRadius:19,justifyContent:'center',alignItems:'center'}}>
      <Text accessible={false} style={{color:'#2C1D17',fontSize:14,fontWeight:'800'}}>{initials}</Text>
    </LinearGradient>
    <View style={{flex:1,minWidth:0,gap:1}}>
      <Text accessibilityRole="header" numberOfLines={1} style={{color:'#FFF5E8',fontSize:16,fontWeight:'700',lineHeight:23,textAlign:align}}>{peer}</Text>
      <Text accessibilityLiveRegion="polite" numberOfLines={1}
        style={{color:room.online&&writable&&!offline?'#CBE1BA':'#E2C5AB',textAlign:align,fontSize:11,lineHeight:16}}>
        {offline?t('Reconnecting…','جارٍ إعادة الاتصال…'):!writable?t('Consultation history','سجل المحادثة'):
          room.typing?t('Typing…','يكتب الآن…'):room.online?t('Online','متصل'):t('Offline','غير متصل')}
      </Text>
    </View>
  </View>)}
  <View style={{flex:1,minHeight:0}}>
  <LinearGradient pointerEvents="none" colors={m.dark?['#211B18','#30231E','#201A19']:['#F5EADE','#F8F3EB','#EDE0D2']}
    start={{x:1,y:0}} end={{x:0,y:1}} style={StyleSheet.absoluteFill}/>
  <ScrollView ref={list} testID="motexa-consultation-messages" style={{flex:1,minHeight:0}}
    contentContainerStyle={{flexGrow:1,gap:6,paddingHorizontal:15,paddingVertical:15}} keyboardShouldPersistTaps="handled"
    scrollEventThrottle={32} onScroll={({nativeEvent})=>{
      const {contentSize,contentOffset,layoutMeasurement}=nativeEvent;
      position.current=contentOffset.y;
      nearBottom.current=contentSize.height-contentOffset.y-layoutMeasurement.height<72;
      if(nearBottom.current)setHasNew(false);
    }}
    onContentSizeChange={(_width,height)=>{
      const previous=anchor.current;
      anchor.current=null;
      contentHeight.current=height;
      if(previous){list.current?.scrollTo({y:Math.max(0,previous.y+height-previous.height),animated:false});return;}
      if(nearBottom.current)list.current?.scrollToEnd({animated:false});
    }}>
    {!started&&!offline&&<JourneyState kind="loading" title={t('Loading messages…','جارٍ تحميل الرسائل…')}/>}
    {!writable&&offline&&<MechanicButton secondary label={t('Retry messages','أعد تحميل الرسائل')} onPress={()=>setRevision(value=>value+1)}/>}
    {started&&!messages.length&&<View style={{alignSelf:'center',alignItems:'center',gap:12,padding:20,marginTop:34}}>
      <View style={{width:54,height:54,borderRadius:18,backgroundColor:soft,alignItems:'center',justifyContent:'center'}}>
        <Ionicons name="chatbubble-ellipses-outline" size={28} color={m.bronze}/>
      </View>
      <Text style={{color:muted,textAlign:'center',fontSize:14,lineHeight:22}}>
        {writable?t('Start with a message, a photo or a voice note.','ابدأ برسالة أو صورة أو تسجيل صوتي.'):
          t('No messages were sent in this consultation.','لا توجد رسائل في هذه الاستشارة.')}
      </Text>
    </View>}
    {!!next&&<MechanicButton secondary busy={busy} label={t('Load older messages','تحميل الرسائل الأقدم')} onPress={()=>void loadOlder()}/>}
    {messages.map((msg,index)=>{
      const mine=msg.senderId===room.self;
      const sent=new Date(msg.createdAt);
      const day=sent.toDateString();
      const previous=messages[index-1];
      const sameSender=previous?.senderId===msg.senderId&&day===new Date(previous.createdAt).toDateString();
      const newDay=!previous||day!==new Date(previous.createdAt).toDateString();
      const stamp=sent.toLocaleTimeString(ar?'ar':'en',{hour:'numeric',minute:'2-digit'});
      const right=mine!==ar;
      const receipt=msg.readAt?t('Read','مقروءة'):msg.deliveredAt?t('Delivered','مستلمة'):t('Sent','مُرسلة');
      const ink=mine?(m.dark?'#FFF0DD':'#24180F'):m.ink;
      const note=mine?(m.dark?'#EAC292':'#59412C'):muted;
      const fill=mine?(m.dark?'#654731':'#F1D6BC'):m.dark?'#382D29':'#FFFCF7';
      return <Fragment key={msg.id}>
        {newDay&&<View style={{alignSelf:'center',borderRadius:13,paddingHorizontal:12,paddingVertical:5,marginVertical:7,backgroundColor:soft,borderWidth:1,borderColor:border}}>
          <Text style={{color:muted,fontSize:11,lineHeight:16}}>{day===new Date().toDateString()?t('Today','اليوم'):
            sent.toLocaleDateString(ar?'ar':'en',{dateStyle:'medium'})}</Text>
        </View>}
        <View style={{alignSelf:right?'flex-end':'flex-start',maxWidth:'85%',minWidth:msg.attachments.length?186:65,gap:4,marginTop:sameSender?0:6,
          borderRadius:17,borderTopRightRadius:!sameSender&&right?5:17,borderTopLeftRadius:!sameSender&&!right?5:17,
          borderWidth:1,borderColor:mine?fill:border,backgroundColor:fill,paddingHorizontal:12,paddingVertical:8}}>
          {!!msg.body&&<Text selectable style={{color:ink,textAlign:align,fontSize:15,lineHeight:23}}>{msg.body}</Text>}
          {msg.attachments.map(item=><ConsultationAttachment compact preview={index>=messages.length-3&&item.size<=1200000} key={item.id} path={mediaPath(base,item.id)} media={item}/>)}
          <View style={{alignSelf:right?'flex-end':'flex-start',flexDirection:m.row,alignItems:'center',gap:5}}>
            <Text style={{color:note,fontSize:11,lineHeight:16}}>{stamp}</Text>
            {mine&&<Ionicons accessible accessibilityLabel={receipt} name={msg.deliveredAt||msg.readAt?'checkmark-done':'checkmark'}
              size={16} color={msg.readAt?(m.dark?'#B4D4A9':'#24553D'):note}/>}
          </View>
        </View>
      </Fragment>;
    })}
  </ScrollView>
  </View>
  {hasNew&&<View style={{alignSelf:'center',paddingBottom:5}}>
    <ConsultationAction icon="arrow-down" label={t('Jump to latest message','انتقل إلى أحدث رسالة')}
      caption={t('New messages','رسائل جديدة')} onPress={jumpToLatest}/>
  </View>}
  <View style={{paddingHorizontal:12,paddingVertical:8,gap:6,backgroundColor:m.surface,borderTopWidth:1,borderColor:border}}>
    {!!error&&<MechanicNote error>{error}</MechanicNote>}
    {writable?<MediaComposer compact media={media} onChange={setMedia} disabled={busy}
      allowRecording={!callOpen} onActivity={setMediaBusy}>
        <TextInput accessibilityLabel={t('Message','الرسالة')} placeholder={t('Write a message…','اكتب رسالة…')}
          placeholderTextColor={muted} multiline numberOfLines={1} maxLength={3000} value={draft} editable={!busy}
          onChangeText={value=>{typing.current=Date.now();setDraft(value);}}
          onContentSizeChange={({nativeEvent})=>setInputHeight(Math.max(44,Math.min(105,nativeEvent.contentSize.height)))}
          style={{flex:1,minWidth:0,height:inputHeight,borderRadius:22,borderWidth:1,borderColor:border,paddingHorizontal:12,
            paddingVertical:10,backgroundColor:m.canvas,color:m.ink,textAlign:align,fontSize:15,lineHeight:21}}/>
        <ConsultationAction filled icon={ar?'arrow-back':'send-outline'} label={busy?t('Working…','جارٍ التنفيذ…'):t('Send message','أرسل الرسالة')}
          disabled={busy||mediaBusy||(!draft.trim()&&!media.length)} onPress={()=>void send()}/>
    </MediaComposer>:<Text style={{color:muted,textAlign:'center',fontSize:12,lineHeight:18}}>
      {t('This consultation is closed. Your messages are saved.','الاستشارة مغلقة. رسائلك محفوظة.')}
    </Text>}
  </View>
 </View>;
}
