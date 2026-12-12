import {indoorOrigin,indoorPosition,indoorReadout,indoorStepTarget,nextIndoorStep} from './indoor-journey-motion';
import {useIndoorJourneySteps} from './useIndoorJourneySteps';
import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState,Platform,View,Linking,useWindowDimensions} from 'react-native';
import type * as Location from 'expo-location';
import {useMechanicTheme,MechanicNote} from './MechanicUI';
import {JourneyState} from './design-system';
import {Text,useReducedMotion} from './MotexaVisual';
import {OwnerButton,OwnerSurface,OwnerTag} from './OwnerControls';
import {mechanicApi,MechanicApiError} from './mechanic-api';
import WorkshopDriveOverview from './WorkshopDriveOverview';
import {DriveReadout} from './WorkshopDriveReadout';
import SpatialDrive from './SpatialDrive';
import {mapProvider} from './map-provider';
import {askPosition,watchPosition,distance} from './workshop-location';
import type {GeoPoint} from './workshop-map';
const WorkshopMap=mapProvider.Map;
type Journey={state:string;indoorAvailable?:boolean;serviceStatus?:string;sharing:boolean;session?:string;sequence?:number;destination:(GeoPoint&{name?:string;address?:string})|null;location:(GeoPoint&{accuracy:number;capturedAt:string;indoor?:boolean})|null;arrivedAt:string|null};
const indoorTrips=new Map<string,{origin:GeoPoint;steps:number;route:number[][];estimate:{kilometers:number;minutes:number}|null}>();
export default function WorkshopJourney({requestId,mechanic=false,initialOpen=false,serviceStatus,spatial=false,contactName,context,workshopPhoto}:{requestId:string;mechanic?:boolean;initialOpen?:boolean;serviceStatus?:string;spatial?:boolean;contactName?:string;context?:string;workshopPhoto?:string|null}){
 const savedTrip=indoorTrips.get(requestId);
 const m=useMechanicTheme(),[open,setOpen]=useState(initialOpen),[data,setData]=useState<Journey|null>(null),[position,setPosition]=useState<GeoPoint|null>(savedTrip?.origin??null),[route,setRoute]=useState<number[][]>(savedTrip?.route??[]),[trail,setTrail]=useState<number[][]>([]),[routeInfo,setRouteInfo]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[share,setShare]=useState(false),[tracking,setTracking]=useState(!!savedTrip),[fresh,setFresh]=useState(false),[accuracy,setAccuracy]=useState<number|null>(null),watch=useRef<Location.LocationSubscription|null>(null),session=useRef(''),sequence=useRef(0),lastRoute=useRef<{at:number;point:GeoPoint}|null>(null),routeRevision=useRef(0),lastFix=useRef(0),lastSent=useRef(0),sending=useRef(false),mounted=useRef(true);
 const testMode=__DEV__&&!mechanic&&Platform.OS!=='web'&&data?.indoorAvailable===true;
 const testActive=testMode&&tracking;
 const observedSteps=useRef(savedTrip?.steps??0);
 const publishedSteps=useRef(-1);
 const [testSteps,setTestSteps]=useState(0);
 useIndoorJourneySteps(testActive, observedSteps);
 const reduced=useReducedMotion();
 const {height}=useWindowDimensions();
 const [estimate,setEstimate]=useState<{kilometers:number;minutes:number}|null>(savedTrip?.estimate??null);
 useEffect(()=>{
   if(testActive&&position)indoorTrips.set(requestId,{origin:position,steps:observedSteps.current,route,estimate});
   if(data?.state==='ARRIVED')indoorTrips.delete(requestId);
 },[testActive,position,testSteps,route,estimate,requestId,data?.state]);
 const [offline,setOffline]=useState(false);
 const path='/api/workshop/requests/'+requestId;
 const loadError=m.t('Could not load the workshop journey. Retry.','تعذر تحميل رحلة الورشة. حاول مجددًا.');
 const stopError=m.t('Could not confirm sharing stopped. Live location expires shortly.','تعذر تأكيد إيقاف المشاركة. تنتهي إتاحة الموقع تلقائيًا بعد وقت قصير.');
 const gpsEpoch=useRef(0),loadEpoch=useRef(0);
 const invalidateRequests=useCallback(()=>{gpsEpoch.current++;loadEpoch.current++;},[]);
 const load=useCallback(async()=>{const revision=++loadEpoch.current;const activeSession=session.current;
   try{const d=await mechanicApi<Journey>(path);if(mounted.current&&revision===loadEpoch.current&&activeSession===session.current){setData(d);setError(old=>old===loadError?'':old);if(!mechanic&&session.current&&(d.state!=='EN_ROUTE'||d.session!==session.current)){watch.current?.remove();watch.current=null;session.current='';setTracking(false);setPosition(null);setAccuracy(null);setFresh(false);setRoute([]);setTrail([]);setRouteInfo('');setEstimate(null);routeRevision.current++;lastRoute.current=null;}}}catch{if(mounted.current&&revision===loadEpoch.current&&activeSession===session.current)setError(loadError);}},[path,loadError,mechanic]);
 useEffect(()=>{
  if(Platform.OS!=='web'||!open)return;
  const disconnected=()=>setOffline(true);
  const reconnected=()=>{setOffline(false);void load();};
  window.addEventListener('offline',disconnected);window.addEventListener('online',reconnected);
  return()=>{window.removeEventListener('offline',disconnected);window.removeEventListener('online',reconnected);};
 },[open,load]);
 const clearTracking=useCallback(()=>{
   gpsEpoch.current++;
   const stoppedSession=session.current;
   session.current='';watch.current?.remove();watch.current=null;
   lastFix.current=0;lastRoute.current=null;routeRevision.current++;publishedSteps.current=-1;
   setTracking(false);setPosition(null);setAccuracy(null);setFresh(false);
   setRouteInfo('');setEstimate(null);setRoute([]);setTrail([]);
   return stoppedSession;
 },[]);
 async function stop(){
   const stoppedSession=clearTracking();
   if(stoppedSession)await mechanicApi(path+'/stop','POST',{session:stoppedSession});
   await load();
 }
 useEffect(()=>{mounted.current=true;return()=>{
   mounted.current=false;invalidateRequests();
   watch.current?.remove();watch.current=null;
   const stoppedSession=session.current;session.current='';
   if(stoppedSession)void mechanicApi(path+'/stop','POST',{session:stoppedSession}).catch(()=>{});
 };},[path,invalidateRequests]);
 useEffect(()=>{if(!open)return;const initial=setTimeout(()=>void load(),0);const timer=setInterval(()=>{if(AppState.currentState==='active'||AppState.currentState===null){void load();if(lastFix.current&&Date.now()-lastFix.current>45000){setPosition(null);setAccuracy(null);setFresh(false);}}},4000);const sub=AppState.addEventListener('change',state=>{
   if(state==='active'){void load();return;}
   if(testMode)return;
   if(state!=='background'&&!session.current)return;
   const stoppedSession=clearTracking();
   if(stoppedSession)void mechanicApi(path+'/stop','POST',{session:stoppedSession}).catch(()=>{
     if(mounted.current&&!session.current)setError(stopError);
   });
 });return()=>{clearTimeout(initial);clearInterval(timer);sub.remove();};},[open,path,load,stopError,clearTracking,testMode]);
 const straightLine=m.t('Straight-line distance: ','المسافة بخط مستقيم: ');
 const roadUnavailable=m.t('km · Driving route unavailable','كم · مسار القيادة غير متاح');
 const routing=useCallback(async(from:GeoPoint,to:GeoPoint)=>{const revision=++routeRevision.current;lastRoute.current={at:Date.now(),point:from};try{const r=await fetch(`${process.env.EXPO_PUBLIC_OSRM_URL||'https://router.project-osrm.org'}/route/v1/driving/${from.longitude},${from.latitude};${to.longitude},${to.latitude}?overview=full&geometries=geojson`,{signal:AbortSignal.timeout(12000)});const j=await r.json();if(!mounted.current||revision!==routeRevision.current)return;const v=j.routes?.[0];if(!r.ok||j.code!=='Ok'||!Array.isArray(v?.geometry?.coordinates)||v.geometry.coordinates.length<2||!v.geometry.coordinates.every((p:unknown)=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90)||!Number.isFinite(v.distance)||!Number.isFinite(v.duration))throw Error();setRoute(v.geometry.coordinates.slice(0,10000).map((p:number[])=>[p[1],p[0]]));setEstimate({kilometers:v.distance/1000,minutes:Math.max(1,Math.round(v.duration/60))});setRouteInfo('');}catch{if(!mounted.current||revision!==routeRevision.current)return;setEstimate(null);setRoute([[from.latitude,from.longitude],[to.latitude,to.longitude]]);setRouteInfo(straightLine+(distance(from,to)/1000).toFixed(1)+' '+roadUnavailable);}},[straightLine,roadUnavailable]);
 async function start(){
   const destination=data?.destination;
   if(!destination||busy)return;
   const epoch=++gpsEpoch.current;
   const isCurrent=()=>mounted.current&&epoch===gpsEpoch.current;
   const weakFix=m.t('GPS accuracy is low. Move to an open area and retry.','دقة الموقع ضعيفة. انتقل لمكان مفتوح وحاول مجددًا.');
   setBusy(true);
   setError('');
   try{
     const fix=await askPosition();
     if(!isCurrent())return;
     if(fix.coords.accuracy==null||fix.coords.accuracy>100||fix.timestamp<Date.now()-45_000)throw Error('GPS_WEAK');
     const started=await mechanicApi<{session:string;sequence:number}>(path+'/start','POST',{sharing:share});
     if(!isCurrent()){
       void mechanicApi(path+'/stop','POST',{session:started.session}).catch(()=>{});
       return;
     }

     session.current=started.session;
     sequence.current=started.sequence;
     setTrail([[fix.coords.latitude,fix.coords.longitude]]);
     lastSent.current=0;
     setTracking(true);
     void routing(fix.coords,destination);

     const publish=async(loc:Location.LocationObject)=>{
       if(!isCurrent()||session.current!==started.session)return;
       setAccuracy(loc.coords.accuracy);
       if(loc.coords.accuracy==null||loc.coords.accuracy>100||loc.timestamp<Date.now()-45_000){
         setFresh(false);
         setPosition(null);
         setError(weakFix);
         return;
       }

       lastFix.current=loc.timestamp;
       setFresh(true);
       setPosition(loc.coords);
       setTrail(points=>{
         const last=points.at(-1);
         if(last&&distance({latitude:last[0],longitude:last[1]},loc.coords)<Math.max(8,loc.coords.accuracy??8))return points;
         return [...points.slice(-299),[loc.coords.latitude,loc.coords.longitude]];
       });
       const previousRoute=lastRoute.current;
       if(previousRoute&&Date.now()-previousRoute.at>30_000&&distance(previousRoute.point,loc.coords)>100){
         void routing(loc.coords,destination);
       }
       if(!share||sending.current||Date.now()-lastSent.current<5000)return;
       sending.current=true;
       lastSent.current=Date.now();
       try{
         await mechanicApi(path+'/point','POST',{...loc.coords,accuracy:loc.coords.accuracy,capturedAt:loc.timestamp,
           session:started.session,sequence:++sequence.current});
         if(isCurrent())setError('');
       }catch(error){
         if(!isCurrent())return;
         if(error instanceof MechanicApiError&&error.status===409)clearTracking();
         setError(m.t('Location update failed. Your last shared position will expire automatically.','تعذر تحديث الموقع. تنتهي إتاحة آخر موقع تلقائيًا.'));
       }finally{
         sending.current=false;
       }
     };

     await publish(fix);
     if(!isCurrent()||session.current!==started.session)return;
     const subscription=await watchPosition(publish);
     if(!isCurrent()||session.current!==started.session)subscription.remove();
     else watch.current=subscription;
     if(isCurrent())await load();
   }catch(error){
     if(!isCurrent())return;
     const stoppedSession=clearTracking();
     if(stoppedSession)void mechanicApi(path+'/stop','POST',{session:stoppedSession}).catch(()=>{});
     const reason=error instanceof Error?error.message:'';
     setError(reason==='LOCATION_DENIED'
       ?m.t('Allow location in device/browser settings, then try again. You can still open workshop directions.','اسمح بالموقع من إعدادات الجهاز أو المتصفح، ثم حاول مجددًا. يمكنك فتح اتجاهات الورشة.')
       :reason==='GPS_WEAK'?weakFix:m.t('Could not start GPS. Check location services and your connection.','تعذر تشغيل GPS. تحقق من خدمات الموقع والاتصال.'));
   }finally{
     if(mounted.current)setBusy(false);
   }
 }
 function startTest(){
   const target=data?.destination;
   if(!target||busy)return;
   clearTracking();
   observedSteps.current=0;
   setTestSteps(0);
   setError('');
   const origin=indoorOrigin(target);
   setPosition(origin);
   setRoute([[origin.latitude,origin.longitude],[target.latitude,target.longitude]]);
   setTracking(true);
 }

 async function action(kind:'stop'|'arrive'){
   setBusy(true);
   setError('');
   try{
     if(kind==='stop'){indoorTrips.delete(requestId);await stop();}
     else{
       await mechanicApi(path+'/arrive','POST',{session:session.current,...position,accuracy,capturedAt:lastFix.current});
       clearTracking();
       await load();
     }
   }catch{setError(m.t('Could not save. Retry with a connection.','تعذر الحفظ. حاول مجددًا مع اتصال.'));}
   finally{setBusy(false);}
 }
 const currentStatus=data?.serviceStatus||serviceStatus;
 const serviceFinished=currentStatus==='IN_PROGRESS'||currentStatus==='COMPLETED';
 const steps=[m.t('Accepted','تم القبول'),m.t('On the road','عالطريق'),m.t('Arrived','تم الوصول'),m.t('In progress','قيد العمل'),m.t('Done','اكتمل')];
 const dest=data?.destination;
 const testPosition=testActive&&dest ? indoorPosition(dest,testSteps) : position;
 const syncError=m.t('Could not update the journey. Retrying…','تعذّر تحديث الرحلة. تجري إعادة المحاولة…');
 const destinationLatitude=dest?.latitude, destinationLongitude=dest?.longitude;

 useEffect(()=>{
   if(!testActive||destinationLatitude==null||destinationLongitude==null)return;
   const target={latitude:destinationLatitude,longitude:destinationLongitude};
   const epoch=gpsEpoch.current;
   let active=true, pending=false;
   const running=()=>active&&mounted.current&&epoch===gpsEpoch.current;
   const publish=async()=>{
     if(!running()||pending||(AppState.currentState&&AppState.currentState!=='active'))return;
     pending=true;
     try{
       if(!session.current){
         const started=await mechanicApi<{session:string;sequence:number}>(path+'/start','POST',{sharing:true,indoor:true});
         if(!running()){
           void mechanicApi(path+'/stop','POST',{session:started.session}).catch(()=>{});
           return;
         }
         session.current=started.session;
         sequence.current=started.sequence;
       }
       if(publishedSteps.current===indoorStepTarget){
         await mechanicApi(path+'/test-arrive','POST',{session:session.current});
         if(!running())return;
         indoorTrips.delete(requestId);
         clearTracking();
         await load();
         return;
       }
       const step=nextIndoorStep(publishedSteps.current,observedSteps.current);
       const point=indoorPosition(target,step);
       await mechanicApi(path+'/point','POST',{session:session.current,sequence:sequence.current+1,
         ...point,accuracy:10,capturedAt:Date.now(),indoor:true});
       if(!running())return;
       sequence.current++;
       publishedSteps.current=step;
       setTestSteps(step);
       setError(old=>old===syncError?'':old);
     }catch(error){
       if(!running())return;
       if(error instanceof MechanicApiError&&error.status===409)void load();
       else setError(syncError);
     }finally{pending=false;}
   };
   void publish();
   const interval=setInterval(()=>void publish(),5000);
   return()=>{active=false;clearInterval(interval);};
 },[testActive,path,destinationLatitude,destinationLongitude,requestId,clearTracking,load,syncError]);
 const remoteLocation=mechanic?data?.location:undefined;
 useEffect(()=>{
   if(!remoteLocation||remoteLocation.indoor||!dest||!open)return;
   if(lastRoute.current&&distance(lastRoute.current.point,remoteLocation)<15)return;
   void routing(remoteLocation,dest);
 },[remoteLocation,dest,open,routing]);
 const indoor=!!(dest&&(testActive||remoteLocation?.indoor));
 const loc=mechanic?remoteLocation:testPosition;
 const simulatedReadout=indoor&&loc&&dest?indoorReadout(loc,dest):null;
 const visibleRoute=remoteLocation?.indoor&&dest
   ? [[remoteLocation.latitude,remoteLocation.longitude],[dest.latitude,dest.longitude]]
   : route;
 const near=!!(dest&&position&&distance(dest,position)<=200&&accuracy!=null&&accuracy<=100&&fresh);
 if(spatial){
  const stage=currentStatus==='COMPLETED'?4:currentStatus==='IN_PROGRESS'?3:data?.state==='ARRIVED'?2:tracking||data?.state==='EN_ROUTE'?1:0;
  const directions=dest?()=>{void Linking.openURL('https://www.google.com/maps/dir/?api=1&destination='+dest.latitude+','+dest.longitude+'&travelmode=driving')
    .catch(()=>setError(m.t('Could not open directions.','تعذّر فتح الاتجاهات.')));}:undefined;
  return <View testID="workshop-live-drive" style={{flex:1}}>
   <SpatialDrive name={dest?.name||m.t('Your workshop','ورشتك')} address={dest?.address} contactName={contactName} context={context} workshopPhoto={workshopPhoto}
    stage={stage} steps={steps} minutes={data?.state==='ARRIVED'?0:simulatedReadout?.minutes??(fresh||remoteLocation?estimate?.minutes:undefined)}
    kilometers={data?.state==='ARRIVED'?'0':simulatedReadout?
      new Intl.NumberFormat(m.ar?'ar':'en',{maximumFractionDigits:2}).format(simulatedReadout.meters/1000):
      (fresh||remoteLocation)&&estimate?new Intl.NumberFormat(m.ar?'ar':'en',{maximumFractionDigits:1}).format(estimate.kilometers):undefined}
    map={(size,command,covered)=>dest?<WorkshopMap drive={{language:m.ar?'ar':'en',light:!m.dark,reduced,command,covered}}
      height={size} destination={dest} position={loc} route={visibleRoute} trail={trail} animatePosition={!reduced}
      heading={loc&&'heading' in loc&&typeof loc.heading==='number'?loc.heading:undefined}/>:
      <View style={{height:size,justifyContent:'center',padding:20}}>
       <JourneyState kind={data?'empty':'loading'} title={data?m.t('Workshop location unavailable','موقع الورشة غير متاح'):m.t('Loading workshop…','جارٍ تحميل الورشة…')}/>
      </View>}
    onDirections={directions} action={dest&&!serviceFinished&&stage<2?
      <OwnerButton tone="copper" arrow busy={busy} disabled={tracking&&(testMode||!near)}
       label={tracking?testMode?(testSteps===indoorStepTarget
         ?m.t('Confirming automatically','يتم تأكيد الوصول تلقائيًا'):m.t('Walk to advance','امشِ للتقدّم')):near?m.t('Confirm arrival','تأكيد الوصول'):m.t('Confirm when nearby','أكّد الوصول عند الاقتراب'):m.t('Start GPS','بدء الملاحة')}
       onPress={()=>void (tracking?action('arrive'):testMode?startTest():start())}/>:undefined}
    alert={offline||error||tracking&&!fresh&&!testMode?<View style={{backgroundColor:m.surface,borderRadius:14,paddingHorizontal:10,paddingVertical:8}}>
     <Text style={{fontSize:12,color:m.ink,textAlign:m.align}}>{offline?m.t('Offline · reconnect to update','غير متصل · أعد الاتصال للتحديث'):error||m.t('Waiting for GPS','بانتظار إشارة الموقع')}</Text>
    </View>:undefined}
    details={<>
     {testActive&&<View style={{gap:8}}>
      <Text accessibilityLiveRegion="polite" style={{color:m.ink,textAlign:m.align}}>
       {m.t("Steps remaining","الخطوات المتبقية")} · {indoorStepTarget-testSteps}
      </Text>

     </View>}
     {!!routeInfo&&<Text style={{fontSize:12,color:m.muted,textAlign:m.align}}>{routeInfo}</Text>}
     {!testMode&&!tracking&&stage<2&&!serviceFinished&&<>
      <Text style={{fontSize:12,color:m.muted,textAlign:m.align}}>{m.t('GPS is used while this screen is open. Location sharing with the workshop is optional.','يُستخدم الموقع أثناء فتح هذه الشاشة. مشاركة الموقع مع الورشة اختيارية.')}</Text>
      <OwnerButton secondary label={share?m.t('Location sharing on','مشاركة الموقع مفعّلة'):m.t('Location sharing off','مشاركة الموقع متوقفة')} onPress={()=>setShare(value=>!value)}/>
     </>}
     {!!error&&<OwnerButton secondary label={m.t('Reload journey','إعادة تحميل الرحلة')} onPress={()=>{setError('');void load();}}/>}
     {tracking&&<OwnerButton secondary label={m.t('Stop GPS and sharing','إيقاف الملاحة والمشاركة')} onPress={()=>void action('stop')}/>}
    </>}/>
  </View>;
 }
 return <View testID="workshop-live-drive" style={{gap:12}}>{!initialOpen&&<OwnerButton secondary label={open?m.t('Hide workshop journey','إخفاء رحلة الورشة'):m.t(mechanic?'Customer workshop journey':'Route to workshop',mechanic?'رحلة العميل للورشة':'الطريق إلى الورشة')} disabled={busy} onPress={()=>{if(open&&session.current)void stop().catch(()=>setError(stopError));setOpen(v=>!v);}}/>}{open&&<OwnerSurface padding={initialOpen?0:16}>{offline&&<MechanicNote>{m.t('You’re offline. Reconnect to update the route and share your position.','الاتصال مقطوع. ارجعي اتصلي لتحديث المسار ومشاركة موقعك.')}</MechanicNote>}{!data&&!error&&<JourneyState kind="loading" title={m.t('Loading workshop location…','جارٍ تحميل موقع الورشة…')}/>}{data&&!dest&&<JourneyState kind="empty" title={m.t('Workshop location unavailable','موقع الورشة غير متاح')} detail={m.t('Ask the mechanic to share the exact location.','اطلب من الميكانيكي يشاركك الموقع الدقيق.')}/>}{dest&&<><WorkshopDriveOverview name={dest.name||m.t('Your workshop','ورشتك')} address={dest.address} steps={steps} stage={currentStatus==='COMPLETED'?4:currentStatus==='IN_PROGRESS'?3:data?.state==='ARRIVED'?2:tracking||data?.state==='EN_ROUTE'?1:0} readout={data?.state==='ARRIVED'?<DriveReadout arrived minutes={0} kilometers="0"/>:simulatedReadout?<DriveReadout minutes={simulatedReadout.minutes} kilometers={new Intl.NumberFormat(m.ar?'ar':'en',{maximumFractionDigits:2}).format(simulatedReadout.meters/1000)}/>:estimate&&(fresh||!!remoteLocation)?<DriveReadout minutes={estimate.minutes} kilometers={new Intl.NumberFormat(m.ar?'ar':'en',{maximumFractionDigits:1}).format(estimate.kilometers)}/>:undefined}><WorkshopMap drive={{language:m.ar?'ar':'en',light:!m.dark,reduced}} height={initialOpen?Math.min(420,Math.max(280,height*.46)):290} destination={dest} position={loc} animatePosition={!reduced} heading={loc&&'heading' in loc&&typeof loc.heading==='number'?loc.heading:undefined} route={visibleRoute} trail={mechanic?undefined:trail}/></WorkshopDriveOverview><View style={{flexDirection:m.row,flexWrap:'wrap',gap:8}}><OwnerTag icon="storefront-outline" label={m.t('Workshop','الورشة')}/><OwnerTag icon="locate-outline" label={m.t('Current location','موقعك الحالي')}/>{!mechanic&&trail.length>1&&<OwnerTag icon="analytics-outline" label={m.t('Recorded GPS trail','المسار اللي قطعته')}/>}</View>{route.length>1&&<OwnerTag icon="trail-sign-outline" label={m.t('Planned route','المسار المقترح')}/>}{!!routeInfo&&<Text style={{fontSize:13,lineHeight:24,color:m.muted,textAlign:m.align}}>{routeInfo}</Text>}{mechanic?<MechanicNote>{data?.state==='ARRIVED'?m.t('Customer confirmed arrival.','العميل أكّد وصوله.'):data?.location?m.t('Customer is sharing a recent location. Updates expire after 45 seconds without GPS.','العميل يشارك موقعًا حديثًا. ينتهي عرضه بعد 45 ثانية بدون تحديث.'):m.t('No current location is shared. The customer controls sharing.','لا يوجد موقع مباشر مشارك. العميل يتحكّم بالمشاركة.')}</MechanicNote>:serviceFinished?<MechanicNote>{currentStatus==='COMPLETED'?m.t('The workshop completed your service.','الورشة أنهت الخدمة.'):m.t('The workshop is working on your car.','الورشة حاليًا بتشتغل على سيارتك.')}</MechanicNote>:data?.state==='ARRIVED'?<MechanicNote>{m.t('You confirmed arrival. Check My requests for service updates.','أكّدت وصولك. تابع تحديثات الخدمة من «طلباتي».')}</MechanicNote>:<>{!tracking?<><Text style={{fontSize:12,lineHeight:23,color:m.muted,textAlign:m.align}}>{m.t('Foreground GPS only. Map and road routing use external providers. Sharing with your mechanic is optional and stops when you leave this screen or start service.','GPS أثناء فتح الشاشة فقط. الخريطة والمسار يستخدمان مزوّدين خارجيين. المشاركة مع الميكانيكي اختيارية وتتوقف عند مغادرة الشاشة أو بدء الخدمة.')}</Text><OwnerButton secondary label={share?m.t('Sharing with mechanic: on','مشاركة الموقع مع الميكانيكي: مفعّلة'):m.t('Sharing with mechanic: off','مشاركة الموقع مع الميكانيكي: متوقفة')} onPress={()=>setShare(v=>!v)}/><OwnerButton label={m.t('Start workshop journey','بدء الرحلة إلى الورشة')} busy={busy} onPress={()=>void (testMode?startTest():start())}/></>:<><OwnerTag active icon="navigate-outline" label={m.t('Journey in progress','الرحلة جارية')}/><Text style={{fontSize:12,color:m.muted,textAlign:m.align}}>{fresh?m.t('GPS accuracy: ','دقة GPS: ')+Math.round(accuracy||0)+' m':m.t('Waiting for a fresh GPS fix…','بانتظار قراءة GPS حديثة…')}</Text><OwnerButton secondary label={m.t('Update road route','تحديث مسار الطريق')} disabled={!position||!fresh} busy={busy} onPress={()=>{if(position&&dest){setBusy(true);void routing(position,dest).finally(()=>setBusy(false));}}}/><OwnerButton secondary label={m.t('Stop journey & location sharing','إيقاف الرحلة ومشاركة الموقع')} busy={busy} onPress={()=>void action('stop')}/><OwnerButton label={m.t('Confirm I reached the workshop','تأكيد وصولي إلى الورشة')} disabled={testMode||!near} busy={busy} onPress={()=>void action('arrive')}/>{!near&&<Text style={{fontSize:12,lineHeight:23,color:m.muted,textAlign:m.align}}>{m.t('Arrival confirmation becomes available near the workshop with accurate GPS.','يتاح تأكيد الوصول قرب الورشة عند توفّر موقع دقيق.')}</Text>}</>}<OwnerButton secondary label={m.t('Open driving directions','فتح اتجاهات القيادة')} onPress={()=>void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${dest.latitude},${dest.longitude}&travelmode=driving`).catch(()=>setError(m.t('Could not open navigation.','تعذر فتح الملاحة.')))}/></>}</>}{!!error&&<JourneyState kind="error" title={m.t('Check your connection or location','تحقّق من اتصالك أو موقعك')} detail={error} action={{label:m.t('Retry workshop journey','إعادة تحميل رحلة الورشة'),onPress:()=>{setError('');void load();}}}/>}</OwnerSurface>}</View>;
}
