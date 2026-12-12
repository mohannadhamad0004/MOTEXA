import {useState} from 'react';
import {View} from 'react-native';
import {MechanicButton,MechanicNote,useMechanicTheme} from './MechanicUI';
import {mechanicApi} from './mechanic-api';
import {mobileError} from './mobile-service-api';
import {consultations,mediaPath,type Media,type Report} from './consultation-api';
import {ConsultationAttachment} from './ConsultationMedia';
import {ReportView} from './ConsultationReport';

export default function ConsultationHandoffContext({id}:{id:string}){
 const {t}=useMechanicTheme();
 const [context,setContext]=useState<{report:Report;attachments:Media[]}|null>(null);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[open,setOpen]=useState(false);
 const path=consultations+'/handoff/'+encodeURIComponent(id);
 async function toggle(){
  if(context){setOpen(value=>!value);return;}
  setBusy(true);setError('');
  try{
   const data=await mechanicApi<{context:NonNullable<typeof context>}>(path);
   setContext(data.context);setOpen(true);
  }catch(e){setError(mobileError(e,t));}
  finally{setBusy(false);}
 }
 return <View style={{gap:8}}>
  <MechanicButton secondary busy={busy} label={open?t('Hide shared report','أخفِ التقرير المشترك'):t('View shared consultation report','اعرض تقرير الاستشارة المشترك')} onPress={()=>void toggle()}/>
  {!!error&&<MechanicNote error>{error}</MechanicNote>}
  {open&&context&&<>
    <ReportView report={context.report}/>
    {context.attachments.map(media=><ConsultationAttachment key={media.id} media={media} path={mediaPath(path,media.id)}/>)}
  </>}
 </View>;
}
