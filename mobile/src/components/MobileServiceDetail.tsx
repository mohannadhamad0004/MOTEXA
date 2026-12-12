import IntelligenceServiceReport from './IntelligenceServiceReport';
import MechanicIntelligenceFeedback from './MechanicIntelligenceFeedback';
import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState,Linking,View,useWindowDimensions} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text,useReducedMotion} from './MotexaVisual';
import {ServiceJourneyHeading,ServiceJourneyPanel,ServiceJourneySteps} from './ServiceJourneyPanel';
import {MechanicField,MechanicNote,useMechanicTheme} from './MechanicUI';
import {OwnerButton as MechanicButton,OwnerSurface} from './OwnerControls';
import {OwnerLine} from './OwnerUI';
import MotexaDialog from './MotexaDialog';
import ConsultationHandoffContext from './ConsultationHandoffContext';
import RequestIssuePhoto from './RequestIssuePhoto';
import WorkshopMap from './WorkshopMap';
import {distance} from './workshop-location';
import {indoorReadout,indoorStepTarget} from './indoor-journey-motion';
import {getWorkshopDirections,type WorkshopRoute} from './workshop-directions';
import {mechanicApi,mechanicSpecializations} from './mechanic-api';
import {mobileError,mobileRequest,mobileStageLabels,mobileNoticeLabel,type MobileBooking,type MobileNotice} from './mobile-service-api';
import {useMobileMechanicTracking} from './useMobileMechanicTracking';
import MobileServiceChat from './MobileServiceChat';

const trackingLabels:Record<ReturnType<typeof useMobileMechanicTracking>['state'],[string,string]>={
  starting:['Starting GPS sharing…','جارٍ بدء مشاركة الموقع…'],
  sharing:['Live GPS is being shared with the customer.','تتم مشاركة الموقع المباشر مع العميل.'],
  denied:['GPS is unavailable. Allow location access and retry.','الموقع غير متاح. اسمح بالوصول للموقع وحاول مجددًا.'],
  offline:['Location upload disconnected. Reconnecting…','انقطع إرسال الموقع. جارٍ إعادة الاتصال…'],
  waiting:['Waiting for an accurate GPS fix…','في انتظار إشارة موقع دقيقة…'],
  paused:['GPS sharing resumes when the mechanic app is in the foreground.','تُستأنف مشاركة الموقع عند فتح تطبيق الميكانيكي.'],
  replaced:['The tracking session ended or moved to another device.','انتهت جلسة التتبع أو انتقلت إلى جهاز آخر.'],
};
const cancellable=['PENDING','ACCEPTED','EN_ROUTE','ARRIVED','DIAGNOSING','AWAITING_APPROVAL','APPROVED'];
const terminal=['CANCELLED','DECLINED','TIMED_OUT','UNAVAILABLE','REPAIR_REJECTED'];
const fuelLabels:Record<string,[string,string]>={PETROL:['Petrol','بنزين'],DIESEL:['Diesel','ديزل'],HYBRID:['Hybrid','هجين'],ELECTRIC:['Electric','كهرباء']};

