import {useRef,useState} from 'react';
import {View} from 'react-native';
import {MechanicButton,MechanicField,MechanicNote,useMechanicTheme} from './MechanicUI';
import {OwnerLine} from './OwnerUI';
import WorkshopRepairPanel from './WorkshopRepairPanel';
import MobileServiceChat from './MobileServiceChat';
import {mechanicApi} from './mechanic-api';
import {mobileError} from './mobile-service-api';

type Review={rating:number;feedback:string};
export default function WorkshopRequestEngagement({id,status,review,mechanic=false,onUpdated,onRepairMode}:{
 id:string;status:string;review?:Review|null;mechanic?:boolean;onUpdated?:()=>void;onRepairMode?:(enabled:boolean)=>void;
}){
 const {t}=useMechanicTheme();
 const [chat,setChat]=useState(false),[rating,setRating]=useState(0),[feedback,setFeedback]=useState('');
 const [saved,setSaved]=useState<Review|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const sending=useRef(false);
 const path='/api/service-requests/'+encodeURIComponent(id);
 const writable=['ACCEPTED','IN_PROGRESS'].includes(status);
 const existing=saved??review;
 if(!writable&&status!=='COMPLETED'&&status!=='CANCELLED')return null;
 async function submit(){
  if(sending.current||!rating||feedback.trim().length<2)return;
  sending.current=true;setBusy(true);setError('');
  try {
   const data=await mechanicApi<{review:Review}>(path+'/review','POST',{rating,feedback});
   setSaved(data.review);onUpdated?.();
  }catch(e){setError(mobileError(e,t));onUpdated?.();}
  finally{setBusy(false);sending.current=false;}
 }
 return <View style={{gap:8}}>
   <WorkshopRepairPanel key={id} id={id} mechanic={mechanic} onUpdated={onUpdated} onSupported={onRepairMode}/>
   {(writable||status==='COMPLETED')&&<>
   <MechanicButton secondary label={chat?t('Close workshop messages','أغلق رسائل الورشة'):t('Workshop messages','رسائل الورشة')} onPress={()=>setChat(value=>!value)}/>
   {chat&&<MobileServiceChat id={id} path={path+'/messages'} mechanic={mechanic} writable={writable}/>}
   {existing?<OwnerLine label={t('Workshop review','تقييم الورشة')} value={existing.rating+'/5 · '+existing.feedback}/>
     :!mechanic&&status==='COMPLETED'&&<>
       <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
         {[1,2,3,4,5].map(value=><MechanicButton key={value} secondary={value!==rating}
           label={value+' / 5'} disabled={busy} onPress={()=>setRating(value)}/>)}
       </View>
       <MechanicField label={t('Visit feedback','مراجعة الزيارة')} value={feedback} onChangeText={setFeedback} editable={!busy} maxLength={1000} multiline/>
       <MechanicButton busy={busy} disabled={!rating||feedback.trim().length<2} label={t('Review workshop visit','قيّم زيارة الورشة')} onPress={()=>void submit()}/>
     </>}
   {!!error&&<MechanicNote error>{error}</MechanicNote>}
   </>}
 </View>;
}
