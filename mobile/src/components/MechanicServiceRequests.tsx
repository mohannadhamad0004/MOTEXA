import IntelligenceServiceReport from './IntelligenceServiceReport';
import MechanicIntelligenceFeedback from './MechanicIntelligenceFeedback';
import {ConsultationDetail} from './OnlineConsultationWorkspace';
import ConsultationHandoffContext from './ConsultationHandoffContext';
import MobileServiceDetail from './MobileServiceDetail';
import MobileMechanicAvailability from './MobileMechanicAvailability';
import {mobileStageLabels} from './mobile-service-api';
import type {useMobileMechanicTracking} from './useMobileMechanicTracking';
import WorkshopRequestEngagement from './WorkshopRequestEngagement';
import RequestIssuePhoto from './RequestIssuePhoto';
import {visitTimeLabel} from './workshop-visit-time';
import WorkshopLocationEditor from './WorkshopLocationEditor';
import WorkshopJourney from './WorkshopJourney';
import {useCallback,useRef,useState} from 'react';
import {useFocusEffect} from 'expo-router';
import {AppState,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text,HeroReveal} from './MotexaVisual';
import Pressable from './MotionPressable';
import {MechanicButton,MechanicField,MechanicNote,useMechanicTheme} from './MechanicUI';
import {WorkspaceSheet} from './MechanicWorkspaceUI';
import {JourneyState} from './design-system';
import MotexaDialog from './MotexaDialog';
import {mechanicApi,MechanicApiError} from './mechanic-api';

