import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {Ionicons} from '@expo/vector-icons';
import Pressable from './MotionPressable';
import {Text} from './MotexaVisual';
import {Image,Linking,View} from 'react-native';
import {ConsultationAction} from './ConsultationAction';
import * as Picker from 'expo-document-picker';
import {File,Paths} from 'expo-file-system';
import {isAvailableAsync,shareAsync} from 'expo-sharing';
import {VideoView,useVideoPlayer} from 'expo-video';
import {MechanicButton,MechanicNote,useMechanicTheme} from './MechanicUI';
import {mechanicApi} from './mechanic-api';
import {mobileError} from './mobile-service-api';
import {consultationKey,consultations,type Media,type Upload} from './consultation-api';
import ConsultationVoiceCapture from './ConsultationVoiceCapture';
import type {PeerCommand,PeerEvent} from './consultation-peer';
import {allowConsultationCapture} from './consultation-permissions';

const types:Record<string,string>={
 pdf:'application/pdf',
 jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',mp4:'video/mp4',mov:'video/quicktime',
 m4a:'audio/x-m4a',wav:'audio/wav',mp3:'audio/mpeg',aac:'audio/aac',ogg:'audio/ogg',webm:'video/webm',
};
const max=5*1024*1024;
const labelFor=(mime:string,t:(en:string,ar:string)=>string)=>mime==='application/pdf'?t('PDF document','مستند PDF'):mime.startsWith('image')
  ?t('Photo','صورة'):mime.startsWith('video')?t('Video','فيديو'):t('Audio recording','تسجيل صوتي');

async function chooseMedia(photoOnly=false){
  const result=await Picker.getDocumentAsync({type:photoOnly?['image/jpeg','image/png','image/webp']:
    ['image/jpeg','image/png','image/webp','application/pdf','video/*','audio/*'],copyToCacheDirectory:true,base64:false});
  if(result.canceled)return;
  const asset=result.assets[0];
  const mime=asset.mimeType&&asset.mimeType!=='application/octet-stream'?asset.mimeType:types[asset.name.split('.').at(-1)?.toLowerCase()??''];
  if(!mime||(asset.size??0)>max)throw Error('media');
  const base64=asset.file?await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();reader.onerror=()=>reject(reader.error);
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(asset.file!);
  }):await new File(asset.uri).base64();
  if(!base64||base64.length>7_000_000)throw Error('media');
  return {mime,base64};
}
export async function chooseConsultationAvatar(){return(await chooseMedia(true))?.base64;}

