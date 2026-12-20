import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {ActivityIndicator,Image,Linking,Platform,ScrollView,View} from 'react-native';
import {File,Paths} from 'expo-file-system';
import {isAvailableAsync,shareAsync} from 'expo-sharing';
import {Ionicons} from '@expo/vector-icons';
import {MechanicApiError} from './mechanic-api';
import {MechanicNote,useMechanicTheme} from './MechanicUI';
import {Text} from './MotexaVisual';
import {OwnerButton,OwnerSurface} from './OwnerControls';
import {DecisionDetails,SafetyNotice,isUrgent,fuelLabel} from './IntelligenceEvidence';
import {IntelligenceAction,IntelligenceMark,type IntelligenceIcon} from './IntelligenceVisuals';
import {vehicleName,type OwnerVehicle} from './OwnerTypes';
import {getVehicleAssessment,generateVehicleAssessment,getVehicleAssessmentPdf,type Language,type Report,type Safety,type VehicleAssessment} from './intelligence-api';

const sectionOrder=['comparison','discussion','findings','next','towing','causes','inspections','missing','explanation','mechanic','parts','maintenance','prevention','cost'];
const sectionIcons:Record<string,IntelligenceIcon>={
  next:'list-outline',towing:'trail-sign-outline',mechanic:'construct-outline',inspections:'search-outline',
  missing:'help-circle-outline',explanation:'book-outline',findings:'clipboard-outline',causes:'pulse-outline',
  parts:'cog-outline',maintenance:'calendar-outline',prevention:'shield-checkmark-outline',cost:'wallet-outline',
};
const serviceSections:Record<string,string>={MECHANIC:'mechanic',PARTS:'parts',ROADSIDE:'towing'};
export default function VehicleAssessmentPanel({caseId,revision,photo,vehicle,latestReport,bookingOffer,consultation}:{
  caseId:string;revision:number;photo?:string|null;
  vehicle?:Pick<OwnerVehicle,'make'|'model'|'year'|'fuel'>|null;latestReport?:Report|null;bookingOffer?:ReactNode;
  consultation?:{reason:string;disabled:boolean;onOpen:()=>void};
}){
  const m=useMechanicTheme(),{t}=m;
  const language:Language=m.ar?'ar':'en';
  const active=useRef<AbortController|null>(null);
  const [report,setReport]=useState<VehicleAssessment|null>(null);
  const [currentRevision,setCurrentRevision]=useState(0);
  const [serverSafety,setServerSafety]=useState<Safety>();
  const [exporting,setExporting]=useState(false);
  const [exportError,setExportError]=useState(false);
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
      if(response.currentSafety)setServerSafety(response.currentSafety);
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
  const activeSafety=isUrgent(serverSafety)?serverSafety:isUrgent(latestSafety)?latestSafety:
    report?.safety??latestSafety;
  const knowledge=report?.kind==='KNOWLEDGE';
  const urgent=isUrgent(activeSafety);
  const reportVehicle=report?.vehicle??vehicle;
  const currentReport=!!report&&report.revision===revision&&!stale&&!urgent&&status==='ready';
  const date=report?new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short'}).format(new Date(report.createdAt)):'';
  const matchingNeeds=report?.revision===revision&&!stale&&!urgent&&latestReport?.language===language?latestReport?.vehicleNeeds:undefined;
  const serviceGuidance=!stale&&!knowledge&&!report?.services?report?.serviceGuidance:undefined;
  const noService=knowledge||serviceGuidance?undefined:matchingNeeds?.filter(need=>need.status==='NOT_CURRENTLY_INDICATED'
    &&serviceSections[need.kind]&&!report?.sections.some(section=>section.id===serviceSections[need.kind]));
  const safetyActions=new Set(activeSafety?.actions);
  const trace=knowledge?undefined:currentReport?report?.decisionTrace??latestReport?.decisionTrace:!report?latestReport?.decisionTrace:report.decisionTrace;
  const sections=sectionOrder.flatMap(id=>report?.sections.filter(section=>section.id===id)??[])
    .concat(report?.sections.filter(section=>!sectionOrder.includes(section.id))??[]);
  const findings=new Map(sections.find(section=>section.id==='findings')?.items.map(item=>[
    item.text.trim().replace(/[.!؟?]+$/u,''),item,
  ]));
  async function exportPdf(){
    if(!report?.kind||exporting)return;
    setExporting(true);setExportError(false);
    try{
      const {base64}=await getVehicleAssessmentPdf(caseId,language,report.revision);
      const name='MOTEXA-assessment-'+report.revision+'.pdf';
      if(Platform.OS==='web'){
        const bytes=Uint8Array.from(atob(base64),character=>character.charCodeAt(0));
        const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
        const link=document.createElement('a');
        link.href=url;link.download=name;
        document.body.appendChild(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),5000);
      }else{
        if(!await isAvailableAsync())throw new Error('PDF sharing unavailable');
        const file=new File(Paths.cache,'motexa-'+caseId+'-'+Date.now()+'.pdf');
        try{
          file.create();
          file.write(base64,{encoding:'base64'});
          await shareAsync(file.uri,{mimeType:'application/pdf',UTI:'com.adobe.pdf',dialogTitle:t('Save or share report','احفظ التقرير أو شاركه')});
        }finally{if(file.exists)file.delete();}
      }
    }catch{
      setExportError(true);
    }finally{setExporting(false);}
  }
  const body={color:m.ink,textAlign:m.align,writingDirection:m.ar?'rtl' as const:'ltr' as const,lineHeight:24,fontSize:15};
  const heading={...body,fontWeight:'700' as const,fontSize:16};
  const notes={...body,color:m.muted,fontSize:12,lineHeight:19};
  return <ScrollView style={{flex:1,minHeight:0}} keyboardShouldPersistTaps="handled"
    contentContainerStyle={{gap:16,paddingVertical:10,paddingHorizontal:2}}>
    {activeSafety&&(urgent||!knowledge)&&<SafetyNotice safety={activeSafety} language={language} showUnknown={!!report&&!knowledge}/>}
    <OwnerSurface padding={14} style={{gap:10}}>
      <View style={{flexDirection:m.row,alignItems:'center',gap:9}}>
        <IntelligenceMark size={31}/>
        <Text style={{...notes,flex:1,color:m.bronze,fontWeight:'700'}}>{t('MOTEXA Intelligence','موتكسا إنتليجنس')}</Text>
      </View>
      <Text accessibilityRole="header" style={{...heading,fontFamily:m.ar?undefined:'MotexaCormorant',fontSize:m.ar?22:33,lineHeight:38}}>
        {urgent?t('Emergency report','تقرير الطوارئ'):knowledge?t('Knowledge report','تقرير معرفي'):t('Vehicle assessment','تقييم المركبة')}
      </Text>
      <View style={{flexDirection:m.row,alignItems:'center',gap:9}}>
        {!!photo&&!!reportVehicle&&<Image source={{uri:photo}} accessible={false} style={{width:78,height:54,borderRadius:10}}/>}
        <View style={{flex:1,minWidth:0}}>
          <Text style={body}>{reportVehicle?[vehicleName(reportVehicle),fuelLabel(reportVehicle.fuel,m)].filter(Boolean).join(' · '):t('General automotive case','حالة مركبات عامة')}</Text>
          <Text style={notes}>{t('Revision','الإصدار')} {new Intl.NumberFormat(language).format(report?.revision??revision)}</Text>
        </View>
      </View>
    </OwnerSurface>
    {report&&<View style={{gap:7,paddingVertical:4}}>
      <View style={{gap:5}}>
        <Text accessibilityRole="header" style={heading}>{t('Assessment summary','ملخّص التقييم')}</Text>
        <Text selectable style={body}>{urgent&&stale?activeSafety?.warning:report.summary}</Text>
        <Text style={notes}>{t('Saved','تم الحفظ')} · {date} · {t('Messages reviewed','الرسائل المراجَعة')} {new Intl.NumberFormat(language).format(report.turnsReviewed)}</Text>
      </View>
      {stale&&<MechanicNote>{t('This saved report predates the latest messages. Update it to include them.',
        'حُفظ هذا التقرير قبل الرسائل الأخيرة. حدّثه لتضمينها.')}</MechanicNote>}
      {(stale||report.formatVersion!==2)&&status==='ready'&&<OwnerButton compact tone="copper" label={t('Update report','حدّث التقرير')} onPress={()=>void load(true)}/>}
      {!stale&&report.formatVersion===2&&status==='ready'&&<IntelligenceAction icon="download-outline" disabled={exporting}
        label={exporting?t('Preparing PDF…','جارٍ إعداد PDF…'):Platform.OS==='web'?t('Download PDF','نزّل PDF'):t('Save or share PDF','احفظ PDF أو شاركه')}
        onPress={()=>void exportPdf()}/>}
      {exportError&&<MechanicNote error>{t('Could not export the current report. Refresh the report and try again.','تعذّر تصدير التقرير الحالي. حدّث التقرير وحاول مجددًا.')}</MechanicNote>}
    </View>}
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
    {!urgent&&!!findings.size&&<View style={{gap:6,paddingTop:10,borderTopWidth:1,borderColor:m.border}}>
      <Text accessibilityRole="header" style={heading}>{t('Reported observations','الملاحظات المُبلّغ عنها')}</Text>
      {Array.from(findings,([key, item])=><Text selectable key={key} style={body}>{item.text}</Text>)}
    </View>}
    {!!trace&&(!urgent||trace.outcome==='SAFETY_ONLY')&&
      <DecisionDetails key={(trace.revision??revision)+':'+language} trace={trace}/>}
    {!stale&&report?.services?.some(service=>service.status!=='INSUFFICIENT_EVIDENCE')&&(!urgent||report.kind==='EMERGENCY')&&<OwnerSurface padding={13} style={{gap:9}}>
      <Text accessibilityRole="header" style={heading}>{t('Service guidance','توجيهات الخدمات')}</Text>
      {report.services.map(service=>{
        const names={ONLINE:t('Online mechanic consultation','استشارة ميكانيكي عن بُعد'),ON_SITE:t('Mobile mechanic','ميكانيكي متنقل'),
          WORKSHOP:t('Workshop inspection','فحص في ورشة'),PARTS:t('Spare parts','قطع الغيار'),
          TOWING:t('Roadside assistance / towing','مساعدة على الطريق / سحب'),EMERGENCY:t('Local emergency services','الطوارئ المحلية')};
        const states={REQUIRED:t('Required','مطلوبة'),RECOMMENDED:t('Recommended','موصى بها'),
          CONDITIONAL:t('Conditional','مشروطة'),INSUFFICIENT_EVIDENCE:t('Insufficient evidence','أدلة غير كافية')};
        return <View key={service.mode} style={{gap:2,paddingVertical:4}}>
          <Text style={heading}>{names[service.mode]}</Text>
          <Text style={{...notes,color:m.bronze,fontWeight:'700'}}>{states[service.status]}</Text>
          {service.status!=='INSUFFICIENT_EVIDENCE'&&<Text selectable style={body}>{service.reason}</Text>}
        </View>;
      })}
    </OwnerSurface>}
    {!urgent&&!!serviceGuidance?.length&&<OwnerSurface padding={13} style={{gap:10}}>
      <Text accessibilityRole="header" style={heading}>{t('Which service do I need?','شو الخدمة اللي بحتاجها؟')}</Text>
      {serviceGuidance.map(need=>{
        const title=need.kind==='MECHANIC'?t('Mechanic inspection','فحص ميكانيكي'):
          need.kind==='PARTS'?t('Spare parts','قطع غيار'):t('Roadside assistance or towing','مساعدة على الطريق أو ونش');
        const states={REQUIRED:t('Required','مطلوب'),POTENTIALLY_REQUIRED:t('May be needed','قد يلزم'),
          INSUFFICIENT_EVIDENCE:t('More details needed','بحاجة لمعلومات إضافية'),
          NOT_CURRENTLY_INDICATED:t('Currently unindicated','ما في مؤشر حاليًا')};
        return <View key={need.kind} style={{gap:3,borderTopWidth:1,borderTopColor:m.border,paddingTop:7}}>
          <Text style={heading}>{title}</Text>
          <Text style={{...notes,fontWeight:'700'}}>{states[need.status]}</Text>
          <Text selectable style={body}>{need.reason}</Text>
        </View>;
      })}
    </OwnerSurface>}
    {(!urgent||!stale?sections:[]).filter(section=>(urgent||section.id!=='findings')&&!(trace?.hypotheses.length&&['causes','inspections','missing'].includes(section.id))&&
      !(urgent&&!['next','findings','towing'].includes(section.id))).map(section=>{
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
            <Text selectable style={item.language?{...body,writingDirection:item.language==='ar'?'rtl':'ltr',textAlign:item.language==='ar'?'right':'left'}:body}>{item.text}</Text>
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
    {!urgent&&!!noService?.length&&<OwnerSurface padding={13} frosted>
      <Text accessibilityRole="header" style={heading}>{t('Services not currently indicated','خدمات لا تبدو لازمة حاليًا')}</Text>
      {noService.map(need=><View key={need.kind} style={{gap:2}}>
        <Text style={{...notes,fontWeight:'700'}}>{need.kind==='MECHANIC'?t('Mechanic inspection','فحص ميكانيكي')
          :need.kind==='PARTS'?t('Spare parts','قطع غيار'):t('Roadside assistance','مساعدة على الطريق')}</Text>
        <Text selectable style={body}>{need.reason}</Text>
      </View>)}
    </OwnerSurface>}
    {currentReport&&!knowledge&&consultation&&<OwnerSurface padding={13} frosted>
      <Text accessibilityRole="header" style={heading}>{t('Professional advice','رأي مختص')}</Text>
      <Text selectable style={body}>{consultation.reason}</Text>
      <MechanicNote>{t('Opening Online Consultation takes you to the separate service. Your report stays private.',
        'يفتح هذا الخيار خدمة الاستشارة أونلاين بشكل مستقل. يبقى تقريرك خاصًا.')}</MechanicNote>
      <IntelligenceAction icon="chatbubble-ellipses-outline" label={t('Open Online Consultation','افتح الاستشارة أونلاين')}
        disabled={consultation.disabled} onPress={consultation.onOpen}/>
    </OwnerSurface>}
    {currentReport&&!knowledge&&bookingOffer}
    {report&&!knowledge&&<Text style={notes}>{t('This remote assessment cannot confirm a fault. A qualified inspection may be needed.',
      'التقييم عن بُعد لا يؤكد وجود عطل. قد يلزم فحص لدى مختص.')}</Text>}
  </ScrollView>;
}

