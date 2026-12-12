import {useEffect,useRef,useState} from 'react';
import {Image,View} from 'react-native';
import * as Picker from 'expo-document-picker';
import {File,Paths} from 'expo-file-system';
import {VideoView,useVideoPlayer} from 'expo-video';
import {MechanicButton,MechanicNote,useMechanicTheme} from './MechanicUI';
import {mechanicApi} from './mechanic-api';
import {mobileError} from './mobile-service-api';
import {consultationKey,consultations,type Media,type Upload} from './consultation-api';
import ConsultationPeer from './ConsultationPeer';
import type {PeerCommand,PeerEvent} from './consultation-peer';
import {allowConsultationCapture} from './consultation-permissions';

const types:Record<string,string>={
 jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',mp4:'video/mp4',mov:'video/quicktime',
 m4a:'audio/x-m4a',wav:'audio/wav',mp3:'audio/mpeg',aac:'audio/aac',ogg:'audio/ogg',webm:'video/webm',
};
const max=5*1024*1024;
const labelFor=(mime:string,t:(en:string,ar:string)=>string)=>mime.startsWith('image')
  ?t('Photo','صورة'):mime.startsWith('video')?t('Video','فيديو'):t('Audio recording','تسجيل صوتي');

async function chooseMedia(photoOnly=false){
  const result=await Picker.getDocumentAsync({type:photoOnly?['image/jpeg','image/png','image/webp']:
    ['image/jpeg','image/png','image/webp','video/*','audio/*'],copyToCacheDirectory:true,base64:false});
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

export function MediaComposer({media,onChange,disabled,allowRecording=true}:{
  media:Media[];onChange:(media:Media[])=>void;disabled?:boolean;allowRecording?:boolean;
}){
  const {t}=useMechanicTheme();
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [record,setRecord]=useState(false),[recording,setRecording]=useState(false);
  const [command,setCommand]=useState<PeerCommand|null>(null);
  const active=useRef(false);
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
    if(active.current||disabled)return;
    active.current=true;setError('');
    try {
      if(!(await allowConsultationCapture(false)))throw Error('permission');
      setCommand(null);setRecord(true);
    }catch{active.current=false;setError(t('Allow microphone access and retry.','اسمح باستخدام الميكروفون وحاول مجددًا.'));}
  }
  async function onEvent(event:PeerEvent){
    if(event.event==='ready')setCommand({action:'record-start'});
    if(event.event==='recording')setRecording(true);
    if(event.event==='recorded'&&typeof event.mime==='string'&&typeof event.base64==='string'){
      setRecord(false);setRecording(false);setBusy(true);
      try{await upload({mime:event.mime,base64:event.base64});}
      catch(e){setError(mobileError(e,t));}
      finally{setBusy(false);active.current=false;}
    }
    if(event.event==='record-cancelled'||event.event==='error'){
      setRecord(false);setRecording(false);active.current=false;
      if(event.event==='error')setError(event.code==='permission'
        ?t('Allow microphone access and retry.','اسمح باستخدام الميكروفون وحاول مجددًا.')
        :t('Recording is unavailable on this device. Attach a saved audio file.','التسجيل غير متاح على هذا الجهاز. أرفق ملفًا صوتيًا محفوظًا.'));
    }
  }
  return <View style={{gap:8}}>
    {media.map((item,index)=><MechanicButton key={item.id} secondary disabled={disabled||busy||record}
      label={t('Remove','إزالة')+' '+labelFor(item.mime,t)+' '+(index+1)} onPress={()=>onChange(media.filter(other=>other.id!==item.id))}/>)}
    {record?<View style={{gap:8}}>
      <ConsultationPeer command={command} label={t('Live audio waveform','الموجة الصوتية المباشرة')} onEvent={event=>void onEvent(event)}/>
      <MechanicButton label={recording?t('Keep recording','احفظ التسجيل'):t('Starting microphone…','جارٍ تشغيل الميكروفون…')}
        disabled={!recording} onPress={()=>setCommand({action:'record-stop'})}/>
      <MechanicButton secondary label={t('Discard recording','تجاهل التسجيل')} onPress={()=>{
        if(recording)setCommand({action:'record-cancel'});else{setRecord(false);active.current=false;}
      }}/>
    </View>:media.length<3&&<>
      <MechanicButton secondary busy={busy} disabled={disabled} label={t('Attach photo, video or audio','أرفق صورة أو فيديو أو صوتًا')} onPress={()=>void pick()}/>
      {allowRecording&&<MechanicButton secondary disabled={disabled||busy} label={t('Record voice or vehicle sound','سجّل صوتك أو صوت المركبة')} onPress={()=>void openRecorder()}/>}
    </>}
    {!!error&&<MechanicNote error>{error}</MechanicNote>}
  </View>;
}

function MediaPlayer({uri,video}:{uri:string;video:boolean}){
  const player=useVideoPlayer(uri);
  return <VideoView player={player} nativeControls style={{height:video?190:78,width:'100%'}}/>;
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

export function ConsultationAttachment({path,media}:{path:string;media:Media}){
  const {t}=useMechanicTheme();
  const [uri,setUri]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const dispose=useRef<()=>void>(()=>{});
  const alive=useRef(true);
  useEffect(()=>{
    alive.current=true;
    return()=>{alive.current=false;dispose.current();};
  },[]);
  const label=labelFor(media.mime,t);
  async function open(){
    if(busy)return;
    setBusy(true);setError('');
    try{
      const content=await mechanicApi<Upload>(path);
      if(!alive.current)return;
      const item=mediaUri(content);
      dispose.current=item.dispose;setUri(item.uri);
    }catch(e){if(alive.current)setError(mobileError(e,t));}
    finally{if(alive.current)setBusy(false);}
  }
  if(uri)return media.mime.startsWith('image/')?<Image source={{uri}} accessibilityLabel={label} resizeMode="contain"
    style={{height:156,width:'100%',borderRadius:12}}/>:<MediaPlayer uri={uri} video={media.mime.startsWith('video/')}/>;
  return <View style={{gap:6}}>
    <MechanicButton secondary busy={busy} label={label+(media.duration?' · '+Math.ceil(media.duration)+' '+t('sec','ث'):'')} onPress={()=>void open()}/>
    {!!error&&<MechanicNote error>{error}</MechanicNote>}
  </View>;
}