export function MediaComposer({media,onChange,disabled,allowRecording=true,compact=false,children,onActivity}:{
  media:Media[];onChange:(media:Media[])=>void;disabled?:boolean;allowRecording?:boolean;compact?:boolean;children?:ReactNode;onActivity?:(busy:boolean)=>void;
}){
  const {t,row,muted,ink,soft,border}=useMechanicTheme();
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [record,setRecord]=useState(false),[recording,setRecording]=useState(false);
  const [elapsed,setElapsed]=useState(0),[permissionHelp,setPermissionHelp]=useState(false);
  const [pendingVoice,setPendingVoice]=useState<Upload|null>(null);
  const [command,setCommand]=useState<PeerCommand|null>(null);
  const active=useRef(false);
  useEffect(()=>{onActivity?.(busy||record);},[busy,record,onActivity]);
  useEffect(()=>{
    if(!recording)return;
    const started=Date.now();
    const tick=setInterval(()=>setElapsed(Math.floor((Date.now()-started)/1000)),500);
    return()=>clearInterval(tick);
  },[recording]);
  async function upload(content:Upload){
    const response=await mechanicApi<{media:Media}>(consultations+'/media','POST',content);
    onChange([...media,response.media]);
  }
  async function pick(){
    if(active.current||disabled)return;
    active.current=true;setBusy(true);setError('');
    try {const content=await chooseMedia();if(content)await upload(content);}
    catch(e){setError(e instanceof Error&&e.message==='media'
      ?t('Choose a supported file under 5 MB.','اختر ملفًا مدعومًا بحجم أقل من ٥ ميغابايت.')
      :mobileError(e,t));}
    finally {setBusy(false);active.current=false;}
  }
  async function openRecorder(){
    if(active.current||disabled||pendingVoice)return;
    active.current=true;setError('');setPermissionHelp(false);setElapsed(0);
    try {
      if(!(await allowConsultationCapture(false)))throw Error('permission');
      setCommand(null);setRecord(true);
    }catch{active.current=false;setPermissionHelp(true);setError(t('Allow microphone access and retry.','اسمح باستخدام الميكروفون وحاول مجددًا.'));}
  }
  async function attachVoice(content:Upload){
    setPendingVoice(content);setBusy(true);setError('');
    try{await upload(content);setPendingVoice(null);}
    catch(e){setError(mobileError(e,t));}
    finally{setBusy(false);active.current=false;}
  }
  function onEvent(event:PeerEvent){
    if(event.event==='ready')setCommand({action:'record-start'});
    if(event.event==='recording')setRecording(true);
    if(event.event==='recorded'&&typeof event.mime==='string'&&typeof event.base64==='string'){
      setRecord(false);setRecording(false);
      void attachVoice({mime:event.mime,base64:event.base64});
    }
    if(event.event==='record-cancelled'||event.event==='error'){
      setRecord(false);setRecording(false);active.current=false;
      if(event.event==='error'){
        setPermissionHelp(event.code==='permission'&&event.canAskAgain!==true);
        setError(event.code==='permission'
          ?t('Allow microphone access and retry.','اسمح باستخدام الميكروفون وحاول مجددًا.')
          :event.code==='too-short'
          ?t('Record for at least one second.','سجّل ثانية على الأقل.')
          :t('The microphone did not capture audio. Close any active call and try again.','الميكروفون ما سجّل صوت. سكّر أي مكالمة مفتوحة وحاول مرة ثانية.'));
      }
    }
  }
  return <View style={{gap:8}}>
    {media.length>0&&<View style={{flexDirection:row,flexWrap:'wrap',gap:5}}>
      {media.map((item,index)=>compact?<Pressable key={item.id} accessibilityRole="button" disabled={disabled||busy||record}
        accessibilityLabel={t('Remove','إزالة')+' '+labelFor(item.mime,t)+' '+(index+1)}
        onPress={()=>onChange(media.filter(other=>other.id!==item.id))}
        style={{minHeight:36,paddingHorizontal:9,gap:6,flexDirection:row,alignItems:'center',borderRadius:14,
          borderColor:border,borderWidth:1,backgroundColor:soft}}>
        <Text style={{color:ink,fontSize:12}}>{labelFor(item.mime,t)}</Text>
        <Ionicons name="close" color={muted} size={15}/>
      </Pressable>:<MechanicButton key={item.id} secondary disabled={disabled||busy||record}
        label={t('Remove','إزالة')+' '+labelFor(item.mime,t)+' '+(index+1)} onPress={()=>onChange(media.filter(other=>other.id!==item.id))}/>)}
    </View>}
    {record?<View style={{gap:8}}>
      <ConsultationVoiceCapture command={command} label={t('Live audio waveform','الموجة الصوتية المباشرة')} onEvent={onEvent}/>
      {recording&&<View style={{flexDirection:row,alignItems:'center',gap:8}}>
        <View style={{width:8,height:8,borderRadius:4,backgroundColor:'#BC544B'}}/>
        <Text style={{color:ink,fontSize:13,fontVariant:['tabular-nums']}}>
          {t('Recording','جارٍ التسجيل')} · {Math.floor(elapsed/60)}:{String(elapsed%60).padStart(2,'0')}
        </Text>
      </View>}
      <MechanicButton label={recording?t('Stop and attach recording','أوقف التسجيل وأرفقه'):t('Starting microphone…','جارٍ تشغيل الميكروفون…')}
        disabled={!recording} onPress={()=>setCommand({action:'record-stop'})}/>
      <MechanicButton secondary label={t('Discard recording','تجاهل التسجيل')} onPress={()=>{
        if(recording)setCommand({action:'record-cancel'});else{setRecord(false);active.current=false;}
      }}/>
    </View>:compact?<View style={{direction:'ltr',flexDirection:row,alignItems:'flex-end',gap:4}}>
      <ConsultationAction variant="quiet" icon={busy?'hourglass-outline':'add-outline'}
        label={t('Attach a file','أرفق ملفًا')}
        disabled={disabled||busy||media.length>=3} onPress={()=>void pick()}/>
      {children}
      {allowRecording&&<ConsultationAction variant="quiet" icon="mic-outline" label={t('Record voice or vehicle sound','سجّل صوتك أو صوت المركبة')}
        disabled={disabled||busy||!!pendingVoice||media.length>=3} onPress={()=>void openRecorder()}/>}
    </View>:media.length<3&&<>
      <MechanicButton secondary busy={busy} disabled={disabled} label={t('Attach a file','أرفق ملفًا')} onPress={()=>void pick()}/>
      {allowRecording&&<MechanicButton secondary disabled={disabled||busy} label={t('Record voice or vehicle sound','سجّل صوتك أو صوت المركبة')} onPress={()=>void openRecorder()}/>}
    </>}
    {!!error&&<MechanicNote error>{error}</MechanicNote>}
    {permissionHelp&&<MechanicButton secondary label={t('Open microphone settings','افتح إعدادات الميكروفون')}
      onPress={()=>void Linking.openSettings().catch(()=>{})}/>}
    {!!pendingVoice&&!busy&&<View style={{flexDirection:row,flexWrap:'wrap',gap:6}}>
      <MechanicButton label={t('Retry attaching audio','أعد إرفاق التسجيل')} disabled={disabled||media.length>=3} onPress={()=>{
        if(active.current)return;
        active.current=true;void attachVoice(pendingVoice);
      }}/>
      <MechanicButton secondary label={t('Discard recording','تجاهل التسجيل')}
        onPress={()=>{setPendingVoice(null);setError('');}}/>
    </View>}
  </View>;
}