function TravelMap({request,mechanic,tracking,onError}:{
  request:MobileBooking;mechanic:boolean;tracking?:ReturnType<typeof useMobileMechanicTracking>;onError:()=>void;
}) {
  const {t,dark,ar,ink,muted,align,row,bronze,border,soft}=useMechanicTheme();
  const {height}=useWindowDimensions();
  const reduced=useReducedMotion();
  const [cameraCommand,setCameraCommand]=useState(0);
  const [mapError,setMapError]=useState(false);
  const [route,setRoute]=useState<WorkshopRoute|null>(null);
  const [routingError,setRoutingError]=useState(false);
  const [retry,setRetry]=useState(0);
  const requestRef=useRef(request);
  useEffect(()=>{requestRef.current=request;},[request]);
  const hasPosition=!!request.position;
  const simulated=request.position?.indoor===true;
  useEffect(()=>{
    if (!hasPosition||simulated) return;
    let live=true, running=false;
    let controller:AbortController|undefined;
    async function routeToCustomer() {
      const {position,destination}=requestRef.current;
      if (!position||!destination||running||(AppState.currentState&&AppState.currentState!=='active')) return;
      running=true;
      const next=new AbortController();
      controller=next;
      const timeout=setTimeout(()=>next.abort(),12_000);
      const rounded=({latitude,longitude}:{latitude:number;longitude:number})=>({
        latitude:Math.round(latitude*10000)/10000,longitude:Math.round(longitude*10000)/10000,
      });
      try {
        const directions=await getWorkshopDirections(rounded(position),rounded(destination),next.signal);
        if (live) {setRoute(directions);setRoutingError(false);}
      } catch {if(live){setRoute(null);setRoutingError(true);}}
      finally {running=false;clearTimeout(timeout);}
    }
    void routeToCustomer();
    const timer=setInterval(()=>void routeToCustomer(),15_000);
    return ()=>{live=false;controller?.abort();clearInterval(timer);};
  },[hasPosition,simulated,retry]);

  const {destination,position,stage}=request;
  if (!destination) return null;
  const road=position ? simulated ? {
    ...indoorReadout(position,destination),
    route:[[position.latitude,position.longitude],[destination.latitude,destination.longitude]],
  } : route : null;
  return <ServiceJourneyPanel padding={12}>
    <ServiceJourneyHeading icon="navigate-outline" title={t('Roadside route','مسار المساعدة على الطريق')}
      subtitle={position?t('Live mechanic location','موقع الميكانيكي المباشر'):t('Customer meeting point','نقطة لقاء العميل')}/>
    <WorkshopMap destination={destination} position={position} route={road?.route} animatePosition={!reduced}
      heading={position?((Math.atan2((destination.longitude-position.longitude)*Math.cos(position.latitude*Math.PI/180),destination.latitude-position.latitude)*180/Math.PI)+360)%360:undefined} height={Math.max(210,Math.min(340,Math.round(height*.4)))}
      drive={{language:ar?'ar':'en',light:!dark,reduced,command:cameraCommand?{id:cameraCommand,action:'fit'}:undefined}}
      onError={()=>setMapError(true)} onReady={()=>setMapError(false)} title={t('Mobile service route','مسار الخدمة المتنقلة')}/>
    <View style={{direction:'ltr',flexDirection:row,flexWrap:'wrap',gap:10,borderBottomWidth:1,
      borderColor:border,paddingBottom:9}}>
      <View style={{flexDirection:row,alignItems:'center',gap:5}}>
        <Ionicons name="location-outline" size={16} color={bronze} accessible={false}/>
        <Text style={{color:ink,textAlign:align,fontSize:12,lineHeight:18}}>{t('Meeting point','نقطة اللقاء')}</Text>
      </View>
      {position&&<View style={{flexDirection:row,alignItems:'center',gap:5}}>
        <Ionicons name="locate-outline" size={16} color={bronze} accessible={false}/>
        <Text style={{color:muted,textAlign:align,fontSize:12,lineHeight:18}}>{t('Mechanic GPS','موقع الميكانيكي')}</Text>
      </View>}
    </View>
    {mapError&&<MechanicNote error>{t('Map unavailable. Driving directions are still available to the mechanic.','الخريطة غير متاحة. تظل اتجاهات القيادة متاحة للميكانيكي.')}</MechanicNote>}
    {!mapError&&<MechanicButton secondary label={t('Fit route on map','اعرض المسار كاملًا')} onPress={()=>setCameraCommand(value=>value+1)}/>}
    {!!request.address&&<OwnerLine label={t('Meeting point','نقطة اللقاء')} value={request.address}/>}
    {stage==='EN_ROUTE'&&<>
      {position ? road
        ? <View style={{direction:'ltr',flexDirection:row,gap:8}}>
          <View style={{flex:1,minWidth:0,backgroundColor:soft,borderRadius:12,paddingHorizontal:9}}>
            <OwnerLine label={t('Driving distance','مسافة القيادة')} value={new Intl.NumberFormat(ar?'ar':'en',
              {maximumFractionDigits:simulated?2:1}).format(road.meters/1000)+' '+t('km','كم')}/>
          </View>
          <View style={{flex:1,minWidth:0,backgroundColor:soft,borderRadius:12,paddingHorizontal:9}}>
            <OwnerLine label={t('Estimated arrival','الوقت المقدّر للوصول')} value={new Intl.NumberFormat(ar?'ar':'en')
              .format(road.minutes)+' '+t('min','دقيقة')}/>
          </View>
        </View>
        : <MechanicNote>{(distance(position,destination)/1000).toFixed(1)+' '+t('km straight-line distance','كم بخط مستقيم')+' · '+(routingError?t('Driving route unavailable','مسار القيادة غير متاح'):t('Calculating route…','جارٍ حساب المسار…'))}</MechanicNote>
        : <MechanicNote>{t('Waiting for a recent GPS update.','بانتظار تحديث حديث للموقع.')}</MechanicNote>}
      {!simulated&&routingError&&position&&<MechanicButton secondary label={t('Retry directions','إعادة محاولة الاتجاهات')} onPress={()=>setRetry(n=>n+1)}/>}
      {mechanic&&tracking&&<>
        <MechanicNote>{t(...trackingLabels[tracking.state])}</MechanicNote>
        {['denied','waiting','offline','replaced'].includes(tracking.state)&&<MechanicButton secondary label={t('Retry GPS sharing','إعادة محاولة مشاركة الموقع')} onPress={tracking.retry}/>}
      </>}
    </>}
    {mechanic&&['ACCEPTED','EN_ROUTE'].includes(stage)&&<MechanicButton secondary label={t('Open driving directions','افتح اتجاهات القيادة')} onPress={()=>{
      void Linking.openURL('https://www.google.com/maps/dir/?api=1&travelmode=driving&destination='+destination.latitude+','+destination.longitude).catch(onError);
    }}/>}
    {mechanic&&stage==='EN_ROUTE'&&<MechanicNote>{t('Keep MOTEXA in the foreground to share your live GPS.','اترك MOTEXA مفتوحًا لمشاركة موقعك المباشر.')}</MechanicNote>}
  </ServiceJourneyPanel>;
}