type RequestItem={id:string;responseExpiresAt?:string|null;workshopReview?:{rating:number;feedback:string}|null;consultation?:{id:string}|null;consultationHandoff?:{consultationId:string}|null;mobileWorkflow?:boolean;mobile?:{stage:string}|null;title:string;description:string;mode:string;vehicle:string;contactNumber:string;address:string;status:string;version:number;decisionNote:string|null;createdAt:string;preferredVisitAt?:string|null;issuePhotoUpdatedAt?:string|null;customer:{fullName:string}};
export type RequestFeed={requests:RequestItem[];counts:Record<string,number>;limit:number};
const requestStages={new:['NEW'],active:['ACCEPTED','IN_PROGRESS'],closed:['COMPLETED','DECLINED','CANCELLED','EXPIRED']};
export function useServiceRequests(enabled:boolean){
 const [data,setData]=useState<RequestFeed|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const pending=useRef(false);
 const load=useCallback(async(background=false)=>{
  if(!enabled||pending.current)return;pending.current=true;if(!background)setLoading(true);
  try{const result=await mechanicApi<RequestFeed>('/api/service-requests/mechanic');if(!Array.isArray(result.requests)||!result.counts||typeof result.counts!=='object')throw Error('Invalid service request response. Retry.');setData(result);setError('');return result;}catch(e){setError(e instanceof Error?e.message:'Could not load service requests.');}finally{pending.current=false;setLoading(false);}
 },[enabled]);
 useFocusEffect(useCallback(()=>{
  if(!enabled)return;
  void load();
  const timer=setInterval(()=>{if(AppState.currentState==='active'||AppState.currentState==null)void load(true);},5000);
  const subscription=AppState.addEventListener('change',state=>{if(state==='active')void load(true);});
  return ()=>{clearInterval(timer);subscription.remove();};
 },[enabled,load]));
 return {data:enabled?data:null,loading,error:enabled?error:'',load};
}
export default function MechanicServiceRequests({feed,tracking,onOpenConsultations}:{
 feed:ReturnType<typeof useServiceRequests>;tracking?:ReturnType<typeof useMobileMechanicTracking>;onOpenConsultations:()=>void;
}){
 const m=useMechanicTheme(),t=m.t,[filter,setFilter]=useState<keyof typeof requestStages>('new'),[selection,setSelected]=useState<RequestItem|null>(null),[action,setAction]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('');
 const [settingsOpen,setSettingsOpen]=useState(false);
 const latest=feed.data?.requests.find(row=>row.id===selection?.id);
 const selected=selection&&latest&&latest.version>=selection.version?latest:selection;
 const operating=useRef(false);
 const [legacyRequest,setLegacyRequest]=useState("");
 const stages:Record<string,[string,string]>={NEW:['New request','طلب جديد'],ACCEPTED:['Accepted','مقبول'],IN_PROGRESS:['In progress','قيد التنفيذ'],COMPLETED:['Completed','مكتمل'],DECLINED:['Declined','تم الاعتذار'],CANCELLED:['Cancelled','ملغى'],EXPIRED:['Expired','انتهت المهلة']};
 const status=(value:string)=>stages[value]?t(...stages[value]):value;
 const visible=feed.data?.requests.filter(r=>requestStages[filter].includes(r.status))??[];
 const number=new Intl.NumberFormat(m.ar?'ar':'en');
 const date=new Intl.DateTimeFormat(m.ar?'ar':'en',{dateStyle:'medium'});
 const filters=[
  {key:'new',label:t('New','الجديدة'),icon:'mail-unread-outline'},
  {key:'active',label:t('Active','الجارية'),icon:'pulse-outline'},
  {key:'closed',label:t('Closed','السابقة'),icon:'archive-outline'},
 ] as const;
 const text={fontSize:13,lineHeight:25,color:m.ink,textAlign:m.align},small={fontSize:11,lineHeight:23,color:m.muted,textAlign:m.align};
 async function perform(){if(!selected||operating.current)return;operating.current=true;setBusy(true);setError('');try{
  const result=await mechanicApi<{request:RequestItem}>('/api/service-requests/'+selected.id+'/action','POST',{action,version:selected.version,note});
  setAction('');setSelected(result.request);setSuccess(t('Request updated successfully.','تم تحديث الطلب بنجاح.'));await feed.load();
 }catch(e){setAction('');setError(e instanceof MechanicApiError&&e.code==='MECHANIC_BUSY'?t('Complete your current accepted or in-progress service first. This request remains waiting.','أكمل خدمتك المقبولة أو الجارية أولًا. هذا الطلب ما زال بانتظار الرد.'):e instanceof Error?e.message:t('Update failed. Retry.','تعذّر التحديث. حاول مجددًا.'));const current=await feed.load();const refreshed=current?.requests.find(r=>r.id===selected.id);if(refreshed)setSelected(refreshed);}finally{operating.current=false;setBusy(false);}}
 return <View style={{direction:'ltr',gap:13}}>
  <View accessibilityRole="tablist" style={{flexDirection:m.row,gap:6}}>
   {filters.map(({key,label,icon})=>{
    const selected=filter===key;
    const count=feed.data?requestStages[key].reduce((sum,status)=>sum+(feed.data?.counts[status]??0),0):undefined;
    const accent=selected?m.primaryInk:m.bronze;
    const ink=selected?m.primaryInk:m.ink;
    return <Pressable focusVisibleOnly key={key} accessibilityRole="tab"
     accessibilityLabel={count===undefined?label:label+' · '+number.format(count)}
     accessibilityState={{selected}} aria-selected={selected} onPress={()=>setFilter(key)}
     style={({pressed})=>({flex:1,minWidth:0,minHeight:82,padding:9,gap:5,borderRadius:15,borderWidth:1,
      borderColor:selected?m.primary:m.border,backgroundColor:selected?m.primary:pressed?m.soft:m.surface})}>
     <View style={{flexDirection:m.row,alignItems:'center',justifyContent:'space-between',gap:4}}>
      <Ionicons name={icon} size={16} color={accent}/>
      <Text style={{color:ink,fontSize:21,lineHeight:27,fontWeight:'700',flexShrink:1}}>{count===undefined?'—':number.format(count)}</Text>
     </View>
     <Text style={{color:ink,textAlign:m.align,fontSize:12,lineHeight:18,fontWeight:'600'}}>{label}</Text>
    </Pressable>;
   })}
  </View>
  {!!feed.error&&<JourneyState kind="error" title={t('Could not refresh requests','تعذّر تحديث الطلبات')} detail={feed.error}
    action={{label:t('Retry','أعد المحاولة'),onPress:()=>void feed.load()}}/>}
  {feed.loading&&!feed.data?<JourneyState kind="loading" title={t('Loading service requests…','جارٍ تحميل طلبات الخدمة…')}/>
    :!feed.error&&feed.data&&!visible.length?<JourneyState kind="empty" title={filter==='new'
      ?t('No new requests','لا توجد طلبات جديدة'):t('No requests in this section','لا توجد طلبات في هذا القسم')}/>:null}
  {visible.map((item,i)=>{
   const mode=item.mode==='WORKSHOP'?t('Workshop','الورشة'):item.mode==='ON_SITE'?t('Mobile service','خدمة ميدانية'):t('Online consultation','استشارة أونلاين');
   const currentStage=item.mobileWorkflow&&item.mobile&&mobileStageLabels[item.mobile.stage]?t(...mobileStageLabels[item.mobile.stage]):status(item.status);
   return <HeroReveal key={item.id} delay={Math.min(i*40,160)}>
    <Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={t('Open request: ','فتح الطلب: ')+item.title}
     onPress={()=>{setSelected(item);setLegacyRequest('');setNote('');setError('');setSuccess('');}}
     style={({pressed})=>({padding:12,borderRadius:18,borderWidth:1,borderColor:m.border,backgroundColor:pressed?m.soft:m.surface,gap:9})}>
     <View style={{flexDirection:m.row,alignItems:'center',flexWrap:'wrap',gap:7}}>
      <Ionicons name={item.mode==='WORKSHOP'?'storefront-outline':item.mode==='ON_SITE'?'navigate-outline':'headset-outline'} size={16} color={m.bronze}/>
      <Text style={{...small,color:m.ink,flexGrow:1,fontWeight:'600'}}>{mode}</Text>
      <Text style={{...small,lineHeight:19,paddingHorizontal:7,borderRadius:8,backgroundColor:m.soft}}>{currentStage}</Text>
     </View>
     <View style={{flexDirection:m.row,alignItems:'center',gap:10,borderTopWidth:1,borderColor:m.border,paddingTop:9}}>
      <View style={{flex:1,minWidth:0,gap:2}}>
       <Text style={{...text,fontSize:16,lineHeight:23,fontWeight:'700'}}>{item.title}</Text>
       <Text style={small}>{item.customer.fullName+' · '+item.vehicle}</Text>
       <Text style={{...small,lineHeight:17}}>{date.format(new Date(item.createdAt))}</Text>
      </View>
      <Ionicons name={m.ar?'chevron-back':'chevron-forward'} size={19} color={m.bronze}/>
     </View>
    </Pressable>
   </HeroReveal>;
  })}
  {!!feed.data&&feed.data.requests.length===feed.data.limit&&<Text style={small}>{t('Showing the latest 100 requests.','تظهر أحدث 100 طلب.')}</Text>}
  <View style={{flexDirection:m.row,flexWrap:'wrap',gap:8}}>
   <Pressable focusVisibleOnly accessibilityRole="button" testID="mechanic-requests-consultation-inbox" onPress={()=>onOpenConsultations()}
    style={({pressed})=>({flexGrow:1,minHeight:46,paddingHorizontal:10,borderRadius:13,
      borderWidth:1,borderColor:m.border,backgroundColor:pressed?m.soft:m.surface,flexDirection:m.row,alignItems:'center',gap:7})}>
    <Ionicons name="headset-outline" size={18} color={m.bronze}/>
    <Text style={{...text,flex:1,fontWeight:'700'}}>{t('Consultation inbox','وارد الاستشارات')}</Text>
    <Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={16} color={m.bronze}/>
   </Pressable>
   <Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={t('Refresh requests','تحديث الطلبات')}
    accessibilityState={{busy:feed.loading,disabled:feed.loading}} disabled={feed.loading} onPress={()=>void feed.load()}
    style={{minWidth:46,minHeight:46,alignItems:'center',justifyContent:'center',borderRadius:13,borderWidth:1,borderColor:m.border,opacity:feed.loading?.5:1}}>
    <Ionicons name="refresh-outline" size={20} color={m.bronze}/>
   </Pressable>
  </View>
  <Pressable focusVisibleOnly accessibilityRole="button" accessibilityState={{expanded:settingsOpen}}
   onPress={()=>setSettingsOpen(open=>!open)} style={{minHeight:44,flexDirection:m.row,alignItems:'center',gap:8}}>
   <Ionicons name="options-outline" size={18} color={m.muted}/>
   <Text style={{...text,flex:1}}>{t('Service settings','إعدادات الخدمة')}</Text>
   <Ionicons name={settingsOpen?'chevron-up':'chevron-down'} size={17} color={m.muted}/>
  </Pressable>
  {settingsOpen&&<View style={{gap:10}}>
   <WorkshopLocationEditor/>
   <MobileMechanicAvailability onChange={()=>void feed.load()}/>
  </View>}
  <WorkspaceSheet visible={!!selected} title={t('Service request','طلب الخدمة')} onClose={()=>{if(!busy){setSelected(null);setAction('');}}}>
   {selected?.consultation?<ConsultationDetail key={selected.consultation.id} id={selected.consultation.id} mechanic onChange={()=>void feed.load(true)}/>:selected?.mobileWorkflow?<MobileServiceDetail key={selected.id} id={selected.id} mechanic tracking={tracking} onChange={()=>void feed.load(true)}/>:selected&&<><Text style={{...text,fontSize:22,lineHeight:34,fontWeight:'600'}}>{selected.title}</Text><Text style={small}>{status(selected.status)}</Text><View style={{gap:14,paddingVertical:15,borderTopWidth:1,borderBottomWidth:1,borderColor:m.border}}>{[[t('Customer','العميل'),selected.customer.fullName],[t('Vehicle','السيارة'),selected.vehicle],[t('Contact number','رقم التواصل'),selected.contactNumber],[t('Service details','تفاصيل الخدمة'),selected.description],...(selected.preferredVisitAt?[[t('Preferred visit time','وقت الزيارة المفضّل'),visitTimeLabel(selected.preferredVisitAt,m.ar)]]:[]),...(selected.address?[[t('Service address','عنوان الخدمة'),selected.address]]:[]),...(selected.decisionNote?[[t('Decision note','ملاحظة القرار'),selected.decisionNote]]:[])].map(([label,value])=><View key={label} style={{gap:3}}><Text style={small}>{label}</Text><Text selectable style={text}>{value}</Text></View>)}</View>
   {!!error&&<MechanicNote error>{error}</MechanicNote>}{!!success&&<Text accessibilityLiveRegion="polite" style={{...small,color:m.ink,fontWeight:'600'}}>{success}</Text>}
   {selected.status==='NEW'&&<>{!!feed.data&&((feed.data.counts.ACCEPTED||0)+(feed.data.counts.IN_PROGRESS||0)>0)&&<MechanicNote>{t('Complete your current accepted or in-progress service first. This request remains waiting.','أكمل خدمتك المقبولة أو الجارية أولًا. هذا الطلب ما زال بانتظار الرد.')}</MechanicNote>}<MechanicButton disabled={!!feed.data&&((feed.data.counts.ACCEPTED||0)+(feed.data.counts.IN_PROGRESS||0)>0)} busy={busy} label={t('Accept request','قبول الطلب')} onPress={()=>setAction('ACCEPT')}/><MechanicField label={t('Reason if declining','سبب الاعتذار عند الرفض')} value={note} onChangeText={setNote} maxLength={500} multiline editable={!busy}/><MechanicButton secondary busy={busy} label={t('Decline request','الاعتذار عن الطلب')} onPress={()=>{if(note.trim().length<3){setError(t('Add a short reason before declining.','أضف سببًا مختصرًا قبل الاعتذار.'));return;}setAction('DECLINE');}}/></>}
   {!!selected.consultationHandoff&&["ACCEPTED","IN_PROGRESS","COMPLETED"].includes(selected.status)&&<ConsultationHandoffContext id={selected.id}/>}
   {selected.status==='NEW'&&selected.responseExpiresAt&&<Text style={small}>{t('Response deadline','مهلة الرد')+' · '+visitTimeLabel(selected.responseExpiresAt,m.ar)}</Text>}
   {selected.mode==='WORKSHOP'&&<WorkshopRequestEngagement id={selected.id} status={selected.status} review={selected.workshopReview} mechanic onUpdated={()=>void feed.load(true)}
     onRepairMode={enabled=>setLegacyRequest(enabled?"":selected.id)}/>}
   {!!selected.issuePhotoUpdatedAt&&<RequestIssuePhoto key={selected.id} id={selected.id}/>}
   {selected.mode==='WORKSHOP'&&selected.status==='ACCEPTED'&&<WorkshopJourney requestId={selected.id} mechanic/>}
   {selected.status==='ACCEPTED'&&(selected.mode!=='WORKSHOP'||selected.id===legacyRequest)&&<MechanicButton busy={busy} label={t('Start service','بدء الخدمة')} onPress={()=>setAction('START')}/>}
   {selected.status==='IN_PROGRESS'&&(selected.mode!=='WORKSHOP'||selected.id===legacyRequest)&&<MechanicButton busy={busy} label={t('Complete service','إنهاء الخدمة')} onPress={()=>setAction('COMPLETE')}/>}
   </>}
   {selected&&!selected.consultation&&!selected.mobileWorkflow&&(['ACCEPTED','IN_PROGRESS','COMPLETED'].includes(selected.status)||
     selected.mode==='WORKSHOP'&&selected.status==='NEW')&&
     <IntelligenceServiceReport key={selected.id} serviceId={selected.id}/>}
   {selected?.status==='COMPLETED'&&!selected.consultation&&!selected.mobileWorkflow&&<MechanicIntelligenceFeedback key={selected.id} serviceId={selected.id}/>}
  </WorkspaceSheet>
  <MotexaDialog visible={!!action} icon="construct-outline" title={t('Confirm request update','تأكيد تحديث الطلب')} message={t('The customer will receive an in-app update.','سيصل تحديث للعميل داخل التطبيق.')} confirmText={t('Confirm','تأكيد')} cancelText={t('Cancel','إلغاء')} onCancel={()=>{if(!busy)setAction('');}} onConfirm={()=>void perform()}/>
 </View>;
}