function MediaPlayer({uri,video}:{uri:string;video:boolean}){
  const player=useVideoPlayer(uri);
  return <VideoView player={player} nativeControls style={{height:video?190:78,width:'100%'}}/>;
}
async function openDocument(content:Upload,title:string){
  if(typeof document!=='undefined'){
    const bytes=Uint8Array.from(atob(content.base64),char=>char.charCodeAt(0));
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
    const link=document.createElement('a');
    link.href=url;link.download='MOTEXA.pdf';
    document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
    return;
  }
  const file=new File(Paths.cache,'motexa-'+consultationKey()+'.pdf');
  try{
    if(!await isAvailableAsync())throw Error('share-unavailable');
    file.create();
    file.write(content.base64,{encoding:'base64'});
    await shareAsync(file.uri,{mimeType:'application/pdf',UTI:'com.adobe.pdf',dialogTitle:title});
  }finally{if(file.exists)file.delete();}
}

function mediaUri(content:Upload){
  if(content.mime.startsWith('image/'))return {uri:'data:'+content.mime+';base64,'+content.base64,dispose:()=>{}};
  if(typeof document!=='undefined'){
    const bytes=Uint8Array.from(atob(content.base64),char=>char.charCodeAt(0));
    const uri=URL.createObjectURL(new Blob([bytes],{type:content.mime}));
    return {uri,dispose:()=>URL.revokeObjectURL(uri)};
  }
  const extension=Object.entries(types).find(([,mime])=>mime===content.mime)?.[0]??(content.mime.startsWith('audio/webm')?'webm':'mp4');
  const file=new File(Paths.cache,'consultation-'+consultationKey()+'.'+extension);
  file.create();
  file.write(content.base64,{encoding:'base64'});
  return {uri:file.uri,dispose:()=>{if(file.exists)file.delete();}};
}

export function ConsultationAttachment({path,media,compact=false,preview=false}:{path:string;media:Media;compact?:boolean;preview?:boolean}){
  const {t,row,ink,soft,border,bronze}=useMechanicTheme();
  const [uri,setUri]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const dispose=useRef<()=>void>(()=>{});
  const alive=useRef(true);
  useEffect(()=>{
    alive.current=true;
    return()=>{alive.current=false;dispose.current();};
  },[]);
  const label=labelFor(media.mime,t);
  const opening=useRef(false);
  const open=useCallback(async()=>{
    if(opening.current)return;
    opening.current=true;setBusy(true);setError('');
    try{
      const content=await mechanicApi<Upload>(path);
      if(!alive.current)return;
      if(content.mime==='application/pdf'){await openDocument(content,t('Open PDF','افتح ملف PDF'));return;}
      const item=mediaUri(content);
      dispose.current=item.dispose;setUri(item.uri);
    }catch(e){if(alive.current)setError(e instanceof Error&&e.message==='share-unavailable'
      ?t('Opening PDF files is unavailable on this device.','فتح ملفات PDF غير متاح على هذا الجهاز.')
      :mobileError(e,t));}
    finally{opening.current=false;if(alive.current)setBusy(false);}
  },[path,t]);
  useEffect(()=>{
    if(!preview||!media.mime.startsWith('image/'))return;
    const timer=setTimeout(()=>void open(),0);
    return()=>clearTimeout(timer);
    // Fetch each authorized preview once. A failed preview can be retried explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[preview,media.id,media.mime,path]);
  if(uri)return media.mime.startsWith('image/')?<Image source={{uri}} accessibilityLabel={label} resizeMode="contain"
    style={{height:compact?152:156,width:'100%',borderRadius:12}}/>:<MediaPlayer uri={uri} video={media.mime.startsWith('video/')}/>;
  const caption=label+(media.duration?' · '+Math.ceil(media.duration)+' '+t('sec','ث'):'');
  return <View style={{gap:6}}>
    {compact?<Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={()=>void open()}
      style={{minHeight:46,paddingHorizontal:9,borderRadius:14,borderColor:border,borderWidth:1,backgroundColor:soft,
        flexDirection:row,gap:8,alignItems:'center'}}>
      <Ionicons name={media.mime==='application/pdf'?'document-text-outline':media.mime.startsWith('image/')?'image-outline':'play-circle-outline'} color={bronze} size={24}/>
      <Text style={{color:ink,fontSize:12,flex:1}}>{busy?t('Loading…','جارٍ التحميل…'):caption}</Text>
    </Pressable>:<MechanicButton secondary busy={busy} label={caption} onPress={()=>void open()}/>}
    {!!error&&<MechanicNote error>{error}</MechanicNote>}
  </View>;
}
