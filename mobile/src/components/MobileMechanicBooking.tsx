import type {IntelligenceServiceSeed,ServiceHandoff} from './intelligence-api';
import {useEffect,useRef,useState} from 'react';
import {View} from 'react-native';
import {Text,useReducedMotion} from './MotexaVisual';
import {MechanicField,MechanicNote,useMechanicTheme} from './MechanicUI';
import {OwnerButton as MechanicButton,OwnerSurface} from './OwnerControls';
import {OwnerLine} from './OwnerUI';
import {JourneyState} from './design-system';
import OwnerCarPhotoPicker from './OwnerCarPhotoPicker';
import OwnerVehicleEditor from './OwnerVehicleEditor';
import WorkshopMap from './WorkshopMap';
import {askPosition} from './workshop-location';
import {workshopPoint} from './workshop-directions';
import {ServiceJourneyHeading,ServiceJourneyPanel,ServiceJourneySteps} from './ServiceJourneyPanel';

import type {Handoff} from './consultation-api';
import type {GeoPoint} from './workshop-map';
import {mechanicApi,mechanicSpecializations} from './mechanic-api';
import {vehicleName,type OwnerVehicle,type OwnerVehicleInput} from './OwnerTypes';
import {mobileError,mobileKey,mobileService,type MobileBooking,type MobileMechanic} from './mobile-service-api';

const problems = [
  ['Vehicle will not start','السيارة لا تعمل'],
  ['Warning light or electrical issue','ضوء تحذير أو مشكلة كهربائية'],
  ['Noise, vibration or handling issue','صوت أو اهتزاز أو مشكلة في القيادة'],
  ['Other mechanical issue','مشكلة ميكانيكية أخرى'],
] as const;
const defaultCenter = {latitude:31.9,longitude:35.2};

