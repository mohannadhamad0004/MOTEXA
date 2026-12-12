import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,KeyboardAvoidingView,Linking,Platform,ScrollView,View,useWindowDimensions,type TextInput} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import VehicleAssessmentPanel from './VehicleAssessmentPanel';
import IntelligenceBookingOffer,{isIntelligenceBookingMode,requiresRoadsideAssistance} from './IntelligenceBookingOffer';
import {ServiceJourneyPanel} from './ServiceJourneyPanel';
import {HeroReveal,Text} from './MotexaVisual';
import Pressable from './MotionPressable';
import {IntelligenceAction,IntelligenceHero} from './IntelligenceVisuals';
import {MechanicNote,useMechanicTheme} from './MechanicUI';
import {OwnerButton,OwnerField,OwnerSurface} from './OwnerControls';
import {MechanicApiError,mechanicSpecializations} from './mechanic-api';
import {vehicleName,type OwnerVehicle} from './OwnerTypes';
import {
  checkSafety,consentToHandoff,diagnose,getCase,getCases,requestFeedback,type CaseDetail,type Citation,type IntelligenceBookingDraft,type IntelligenceBookingMode,type Language,type Report,type Safety,type SavedCase,type ServiceHandoff,
} from './intelligence-api';

const critical = (safety?: Safety) => safety?.level === 'STOP_DRIVING' || safety?.level === 'EMERGENCY';
const mechanicLabel = (mode: IntelligenceBookingMode, t: ReturnType<typeof useMechanicTheme>['t']) =>
  mode === 'WORKSHOP' ? t('Find a workshop','ابحث عن ورشة') : t('Find a mobile mechanic','ابحث عن ميكانيكي متنقل');

function SafetyAlert({safety}:{safety:Safety}){
  const m=useMechanicTheme();
  if(!safety.warning&&!safety.actions.length)return null;
  const ink=m.dark?'#FFC6A7':'#853825';
  return <View testID="intelligence-safety" style={{padding:13,gap:6,borderRadius:16,borderWidth:1,
    borderColor:ink,backgroundColor:m.dark?'#392420':'#FFF0E8'}}>
    <View style={{direction:'ltr',flexDirection:m.row,alignItems:'center',gap:8}}>
      <Ionicons name="warning-outline" size={21} color={ink} accessible={false}/>
      <Text accessibilityLiveRegion="assertive" accessibilityRole="alert"
        style={{flex:1,color:ink,textAlign:m.align,fontWeight:'700',lineHeight:24}}>
        {safety.level==='EMERGENCY'?m.t('Immediate danger','خطر فوري'):m.t('Safety warning','تحذير السلامة')}
      </Text>
    </View>
    {!!safety.warning&&<Text style={{color:m.ink,textAlign:m.align,lineHeight:23}}>{safety.warning}</Text>}
    {safety.actions.map(action=><Text key={action} style={{color:m.ink,textAlign:m.align,lineHeight:23}}>{action}</Text>)}
  </View>;
}

