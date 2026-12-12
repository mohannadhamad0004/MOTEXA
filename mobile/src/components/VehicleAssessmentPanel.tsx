import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {ActivityIndicator,Linking,ScrollView,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {MechanicApiError} from './mechanic-api';
import {MechanicNote,useMechanicTheme} from './MechanicUI';
import {Text} from './MotexaVisual';
import {OwnerButton,OwnerSurface} from './OwnerControls';
import {IntelligenceAction,IntelligenceHero,type IntelligenceIcon} from './IntelligenceVisuals';
import {vehicleName,type OwnerVehicle} from './OwnerTypes';
import {getVehicleAssessment,generateVehicleAssessment,type Language,type Report,type Safety,type VehicleAssessment} from './intelligence-api';

const sectionOrder=['next','towing','mechanic','inspections','missing','explanation','findings','causes','parts','maintenance','prevention','cost'];
const sectionIcons:Record<string,IntelligenceIcon>={
  next:'list-outline',towing:'trail-sign-outline',mechanic:'construct-outline',inspections:'search-outline',
  missing:'help-circle-outline',explanation:'book-outline',findings:'clipboard-outline',causes:'pulse-outline',
  parts:'cog-outline',maintenance:'calendar-outline',prevention:'shield-checkmark-outline',cost:'wallet-outline',
};
const serviceSections:Record<string,string>={MECHANIC:'mechanic',PARTS:'parts',ROADSIDE:'towing'};
const isUrgent=(safety?:Safety)=>safety?.level==='EMERGENCY'||safety?.level==='STOP_DRIVING';

function ReportSafety({safety}:{safety:Safety}){
  const m=useMechanicTheme(),urgent=isUrgent(safety);
  const color=urgent?(m.dark?'#FFC3AC':'#842F23'):m.bronze;
  const title=safety.level==='EMERGENCY'?m.t('Emergency','حالة طارئة')
    :safety.level==='STOP_DRIVING'?m.t('Stop driving','توقّف عن القيادة')
    :safety.level==='CAUTION'?m.t('Use caution','يلزم الحذر')
    :m.t('Driving safety unassessed','سلامة القيادة غير محددة');
  return <View style={{gap:6,padding:12,borderRadius:14,borderWidth:1,borderColor:color,
    backgroundColor:urgent?(m.dark?'#38241F':'#FFF1E9'):m.soft}}>
    <View style={{flexDirection:m.row,alignItems:'center',gap:8}}>
      <Ionicons name="warning-outline" size={19} color={color} accessible={false}/>
      <Text accessibilityRole={urgent?'alert':'header'} style={{flex:1,textAlign:m.align,color,fontWeight:'700',lineHeight:24}}>
        {title}
      </Text>
    </View>
    {!!safety.warning&&<Text selectable style={{textAlign:m.align,color:m.ink,lineHeight:23}}>{safety.warning}</Text>}
    {safety.actions.map((action,index)=><View key={action} style={{flexDirection:m.row,gap:8}}>
      {urgent&&<Text style={{color,fontWeight:'700',lineHeight:23}}>{new Intl.NumberFormat(m.ar?'ar':'en').format(index+1)}</Text>}
      <Text selectable style={{flex:1,textAlign:m.align,color:m.ink,lineHeight:23}}>{action}</Text>
    </View>)}
  </View>;
}

export default function VehicleAssessmentPanel({caseId,revision,photo,vehicle,latestReport,bookingOffer,consultation}:{
  caseId:string;revision:number;photo?:string|null;
  vehicle?:Pick<OwnerVehicle,'make'|'model'|'year'>|null;latestReport?:Report|null;bookingOffer?:ReactNode;
  consultation?:{reason:string;disabled:boolean;onOpen:()=>void};
}){
  const m=useMechanicTheme(),{t}=m;
  const language:Language=m.ar?'ar':'en';
  const active=useRef<AbortController|null>(null);
  const [report,setReport]=useState<VehicleAssessment|null>(null);
  const [currentRevision,setCurrentRevision]=useState(0);
  const [status,setStatus]=useState<'reading'|'saving'|'ready'|'read-error'>('reading');
  const [error,setError]=useState('');
  const [references,setReferences]=useState<string[]>([]);
  const [referenceError,setReferenceError]=useState('');
  const load=useCallback(async(generate=false)=>{
    if(active.current)return;
    const controller=new AbortController();
    active.current=controller;
    setStatus(generate?'saving':'reading');setError('');
    try{
      const response=await (generate?generateVehicleAssessment:getVehicleAssessment)(caseId,language,controller.signal);
      if(controller.signal.aborted)return;
      setReport(response.assessment);
      setCurrentRevision(response.currentRevision??0);
      setStatus('ready');
    }catch(cause){
      if(controller.signal.aborted)return;
      setError(cause instanceof MechanicApiError&&cause.status===409?'updating':'request');
      setStatus(generate?'ready':'read-error');
    }finally{
      if(active.current===controller)active.current=null;
    }
  },[caseId,language]);
  useEffect(()=>{
    let mounted=true;
    void Promise.resolve().then(()=>{if(mounted)void load();});
    return()=>{mounted=false;active.current?.abort();active.current=null;};
  },[load]);

  const stale=!!report&&report.revision<Math.max(revision,currentRevision);
  const latestSafety=latestReport?.safety;
  const urgent=isUrgent(report?.safety);
  const currentUrgent=!!latestSafety&&isUrgent(latestSafety)&&(!report||stale)
    &&(latestSafety.level!==report?.safety.level||latestSafety.warning!==report?.safety.warning);
  const reportVehicle=report?.vehicle??vehicle;
  const currentReport=!!report&&report.revision===revision&&!stale&&!urgent&&status==='ready';
  const date=report?new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short'}).format(new Date(report.createdAt)):'';
  const matchingNeeds=report?.revision===revision&&!stale&&!urgent&&latestReport?.language===language?latestReport?.vehicleNeeds:undefined;
  const noService=matchingNeeds?.filter(need=>need.status==='NOT_CURRENTLY_INDICATED'
    &&serviceSections[need.kind]&&!report?.sections.some(section=>section.id===serviceSections[need.kind]));
  const safetyActions=new Set(report?.safety.actions);
  const sections=sectionOrder.flatMap(id=>report?.sections.filter(section=>section.id===id)??[])
    .concat(report?.sections.filter(section=>!sectionOrder.includes(section.id))??[]);
  const body={color:m.ink,textAlign:m.align,lineHeight:24,fontSize:15};
  const heading={...body,fontWeight:'700' as const,fontSize:16};
  const notes={...body,color:m.muted,fontSize:12,lineHeight:19};
  return <ScrollView style={{flex:1,minHeight:0}} keyboardShouldPersistTaps="handled"
    contentContainerStyle={{gap:10,paddingVertical:6,paddingHorizontal:1}}>
    {currentUrgent&&<ReportSafety safety={latestSafety}/>}
    {report&&urgent&&<ReportSafety safety={report.safety}/>}
    <IntelligenceHero compact photo={photo}
      eyebrow={t('VEHICLE ASSESSMENT','تقييم المركبة')}
      title={reportVehicle?vehicleName(reportVehicle):t('Assessment report','تقرير التقييم')}/>
    {report&&<OwnerSurface padding={13} frosted>
      <View style={{gap:5}}>
        <Text accessibilityRole="header" style={heading}>{t('Assessment summary','ملخّص التقييم')}</Text>
        <Text selectable style={body}>{report.summary}</Text>
        <Text style={notes}>{t('Saved','تم الحفظ')} · {date} · {t('Messages reviewed','الرسائل المراجَعة')} {new Intl.NumberFormat(language).format(report.turnsReviewed)}</Text>
      </View>
      {stale&&<MechanicNote>{t('This saved report predates the latest messages. Update it to include them.',
        'حُفظ هذا التقرير قبل الرسائل الأخيرة. حدّثه لتضمينها.')}</MechanicNote>}
      {stale&&status==='ready'&&<OwnerButton compact tone="copper" label={t('Update report','حدّث التقرير')} onPress={()=>void load(true)}/>}
    </OwnerSurface>}
    {!report&&status==='ready'&&<OwnerSurface padding={13} frosted>
      <Text style={body}>{t('Create a report from this conversation and the vehicle details on file.',
        'أنشئ تقريرًا يستند إلى هذه المحادثة وبيانات المركبة المحفوظة.')}</Text>
      <OwnerButton compact tone="copper" label={t('Generate and save report','أنشئ التقرير واحفظه')} onPress={()=>void load(true)}/>
    </OwnerSurface>}
    {(status==='reading'||status==='saving')&&<View style={{flexDirection:m.row,alignItems:'center',gap:8,padding:8}}>
      <ActivityIndicator color={m.bronze}/>
      <Text accessibilityLiveRegion="polite" style={notes}>{status==='reading'?t('Opening saved report…','جارٍ فتح التقرير المحفوظ…')
        :t('Preparing and saving report…','جارٍ إعداد التقرير وحفظه…')}</Text>
    </View>}
    {!!error&&<MechanicNote error>{error==='updating'
      ?t('The conversation is updating. Try again once it is ready.','المحادثة قيد التحديث. حاول مجددًا عند اكتمالها.')
      :t('Could not load the vehicle assessment.','تعذّر تحميل تقييم المركبة.')}</MechanicNote>}
    {status==='read-error'&&<IntelligenceAction icon="refresh-outline" label={t('Retry opening report','أعِد فتح التقرير')} onPress={()=>void load()}/>}
    {report&&!urgent&&(report.safety.level==='CAUTION'||sections.some(section=>section.id==='causes'||section.id==='missing'))&&
      <ReportSafety safety={report.safety}/>}
    {sections.map(section=>{
      const ordered=section.id==='next';
      const items=urgent&&ordered?section.items.filter(item=>!safetyActions.has(item.text)):section.items;
      if(!items.length)return null;
      const actionLabel=ordered||section.id==='towing'&&urgent?t(urgent?'Urgent actions':'Recommended actions',urgent?'إجراءات عاجلة':'إجراءات موصى بها')
        :['mechanic','inspections','maintenance','cost'].includes(section.id)?t('Recommended','موصى به')
        :section.id==='prevention'?t('Optional','اختياري'):undefined;
      const open=references.includes(section.id);
      const rows=items.map(item=>({...item,sources:item.citations?.filter(citation=>/^https:\/\//i.test(citation.url))??[]}));
      const hasSources=rows.some(item=>item.sources.length);
      return <OwnerSurface key={section.id} padding={13} style={{gap:9}}>
        <View style={{flexDirection:m.row,alignItems:'center',gap:10}}>
          <View style={{borderRadius:11,width:34,height:34,backgroundColor:m.soft,alignItems:'center',justifyContent:'center'}}>
            <Ionicons name={sectionIcons[section.id]??'document-text-outline'} size={18} color={m.bronze} accessible={false}/>
          </View>
          <View style={{flex:1,minWidth:0}}>
            {!!actionLabel&&<Text style={{...notes,color:urgent&&(ordered||section.id==='towing')?(m.dark?'#FFC3AC':'#842F23'):m.bronze,
              fontWeight:'700'}}>{actionLabel}</Text>}
            <Text accessibilityRole="header" style={heading}>{section.title}</Text>
          </View>
        </View>
        {rows.map((item,index)=><View key={item.text} style={{flexDirection:m.row,gap:8}}>
          {ordered&&<Text style={{...notes,color:m.bronze,fontWeight:'700',paddingTop:3}}>
            {new Intl.NumberFormat(language).format(index+1+(urgent?safetyActions.size:0))}
          </Text>}
          <View style={{flex:1,minWidth:0}}>
            <Text selectable style={body}>{item.text}</Text>
            {open&&item.sources.map(citation=><Text key={citation.id} accessibilityRole="link"
              style={{...notes,color:m.bronze,textDecorationLine:'underline',paddingVertical:8}}
              onPress={()=>{setReferenceError('');void Linking.openURL(citation.url).catch(()=>setReferenceError(section.id));}}>
              {m.ar?citation.publisher:citation.publisher+' · '+citation.title}
              {citation.scope==='terminology-only'?' · '+t('Reference only','مرجع للمصطلح فقط'):''}
            </Text>)}
          </View>
        </View>)}
        {hasSources&&<View style={{alignItems:m.ar?'flex-end':'flex-start',gap:3}}>
          <IntelligenceAction icon={open?'chevron-up':'chevron-down'} label={open?t('Hide references','إخفاء المراجع'):t('Evidence and references','الأدلة والمراجع')}
            expanded={open} onPress={()=>setReferences(current=>open?current.filter(id=>id!==section.id):[...current,section.id])}/>
          {open&&referenceError===section.id&&<MechanicNote error>{t('Could not open this reference.','تعذّر فتح هذا المرجع.')}</MechanicNote>}
        </View>}
      </OwnerSurface>;
    })}
    {!!noService?.length&&<OwnerSurface padding={13} frosted>
      <Text accessibilityRole="header" style={heading}>{t('Services not currently indicated','خدمات لا تبدو لازمة حاليًا')}</Text>
      {noService.map(need=><View key={need.kind} style={{gap:2}}>
        <Text style={{...notes,fontWeight:'700'}}>{need.kind==='MECHANIC'?t('Mechanic inspection','فحص ميكانيكي')
          :need.kind==='PARTS'?t('Spare parts','قطع غيار'):t('Roadside assistance','مساعدة على الطريق')}</Text>
        <Text selectable style={body}>{need.reason}</Text>
      </View>)}
    </OwnerSurface>}
    {currentReport&&consultation&&<OwnerSurface padding={13} frosted>
      <Text accessibilityRole="header" style={heading}>{t('Professional advice','رأي مختص')}</Text>
      <Text selectable style={body}>{consultation.reason}</Text>
      <MechanicNote>{t('Opening Online Consultation takes you to the separate service. Your report stays private.',
        'يفتح هذا الخيار خدمة الاستشارة أونلاين بشكل مستقل. يبقى تقريرك خاصًا.')}</MechanicNote>
      <IntelligenceAction icon="chatbubble-ellipses-outline" label={t('Open Online Consultation','افتح الاستشارة أونلاين')}
        disabled={consultation.disabled} onPress={consultation.onOpen}/>
    </OwnerSurface>}
    {currentReport&&bookingOffer}
  </ScrollView>;
}