export default function MobileMechanicBooking({vehicles,activeVehicleId,onVehicle,onOpen,onExit,onStageChange,handoff,assessment,serviceSeed}:{
  vehicles:OwnerVehicle[]; activeVehicleId?:string; handoff?:Handoff; assessment?:ServiceHandoff;serviceSeed?:IntelligenceServiceSeed;
  onVehicle:(vehicle:OwnerVehicle)=>void; onOpen:(id:string)=>void; onExit:()=>void; onStageChange:()=>void;
}) {
  const {t,ar,align,ink,dark} = useMechanicTheme();
  const reduced=useReducedMotion();
  const [highlight,setHighlight]=useState("");
  const [discover,setDiscover]=useState<'all'|'nearest'>('all');
  const [currentPosition,setCurrentPosition]=useState<GeoPoint|null>(null);
  const [stage,setStage] = useState<'vehicle'|'add'|'problem'|'location'|'mechanics'|'review'>('vehicle');
  const [vehicleId,setVehicleId] = useState(handoff?.vehicleId ?? activeVehicleId ?? '');
  const [problem,setProblem] = useState<number|null>(handoff?3:null);
  const [description,setDescription] = useState(handoff?.description.slice(0,2000)??(assessment?(assessment.draft?.note||t('The Intelligence assessment will be available after acceptance.','سيكون تقييم موتكسا متاحاً بعد قبول الطلب.')):''));
  const [specialization,setSpecialization] = useState(handoff?.specialization??assessment?.draft?.specialty??serviceSeed?.specialty??'');
  const [photos,setPhotos] = useState<string[]>([]);
  const [address,setAddress] = useState('');
  const [coordinates,setCoordinates] = useState({lat:'',lon:''});
  const [mechanics,setMechanics] = useState<MobileMechanic[]>([]);
  const [selected,setSelected] = useState<MobileMechanic|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [checking,setChecking] = useState(true);
  const [checkRetry,setCheckRetry] = useState(0);
  const [checkFailed,setCheckFailed] = useState(false);
  const operation = useRef(false);
  const key = useRef({body:'',id:''});
  const vehicleKey = useRef({body:'',id:''});
  const vehicle = vehicles.find(item=>item.id===vehicleId);
  const destination = coordinates.lat.trim() && coordinates.lon.trim()
    ? workshopPoint(Number(coordinates.lat),Number(coordinates.lon)) : null;
  const sharing = handoff && handoff.vehicleId===vehicleId;
  const specialty = mechanicSpecializations.find(([id])=>id===specialization);
  const steps = [t('Vehicle','المركبة'),t('Problem','المشكلة'),t('Meeting point','نقطة اللقاء'),
    t('Mechanic','الميكانيكي'),t('Review','المراجعة')];
  const step = {vehicle:0,add:0,problem:1,location:2,mechanics:3,review:4}[stage];
  const heading = {fontSize:ar?20:27,lineHeight:32,fontFamily:ar?undefined:'MotexaCormorant',color:ink,textAlign:align};
  const open = useRef(onOpen);
  useEffect(() => {open.current = onOpen;},[onOpen]);
  useEffect(() => {
    let live = true;
    void mechanicApi<{request:MobileBooking|null}>(mobileService+'/requests/active').then(({request})=>{
      if (live && request) open.current(request.id);
    }).catch(()=>{if (live) setCheckFailed(true);}).finally(()=>{if (live) setChecking(false);});
    return ()=>{live=false;};
  },[checkRetry]);

  function go(next: typeof stage) {setError('');setStage(next);onStageChange();}

  async function run(task:()=>Promise<void>) {
    if (operation.current) return;
    operation.current=true;
    setBusy(true);
    setError('');
    try {await task();}
    catch (e) {setError(mobileError(e,t));}
    finally {operation.current=false;setBusy(false);}
  }

  async function saveVehicle(values:OwnerVehicleInput) {
    await run(async()=>{
      const body = JSON.stringify(values);
      if (body!==vehicleKey.current.body) vehicleKey.current={body,id:mobileKey()};
      const result = await mechanicApi<{vehicle:OwnerVehicle}>('/api/customer/vehicles','POST',{
        ...values,clientVehicleId:vehicleKey.current.id,
      });
      onVehicle(result.vehicle);
      vehicleKey.current={body:'',id:''};
      setVehicleId(result.vehicle.id);
      go('vehicle');
    });
  }

  function pickPoint(point:GeoPoint) {
    setCoordinates({lat:point.latitude.toFixed(6),lon:point.longitude.toFixed(6)});
  }

  async function locate() {
    await run(async()=>{
      try {
        const position = await locateCustomer();
        pickPoint(position);
      } catch {
        setError(t('Location unavailable. Allow location or select a point manually.','الموقع غير متاح. اسمح بالوصول للموقع أو حدّد نقطة يدويًا.'));
      }
    });
  }

  async function locateCustomer() {
    const {coords} = await askPosition();
    const position = workshopPoint(coords.latitude, coords.longitude);
    if (!position || (coords.accuracy != null && coords.accuracy > 150)) throw Error();
    setCurrentPosition(position);
    return position;
  }

  async function find(nearest = discover === 'nearest') {
    if (!destination) return;
    await run(async()=>{
      let origin = currentPosition;
      if (nearest && !origin) {
        try { origin = await locateCustomer(); }
        catch {
          setError(t('Location unavailable. Distances are from the meeting point.','الموقع غير متاح. المسافات محسوبة من نقطة اللقاء.'));
        }
      }
      const result = await mechanicApi<{mechanics:MobileMechanic[]}>(mobileService+'/mechanics/search','POST',{
        destination, specialization, ...(origin ? {origin} : {}),
      });
      setMechanics(result.mechanics);
      setSelected(null);
      setHighlight(nearest || (stage !== 'mechanics' && origin) ? result.mechanics[0]?.userId ?? '' : '');
      if (stage !== 'mechanics') go('mechanics');
    });
  }

  function chooseDiscovery(next:typeof discover) {
    setDiscover(next);
    if (next === 'all') { setHighlight(''); return; }
    if (currentPosition) setHighlight(mechanics[0]?.userId ?? '');
    else void find(true);
  }

  function mechanicDistance(item:MobileMechanic) {
    return (item.distanceKm === 0 ? t('<1','أقل من ١') : item.distanceKm.toLocaleString(ar?'ar':'en'))+' '+t('km','كم');
  }

  function selectMechanic(item:MobileMechanic) {
    setSelected(item);
    go('review');
  }

  async function submit() {
    if (!selected || !vehicle || !destination || problem===null) return;
    await run(async()=>{
      const payload = {
        mechanicId:selected.userId,vehicleId:vehicle.id,destination,address,specialization,
        title:sharing?handoff.title:t(problems[problem][0],problems[problem][1]),description,photos,
        ...(sharing?{consultationSourceId:handoff.id}:{}),
        ...(assessment?{intelligenceHandoffId:assessment.id}:{}),
      };
      const body=JSON.stringify(payload);
      if (key.current.body!==body) key.current={body,id:mobileKey()};
      const {request}=await mechanicApi<{request:MobileBooking}>(mobileService+'/requests','POST',{...payload,clientRequestId:key.current.id});
      onOpen(request.id);
    });
  }

  if (checking || checkFailed) return <OwnerSurface>
    {checking?<JourneyState kind="loading" title={t('Checking for a saved mobile request…','جارٍ التحقق من وجود طلب متنقل محفوظ…')}/>
      :<MechanicNote error>{t('Could not load your mobile requests.','تعذّر تحميل طلباتك المتنقلة.')}</MechanicNote>}
    {checkFailed && <MechanicButton label={t('Retry','إعادة المحاولة')} onPress={()=>{setCheckFailed(false);setChecking(true);setCheckRetry(n=>n+1);}}/>}
    <MechanicButton secondary label={t('Back','رجوع')} onPress={onExit}/>
  </OwnerSurface>;

  return <View style={{gap:14}} testID="mobile-mechanic-booking">
    <ServiceJourneyPanel highlighted>
      <ServiceJourneyHeading icon="navigate-outline" title={t('Mobile mechanic','ميكانيكي متنقل')}/>
      <ServiceJourneySteps steps={steps} current={step}/>
    </ServiceJourneyPanel>
    {stage==='vehicle' && <OwnerSurface>
      <Text style={heading}>{t('Choose a vehicle','اختر مركبة')}</Text>
      {!vehicles.length && <MechanicNote>{t('Add a vehicle to continue.','أضف مركبة للمتابعة.')}</MechanicNote>}
      {vehicles.map(item=><MechanicButton key={item.id} secondary={item.id!==vehicleId} label={vehicleName(item)} disabled={!!assessment&&item.id!==assessment.vehicleId} onPress={()=>setVehicleId(item.id)}/>)}
      {!assessment&&<MechanicButton secondary label={t('Add a vehicle','أضف مركبة')} onPress={()=>go('add')}/>}
      <MechanicButton label={t('Continue','متابعة')} disabled={!vehicle} onPress={()=>go('problem')}/>
    </OwnerSurface>}
    {stage==='add' && <OwnerVehicleEditor busy={busy} onSave={saveVehicle} onCancel={()=>go('vehicle')}/>}
    {stage==='problem' && <OwnerSurface>
      <Text style={heading}>{t('Select the problem','اختر المشكلة')}</Text>
      {problems.map(([en,arText],i)=><MechanicButton key={en} secondary={problem!==i} label={t(en,arText)} onPress={()=>setProblem(i)}/>)}
      <Text style={heading}>{t('Required specialization','الاختصاص المطلوب')}</Text>
      {mechanicSpecializations.map(([id,en,arText])=><MechanicButton key={id} secondary={id!==specialization} label={t(en,arText)} onPress={()=>setSpecialization(id)}/>)}
      <MechanicField label={t('Describe the problem','صف المشكلة')} value={description} onChangeText={setDescription} multiline maxLength={2000}/>
      <Text style={heading}>{t('Issue photos (optional)','صور المشكلة (اختياري)')}</Text>
      {Array.from({length:Math.min(3,photos.length+1)},(_,i)=><OwnerCarPhotoPicker key={i} base64={photos[i]} removed={false} busy={busy} purpose="issue" compact onChange={(photo)=>{
        setError('');
        if (photo && photo.length>2400000) {
          setError(t('Choose an issue photo under 1.8 MB.','اختر صورة للمشكلة بحجم أقل من 1.8 ميغابايت.'));
          return;
        }
        setPhotos(current=>photo?[...current.slice(0,i),photo,...current.slice(i+1)]:current.filter((_,index)=>index!==i));
      }}/>)}
      <MechanicButton label={t('Continue to location','متابعة إلى الموقع')} disabled={problem===null||!specialization||description.trim().length<5} onPress={()=>go('location')}/>
      <MechanicButton secondary label={t('Back to vehicle','العودة إلى المركبة')} onPress={()=>go('vehicle')}/>
    </OwnerSurface>}
    {stage==='location' && <OwnerSurface>
      <Text style={heading}>{t('Where should the mechanic come?','أين تريد أن يصل الميكانيكي؟')}</Text>
      <MechanicButton secondary busy={busy} label={t('Use my GPS location','استخدام موقعي الحالي')} onPress={()=>void locate()}/>
      <MechanicNote>{t('Tap the map or enter coordinates for the meeting point. The selected mechanic sees the exact location after accepting.','اضغط الخريطة أو أدخل إحداثيات نقطة اللقاء. يظهر الموقع الدقيق للميكانيكي المختار بعد قبوله.')}</MechanicNote>
      <WorkshopMap destination={destination||defaultCenter} title={t('Select a meeting point','اختيار نقطة اللقاء')}
        directory={{language:ar?'ar':'en',light:!dark,reduced,pins:[]}} onPick={pickPoint}/>
      <View style={{direction:'ltr',flexDirection:ar?'row-reverse':'row',gap:8}}>
        <View style={{flex:1,minWidth:0}}><MechanicField label={t('Latitude','خط العرض')} value={coordinates.lat}
          keyboardType="numbers-and-punctuation" onChangeText={lat=>setCoordinates(point=>({...point,lat}))}/></View>
        <View style={{flex:1,minWidth:0}}><MechanicField label={t('Longitude','خط الطول')} value={coordinates.lon}
          keyboardType="numbers-and-punctuation" onChangeText={lon=>setCoordinates(point=>({...point,lon}))}/></View>
      </View>
      <MechanicField label={t('Address or landmark (optional)','العنوان أو معلم قريب (اختياري)')} value={address} onChangeText={setAddress} maxLength={300}/>
      <MechanicButton label={t('Find available mechanics','ابحث عن ميكانيكيين متاحين')} busy={busy} disabled={!destination} onPress={()=>void find()}/>
      <MechanicButton secondary label={t('Back to problem','العودة إلى المشكلة')} disabled={busy} onPress={()=>go('problem')}/>
    </OwnerSurface>}
    {stage==='mechanics' && <>
      <View style={{flexDirection:ar?'row-reverse':'row',flexWrap:'wrap',gap:8}}>
        <MechanicButton compact secondary={discover!=='all'} label={t('All Mechanics','كل الميكانيكيين')}
          disabled={busy} onPress={()=>chooseDiscovery('all')}/>
        <MechanicButton compact secondary={discover!=='nearest'} label={t('Nearest to Me','الأقرب إليّ')}
          disabled={busy} onPress={()=>chooseDiscovery('nearest')}/>
      </View>
      {destination&&<ServiceJourneyPanel padding={12}>
        <ServiceJourneyHeading icon="location-outline" title={t('Mechanics near your meeting point','الميكانيكيون قرب نقطة اللقاء')}
          subtitle={t('Map pins show approximate areas. Tap a marker to highlight it.','تُظهر العلامات مناطق تقريبية. اضغط على علامة لإبرازها.')}/>
        <WorkshopMap destination={destination} position={currentPosition} height={310}
          title={t('Available mobile mechanics','الميكانيكيون المتنقلون المتاحون')}
          directory={{language:ar?'ar':'en',light:!dark,reduced,selectedId:highlight,vehicleMarker:!!currentPosition,
            pins:mechanics.filter(item=>item.discoveryPoint).map(item=>({id:item.userId,name:item.user.fullName,
              point:item.discoveryPoint,rating:item.rating??null}))}}
          onSelect={setHighlight}/>
        {currentPosition&&<MechanicNote>{t('Your GPS location is marked on the map.','موقعك الحالي مبيّن على الخريطة.')}</MechanicNote>}
      </ServiceJourneyPanel>}
      {mechanics.filter(item=>item.userId===highlight).map(item=><OwnerSurface key={item.userId}>
        <Text style={heading}>{item.user.fullName}</Text>
        {!!item.city&&<OwnerLine label={t('City','المدينة')} value={item.city}/>}
        <OwnerLine label={t('Specializations','الاختصاصات')} value={item.specializations.map(id=>{
          const label=mechanicSpecializations.find(entry=>entry[0]===id);
          return label?t(label[1],label[2]):id;
        }).join(' · ')}/>
        <OwnerLine label={t('Approx. distance','المسافة التقريبية')} value={mechanicDistance(item)}/>
        <MechanicButton label={t('Select mechanic','اختر الميكانيكي')} onPress={()=>selectMechanic(item)}/>
      </OwnerSurface>)}
      <Text style={heading}>{t('Available verified mechanics','الميكانيكيون المعتمدون المتاحون')}</Text>
      {!mechanics.length && <MechanicNote>{t('No available mechanics match this specialization near your location.','لا يوجد ميكانيكيون متاحون بهذا الاختصاص بالقرب من موقعك.')}</MechanicNote>}
      {mechanics.map(item=><OwnerSurface key={item.userId}>
        <Text style={heading}>{item.user.fullName}</Text>
        <OwnerLine label={t('Availability','التوفر')} value={t('Available · Verified','متاح · معتمد')}/>
        {!!item.city && <OwnerLine label={t('City','المدينة')} value={item.city}/>}
        {item.yearsOfExperience!=null && <OwnerLine label={t('Years of experience','سنوات الخبرة')} value={String(item.yearsOfExperience)}/>}
        <OwnerLine label={t('Specializations','الاختصاصات')} value={item.specializations.map(id=>{const label=mechanicSpecializations.find(x=>x[0]===id);return label?t(label[1],label[2]):id;}).join(' · ')}/>
        {!!item.experienceSummary && <Text style={{color:ink,textAlign:align}}>{item.experienceSummary}</Text>}
        <OwnerLine label={t('Rating','التقييم')} value={item.rating==null?t('No reviews yet','لا توجد تقييمات بعد'):item.rating.toFixed(1)+' / 5 · '+item.ratingCount}/>
        <OwnerLine label={t('Approx. distance / arrival','المسافة / الوصول التقريبي')} value={mechanicDistance(item)+' · '+item.estimatedMinutes+' '+t('min','دقيقة')}/>
        <MechanicButton label={t('Select mechanic','اختر الميكانيكي')} onPress={()=>selectMechanic(item)}/>
      </OwnerSurface>)}
      <MechanicButton secondary busy={busy} label={t('Refresh availability','تحديث التوفر')} onPress={()=>void find()}/>
      <MechanicButton secondary label={t('Change location','تغيير الموقع')} onPress={()=>go('location')}/>
    </>}
    {stage==='review' && selected && vehicle && destination && <OwnerSurface>
      <Text style={heading}>{t('Review mobile service request','راجع طلب الخدمة المتنقلة')}</Text>
      <OwnerLine label={t('Vehicle','المركبة')} value={vehicleName(vehicle)}/>
      <OwnerLine label={t('Mechanic','الميكانيكي')} value={selected.user.fullName}/>
      {problem!==null && <OwnerLine label={t('Problem','المشكلة')} value={t(problems[problem][0],problems[problem][1])}/>}
      {!!specialty && <OwnerLine label={t('Specialization','الاختصاص')} value={t(specialty[1],specialty[2])}/>}
      <OwnerLine label={t('Description','الوصف')} value={description}/>
      <OwnerLine label={t('Meeting point','نقطة اللقاء')} value={[address,destination.latitude+', '+destination.longitude].filter(Boolean).join(' · ')}/>
      {assessment&&<MechanicNote>{t('The selected mechanic can read the shared Intelligence assessment after acceptance.','يمكن للميكانيكي المحدد قراءة تقييم موتكسا المشترك بعد القبول.')}</MechanicNote>}
      {sharing&&<MechanicNote>{t('The consultation report and its problem attachments will be shared after acceptance.','ستتم مشاركة تقرير الاستشارة ومرفقات المشكلة بعد القبول.')}</MechanicNote>}
      <OwnerLine label={t('Photos attached','الصور المرفقة')} value={String(photos.length)}/>
      <MechanicButton label={t('Send request','أرسل الطلب')} busy={busy} onPress={()=>void submit()}/>
      <MechanicButton secondary label={t('Choose another mechanic','اختر ميكانيكيًا آخر')} disabled={busy} onPress={()=>void find()}/>
      <MechanicButton secondary label={t('Edit problem details','عدّل تفاصيل المشكلة')} disabled={busy} onPress={()=>go('problem')}/>
    </OwnerSurface>}
    {!!error && <MechanicNote error>{error}</MechanicNote>}
  </View>;
}