export default function MobileServiceDetail({id,mechanic=false,tracking,onChange,onNew,onExit}:{
  id:string;mechanic?:boolean;tracking?:ReturnType<typeof useMobileMechanicTracking>;
  onChange:()=>void;onNew?:()=>void;onExit?:()=>void;
}) {
  const {t,row}=useMechanicTheme();
  const [request,setRequest]=useState<MobileBooking|null>(null);
  const [notice,setNotice]=useState<MobileNotice|null>(null);
  const [offline,setOffline]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [confirm,setConfirm]=useState<'CANCEL'|'REJECT'|'CONFIRM_COMPLETION'|null>(null);
  const [note,setNote]=useState('');
  const [diagnosis,setDiagnosis]=useState('');
  const [proposal,setProposal]=useState('');
  const [progress,setProgress]=useState('');
  const [rating,setRating]=useState(0);
  const [review,setReview]=useState('');
  const [chat,setChat]=useState(false);
  const loading=useRef(false);
  const acting=useRef(false);
  const seen=useRef<number|null>(null);
  const changed=useRef(onChange);
  const path=mobileRequest(id);
  useEffect(()=>{changed.current=onChange;},[onChange]);

  const refresh=useCallback(async (isLive:()=>boolean=()=>true)=>{
    if (loading.current || acting.current) return;
    loading.current=true;
    try {
      const data=await mechanicApi<{request:MobileBooking;notice:MobileNotice|null}>(path);
      if (!isLive()||acting.current) return;
      setRequest(current=>current&&current.version>data.request.version?current:data.request);
      if (seen.current!==null&&data.request.version>seen.current) changed.current();
      seen.current=Math.max(seen.current??0,data.request.version);
      setNotice(data.notice);
      setOffline(false);
    } catch {
      if (isLive()) {
        setOffline(true);
        setRequest(current=>current?.position?{...current,position:null}:current);
      }
    } finally {loading.current=false;}
  },[path]);

  useEffect(()=>{
    let live=true;
    const foreground=()=>!AppState.currentState||AppState.currentState==='active';
    const refreshVisible=()=>{if(foreground())void refresh(()=>live&&foreground());};
    const initial=setTimeout(refreshVisible,0);
    const timer=setInterval(refreshVisible,4000);
    const lifecycle=AppState.addEventListener('change',state=>{if(state==='active')refreshVisible();});
    return ()=>{live=false;clearTimeout(initial);clearInterval(timer);lifecycle.remove();};
  },[refresh]);

  const capturedAt=request?.position?.capturedAt;
  useEffect(()=>{
    if(!capturedAt)return;
    const remaining=Math.max(0,Date.parse(capturedAt)+30_000-Date.now());
    const timer=setTimeout(()=>setRequest(current=>current?.position?.capturedAt===capturedAt
      ?{...current,position:null}:current),remaining);
    return ()=>clearTimeout(timer);
  },[capturedAt]);

  async function perform(action:string,data:Record<string,unknown>={}) {
    if (!request||acting.current) return;
    acting.current=true;
    setBusy(true);
    setError('');
    try {
      const result=await mechanicApi<{request:MobileBooking}>(path+'/action','POST',{action,version:request.version,...data});
      setRequest(result.request);
      seen.current=result.request.version;
      setOffline(false);
      setNote('');
      setProgress('');
      changed.current();
    } catch(e) {setError(mobileError(e,t));}
    finally {
      setConfirm(null);setBusy(false);acting.current=false;void refresh();
    }
  }

  async function acknowledge() {
    if (!notice) return;
    try {
      await mechanicApi(path+'/notifications/read','POST',{id:notice.id});
      setNotice(null);
      void refresh();
    } catch(e) {setError(mobileError(e,t));}
  }

  if (!request) return <OwnerSurface>
    <MechanicNote error={offline}>{offline?t('Could not load this mobile service. Reconnecting…','تعذّر تحميل الخدمة المتنقلة. جارٍ إعادة الاتصال…'):t('Loading mobile service…','جارٍ تحميل الخدمة المتنقلة…')}</MechanicNote>
    {offline&&<MechanicButton secondary label={t('Retry','إعادة المحاولة')} onPress={()=>void refresh()}/>}
  </OwnerSurface>;

  const {stage}=request;
  const specialty=mechanicSpecializations.find(([key])=>key===request.specialization);
  const fuel=request.vehicleDetails&&fuelLabels[request.vehicleDetails.fuel];
  const actionsDisabled=busy||offline;
  const noteLabel=t('Reason for declining','سبب الاعتذار');
  const messagesAllowed=['ACCEPTED','IN_PROGRESS'].includes(request.status);
  const showConversation=stage!=='PENDING'&&!['DECLINED','TIMED_OUT','UNAVAILABLE'].includes(stage);
  const confirmTitle=confirm==='REJECT'?t('Decline the proposed repair?','هل تريد رفض الإصلاح المقترح؟')
    :confirm==='CONFIRM_COMPLETION'?t('Confirm that service is complete?','هل تؤكد اكتمال الخدمة؟'):t('Cancel this mobile request?','هل تريد إلغاء الطلب المتنقل؟');
  const progressIndex=['PENDING','ACCEPTED'].includes(stage)?0:stage==='EN_ROUTE'?1:
    ['ARRIVED','DIAGNOSING','AWAITING_APPROVAL','APPROVED'].includes(stage)?2:
    ['REPAIRING','AWAITING_COMPLETION'].includes(stage)?3:stage==='COMPLETED'?4:-1;
  return <View style={{gap:14}} testID="mobile-service-detail">
    <ServiceJourneyPanel>
      <ServiceJourneyHeading icon="construct-outline" title={request.title}
        subtitle={mobileStageLabels[stage]?t(...mobileStageLabels[stage]):stage}/>
      {progressIndex>=0&&<ServiceJourneySteps current={progressIndex} steps={[t('Request','الطلب'),t('En route','في الطريق'),
        t('Diagnosis','التشخيص'),t('Repair','الإصلاح'),t('Complete','الإنجاز')]}/>}
    </ServiceJourneyPanel>
    {!!request.destination&&['ACCEPTED','EN_ROUTE','ARRIVED'].includes(stage)&&
      <TravelMap request={request} mechanic={mechanic} tracking={tracking} onError={()=>setError(t('Could not open directions.','تعذّر فتح الاتجاهات.'))}/>}
    <ServiceJourneyPanel>
      {stage==='PENDING'&&<MechanicNote>{t('Respond by ','مهلة الرد حتى ')+new Date(request.expiresAt).toLocaleTimeString(t('en','ar'))}</MechanicNote>}
      {offline&&<MechanicNote error>{t('Connection lost. Reconnecting to your saved request…','انقطع الاتصال. جارٍ إعادة الاتصال بطلبك المحفوظ…')}</MechanicNote>}
      {notice&&<View style={{gap:8}}>
        <MechanicNote>{mobileNoticeLabel(notice.kind,t)}</MechanicNote>
        <MechanicButton secondary label={t('Mark update as read','تحديد التحديث كمقروء')} onPress={()=>void acknowledge()}/>
      </View>}
      <OwnerLine label={mechanic?t('Customer','العميل'):t('Mechanic','الميكانيكي')} value={mechanic?request.customer:request.mechanic}/>
      <OwnerLine label={t('Vehicle','المركبة')} value={request.vehicle}/>
      {!!fuel&&<OwnerLine label={t('Fuel type','نوع الوقود')} value={t(...fuel)}/>}
      {!!specialty&&<OwnerLine label={t('Specialization','الاختصاص')} value={t(specialty[1],specialty[2])}/>}
      <OwnerLine label={t('Problem description','وصف المشكلة')} value={request.description}/>
      {mechanic&&['ACCEPTED','IN_PROGRESS','COMPLETED'].includes(request.status)&&<IntelligenceServiceReport serviceId={id}/>}
      {mechanic&&request.status==='COMPLETED'&&<MechanicIntelligenceFeedback serviceId={id}/>}
      {request.consultationHandoff&&(!mechanic||['ACCEPTED','IN_PROGRESS','COMPLETED'].includes(request.status))&&<ConsultationHandoffContext id={id}/>}
      {request.photoIds.map(photo=><RequestIssuePhoto key={photo} id={id} path={path+'/photos/'+encodeURIComponent(photo)}/>)}
      {!!request.note&&<MechanicNote>{request.note}</MechanicNote>}
    </ServiceJourneyPanel>

    {(request.diagnosis||request.proposal||request.progressNote||request.progress>0)&&<OwnerSurface>
      {!!request.diagnosis&&<OwnerLine label={t('Diagnosis','التشخيص')} value={request.diagnosis}/>}
      {!!request.proposal&&<OwnerLine label={t('Proposed repair','الإصلاح المقترح')} value={request.proposal}/>}
      {(stage==='REPAIRING'||request.progress>0)&&<OwnerLine label={t('Repair progress','تقدّم الإصلاح')} value={request.progress+'%'}/>}
      {!!request.progressNote&&<OwnerLine label={t('Latest progress update','آخر تحديث للتقدّم')} value={request.progressNote}/>}
    </OwnerSurface>}
    <OwnerSurface>
      {mechanic&&stage==='PENDING'&&<>
        <MechanicButton busy={busy} disabled={actionsDisabled} label={t('Accept request','قبول الطلب')} onPress={()=>void perform('ACCEPT')}/>
        <MechanicField label={noteLabel} value={note} onChangeText={setNote} maxLength={500}/>
        <MechanicButton secondary disabled={actionsDisabled||note.trim().length<3} label={t('Decline request','رفض الطلب')} onPress={()=>void perform('DECLINE',{note})}/>
      </>}
      {mechanic&&stage==='ACCEPTED'&&<MechanicButton busy={busy} disabled={actionsDisabled} label={t('Depart and share live GPS','انطلق وشارك الموقع المباشر')} onPress={()=>void perform('DEPART')}/>}
      {mechanic&&stage==='EN_ROUTE'&&tracking?.indoor&&<Text>{t('Steps remaining','الخطوات المتبقية')} · {indoorStepTarget-tracking.steps}</Text>}
      {mechanic&&stage==='EN_ROUTE'&&<MechanicButton busy={busy} disabled={actionsDisabled||!!tracking?.indoor} label={t('Confirm I arrived','أكّد وصولي')} onPress={()=>void perform('ARRIVE')}/>}
      {!mechanic&&stage==='ARRIVED'&&<MechanicButton busy={busy} disabled={actionsDisabled} label={t('Confirm arrival and start diagnosis','أكّد الوصول وابدأ التشخيص')} onPress={()=>void perform('CONFIRM_ARRIVAL')}/>}
      {mechanic&&stage==='DIAGNOSING'&&<>
        <MechanicField label={t('Diagnosis','التشخيص')} value={diagnosis} onChangeText={setDiagnosis} multiline maxLength={2000}/>
        <MechanicField label={t('Proposed repair details','تفاصيل الإصلاح المقترح')} value={proposal} onChangeText={setProposal} multiline maxLength={2000}/>
        <MechanicButton busy={busy} disabled={actionsDisabled||diagnosis.trim().length<5||proposal.trim().length<5} label={t('Send diagnosis and repair proposal','إرسال التشخيص ومقترح الإصلاح')} onPress={()=>void perform('PROPOSE',{diagnosis,proposal})}/>
      </>}
      {!mechanic&&stage==='AWAITING_APPROVAL'&&<>
        <MechanicButton busy={busy} disabled={actionsDisabled} label={t('Approve repair','الموافقة على الإصلاح')} onPress={()=>void perform('APPROVE')}/>
        <MechanicButton secondary disabled={actionsDisabled} label={t('Decline proposed repair','رفض الإصلاح المقترح')} onPress={()=>setConfirm('REJECT')}/>
      </>}
      {mechanic&&stage==='APPROVED'&&<MechanicButton busy={busy} disabled={actionsDisabled} label={t('Start repair','ابدأ الإصلاح')} onPress={()=>void perform('START_REPAIR')}/>}
      {mechanic&&stage==='REPAIRING'&&<>
        <MechanicField label={t('Progress percentage (0–99)','نسبة التقدّم (٠–٩٩)')} value={progress} onChangeText={setProgress} keyboardType="number-pad" maxLength={2}/>
        <MechanicField label={t('Progress update','تحديث التقدّم')} value={note} onChangeText={setNote} maxLength={500}/>
        <MechanicButton secondary disabled={actionsDisabled||!/^\d{1,2}$/.test(progress)||Number(progress)<request.progress||note.trim().length<2} label={t('Update repair progress','حدّث تقدّم الإصلاح')} onPress={()=>void perform('PROGRESS',{progress:Number(progress),note})}/>
        <MechanicButton busy={busy} disabled={actionsDisabled} label={t('Mark repair finished','سجّل انتهاء الإصلاح')} onPress={()=>void perform('FINISH')}/>
      </>}
      {!mechanic&&stage==='AWAITING_COMPLETION'&&<MechanicButton busy={busy} disabled={actionsDisabled} label={t('Confirm service completion','أكّد اكتمال الخدمة')} onPress={()=>setConfirm('CONFIRM_COMPLETION')}/>}
      {!mechanic&&stage==='COMPLETED'&&request.rating===null&&<>
        <ServiceJourneyHeading icon="star-outline" title={t('Rate your mechanic','قيّم الميكانيكي')}/>
        <View style={{flexDirection:row,flexWrap:'wrap',gap:6}}>
          {[1,2,3,4,5].map(value=><MechanicButton compact key={value} secondary={value!==rating} label={value+' / 5'} onPress={()=>setRating(value)}/>)}
        </View>
        <MechanicField label={t('Service review','مراجعة الخدمة')} value={review} onChangeText={setReview} multiline maxLength={1000}/>
        <MechanicButton busy={busy} disabled={actionsDisabled||!rating||review.trim().length<2} label={t('Submit rating and review','أرسل التقييم والمراجعة')} onPress={()=>void perform('REVIEW',{rating,review})}/>
      </>}
      {request.rating!==null&&<OwnerLine label={t('Customer review','مراجعة العميل')} value={request.rating+'/5 · '+request.review}/>}
      {cancellable.includes(stage)&&(!mechanic||stage!=='PENDING')&&<MechanicButton secondary disabled={actionsDisabled} label={t('Cancel mobile service','إلغاء الخدمة المتنقلة')} onPress={()=>setConfirm('CANCEL')}/>}
      {onNew&&terminal.includes(stage)&&<MechanicButton label={t('Find another mechanic','ابحث عن ميكانيكي آخر')} onPress={onNew}/>}
      {onExit&&<MechanicButton secondary label={t('Back to my requests','العودة إلى طلباتي')} onPress={onExit}/>}
      {!!error&&<MechanicNote error>{error}</MechanicNote>}
    </OwnerSurface>
    {showConversation&&<OwnerSurface>
      <MechanicButton secondary label={chat?t('Close messages','إغلاق الرسائل'):t('Open service messages','فتح رسائل الخدمة')} onPress={()=>setChat(value=>!value)}/>
      {chat&&<MobileServiceChat id={id} mechanic={mechanic} writable={messagesAllowed}/>}
    </OwnerSurface>}
    <MotexaDialog visible={!!confirm} title={confirmTitle}
      message={t('The other party will receive an update.','سيتلقى الطرف الآخر تحديثًا.')}
      confirmText={t('Confirm','تأكيد')} cancelText={t('Go back','رجوع')} loading={busy}
      onConfirm={()=>{if(confirm)void perform(confirm);}} onCancel={()=>{if(!busy)setConfirm(null);}}/>
  </View>;
}