function CitationLink({citation,onError}:{citation:Citation;onError:()=>void}){
  const {ar,align,bronze,t}=useMechanicTheme();
  if(!/^https:\/\//i.test(citation.url))return null;
  return <Text accessibilityRole="link" onPress={()=>void Linking.openURL(citation.url).catch(onError)}
    style={{color:bronze,textAlign:align,textDecorationLine:'underline',paddingVertical:4,lineHeight:22}}>
    {ar?citation.publisher:citation.publisher+' · '+citation.title}
    {citation.scope==='terminology-only'?' · '+t('Reference only','مرجع للمصطلح فقط'):''}
  </Text>;
}

function ReplyLabel({latest}:{latest:boolean}){
  const m=useMechanicTheme();
  const Label=latest?HeroReveal:View;
  return <Label style={{flexDirection:m.row,alignItems:'center',gap:7}}>
    <Ionicons name="sparkles-outline" size={16} color={m.bronze} accessible={false}/>
    <Text style={{color:m.bronze,fontSize:12,lineHeight:20,fontWeight:'700',textAlign:m.align}}>
      {m.t('Intelligence','إنتليجنس')}
    </Text>
  </Label>;
}

function DiagnosticReport({report,expanded,actionable,onQuestion,onService,onError}:{
  report:Report;expanded:boolean;actionable:boolean;onQuestion:(question:string)=>void;onService?: (mode:IntelligenceBookingMode)=>void;onError:()=>void;
}){
  const m=useMechanicTheme(),{t}=m;
  const heading={color:m.ink,textAlign:m.align,fontWeight:'700' as const,fontSize:15,lineHeight:23};
  const body={color:m.ink,textAlign:m.align,lineHeight:24};
  const evidence={...body,color:m.muted,fontSize:13};
  const causes=report.knowledge?.differential??[];
  const [evidenceId,setEvidenceId]=useState('');
  const [needsOpen,setNeedsOpen]=useState(false);
  return <View style={{gap:13}} testID="intelligence-report">
    {report.generation==='UNAVAILABLE'&&<MechanicNote error>{t('The local model is unavailable. Safety checks and saved cases remain available.','النموذج المحلي غير متاح. لا تزال فحوص السلامة والحالات المحفوظة متاحة.')}</MechanicNote>}
    {!report.assistant&&report.generation==='KNOWLEDGE_ONLY'&&<MechanicNote>{report.knowledge?.status==='INSUFFICIENT_EVIDENCE'
      ?t('There isn’t enough verified evidence to suggest a cause yet.','لا توجد أدلة موثّقة كافية لاقتراح سبب حتى الآن.')
      :t('Showing reviewed knowledge without model ranking.','تُعرض المعرفة المراجَعة دون ترتيب النموذج.')}</MechanicNote>}
    {!!report.assistant&&<View style={{gap:6}}>
      <Text selectable style={body}>{report.assistant.text}</Text>
      {report.assistant.source==='REVIEWED_KNOWLEDGE'&&<MechanicNote>
        {t('Showing source-backed guidance while conversational inference is unavailable.','نعرض إرشادات مستندة إلى المصادر لأن الإجابة الحوارية غير متاحة الآن.')}
      </MechanicNote>}
      {report.assistant.citations.map(citation=><CitationLink key={citation.id} citation={citation} onError={onError}/>)}
    </View>}
    {(expanded||!report.assistant)&&<>
      {(causes.length>0 || report.possibleCauses.length>0)&&<Text style={heading}>
        {t('Possible causes · diagnosis not confirmed','أسباب محتملة · التشخيص غير مؤكّد')}
      </Text>}
      {causes.map((cause,index)=><View key={cause.id} style={{padding:12,gap:5,borderStartWidth:2,borderColor:m.border,backgroundColor:m.soft,borderRadius:12}}>
        <Text style={{...heading,color:index===0?m.bronze:m.ink}}>{cause.cause}</Text>
        <Text style={evidence}>{cause.uncertainty==='CONFLICTING'?t('Conflicting evidence','أدلة متعارضة'):
          cause.uncertainty==='LIMITED'?t('Limited evidence','أدلة محدودة'):t('Open differential','أسباب محتملة قيد التقييم')}</Text>
        {!report.assistant&&<Text style={body}>{cause.rationale}</Text>}
        <View style={{alignSelf:m.ar?'flex-end':'flex-start'}}><OwnerButton compact secondary
         label={evidenceId===cause.id?t('Hide evidence','أخفِ الأدلة'):t('Evidence and references','الأدلة والمراجع')}
         onPress={()=>setEvidenceId(current=>current===cause.id?'':cause.id)}/></View>
        {evidenceId===cause.id&&<>
        {!!report.assistant&&<Text style={body}>{cause.rationale}</Text>}
        {!!cause.supportingEvidence.length&&<Text style={heading}>{t('Supporting evidence','الأدلة الداعمة')}</Text>}
        {cause.supportingEvidence.map(item=><Text key={item.observation+item.excerpt} selectable style={evidence}>{item.question ? item.question+' — ' : ''}{item.excerpt}</Text>)}
        {!!cause.contradictoryEvidence.length&&<Text style={heading}>{t('Contradictory evidence','الأدلة المعارضة')}</Text>}
        {cause.contradictoryEvidence.map(item=><Text key={item.observation+item.excerpt} selectable style={evidence}>{item.excerpt}</Text>)}
        {!!cause.missingInformation.length&&<Text style={heading}>{t('Missing information','المعلومات الناقصة')}</Text>}
        {cause.missingInformation.map(question=><Text key={question} style={evidence}>{question}</Text>)}
        {cause.citations.map(citation=><CitationLink key={citation.id} citation={citation} onError={onError}/>)}
        </>}
      </View>)}
      {!causes.length&&report.possibleCauses.map(cause=><Text key={cause.cause} style={body}>{cause.cause} · {cause.rationale}</Text>)}
    </>}
    {expanded&&<>
      {!!report.maintenanceHistory?.entries.length&&<View style={{gap:5}}>
        <Text style={heading}>{t('Saved service history','سجل الخدمة المحفوظ')}</Text>
        {report.maintenanceHistory.entries.map(entry=><Text key={entry.requestId} style={evidence}>
          {new Date(entry.recordedAt).toLocaleDateString(m.ar?'ar':'en')} · {entry.mode==='WORKSHOP'?t('Workshop visit','زيارة ورشة'):t('Mobile service','خدمة متنقلة')}
          {entry.mechanicDiagnosis?' · '+entry.mechanicDiagnosis:''}
        </Text>)}
      </View>}
      {!!report.vehicleNeeds?.length&&<View style={{gap:7}}>
        <View style={{alignSelf:m.ar?'flex-end':'flex-start'}}><OwnerButton compact secondary
          label={needsOpen?t('Hide vehicle needs','أخفِ احتياجات المركبة'):t('Vehicle needs','احتياجات المركبة')}
          onPress={()=>setNeedsOpen(current=>!current)}/></View>
        {needsOpen&&report.vehicleNeeds.map(need=>{
          const kinds:Record<string,string>={MECHANIC:t('Mechanic inspection','فحص ميكانيكي'),PARTS:t('Parts','قطع غيار'),
            ROADSIDE:t('Roadside assistance','مساعدة على الطريق'),MAINTENANCE:t('Maintenance','صيانة'),
            MORE_INFORMATION:t('More information','معلومات إضافية'),NO_IMMEDIATE_INTERVENTION:t('Observation only','المراقبة فقط')};
          const states={REQUIRED:t('Required','مطلوب'),POTENTIALLY_REQUIRED:t('May be appropriate','قد يكون مناسبًا'),
            NOT_CURRENTLY_INDICATED:t('Currently unindicated','غير مُشار إليه حاليًا'),INSUFFICIENT_EVIDENCE:t('Insufficient evidence','أدلة غير كافية')};
          return <View key={need.kind} style={{gap:3}}>
            <Text style={heading}>{kinds[need.kind]} · {states[need.status]}</Text>
            <Text style={evidence}>{need.reason}</Text>
            {!!need.specialties?.length&&<Text style={evidence}>{mechanicSpecializations.filter(([id])=>need.specialties?.includes(id))
              .map(([,en,ar])=>t(en,ar)).join(' · ')}</Text>}
          </View>;
        })}
      </View>}
    </>}
    {actionable&&report.followUpQuestions.length>0&&<View style={{gap:5,alignItems:m.ar?'flex-end':'flex-start'}}>
      {report.followUpQuestions.map(question=><IntelligenceAction key={question} icon="return-down-forward-outline"
        label={question} onPress={()=>onQuestion(question)}/>)}
    </View>}
    {report.recommendations?.map(item=>{
      const {mode}=item;
      const roadside=item.action==='CONTACT_ROADSIDE_ASSISTANCE';
      if(!roadside&&(!isIntelligenceBookingMode(mode)||requiresRoadsideAssistance(report)))return null;
      return <View key={mode} style={{gap:6}}>
        <Text style={body}>{item.reason}</Text>
        {!!item.specialties?.length&&<Text style={evidence}>{mechanicSpecializations.filter(([id])=>item.specialties?.includes(id))
          .map(([,en,ar])=>t(en,ar)).join(' · ')}</Text>}
        {actionable&&onService&&item.action==='OPEN_SERVICE'&&isIntelligenceBookingMode(mode)&&
          <OwnerButton arrow label={mechanicLabel(mode,t)} onPress={()=>onService(mode)}/>}
      </View>;
    })}
  </View>;
}

export default function IntelligenceWorkspace({vehicles,activeVehicleId,onGarage,onService,onOpenConsultation}:{
  vehicles:OwnerVehicle[];activeVehicleId:string;onGarage:()=>void;onOpenConsultation:()=>void;
  onService:(mode:IntelligenceBookingMode,vehicleId?:string,handoff?:ServiceHandoff)=>void;
}){
  const m=useMechanicTheme(),{t}=m,insets=useSafeAreaInsets(),wide=useWindowDimensions().width>=800;
  const [cases,setCases]=useState<SavedCase[]>([]),[detail,setDetail]=useState<CaseDetail|null>(null);
  const [historyOpen,setHistoryOpen]=useState(false),[historyLoading,setHistoryLoading]=useState(true);
  const [vehiclePicker,setVehiclePicker]=useState(false),[vehicleId,setVehicleId]=useState(activeVehicleId);
  const [busy,setBusy]=useState(false),[reading,setReading]=useState(false),[error,setError]=useState('');
  const [historyError,setHistoryError]=useState(false),[alert,setAlert]=useState<Safety>();
  const [draft,setDraft]=useState(''),[question,setQuestion]=useState(''),[pending,setPending]=useState('');
  const [expanded,setExpanded]=useState('');
  const [showAssessment,setShowAssessment]=useState(false);
  const [guided,setGuided]=useState(false);
  const request=useRef<AbortController|null>(null);
  const [shareMode,setShareMode]=useState<IntelligenceBookingMode|null>(null);
  const [sharing,setSharing]=useState(false);
  const preparingHandoff=useRef(false);
  const [linking,setLinking]=useState(false),[choosingService,setChoosingService]=useState(false);
  const [progress,setProgress]=useState<'SAVING'|'CHECKING'|'REVIEWING'>('SAVING');
  const live=useRef(true),working=useRef(false),fetching=useRef(false),tail=useRef(true);
  const list=useRef<ScrollView>(null),input=useRef<TextInput>(null);

  const refreshHistory=useCallback(async()=>{
    try{const data=await getCases();if(live.current){setCases(data.cases);setHistoryError(false);}}
    catch{if(live.current)setHistoryError(true);}
    finally{if(live.current)setHistoryLoading(false);}
  },[]);
  useEffect(()=>{
    live.current=true;
    void Promise.resolve().then(refreshHistory);
    return()=>{live.current=false; request.current?.abort();};
  },[refreshHistory]);
  const selected=vehicles.find(vehicle=>vehicle.id===vehicleId);
  const attached=detail?detail.case.vehicleSnapshot:selected;
  const vehiclePhoto=vehicles.find(vehicle=>vehicle.id===(detail?detail.case.vehicleId:selected?.id))?.photoDataUri;
  const locked=!!detail;
  const rows=[...(detail?.turns??[])].reverse();
  const latest=detail?.turns.find(turn=>turn.report);
  const reportOpen=showAssessment&&!!latest;
  const blocked=busy||reading||linking||sharing;
  const serviceAllowed=!!detail&&!!latest?.report&&detail.turns[0]?.id===latest.id&&detail.case.revision===latest.revision
    &&!latest.id.startsWith('received-')&&!critical(alert)&&!requiresRoadsideAssistance(latest.report);
  const onlineAdvice=serviceAllowed?latest?.report?.recommendations?.find(item=>item.mode==='ONLINE'
    &&item.action==='OPEN_SERVICE'&&item.reason.trim()):undefined;
  const linkedVehicle=!!detail?.case.vehicleId&&vehicles.some(vehicle=>vehicle.id===detail.case.vehicleId);
  const heading={textAlign:m.align,color:m.ink,fontFamily:m.ar?undefined:'MotexaCormorant',fontSize:m.ar?24:38,lineHeight:43};

  function failure(e:unknown){
    if(e instanceof MechanicApiError){
      if(e.status===401)return t('Sign in again to continue.','سجّل الدخول مجددًا للمتابعة.');
      if(e.code==='QUESTION_UNAVAILABLE')return t('That question is no longer active. Reopen the case or send a new observation.','هذا السؤال لم يعد نشطًا. أعد فتح الحالة أو أرسل ملاحظة جديدة.');
      if(e.code==='TURN_IN_PROGRESS'||e.code==='TURN_SUPERSEDED'||e.code==='API_TIMEOUT')
        return t('The case may still be updating. Check its history before trying again.','قد تكون الحالة قيد التحديث. راجع سجلها قبل المحاولة مجددًا.');
      if(e.status===429)return t('This case has reached its limit. Try again later or choose an existing case.','بلغت الحالة حدّها. حاول لاحقًا أو اختر حالة موجودة.');
      if(e.status===404)return t('This case or vehicle is no longer available.','هذه الحالة أو المركبة لم تعد متاحة.');
    }
    return t('Could not connect to Intelligence. Check the local server and try again.','تعذّر الاتصال بالمساعد. تحقّق من الخادم المحلي وحاول مجددًا.');
  }
  async function openCase(id:string,before?:number){
    setShareMode(null);
    if(fetching.current||working.current||preparingHandoff.current)return;
    fetching.current=true;setReading(true);setError('');
    try{
      const data=await getCase(id,before);
      if(!live.current)return;
      if(before){tail.current=false;setDetail(current=>current?{...current,...data,turns:[...current.turns,...data.turns]}:data);return;}
      tail.current=true;setDetail(data);setExpanded('');setShowAssessment(false);
      setAlert(undefined);setDraft('');setQuestion('');setHistoryOpen(false);setVehiclePicker(false);setChoosingService(false);
    }catch(e){if(live.current)setError(failure(e));}
    finally{fetching.current=false;if(live.current)setReading(false);}
  }
  function newCase(){
    setGuided(false);
    setShareMode(null);
    if(blocked)return;
    tail.current=true;setShowAssessment(false);setDetail(null);setAlert(undefined);setQuestion('');setDraft('');setError('');setExpanded('');
    setVehicleId(activeVehicleId);setVehiclePicker(false);setHistoryOpen(false);
  }
  async function continueToService(mode:IntelligenceBookingMode,consent?:IntelligenceBookingDraft|true){
    if(!isIntelligenceBookingMode(mode)||!detail||!latest||!serviceAllowed||blocked||preparingHandoff.current)return;
    if(!consent){
      onService(mode,detail.case.vehicleId??undefined);
      return;
    }
    if(!linkedVehicle)return;
    preparingHandoff.current=true;
    setSharing(true);setError('');
    try{
      const {handoff}=await consentToHandoff(detail.case.id,latest.id,mode);
      if(live.current)onService(mode,handoff.vehicleId,consent===true?handoff:{...handoff,draft:consent});
    }catch(e){
      if(live.current)setError(e instanceof MechanicApiError&&e.code==='HANDOFF_ALREADY_USED'
        ?t('This assessment was already shared with that service. You can continue without sharing.',
          'سبق أن شاركت هذا التقييم مع تلك الخدمة. يمكنك المتابعة دون مشاركة.')
        :t('Could not share this assessment. Reload the case and try again.',
          'تعذّرت مشاركة التقييم. أعد فتح الحالة وحاول مرة أخرى.'));
    }finally{
      preparingHandoff.current=false;
      if(live.current)setSharing(false);
    }
  }
  async function linkFeedback(serviceId:string){
    const caseId=detail?.case.id;
    if(!caseId||blocked)return;
    setLinking(true);setError('');
    try {
      const {feedback}=await requestFeedback(caseId,serviceId);
      if(live.current){
        setDetail(current=>current?.case.id===caseId?{...current,feedback,feedbackServices:[]}:current);
        setChoosingService(false);
      }
    }catch(e){
      if(live.current)setError(e instanceof MechanicApiError&&e.status===409
        ?t('That service is already linked to an Intelligence case.','هذه الخدمة مرتبطة بالفعل بحالة تشخيصية.')
        :failure(e));
    }finally{if(live.current)setLinking(false);}
  }
  function addObservation(value:string){
    setDraft(current=>[current.trim(),value].filter(Boolean).join('\n').slice(0,1200));
    input.current?.focus();
  }
  async function send(){
    const message=draft.trim();
    if(!message||working.current||fetching.current||preparingHandoff.current)return;
    setShareMode(null);
    const language:Language=/\p{Script=Arabic}/u.test(message)?'ar':m.ar?'ar':'en';
    working.current=true;tail.current=true;setBusy(true);setDraft('');setQuestion('');setError('');setPending(message);setProgress(Platform.OS==='web'?'SAVING':'CHECKING');
    const controller=new AbortController();
    request.current=controller;
    setGuided(false);
    let earlyAllowed=true;
    void checkSafety(message,language).then(({safety})=>{
      if(earlyAllowed&&live.current&&critical(safety))setAlert(safety);
    }).catch(()=>{}).finally(()=>{if(earlyAllowed&&live.current&&Platform.OS!=='web')setProgress('REVIEWING');});
    try{
      const report=await diagnose({message,language,conversationId:detail?.case.id,vehicleId:detail?undefined:selected?.id,answerTo:question||undefined},event=>{
        if(!live.current)return;
        if(event.type==='phase')setProgress(event.phase);
        if(event.type==='safety')setAlert(event.safety);
      },controller.signal);
      earlyAllowed=false;
      if(!live.current||controller.signal.aborted)return;
      try{
        const saved=await getCase(report.conversationId);
        if(!live.current)return;
        setDetail(saved);setExpanded('');setAlert(undefined);
      }catch{
        if(!live.current)return;
        const id=report.conversationId,revision=(detail?.case.revision??0)+1;
        setDetail({case:{id,revision,updatedAt:new Date().toISOString(),vehicleId:detail?.case.vehicleId??selected?.id??null,
          vehicleSnapshot:detail?.case.vehicleSnapshot??selected??null},next:detail?.next??null,
          turns:[{id:'received-'+revision,revision,message,language,status:'COMPLETE',report},...(detail?.turns??[])]});
        setExpanded('');setAlert(undefined);
      }
      void refreshHistory();
    }catch(e){
      if(live.current){
        setDraft(current=>current||message);
        if(controller.signal.aborted){setQuestion(question);void refreshHistory();return;}
        setError(failure(e));
        if(!(e instanceof MechanicApiError&&e.code==='QUESTION_UNAVAILABLE'))setQuestion(question);
        void refreshHistory();}
    }finally{
      earlyAllowed=false;working.current=false;request.current=null;
      if(live.current){setBusy(false);setPending('');}
    }
  }
  const historyDate=useMemo(()=>new Intl.DateTimeFormat(m.ar?'ar':'en',{dateStyle:'medium',timeStyle:'short'}),[m.ar]);
  const history=<View style={{gap:8,padding:8}}>
    <Text accessibilityRole="header" style={{...heading,fontSize:24,lineHeight:30}}>{t('Conversations','المحادثات')}</Text>
    {historyLoading&&<ActivityIndicator color={m.bronze}/>}
    {historyError&&<OwnerButton secondary label={t('Retry history','أعد تحميل السجل')} onPress={()=>{setHistoryLoading(true);void refreshHistory();}}/>}
    {!historyLoading&&!historyError&&!cases.length&&<MechanicNote>{t('Your saved cases will appear here.','تظهر حالاتك المحفوظة هنا.')}</MechanicNote>}
    {cases.map(item=>{
      const current=detail?.case.id===item.id;
      const name=item.vehicleSnapshot?vehicleName(item.vehicleSnapshot):t('General conversation','محادثة عامة');
      const date=historyDate.format(new Date(item.updatedAt));
      return <Pressable key={item.id} testID={'intelligence-case-'+item.id} focusVisibleOnly
        accessibilityRole="button" accessibilityLabel={name+' · '+date} accessibilityState={{selected:current,disabled:blocked}}
        disabled={blocked} onPress={()=>void openCase(item.id)} style={({pressed})=>({
          minHeight:52,flexDirection:m.row,alignItems:'center',gap:8,padding:8,borderRadius:10,
          backgroundColor:current||pressed?m.soft:'transparent',borderWidth:1,borderColor:current?m.bronze:m.border,
          opacity:blocked?.55:1,
        })}>
        <Ionicons name={current?'chatbubbles':'chatbubble-outline'} color={m.bronze} size={17} accessible={false}/>
        <View style={{flex:1,minWidth:0}}>
          <Text style={{color:m.ink,fontWeight:'600',textAlign:m.align,lineHeight:22}}>{name}</Text>
          <Text style={{color:m.muted,textAlign:m.align,fontSize:12,lineHeight:19}}>{date}</Text>
        </View>
      </Pressable>;
    })}
  </View>;
  const bubble=(message:string)=><View style={{alignSelf:m.ar?'flex-start':'flex-end',maxWidth:'88%',
    backgroundColor:m.dark?'#33251D':'#F3E4D6',borderColor:m.border,borderWidth:1,
    paddingHorizontal:13,paddingVertical:9,borderRadius:16,borderBottomLeftRadius:m.ar?5:16,borderBottomRightRadius:m.ar?16:5}}>
    <Text selectable style={{color:m.ink,textAlign:m.align,lineHeight:24,fontSize:15}}>{message}</Text>
  </View>;
  const welcomePrompts=[
    [t('Maintenance','الصيانة'),t('What maintenance should I check on my car next?','شو الصيانة اللي لازم أتفقّدها بسيارتي؟')],
    [t('Normal behavior','سلوك المركبة'),t('How can I tell whether what my car is doing is normal?','كيف بعرف إذا اللي بتعمله سيارتي طبيعي؟')],
    [t('Dashboard warning','تحذير لوحة العدادات'),t('Help me understand a warning on my dashboard.','ساعدني أفهم تحذير ظهر على لوحة العدادات.')],
  ];
  const composerLabel=question?t('Your answer','إجابتك'):t('Ask about your car','اسأل عن سيارتك');
  return <KeyboardAvoidingView style={{flex:1,minHeight:0}} behavior={Platform.OS==='ios'?'padding':undefined}>
    <View testID="intelligence-workspace" style={{direction:'ltr',flex:1,minHeight:0,
      paddingLeft:(wide?22:12)+insets.left,paddingRight:(wide?22:12)+insets.right,
      paddingBottom:insets.bottom+8,gap:8}}>
      <ServiceJourneyPanel highlighted padding={9}>
        <View style={{flexDirection:m.row,gap:8,alignItems:'center'}}>
          <View style={{width:34,height:34,borderRadius:11,alignItems:'center',justifyContent:'center',backgroundColor:m.soft}}>
            <Ionicons name="speedometer-outline" color={m.bronze} size={19} accessible={false}/>
          </View>
          <Text accessibilityRole="header" style={{...heading,flex:1,fontSize:m.ar?19:29,lineHeight:m.ar?30:32}}>
            {t('MOTEXA Intelligence','موتكسا إنتليجنس')}
          </Text>
          {detail&&latest&&(!historyOpen||wide)&&<IntelligenceAction testID="intelligence-assessment-toggle" accent
            icon={reportOpen?'chatbubble-ellipses-outline':'document-text-outline'}
            label={reportOpen?t('Chat','المحادثة'):t('Report','التقرير')} expanded={reportOpen}
            disabled={blocked} onPress={()=>{input.current?.blur();setShowAssessment(current=>!current);}}/>}
        </View>
        <View style={{flexDirection:m.row,flexWrap:'wrap',gap:6}}>
          <IntelligenceAction icon="add-outline" disabled={blocked} label={t('New chat','محادثة جديدة')} onPress={newCase}/>
          {!wide&&<IntelligenceAction icon="time-outline" expanded={historyOpen} disabled={blocked}
            label={historyOpen?t('Close history','أغلق السجل'):t('History','السجل')}
            onPress={()=>{setHistoryOpen(!historyOpen);setVehiclePicker(false);input.current?.blur();}}/>}
          {locked&&attached?<View style={{flexDirection:m.row,alignItems:'center',gap:6,paddingHorizontal:5,maxWidth:'100%'}}>
            <Ionicons name="car-sport-outline" size={16} color={m.bronze} accessible={false}/>
            <Text style={{flexShrink:1,color:m.muted,textAlign:m.align,fontSize:13,lineHeight:20}}>{vehicleName(attached)}</Text>
          </View>:!locked&&<IntelligenceAction icon="car-sport-outline" expanded={vehiclePicker} disabled={blocked}
            label={attached?vehicleName(attached):t('Choose vehicle','اختر المركبة')}
            onPress={()=>{setVehiclePicker(!vehiclePicker);setHistoryOpen(false);}}/>}
        </View>
      </ServiceJourneyPanel>
      {vehiclePicker&&<OwnerSurface>
        <ScrollView style={{maxHeight:145}} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:6}}>
          <OwnerButton secondary label={t('Continue without a vehicle','تابع دون مركبة')} onPress={()=>{setVehicleId('');setVehiclePicker(false);}}/>
          {vehicles.map(vehicle=><OwnerButton key={vehicle.id} secondary={vehicle.id!==vehicleId} label={vehicleName(vehicle)}
            onPress={()=>{setVehicleId(vehicle.id);setVehiclePicker(false);}}/>)}
          <OwnerButton secondary label={t('Open garage','افتح المرآب')} onPress={onGarage}/>
        </ScrollView>
      </OwnerSurface>}
      {alert&&<SafetyAlert safety={alert}/>}
      {!!error&&<MechanicNote error>{error}</MechanicNote>}
      <View style={{flex:1,minHeight:0,flexDirection:m.row,gap:12}}>
        {(wide||historyOpen)&&<ScrollView style={{width:wide?260:'100%',flexGrow:wide?0:1,minHeight:0,borderColor:m.border,borderWidth:1,borderRadius:18}}>{history}</ScrollView>}
        {(wide||!historyOpen)&&<View style={{flex:1,minHeight:0,minWidth:0}}>
          {reportOpen&&detail&&latest&&<VehicleAssessmentPanel key={detail.case.id+':'+(m.ar?'ar':'en')}
            caseId={detail.case.id} revision={latest.revision} photo={vehiclePhoto} vehicle={attached} latestReport={latest.report}
            consultation={onlineAdvice?{reason:onlineAdvice.reason,disabled:blocked,onOpen:onOpenConsultation}:undefined}
            bookingOffer={serviceAllowed&&latest.report?<IntelligenceBookingOffer key={latest.id}
              caseId={detail.case.id} report={latest.report} linkedVehicle={linkedVehicle} busy={sharing}
              onContinue={(mode,draft)=>void continueToService(mode,draft)} onDecline={()=>setShowAssessment(false)}/>:undefined}/>}
          <View style={{flex:1,minHeight:0,display:reportOpen?'none':'flex'}}>
            <ScrollView ref={list} keyboardShouldPersistTaps="handled" style={{flex:1,minHeight:0}} contentContainerStyle={{gap:16,paddingVertical:8,paddingHorizontal:1}}
              onContentSizeChange={()=>{if(!reportOpen&&tail.current)list.current?.scrollToEnd({animated:false});}}>
              {detail?.next&&<OwnerButton secondary disabled={blocked} label={t('Load earlier messages','حمّل الرسائل السابقة')} onPress={()=>void openCase(detail.case.id,detail.next??undefined)}/>}
              {!rows.length&&!pending&&!reading&&<View style={{gap:10}}>
                <IntelligenceHero photo={vehiclePhoto}
                  eyebrow={attached?vehicleName(attached):t('AUTOMOTIVE ASSISTANT','مساعد المركبات')}
                  title={t('What’s on your mind?','كيف أقدر أساعدك؟')}
                  detail={t('Ask a question or describe what you’ve noticed.','اسأل عن سيارتك أو احكيلي شو لاحظت.')}/>
                <View style={{flexDirection:m.row,flexWrap:'wrap',gap:6}}>
                  {welcomePrompts.map(([label,prompt])=><IntelligenceAction key={label} icon="sparkles-outline" label={label}
                    disabled={blocked} onPress={()=>addObservation(prompt)}/>)}
                </View>
              </View>}
              {reading&&<ActivityIndicator color={m.bronze}/>}
              {rows.map(turn=>{
                const report=turn.report;
                const showDetails=expanded===turn.id;
                const hasDetails=!!report&&(!!report.vehicleNeeds?.length||!!report.maintenanceHistory?.entries.length
                  ||!!report.assistant&&!!(report.knowledge?.differential.length||report.possibleCauses.length));
                return <View key={turn.id} style={{gap:8}}>
                  {!!turn.report?.answeredQuestion&&<Text testID="intelligence-answered-question"
                    style={{color:m.muted,textAlign:m.align,fontSize:12,lineHeight:22}}>{turn.report.answeredQuestion}</Text>}
                  {bubble(turn.message)}
                  {report?<View style={{gap:8}}>
                    <SafetyAlert safety={report.safety}/>
                    <View style={{gap:8,paddingHorizontal:10,paddingVertical:5,borderColor:m.border,
                      borderLeftWidth:m.ar?0:1,borderRightWidth:m.ar?1:0}}>
                      <ReplyLabel latest={turn.id===latest?.id}/>
                      <DiagnosticReport report={report} expanded={showDetails}
                        actionable={turn.id===latest?.id&&detail?.turns[0]?.status==='COMPLETE'&&!blocked&&!critical(alert)&&!critical(latest?.report?.safety)}
                        onQuestion={value=>{setQuestion(value);input.current?.focus();}}
                        onService={serviceAllowed?mode=>{tail.current=false;setShareMode(mode);}:undefined}
                        onError={()=>setError(t('Could not open this citation.','تعذّر فتح هذا المرجع.'))}/>
                      {hasDetails&&<View style={{alignItems:m.ar?'flex-end':'flex-start'}}>
                        <IntelligenceAction icon={showDetails?'chevron-up':'chevron-down'} expanded={showDetails}
                          label={showDetails?t('Hide details','إخفاء التفاصيل'):t('Assessment details','تفاصيل التقييم')}
                          onPress={()=>{tail.current=false;setExpanded(showDetails?'':turn.id);}}/>
                      </View>}
                    </View>
                    {shareMode&&turn.id===latest?.id&&serviceAllowed&&
                      <OwnerSurface>
                        <MechanicNote>{t('Share the selected vehicle, reported symptoms and provisional assessment with the assigned mechanic. Your full chat and maintenance history stay private.','شارك المركبة المحددة والأعراض المبلّغ عنها والتقييم الأولي مع الميكانيكي المكلّف. تبقى المحادثة الكاملة وسجلّ الصيانة خاصّين.')}</MechanicNote>
                        {!linkedVehicle&&<MechanicNote>{t('Sharing requires a case linked to a saved vehicle.','تتطلب المشاركة حالة مرتبطة بمركبة محفوظة.')}</MechanicNote>}
                        {linkedVehicle&&<OwnerButton busy={sharing} disabled={blocked}
                          label={t('Share assessment and continue','شارك التقييم وتابع')} onPress={()=>void continueToService(shareMode,true)}/>}
                        <OwnerButton secondary disabled={blocked} label={t('Continue without sharing','تابع دون مشاركة')}
                          onPress={()=>void continueToService(shareMode)}/>
                        <OwnerButton secondary disabled={blocked} label={t('Cancel','إلغاء')} onPress={()=>setShareMode(null)}/>
                      </OwnerSurface>}
                  </View>:<MechanicNote>{turn.status==='PENDING'
                    ?t('This turn was saved while the assessment was pending. Reload the case to check its status.','حُفظت الرسالة أثناء انتظار التقييم. أعد فتح الحالة للتحقّق من وضعها.')
                    :t('A later message superseded this assessment.','حلّت رسالة لاحقة محل هذا التقييم.')}</MechanicNote>}
              </View>;
            })}
              {detail?.feedback?<OwnerSurface>
                <Text style={{color:m.ink,textAlign:m.align,fontWeight:'700'}}>
                  {detail.feedback.confirmedAt?t('Mechanic-confirmed diagnosis','تشخيص مؤكّد من الميكانيكي'):t('Awaiting mechanic feedback','بانتظار تأكيد الميكانيكي')}
                </Text>
                {!detail.feedback.assessmentId&&<MechanicNote>{t('This earlier confirmation has no saved link to an individual AI assessment.','هذا التأكيد السابق غير مرتبط بتقييم ذكاء اصطناعي محدد.')}</MechanicNote>}
                {detail.feedback.diagnosis?<Text selectable style={{color:m.ink,textAlign:m.align,lineHeight:24}}>{detail.feedback.diagnosis}</Text>
                  :<OwnerButton secondary disabled={blocked} label={t('Check for feedback','تحقّق من التأكيد')} onPress={()=>void openCase(detail.case.id)}/>}
              </OwnerSurface>:!!detail?.feedbackServices?.length&&<OwnerSurface>
                <OwnerButton secondary disabled={blocked} label={choosingService?t('Hide completed services','أخفِ الخدمات المكتملة')
                  :t('Ask a mechanic to confirm findings','اطلب من الميكانيكي تأكيد النتائج')} onPress={()=>{tail.current=false;setChoosingService(value=>!value);}}/>
                {choosingService&&<>
                  <MechanicNote>{t('Choose the completed service that reviewed the shared assessment. This sends a request for the mechanic’s verified findings.','اختر الخدمة المكتملة التي راجعت التقييم المشترك. سيُرسل طلب بنتائج الميكانيكي المؤكدة.')}</MechanicNote>
                  {detail.feedbackServices.map(service=><OwnerButton key={service.id} secondary disabled={blocked}
                    label={service.title+' · '+new Date(service.updatedAt).toLocaleDateString(m.ar?'ar':'en')}
                    onPress={()=>void linkFeedback(service.id)}/>)}
                </>}
              </OwnerSurface>}
              {!!pending&&bubble(pending)}
              {busy&&<View style={{flexDirection:m.row,gap:8,alignItems:'center',padding:10,
                borderRadius:12,backgroundColor:m.soft}}>
                <ActivityIndicator color={m.bronze}/><Text accessibilityLiveRegion="polite"
                  style={{flex:1,color:m.muted,textAlign:m.align,lineHeight:21}}>
                  {progress==='SAVING'?t('Saving your observation…','جارٍ حفظ ملاحظتك…'):
                    progress==='CHECKING'?t('Checking for urgent risks…','جارٍ التحقق من المخاطر العاجلة…'):
                    t('Reviewing symptoms and sources…','جارٍ مراجعة الأعراض والمصادر…')}
                </Text>
                <OwnerButton compact secondary label={t('Cancel assessment','ألغِ التقييم')} onPress={()=>request.current?.abort()}/>
              </View>}
            </ScrollView>
            <ServiceJourneyPanel padding={10}>
              <View style={{flexDirection:m.row,flexWrap:'wrap',gap:6}}>
                <IntelligenceAction icon="options-outline" expanded={guided} disabled={blocked}
                  label={guided?t('Hide examples','إخفاء الأمثلة'):t('Symptom examples','أمثلة على الأعراض')}
                  onPress={()=>setGuided(current=>!current)}/>
              </View>
              {guided&&<>
                <View style={{flexDirection:m.row,flexWrap:'wrap',gap:6}}>
                  {[
                    [t('Cranks without starting','يدور ولا يشتغل'),t('The engine cranks but does not start.','السلف بدور والسيارة ما بتشتغل.')],
                    [t('Vibration while driving','رجفة أثناء القيادة'),t('I noticed a vibration while driving.','لاحظت رجفة أثناء القيادة.')],
                    [t('Delayed engagement','تأخر التعشيق'),t('There is a delay when shifting into gear.','في تأخير عند التعشيق.')],
                    [t('Weak A/C cooling','ضعف تبريد المكيف'),t('The A/C is not cooling as expected.','المكيف ما ببرد بالشكل المعتاد.')],
                  ].map(([label,observation])=><OwnerButton key={label} compact secondary disabled={blocked} label={label}
                    onPress={()=>addObservation(observation)}/>)}
                </View>
              </>}
              {!!question&&<Text style={{color:m.bronze,textAlign:m.align,lineHeight:23,fontWeight:'600'}}>{question}</Text>}
              <View style={{flexDirection:m.row,gap:7,alignItems:'flex-end'}}>
                <View style={{flex:1,minWidth:0}}>
                  <OwnerField compact multiline inputRef={input} label={composerLabel}
                    placeholder={t('Describe what you noticed…','صِف ما لاحظته…')}
                    style={{minHeight:46,maxHeight:106}} value={draft} maxLength={1200} editable={!blocked} onChangeText={setDraft}/>
                </View>
                <IntelligenceAction accent icon={m.ar?'arrow-back-outline':'arrow-up-outline'}
                  disabled={blocked||!draft.trim()} label={t('Send','إرسال')} onPress={()=>void send()}/>
              </View>
            </ServiceJourneyPanel>
          </View>
        </View>}
      </View>
    </View>
  </KeyboardAvoidingView>;
}
