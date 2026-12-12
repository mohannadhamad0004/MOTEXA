import {useRef,useState} from 'react';
import {Linking,Platform,Pressable,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text} from './MotexaVisual';
import {OwnerButton} from './OwnerControls';
import {MechanicNote,useMechanicTheme} from './MechanicUI';
import {mechanicApi,MechanicApiError} from './mechanic-api';
import {mobileError} from './mobile-service-api';
import {consultations} from './consultation-api';

export const communityBase=consultations+'/community';

async function expertWhatsAppUrl(expertId:string,body:Record<string,unknown>){
 const result=await mechanicApi<{url:string}>(communityBase+'/experts/'+encodeURIComponent(expertId)+'/whatsapp','POST',body);
 if(!/^https:\/\/wa\.me\/[1-9]\d{7,14}(?:\?text=[^#]*)?$/.test(result.url))throw Error('Invalid WhatsApp link.');
 return result.url;
}

async function openWhatsApp(url:string){
 if(Platform.OS==='web'){
  window.location.assign(url);
  return;
 }
 const [number,query]=url.slice('https://wa.me/'.length).split('?',2);
 const nativeUrl='whatsapp://send?phone='+number+(query?'&'+query:'');
 try{
  await Linking.openURL(nativeUrl);
 }catch{
  await Linking.openURL(url);
 }
}

export function ExpertWhatsAppAction({name,expertId}:{name:string;expertId:string}){
 const m=useMechanicTheme(),{t}=m;
 const pending=useRef(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const [browserUrl,setBrowserUrl]=useState('');
 const linkError=t('Could not open WhatsApp on this device.','تعذّر فتح واتساب على هذا الجهاز.');
 async function open(){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError('');setBrowserUrl('');
  try{
   const message=t('Hello, I have a question about my vehicle. Can you help?',
    'مرحبًا، عندي سؤال بخصوص سيارتي. ممكن تساعدني؟');
   const url=await expertWhatsAppUrl(expertId,{message,shareMessage:true});
   if(Platform.OS!=='web')setBrowserUrl(url);
   await openWhatsApp(url);
  }catch(failure){
   setError(failure instanceof MechanicApiError?mobileError(failure,t):linkError);
  }
  finally{pending.current=false;setBusy(false);}
 }
 return <View style={{gap:5}}>
  <Pressable accessibilityRole="button" accessibilityState={{busy,disabled:busy}} disabled={busy}
    onPress={()=>void open()} style={({pressed})=>({minHeight:44,borderRadius:13,borderWidth:1,
      borderColor:m.dark?'#426857':'#9BBDAA',backgroundColor:m.dark?'#223D32':'#EAF4ED',
      flexDirection:m.row,alignItems:'center',justifyContent:'center',gap:8,paddingHorizontal:10,paddingVertical:7,
      opacity:busy||pressed?.7:1})}>
    <Ionicons name="logo-whatsapp" size={18} color={m.dark?'#9DDEB8':'#235D42'}/>
    <Text style={{flexShrink:1,textAlign:'center',color:m.dark?'#C8EBD4':'#174831',fontWeight:'700',fontSize:13,lineHeight:21}}>
      {busy?t('Opening WhatsApp…','جارٍ فتح واتساب…'):t('Ask '+name+' on WhatsApp','اسأل '+name+' على واتساب')}
    </Text>
  </Pressable>
  {!!browserUrl&&!busy&&<OwnerButton compact secondary label={t('Open WhatsApp link in browser','افتح رابط واتساب بالمتصفح')}
    onPress={()=>void Linking.openURL(browserUrl).catch(()=>setError(linkError))}/>}
  {!!error&&<MechanicNote error>{error}</MechanicNote>}
 </View>;
}

export function ExpertWhatsApp({expertId}:{expertId:string}){
 const {t}=useMechanicTheme();
 const [expanded,setExpanded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [url,setUrl]=useState('');
 const message=t('Hello, I found your profile on MOTEXA Expert Community. Are you available for a vehicle consultation?',
  'مرحبًا، وجدت ملفك في مجتمع خبراء موتكسا. هل أنت متاح لاستشارة حول مركبتي؟');
 async function prepare(prefill:boolean){
  if(busy)return;
  setBusy(true);setError('');
  try{
   setUrl(await expertWhatsAppUrl(expertId,prefill?{message,shareMessage:true}:{}));
  }catch(e){setError(mobileError(e,t));}
  finally{setBusy(false);}
 }
 function close(){setExpanded(false);setError('');setUrl('');}
 return <View style={{gap:7}}>
  {!expanded?<OwnerButton secondary compact label={t('WhatsApp','واتساب')} onPress={()=>setExpanded(true)}/>
   :<>
    <MechanicNote>{t('WhatsApp opens outside MOTEXA. Messages stay in WhatsApp.','يفتح واتساب خارج موتكسا. تبقى الرسائل في واتساب.')}</MechanicNote>
    {!url?<>
     <MechanicNote>{message}</MechanicNote>
     <OwnerButton secondary busy={busy} label={t('Use this message','استخدم هذه الرسالة')} onPress={()=>void prepare(true)}/>
     <OwnerButton secondary disabled={busy} label={t('Continue without a message','تابع دون رسالة')} onPress={()=>void prepare(false)}/>
    </>:<OwnerButton compact label={t('Open WhatsApp','افتح واتساب')} onPress={()=>void openWhatsApp(url)
      .then(close).catch(()=>setError(t('Could not open WhatsApp.','تعذّر فتح واتساب.')))}/>}
    {!!error&&<MechanicNote error>{error}</MechanicNote>}
    <OwnerButton secondary disabled={busy} label={t('Cancel','إلغاء')} onPress={close}/>
   </>}
 </View>;
}

