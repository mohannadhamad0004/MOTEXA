import {useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {MechanicButton,MechanicField,MechanicNote,useMechanicTheme} from './MechanicUI';
import {OwnerLine} from './OwnerUI';
import {ServiceJourneyHeading,ServiceJourneyPanel,ServiceJourneySteps} from './ServiceJourneyPanel';
import {mechanicApi} from './mechanic-api';
import {mobileError} from './mobile-service-api';

type Repair={stage:string;diagnosis:string|null;proposal:string|null;progress:number;progressNote:string|null};
type Detail={supported:boolean;repair:Repair|null;status:string;version:number;arrived?:boolean};
const labels:Record<string,[string,string]>={
 DIAGNOSING:['Inspection in progress','جارٍ الفحص'],
 AWAITING_APPROVAL:['Waiting for your approval','بانتظار الموافقة'],
 APPROVED:['Work approved','تمت الموافقة على العمل'],
 REPAIRING:['Repair in progress','جارٍ الإصلاح'],
 AWAITING_COMPLETION:['Waiting for completion confirmation','بانتظار تأكيد الإنجاز'],
 COMPLETED:['Workshop service complete','اكتملت خدمة الورشة'],
 REJECTED:['Repair proposal declined','رُفض مقترح الإصلاح'],
};
export default function WorkshopRepairPanel({id,mechanic,onUpdated,onSupported}:{
 id:string;mechanic:boolean;onUpdated?:()=>void;onSupported?:(supported:boolean)=>void;
}){
 const {t}=useMechanicTheme();
 const [view,setView]=useState<Detail|null>(null),[offline,setOffline]=useState(false),[busy,setBusy]=useState(false);
 const [diagnosis,setDiagnosis]=useState(''),[proposal,setProposal]=useState(''),[progress,setProgress]=useState(''),[note,setNote]=useState('');
 const [error,setError]=useState(''),[revision,setRevision]=useState(0),[confirm,setConfirm]=useState('');
 const operating=useRef(false),changes=useRef(onUpdated),support=useRef(onSupported),lastVersion=useRef<number|null>(null);
 const path='/api/service-requests/'+encodeURIComponent(id)+'/repair';
 useEffect(()=>{changes.current=onUpdated;support.current=onSupported;},[onUpdated,onSupported]);
 useEffect(()=>{
  let alive=true,fetching=false;
  async function sync(){
   if(fetching||operating.current||AppState.currentState==='background')return;
   fetching=true;
   try{
    const next=await mechanicApi<Detail>(path);
    if(alive&&!operating.current){
     setView(next);setOffline(false);
     support.current?.(next.supported&&(!!next.repair||next.status==='ACCEPTED'));
     if(lastVersion.current!==null&&lastVersion.current!==next.version)changes.current?.();
     lastVersion.current=next.version;
    }
   }catch{if(alive)setOffline(true);}
   finally{fetching=false;}
  }
  void sync();
  const timer=setInterval(()=>void sync(),5000);
  return()=>{alive=false;clearInterval(timer);};
 },[path,revision]);
 async function act(action:string,values:Record<string,unknown>={}){
  if(!view||operating.current)return;
  operating.current=true;setError('');setBusy(true);
  try{
   const result=await mechanicApi<Detail>(path,'POST',{action,version:view.version,...values});
   setView(result);lastVersion.current=result.version;support.current?.(!!result.repair);
   setConfirm('');setProgress('');setNote('');changes.current?.();
  }catch(e){setError(mobileError(e,t));}
  finally{operating.current=false;setBusy(false);setRevision(value=>value+1);}
 }
 if(offline&&!view)return <MechanicNote error>{t('Repair updates disconnected. Retrying…','انقطع اتصال تحديثات الإصلاح. جارٍ إعادة المحاولة…')}</MechanicNote>;
 if(!view?.supported)return null;
 const repair=view.repair;
 if(!repair&&view.status!=='ACCEPTED')return null;
 const stage=repair?.stage;
 const progressIndex=stage==='COMPLETED'?3:stage==='REPAIRING'||stage==='AWAITING_COMPLETION'?2:
  stage==='AWAITING_APPROVAL'||stage==='APPROVED'?1:0;
 const disabled=busy||offline;
 return <ServiceJourneyPanel padding={13}>
   <ServiceJourneyHeading icon="construct-outline" title={t('Workshop inspection and repair','فحص وإصلاح الورشة')}
    subtitle={stage&&labels[stage]?t(...labels[stage]):t('Awaiting vehicle arrival','بانتظار وصول المركبة')}/>
   {stage!=='REJECTED'&&<ServiceJourneySteps current={progressIndex} steps={[
    t('Inspection','الفحص'),t('Approval','الموافقة'),t('Repair','الإصلاح'),t('Complete','الإنجاز'),
   ]}/>}
   {offline&&<MechanicNote error>{t('Repair updates disconnected. Retrying…','انقطع اتصال تحديثات الإصلاح. جارٍ إعادة المحاولة…')}</MechanicNote>}
   {!repair&&mechanic&&<MechanicButton busy={busy} disabled={disabled}
     label={view.arrived?t('Begin inspection','ابدأ الفحص'):t('Confirm arrival and begin inspection','أكّد الوصول وابدأ الفحص')}
     onPress={()=>view.arrived?void act('BEGIN'):setConfirm('BEGIN')}/>}
   {mechanic&&stage==='DIAGNOSING'&&<>
    <MechanicField label={t('Diagnosis','التشخيص')} value={diagnosis} onChangeText={setDiagnosis} maxLength={2000} multiline/>
    <MechanicField label={t('Proposed repair','الإصلاح المقترح')} value={proposal} onChangeText={setProposal} maxLength={2000} multiline/>
    <MechanicButton busy={busy} disabled={disabled||diagnosis.trim().length<5||proposal.trim().length<5}
     label={t('Send repair proposal','أرسل مقترح الإصلاح')} onPress={()=>void act('PROPOSE',{diagnosis,proposal})}/>
   </>}
   {!!repair?.diagnosis&&<OwnerLine label={t('Diagnosis','التشخيص')} value={repair.diagnosis}/>}
   {!!repair?.proposal&&<OwnerLine label={t('Proposed repair','الإصلاح المقترح')} value={repair.proposal}/>}
   {!mechanic&&stage==='AWAITING_APPROVAL'&&<>
    <MechanicButton busy={busy} disabled={disabled} label={t('Approve repair','وافق على الإصلاح')} onPress={()=>void act('APPROVE')}/>
    <MechanicButton secondary disabled={disabled} label={t('Decline proposed repair','ارفض الإصلاح المقترح')} onPress={()=>setConfirm('REJECT')}/>
   </>}
   {mechanic&&stage==='APPROVED'&&<MechanicButton busy={busy} disabled={disabled} label={t('Start approved repair','ابدأ الإصلاح الموافق عليه')} onPress={()=>void act('START_REPAIR')}/>}
   {repair&&['REPAIRING','AWAITING_COMPLETION','COMPLETED'].includes(repair.stage)&&<OwnerLine label={t('Repair progress','تقدم الإصلاح')} value={repair.progress+'%'}/>}
   {!!repair?.progressNote&&<OwnerLine label={t('Latest update','آخر تحديث')} value={repair.progressNote}/>}
   {mechanic&&stage==='REPAIRING'&&<>
    <MechanicField label={t('Progress percentage (0–99)','نسبة التقدم (٠–٩٩)')} value={progress} onChangeText={setProgress} maxLength={2} keyboardType="number-pad"/>
    <MechanicField label={t('Progress note','ملاحظة التقدم')} value={note} onChangeText={setNote} maxLength={500}/>
    <MechanicButton secondary disabled={disabled||!/^\d{1,2}$/.test(progress)||Number(progress)<(repair?.progress??0)||note.trim().length<2}
      label={t('Update progress','حدّث التقدم')} onPress={()=>void act('PROGRESS',{progress:Number(progress),progressNote:note})}/>
    <MechanicButton busy={busy} disabled={disabled} label={t('Mark repair finished','سجل انتهاء الإصلاح')} onPress={()=>void act('FINISH')}/>
   </>}
   {!mechanic&&stage==='AWAITING_COMPLETION'&&<MechanicButton busy={busy} disabled={disabled} label={t('Confirm completion','أكّد اكتمال الخدمة')} onPress={()=>setConfirm('CONFIRM')}/>}
   {!!confirm&&<>
    <MechanicNote>{confirm==='BEGIN'?t('Confirm that the vehicle is physically at your workshop.','أكّد أن المركبة وصلت فعليًا إلى ورشتك.'):
     confirm==='REJECT'?t('Declining will close this workshop repair.','سيؤدي الرفض إلى إغلاق إصلاح الورشة.'):t('Confirm that the repair is finished.','أكّد انتهاء الإصلاح.')}</MechanicNote>
    <MechanicButton busy={busy} disabled={disabled} label={t('Confirm','تأكيد')} onPress={()=>void act(confirm,confirm==='BEGIN'?{confirmArrival:true}:{})}/>
    <MechanicButton secondary disabled={busy} label={t('Go back','رجوع')} onPress={()=>setConfirm('')}/>
   </>}
   {!!error&&<MechanicNote error>{error}</MechanicNote>}
 </ServiceJourneyPanel>;
}
