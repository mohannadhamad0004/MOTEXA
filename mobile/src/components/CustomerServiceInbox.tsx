import {useEffect,useRef,useState} from 'react';
import {AppState,View} from 'react-native';
import {MechanicButton,MechanicNote,useMechanicTheme} from './MechanicUI';
import {Text} from './MotexaVisual';
import {WorkspaceSheet} from './MechanicWorkspaceUI';
import {mechanicApi} from './mechanic-api';
import {mobileNoticeLabel} from './mobile-service-api';

type Notice={id:string;kind:string;title:string;body:string;createdAt:string;readAt:string|null};
type Inbox={notifications:Notice[];unread:number};

export default function CustomerServiceInbox(){
 const {t,ink,muted,align,ar,border}=useMechanicTheme();
 const [open,setOpen]=useState(false),[data,setData]=useState<Inbox|null>(null),[error,setError]=useState(false);
 const [working,setWorking]=useState('');
 const busy=useRef(false);
 const path='/api/customer/notifications';
 useEffect(()=>{
  let live=true,running=false;
  async function refresh(){
   if(running||busy.current||AppState.currentState==='background')return;
   running=true;
   try{const result=await mechanicApi<Inbox>(path);if(live&&!busy.current){setData(result);setError(false);}}
   catch{if(live)setError(true);}
   finally{running=false;}
  }
  void refresh();
  const timer=setInterval(()=>void refresh(),open?5000:15000);
  return()=>{live=false;clearInterval(timer);};
 },[open]);
 async function read(id:string){
  if(busy.current)return;
  busy.current=true;setWorking(id);setError(false);
  try {
   await mechanicApi(path+'/'+encodeURIComponent(id)+'/read','POST');
   setData(await mechanicApi<Inbox>(path));
  }catch{setError(true);}
  finally{busy.current=false;setWorking('');}
 }
 const headline=(notice:Notice)=>{
  if(notice.kind.startsWith('MOBILE_SERVICE_'))return mobileNoticeLabel(notice.kind,t);
  const labels:Record<string,[string,string]>={
   SERVICE_REQUEST_MESSAGE:['New workshop message','رسالة ورشة جديدة'],
   SERVICE_REQUEST_EXPIRED:['Workshop request expired','انتهت مهلة طلب الورشة'],
   CONSULTATION_COMMUNITY_EXPERT_REPLY:['An expert replied to your question','ردّ خبير على سؤالك'],
   CONSULTATION_COMMUNITY_EXPERT_ANSWER:['An expert answered your follow-up','أجاب خبير عن سؤال متابعتك'],
   CONSULTATION_ACCEPTED:['A specialist accepted your invitation','وافق مختص على دعوتك'],
   CONSULTATION_COMPLETED:['Consultation report ready','تقرير الاستشارة جاهز'],
   CONSULTATION_MESSAGE:['New consultation message','رسالة استشارة جديدة'],
   CONSULTATION_RINGING:['Incoming consultation call','مكالمة استشارة واردة'],
   CONSULTATION_MISSED:['Missed consultation call','مكالمة استشارة فائتة'],
  };
  return labels[notice.kind]?t(...labels[notice.kind]):t('Service update','تحديث الخدمة');
 };
 return <>
  <MechanicButton secondary label={t('Notifications','الإشعارات')+(data?.unread?' · '+data.unread:'')} onPress={()=>setOpen(true)}/>
  <WorkspaceSheet visible={open} title={t('Service notifications','إشعارات الخدمة')} onClose={()=>setOpen(false)}>
   {error&&<MechanicNote error>{t('Could not refresh notifications. Retrying…','تعذّر تحديث الإشعارات. جارٍ إعادة المحاولة…')}</MechanicNote>}
   {!data&&!error&&<MechanicNote>{t('Loading notifications…','جارٍ تحميل الإشعارات…')}</MechanicNote>}
   {data&&!data.notifications.length&&<MechanicNote>{t('No notifications yet.','لا توجد إشعارات بعد.')}</MechanicNote>}
   {data?.notifications.map(notice=><View key={notice.id} style={{gap:7,paddingBottom:12,borderBottomWidth:1,borderColor:border}}>
     <Text style={{color:ink,textAlign:align,fontWeight:notice.readAt?'400':'700'}}>{headline(notice)}</Text>
     <Text style={{color:muted,textAlign:align}}>{new Date(notice.createdAt).toLocaleString(ar?'ar':'en')}</Text>
     {!notice.readAt&&<MechanicButton secondary busy={working===notice.id} disabled={!!working}
       label={t('Mark as read','علّم كمقروء')} onPress={()=>void read(notice.id)}/>}
   </View>)}
  </WorkspaceSheet>
 </>;
}
