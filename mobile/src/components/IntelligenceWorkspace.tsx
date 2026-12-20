import {useCallback,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {ActivityIndicator,Image,KeyboardAvoidingView,Linking,Modal,Platform,ScrollView,View,useWindowDimensions,type TextInput,type TextStyle} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {SafeAreaView,useSafeAreaInsets} from 'react-native-safe-area-context';
import Animated,{FadeIn,FadeInDown,SlideInLeft,SlideInRight} from 'react-native-reanimated';
import {setStringAsync} from 'expo-clipboard';
import VehicleAssessmentPanel from './VehicleAssessmentPanel';
import IntelligenceBookingOffer,{isIntelligenceBookingMode,requiresRoadsideAssistance} from './IntelligenceBookingOffer';
import PremiumTextInput from './PremiumTextInput';
import IntelligenceDocumentPicker from './IntelligenceDocumentPicker';
import {appendIntelligenceTranscript,useIntelligenceDictation} from './useIntelligenceDictation';
import {useMechanicFonts} from './MechanicType';
import {Text,useReducedMotion} from './MotexaVisual';
import Pressable from './MotionPressable';
import {SafetyNotice,fuelLabel,isUrgent as critical,useIntelligenceTheme} from './IntelligenceEvidence';
import {IntelligenceAction,IntelligenceHero,IntelligenceMark} from './IntelligenceVisuals';
import {IntelligenceOrb,type IntelligenceOrbState} from './IntelligenceOrb';
import {IntelligenceVehicleScene,supportedVehicleSystems,vehicleSystemCopy} from './IntelligenceVehicleScene';
import {MechanicNote,useMechanicTheme} from './MechanicUI';
import {OwnerButton,OwnerSurface} from './OwnerControls';
import {useAppearance} from './Appearance';
import {useLanguage} from '../i18n/LanguageContext';
import {MechanicApiError,mechanicSpecializations} from './mechanic-api';
import {vehicleName,type OwnerVehicle} from './OwnerTypes';
import {
  checkSafety,consentToHandoff,diagnose,getCase,getCases,requestFeedback,type CaseDetail,type ChatDocument,type Citation,type IntelligenceBookingDraft,type IntelligenceBookingMode,type IntelligenceServiceSeed,type Language,type Report,type Safety,type SavedCase,type ServiceHandoff,type ServiceMode,
} from './intelligence-api';

const mechanicLabel = (mode: IntelligenceBookingMode, t: ReturnType<typeof useMechanicTheme>['t']) =>
  mode === 'WORKSHOP' ? t('Find a workshop','ابحث عن ورشة') : t('Find a mobile mechanic','ابحث عن ميكانيكي متنقل');
const historyEnterLeft=SlideInLeft.duration(235),historyEnterRight=SlideInRight.duration(235);
const messageEnter=FadeInDown.duration(235).withInitialValues({opacity:.68,translateY:7});
const responseEnter=FadeIn.duration(235);
const clarificationChoices:Readonly<Record<string,readonly (readonly [string,string])[]>>={
  'p4-battery-event':[['Yes','نعم'],['No','لا']],
  'crank-speed':[['Does not turn','ما لف'],['Slowly','ببطء'],['Normal','طبيعي']],
  'clarify-cooling':[
    ['Rises while stopped, drops when moving','بتعلى وأنا واقف وبتنزل لما أمشي'],
    ['Rises even while moving','بتعلى حتى وأنا ماشي'],
    ['Stays in its usual range','بضل ضمن المدى الطبيعي'],
  ],
  'clarify-hvac':[['Weaker airflow','هوا أضعف'],['Air is warm','الهوا دافي']],
  'clarify-engine':[['While trying to start','وأنا بحاول أشغلها'],['While the engine is running','والمحرك شغّال']],
  'clarify-observation':[['A sound','صوت'],['A warning light','لمبة تحذير'],['Trouble starting','صعوبة بالتشغيل']],
};

const detailEnter=FadeIn.duration(240).delay(55), followUpEnter=FadeIn.duration(240).delay(95);

function messageDirection(text:string, fallback:Language='en'){
  const firstLetter=text.match(/\p{Letter}/u)?.[0];
  return firstLetter?(/\p{Script=Arabic}/u.test(firstLetter)?'rtl':'ltr'):fallback==='ar'?'rtl':'ltr';
}

function CitationLink({citation,onError,language}:{citation:Citation;onError:()=>void;language?:Language}){
  const {ar,align,bronze,border,t}=useIntelligenceTheme(language);
  if(!/^https:\/\//i.test(citation.url))return null;
  return <Text accessibilityRole="link" onPress={()=>void Linking.openURL(citation.url).catch(onError)}
    style={{color:bronze,textAlign:align,textDecorationLine:'underline',paddingVertical:5,lineHeight:20,fontSize:13,borderTopWidth:1,borderColor:border}}>
    {ar?citation.publisher:citation.publisher+' · '+citation.title}
    {citation.scope==='terminology-only'?' · '+t('Reference only','مرجع للمصطلح فقط'):''}
  </Text>;
}

function AssistantMessageCard({state,language,actions,children,wideContent}:{
  state?:IntelligenceOrbState;language:Language;actions?:ReactNode;children:ReactNode;wideContent:boolean;
}){
  const m=useIntelligenceTheme(language);
  return <View testID="intelligence-assistant-message" style={{
    alignSelf:'flex-start',maxWidth:'96%',width:wideContent?'96%':undefined,
    minWidth:0,gap:10,paddingHorizontal:12,paddingBottom:12,paddingTop:5,borderRadius:18,borderBottomLeftRadius:6,
    backgroundColor:m.dark?'#30251E':'#FFFAF2',borderWidth:1,borderColor:m.dark?'#544034':'#E4D2BD',
    boxShadow:m.dark?'0 3px 10px #00000033':'0 3px 10px #573C2512',
  }}>
    <View style={{flexDirection:m.row,alignItems:'center',gap:8,minHeight:44,
      borderBottomWidth:1,borderColor:m.dark?'#544034':'#EDDFCF'}}>
      {state?<IntelligenceOrb size={35} state={state}/>:<IntelligenceMark size={28}/>}
      <Text style={{flexGrow:1,flexShrink:1,minWidth:0,color:m.ink,fontSize:13,lineHeight:20,fontWeight:'700',textAlign:m.align}}>
        {m.t('MOTEXA Intelligence','موتكسا إنتليجنس')}
      </Text>
      {actions}
    </View>
    {children}
  </View>;
}

function ReplyMarkdown({value,ar,heading,body}:{value:string;ar:boolean;heading:TextStyle;body:TextStyle}){
  const blocks:({kind:'heading'|'list'|'paragraph';text:string;marker?:string}|{kind:'table';rows:string[][]})[]=[];
  const lines=value.split(/\r?\n/u);
  const cells=(line:string)=>line.trim().replace(/^\||\|$/gu,'').split(/(?<!\\)\|/u)
    .map(cell=>cell.trim().replace(/\\\|/gu,'|'));
  for(let index=0;index<lines.length;index++){
    const trimmed=lines[index].trim();
    if(!trimmed)continue;
    const header=cells(trimmed);
    const separator=cells(lines[index+1]??'');
    if(header.length>1&&separator.length===header.length&&separator.every(cell=>/^:?-{3,}:?$/u.test(cell))){
      const rows=[header];
      index++;
      while(lines[index+1]?.includes('|')){
        const row=cells(lines[index+1]);
        if(row.length!==header.length)break;
        rows.push(row);
        index++;
      }
      blocks.push({kind:'table',rows});
      continue;
    }
    const title=trimmed.match(/^#{1,6}\s+(.+?)\s*#*$/u);
    const list=trimmed.match(/^([-+*]|\d+[.)])\s+(.+)$/u);
    blocks.push(title?{kind:'heading',text:title[1]}:list?
      {kind:'list',text:list[2],marker:/^\d/u.test(list[1])?list[1]:'•'}:{kind:'paragraph',text:trimmed});
  }
  const m=useIntelligenceTheme(ar?'ar':'en');
  const direction=(text:string):TextStyle=>{
    const writingDirection=messageDirection(text,ar?'ar':'en');
    return {writingDirection,textAlign:writingDirection==='rtl'?'right':'left'};
  };
  const inline=(text:string)=>text.split(/(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|\x60[^\x60]+\x60)/u).map((part,index)=>{
    if(index%2===0)return part;
    const bold=/^(\*\*|__)/u.test(part);
    return <Text key={index} style={bold?{fontWeight:'700'}:part.startsWith('\x60')?undefined:{fontStyle:'italic'}}>
      {part.slice(bold?2:1,bold?-2:-1)}
    </Text>;
  });
  return <View style={{gap:7}}>{blocks.map((block,index)=>block.kind==='table'?
    <ScrollView horizontal key={index} style={{borderRadius:10,borderColor:m.border,borderWidth:1}}>
      <View style={{direction:ar?'rtl':'ltr'}}>
        {block.rows.map((row,rowIndex)=><View key={rowIndex} style={{flexDirection:'row',
          backgroundColor:rowIndex===0||rowIndex%2===0?m.soft:m.surface}}>
          {row.map((cell,column)=><Text key={column} selectable style={{...body,...direction(cell),width:row.length<4?155:128,
            padding:8,borderBottomWidth:1,borderEndWidth:1,borderColor:m.border,fontWeight:rowIndex===0?'700':'400'}}>
            {inline(cell)}
          </Text>)}
        </View>)}
      </View>
    </ScrollView>:
    <View key={index} style={{flexDirection:messageDirection(block.text,ar?'ar':'en')==='rtl'?'row-reverse':'row',
      gap:7,marginTop:block.kind==='heading'&&index>0?5:0}}>
      {block.marker&&<Text style={{...body,...direction(block.text),color:m.bronze}}>{block.marker}</Text>}
      <Text selectable accessibilityRole={block.kind==='heading'?'header':undefined}
        style={{...(block.kind==='heading'?heading:body),...direction(block.text),flexGrow:1,flexShrink:1,minWidth:0}}>
        {inline(block.text)}
      </Text>
    </View>)}</View>;
}

function DiagnosticReport({report,systems,expanded,actionable,reveal,onQuestion,onService,onError}:{
  report:Report;expanded:boolean;actionable:boolean;onQuestion:(question:string,value?:string)=>void;onService?: (mode:IntelligenceBookingMode)=>void;onError:()=>void;
  reveal:boolean;
  systems?:ReturnType<typeof supportedVehicleSystems>;
}){
  const m=useIntelligenceTheme(report.language),{t}=m;
  const heading={color:m.ink,textAlign:m.align,fontWeight:'700' as const,fontSize:16,lineHeight:24};
  const body={color:m.ink,textAlign:m.align,writingDirection:m.ar?'rtl' as const:'ltr' as const,lineHeight:m.ar?26:24,fontSize:15};
  const evidence={...body,color:m.muted,fontSize:13};
  const causes=report.knowledge?.differential??[];
  const advisory=report.assistant?.intent==='ADVISORY';
  const diagnosticDetails=expanded&&!advisory;
  const [evidenceId,setEvidenceId]=useState('');
  const [needsOpen,setNeedsOpen]=useState(false);
  const [visualSystem,setVisualSystem]=useState<ReturnType<typeof supportedVehicleSystems>[number]>();
  const selectedSystem=visualSystem&&systems?.includes(visualSystem)?visualSystem:systems?.[0];
  return <View style={{gap:12}} testID="intelligence-report">
    {report.generation==='UNAVAILABLE'&&<MechanicNote error>{t('The assessment could not be prepared. You can add an observation or check saved cases.','تعذّر إعداد التقييم. يمكنك إضافة ملاحظة أو مراجعة الحالات المحفوظة.')}</MechanicNote>}
    {!report.assistant&&report.knowledge?.status==='INSUFFICIENT_EVIDENCE'&&<MechanicNote>{t('There isn’t enough verified evidence to suggest a cause yet.','لا توجد أدلة موثّقة كافية لاقتراح سبب حتى الآن.')}</MechanicNote>}
    {!!report.assistant&&<Animated.View entering={reveal?responseEnter:undefined} style={{gap:7}}>
      <ReplyMarkdown value={report.assistant.text} ar={report.language==='ar'} heading={heading} body={body}/>
      {report.assistant.citations.map(citation=><CitationLink key={citation.id} citation={citation} language={report.language} onError={onError}/>)}
    </Animated.View>}
    {selectedSystem&&diagnosticDetails&&<Animated.View entering={reveal?detailEnter:undefined} style={{alignItems:'center'}} testID="intelligence-vehicle-systems">
      <IntelligenceVehicleScene system={selectedSystem}/>
      <View style={{alignItems:'center',gap:2}}>
        <Text accessibilityRole="header" style={{...heading,color:m.bronze,textAlign:'center'}}>{t(...vehicleSystemCopy[selectedSystem])}</Text>
        <Text style={{color:m.muted,fontSize:11,lineHeight:17,textAlign:'center'}}>{t('Vehicle shown for illustration','المركبة معروضة للتوضيح')}</Text>
      </View>
      {systems&&systems.length>1&&<View style={{flexDirection:m.row,justifyContent:'center',flexWrap:'wrap',gap:4}}>
        {systems.map(system=><IntelligenceAction key={system} icon="locate-outline" quiet
          label={t(...vehicleSystemCopy[system])} expanded={system===selectedSystem} onPress={()=>setVisualSystem(system)}/>)}
      </View>}
    </Animated.View>}
    {(diagnosticDetails||!report.assistant)&&(causes.length>0||report.possibleCauses.length>0)&&
      <Animated.View entering={reveal?detailEnter:undefined} style={{gap:10}}>
      <Text accessibilityRole="header" style={heading}>{t('Possible causes · diagnosis not confirmed','أسباب محتملة · التشخيص غير مؤكّد')}</Text>
      {causes.map((cause,index)=>{
        const evidenceOpen=evidenceId===cause.id;
        const evidenceLabel=evidenceOpen?t('Hide evidence','أخفِ الأدلة'):t('Evidence and references','الأدلة والمراجع');
        return <View key={cause.id} style={{gap:4,paddingHorizontal:10,paddingTop:9,paddingBottom:3,
          backgroundColor:m.soft,borderRadius:11}}>
        <Text accessibilityRole="header" style={heading}>{(index+1)+'. '+cause.cause}</Text>
        <Text style={evidence}>{cause.uncertainty==='CONFLICTING'?t('Conflicting evidence','أدلة متعارضة'):
          cause.uncertainty==='LIMITED'?t('Limited evidence','أدلة محدودة'):t('Open differential','أسباب محتملة قيد التقييم')}</Text>
        <Text style={body}>{cause.rationale}</Text>
        <Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={evidenceLabel} accessibilityState={{expanded:evidenceOpen}}
          onPress={()=>setEvidenceId(current=>current===cause.id?'':cause.id)}
          style={{alignSelf:m.ar?'flex-end':'flex-start',flexDirection:m.row,alignItems:'center',gap:5,minHeight:44}}>
          <Text style={{color:m.bronze,fontSize:13,lineHeight:19,fontWeight:'600',textAlign:m.align}}>
            {evidenceLabel}
          </Text>
          <Ionicons name={evidenceOpen?'chevron-up':'chevron-down'} size={13} color={m.bronze} accessible={false}/>
        </Pressable>
        {evidenceOpen&&<>
        {!!cause.supportingEvidence.length&&<Text style={heading}>{t('Supporting evidence','الأدلة الداعمة')}</Text>}
        {cause.supportingEvidence.map(item=><Text key={item.observation+item.excerpt} selectable style={evidence}>{item.question ? item.question+' — ' : ''}{item.excerpt}</Text>)}
        {!!cause.contradictoryEvidence.length&&<Text style={heading}>{t('Contradictory evidence','الأدلة المعارضة')}</Text>}
        {cause.contradictoryEvidence.map(item=><Text key={item.observation+item.excerpt} selectable style={evidence}>{item.excerpt}</Text>)}
        {!!cause.missingInformation.length&&<Text style={heading}>{t('Missing information','المعلومات الناقصة')}</Text>}
        {cause.missingInformation.map(question=><Text key={question} style={evidence}>{question}</Text>)}
        {cause.citations.map(citation=><CitationLink key={citation.id} citation={citation} language={report.language} onError={onError}/>)}
        </>}
      </View>;
      })}
      {!causes.length&&report.possibleCauses.map(cause=><Text key={cause.cause} style={body}>{cause.cause} · {cause.rationale}</Text>)}
    </Animated.View>}
    {diagnosticDetails&&<>
      {!!report.maintenanceHistory?.entries.length&&<View style={{gap:5}}>
        <Text style={heading}>{t('Saved service history','سجل الخدمة المحفوظ')}</Text>
        {report.maintenanceHistory.entries.map(entry=><Text key={entry.requestId} style={evidence}>
          {new Date(entry.recordedAt).toLocaleDateString(m.ar?'ar':'en')} · {entry.mode==='WORKSHOP'?t('Workshop visit','زيارة ورشة'):t('Mobile service','خدمة متنقلة')}
          {entry.mechanicDiagnosis?' · '+entry.mechanicDiagnosis:''}
        </Text>)}
      </View>}
      {!!report.vehicleNeeds?.length&&<View style={{gap:7}}>
        <View style={{alignSelf:m.ar?'flex-end':'flex-start'}}><IntelligenceAction quiet
          icon={needsOpen?'chevron-up':'chevron-down'} expanded={needsOpen}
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
    {!advisory&&!critical(report.safety)&&causes.some(cause=>cause.system==='cooling')&&<View style={{gap:4}}>
      <Text accessibilityRole="header" style={heading}>{t('When to stop driving','متى توقف القيادة')}</Text>
      <Text style={body}>{t(
        'If the gauge reaches the red zone, a temperature warning appears, or you see steam, pull over safely and switch off the engine. Keep the coolant cap closed while the engine is hot.',
        'إذا وصل عدّاد الحرارة للأحمر، أو ظهر تحذير حرارة، أو شفت بخار، توقّف بمكان آمن وطفّي المحرك. خليك تارك غطاء سائل التبريد مسكّر والمحرك سخن.')}</Text>
    </View>}
    {report.followUpQuestions.length>0&&<Animated.View entering={reveal?followUpEnter:undefined} style={{gap:8}}>
      <Text accessibilityRole="header" style={heading}>{t('Follow-up question','سؤال متابعة')}</Text>
      {!actionable&&report.followUpQuestions.map(question=><Text key={question} style={body}>{question}</Text>)}
      {actionable&&report.followUpQuestions.map((question,index)=>{
        const options=clarificationChoices[report.decisionTrace?.followUpIds?.[index]??''];
        return <View key={question} style={{gap:4}}>
          <Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={question} onPress={()=>onQuestion(question)}
            style={{minHeight:44,flexDirection:m.row,alignItems:'center',gap:8}}>
            <Text style={{...body,flex:1}}>{question}</Text>
            <Ionicons name={m.ar?'arrow-back-outline':'arrow-forward-outline'} size={17} color={m.bronze} accessible={false}/>
          </Pressable>
          {options&&<View style={{flexDirection:m.row,flexWrap:'wrap',gap:8}}>
                        {[...options.map(([en,ar])=>t(en,ar)),t('Not sure','مش متأكد')].map(value=>
              <Pressable key={value} focusVisibleOnly accessibilityRole="button" onPress={()=>onQuestion(question,value)}
                style={({pressed})=>({borderRadius:22,minHeight:44,justifyContent:'center',paddingHorizontal:14,
                  backgroundColor:pressed?m.surface:m.soft})}>
                <Text style={{color:m.ink,fontWeight:'600',fontSize:13,lineHeight:19}}>{value}</Text>
              </Pressable>)}
          </View>}
        </View>;
      })}
    </Animated.View>}
    {report.recommendations?.filter(item=>item.action==='CONTACT_ROADSIDE_ASSISTANCE'||
      isIntelligenceBookingMode(item.mode)&&!requiresRoadsideAssistance(report)).map((item,index)=>{
      const {mode}=item;
      const roadside=item.action==='CONTACT_ROADSIDE_ASSISTANCE';
      return <Animated.View entering={reveal?detailEnter:undefined} key={mode}
        style={{gap:6}}>
        {index===0&&<Text accessibilityRole="header" style={heading}>{t('Recommended next steps','الخطوات المقترحة')}</Text>}
        <Text style={body}>{item.reason}</Text>
        {!!item.specialties?.length&&<Text style={evidence}>{mechanicSpecializations.filter(([id])=>item.specialties?.includes(id))
          .map(([,en,ar])=>t(en,ar)).join(' · ')}</Text>}
        {!roadside&&actionable&&onService&&item.action==='OPEN_SERVICE'&&isIntelligenceBookingMode(mode)&&
          <OwnerButton arrow label={mechanicLabel(mode,t)} onPress={()=>onService(mode)}/>}
      </Animated.View>;
    })}
  </View>;
}

export default function IntelligenceWorkspace({vehicles,activeVehicleId,ownerName,onBack,onGarage,onService}:{
  vehicles:OwnerVehicle[];activeVehicleId:string;ownerName?:string;onGarage:()=>void;
  onBack:()=>void;onService:(mode:ServiceMode,seed:IntelligenceServiceSeed,handoff?:ServiceHandoff)=>void;
}){
  const m=useMechanicTheme(),{t}=m,insets=useSafeAreaInsets();
  const {width,height}=useWindowDimensions();
  const wide=width>=900;
  const compact=width<480;
  const {setMode}=useAppearance(),{toggleLanguage}=useLanguage(),reduced=useReducedMotion();
  const [sidebar,setSidebar]=useState(true),[preferences,setPreferences]=useState(false);
  const [away,setAway]=useState(false),[copyStatus,setCopyStatus]=useState<{id:string;ok:boolean}>();
  const [inputHeight,setInputHeight]=useState(44);
  const [cases,setCases]=useState<SavedCase[]>([]),[detail,setDetail]=useState<CaseDetail|null>(null);
  const [historyOpen,setHistoryOpen]=useState(false),[historyLoading,setHistoryLoading]=useState(true);
  const [vehiclePicker,setVehiclePicker]=useState(false),[vehicleChoice,setVehicleChoice]=useState<string|null>(null);
  const [busy,setBusy]=useState(false),[reading,setReading]=useState(false),[error,setError]=useState('');
  const [historyError,setHistoryError]=useState(false),[alert,setAlert]=useState<Safety>();
  const [retryDraft,setRetryDraft]=useState(false),[unavailableVehicle,setUnavailableVehicle]=useState<string>();
  const [composerFocused,setComposerFocused]=useState(false),fontsReady=useMechanicFonts();
  const [knownCases,setKnownCases]=useState<Record<string,CaseDetail>>({});
  const [draft,setDraft]=useState(''),[question,setQuestion]=useState(''),[pending,setPending]=useState('');
  const [document,setDocument]=useState<ChatDocument>();
  const drafts=useRef(new Map<string,{text:string;question:string;vehicleChoice:string|null;document?:ChatDocument}>());
  const [expanded,setExpanded]=useState('');
  const [showAssessment,setShowAssessment]=useState(false);
  const [guided,setGuided]=useState(false);
  const request=useRef<AbortController|null>(null);
  const [shareMode,setShareMode]=useState<ServiceMode|null>(null);
  const [sharing,setSharing]=useState(false);
  const preparingHandoff=useRef(false);
  const [linking,setLinking]=useState(false),[choosingService,setChoosingService]=useState(false);
  const [progress,setProgress]=useState<'SENT'|'SAVING'|'CHECKING'|'REVIEWING'|'RECEIVED'>('SENT');
  const [arrivedTurn,setArrivedTurn]=useState('');
  const live=useRef(true),working=useRef(false),fetching=useRef(false),tail=useRef(true);
  const lastChatLayout=useRef({offset:0,content:0,viewport:0});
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
  const vehicleId=vehicleChoice??activeVehicleId;
  const selected=vehicles.find(vehicle=>vehicle.id===vehicleId);
  const needsVehicleChoice=!detail&&(!!vehicleId&&(!selected||unavailableVehicle===vehicleId));
  const attached=detail?detail.case.vehicleSnapshot:selected;
  const selectedVehicleImage=selected?.photoDataUri?{uri:selected.photoDataUri}:
    selected&&/mercedes/i.test(selected.make)&&/^(?:g[ -]?(?:class|wagen|63|500|550|580)|gelandewagen)(?:\b|$)/i.test(selected.model)
      ? require('../../assets/images/intelligence-mercedes-gclass.webp'):undefined;
  const vehiclePhoto=vehicles.find(vehicle=>vehicle.id===detail?.case.vehicleId)?.photoDataUri;
  const turns=detail?.turns;
  const {rows,vehicleIllustrations}=useMemo(()=>{
    const rows=[...(turns??[])].reverse();
    const vehicleIllustrations=new Map<string,ReturnType<typeof supportedVehicleSystems>>();
    let lastIllustratedSystems='';
    for(const turn of rows){
      if(!turn.report)continue;
      const systems=supportedVehicleSystems(turn.report);
      const key=[...systems].sort().join('|');
      if(!key||key===lastIllustratedSystems)continue;
      vehicleIllustrations.set(turn.id,systems);
      lastIllustratedSystems=key;
    }
    return {rows,vehicleIllustrations};
  },[turns]);
  const latest=detail?.turns.find(turn=>turn.report);
  const reportOpen=showAssessment&&!!latest;
  useEffect(()=>{
    if(!arrivedTurn||busy||reportOpen||!tail.current)return;
    const frame=requestAnimationFrame(()=>{
      if(tail.current)list.current?.scrollToEnd({animated:false});
    });
    return ()=>cancelAnimationFrame(frame);
  },[arrivedTurn,busy,reportOpen]);
  const [alertLanguage,setAlertLanguage]=useState<Language>();
  const pinnedSafety=alert??latest?.report?.safety;
  const blocked=busy||reading||linking||sharing;
  const dictation=useIntelligenceDictation(
    m.ar?'ar-JO':'en-US',
    JSON.stringify([detail?.case.id,vehicleId,question,reportOpen,historyOpen,vehiclePicker]),
    blocked||needsVehicleChoice||reportOpen||vehiclePicker,
    transcript=>setDraft(current=>appendIntelligenceTranscript(current,transcript)),
  );
  const dictating=dictation.phase!=='idle';
  const serviceAllowed=!!detail&&!!latest?.report&&detail.turns[0]?.id===latest.id&&detail.case.revision===latest.revision
    &&!latest.id.startsWith('received-')&&!critical(alert)&&!requiresRoadsideAssistance(latest.report);
  const onlineAdvice=serviceAllowed?latest?.report?.recommendations?.find(item=>item.mode==='ONLINE'
    &&item.action==='OPEN_SERVICE'&&item.reason.trim()):undefined;
  const linkedVehicle=!!detail?.case.vehicleId&&vehicles.some(vehicle=>vehicle.id===detail.case.vehicleId);
  const heading={textAlign:m.align,color:m.ink,fontFamily:m.ar?undefined:'MotexaCormorant',fontSize:m.ar?24:38,lineHeight:43};
  function switchDraft(nextId:string){
    const currentId=detail?.case.id??'';
    if(currentId===nextId)return;
    if(draft.trim()||question||document)drafts.current.set(currentId,{text:draft,question,vehicleChoice,document});
    else drafts.current.delete(currentId);
    const previous=drafts.current.get(nextId);
    setDraft(previous?.text??'');setQuestion(previous?.question??'');setDocument(previous?.document);
    if(!nextId)setVehicleChoice(previous?.vehicleChoice??null);
    setInputHeight(44);
  }

  function failure(e:unknown){
    if(e instanceof MechanicApiError){
      if(e.code==='INVALID_CHAT_DOCUMENT')return t('Choose a PDF or TXT file up to 5 MB.','اختر ملف PDF أو TXT بحجم لا يتجاوز 5 ميغابايت.');
      if(e.code==='CHAT_DOCUMENT_UNREADABLE')return t('Choose a PDF with selectable text or a UTF-8 TXT file.','اختر PDF بنص قابل للتحديد أو ملف TXT بترميز UTF-8.');
      if(e.code==='CHAT_DOCUMENT_BUSY')return t('Document processing is busy. Try again.','معالجة المستندات مشغولة. حاول مرة أخرى.');
      if(e.status===401)return t('Sign in again to continue.','سجّل الدخول مجددًا للمتابعة.');
      if(e.code==='QUESTION_UNAVAILABLE')return t('That question is no longer active. Reopen the case or send a new observation.','هذا السؤال لم يعد نشطًا. أعد فتح الحالة أو أرسل ملاحظة جديدة.');
      if(e.code==='TURN_IN_PROGRESS'||e.code==='TURN_SUPERSEDED'||e.code==='API_TIMEOUT')
        return t('The case may still be updating. Check its history before trying again.','قد تكون الحالة قيد التحديث. راجع سجلها قبل المحاولة مجددًا.');
      if(e.status===429)return t('This case has reached its limit. Try again later or choose an existing case.','بلغت الحالة حدّها. حاول لاحقًا أو اختر حالة موجودة.');
      if(e.code==='VEHICLE_NOT_FOUND')return t('This vehicle is no longer available in your garage. Choose a vehicle or ask a general question.','هذه المركبة لم تعد متاحة في مرآبك. اختر مركبة أو اطرح سؤالًا عامًا.');
      if(e.code==='CONVERSATION_NOT_FOUND'||e.status===404)return t('This saved case is no longer available. Use your conversation history or start a new diagnosis.','هذه الحالة المحفوظة لم تعد متاحة. افتح السجل أو ابدأ تشخيصًا جديدًا.');
      if(e.code==='API_CONFIG')return t('The Intelligence API address is missing. Reload Motexa after configuring its server address.','عنوان خادم المساعد غير مضبوط. حدّد عنوانه ثم أعد تحميل موتكسا.');
      if(e.code==='ASSESSMENT_UNAVAILABLE'||e.status>=500)return t('The server could not complete the request. Try again.','تعذّر على الخادم إكمال الطلب. حاول مجددًا.');
      if(e.code==='API_INCOMPLETE')return t('The connection ended before the assessment arrived. Check the saved conversation before retrying.','انتهى الاتصال قبل وصول التقييم. راجع المحادثة المحفوظة قبل إعادة المحاولة.');
      if(e.code==='API_RESPONSE')return t('Intelligence returned an unreadable response. Try again.','أرجع المساعد ردًا تعذّر قراءته. حاول مجددًا.');
    }
    return t('Could not connect to Intelligence. Check the local server and try again.','تعذّر الاتصال بالمساعد. تحقّق من الخادم المحلي وحاول مجددًا.');
  }
  async function openCase(id:string,before?:number,assessment=false){
    setShareMode(null);
    setRetryDraft(false);
    if(fetching.current||working.current||preparingHandoff.current)return;
    fetching.current=true;setReading(true);setError('');
    try{
      const data=await getCase(id,before);
      if(!live.current)return;
      if(before){tail.current=false;setDetail(current=>current?{...current,...data,turns:[...current.turns,...data.turns]}:data);return;}
      setKnownCases(current=>({...current,[id]:data}));
      switchDraft(id);
      tail.current=true;setAway(false);setDetail(data);setExpanded('');setShowAssessment(assessment);setArrivedTurn('');
      setAlert(undefined);setHistoryOpen(false);setVehiclePicker(false);setChoosingService(false);
    }catch(e){
      if(live.current){
        setError(failure(e));
        if(e instanceof MechanicApiError&&e.status===404)void refreshHistory();
      }
    }
    finally{fetching.current=false;if(live.current)setReading(false);}
  }
  function newCase(){
    if(blocked)return;
    setGuided(false);
    setRetryDraft(false);
    setShareMode(null);
    switchDraft('');
    tail.current=true;setAway(false);setShowAssessment(false);setDetail(null);setAlert(undefined);setError('');setExpanded('');setArrivedTurn('');
    setVehiclePicker(false);setHistoryOpen(false);setPreferences(false);
  }
  async function continueToService(mode:ServiceMode,consent?:IntelligenceBookingDraft|true){
    if(!detail||!latest||!serviceAllowed||blocked||preparingHandoff.current)return;
    const option=latest.report?.recommendations?.find(item=>item.mode===mode&&item.action==='OPEN_SERVICE');
    if(!option)return;
    const seed={vehicleId:detail.case.vehicleId??undefined,specialty:option.specialties?.find(id=>
      mechanicSpecializations.some(([supported])=>supported===id))};
    if(!consent){
      onService(mode,seed);
      return;
    }
    if(!linkedVehicle)return;
    preparingHandoff.current=true;
    setSharing(true);setError('');
    try{
      const {handoff}=await consentToHandoff(detail.case.id,latest.id,mode);
      const note=latest.report?.reportedSymptoms?.join('\n').slice(0,1500).trim();
      const draft=consent===true?(note?{note}:undefined):consent;
      if(live.current)onService(mode,{...seed,vehicleId:handoff.vehicleId},{...handoff,draft});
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
  function selectReply(questionText:string,value?:string){
    setQuestion(questionText);
    if(value)setDraft(value);
    input.current?.focus();
  }
  function addObservation(value:string){
    setDraft(current=>[current.trim(),value].filter(Boolean).join('\n').slice(0,1200));
    input.current?.focus();
  }
  async function send(){
    const message=draft.trim()||(document?t('Review this automotive document and explain the findings.','راجع مستند المركبة واشرح النتائج.'):'' );
    setRetryDraft(false);
    if(!message||needsVehicleChoice||working.current||fetching.current||preparingHandoff.current)return;
    setShareMode(null);
    const arabic=message.match(/\p{Script=Arabic}/gu)?.length??0;
    const latin=message.match(/\p{Script=Latin}/gu)?.length??0;
    const language:Language=arabic>latin?'ar':latin>arabic?'en':m.ar?'ar':'en';
    setAlertLanguage(language);
    working.current=true;tail.current=true;setAway(false);setInputHeight(44);setBusy(true);setDraft('');setDocument(undefined);setQuestion('');setError('');
    setPending(document?`${message} · ${document.name}`:message);setArrivedTurn('');setProgress(Platform.OS==='web'?'SENT':'CHECKING');
    const controller=new AbortController();
    request.current=controller;
    setGuided(false);
    let earlyAllowed=true;
    if(Platform.OS!=='web')void checkSafety(message,language).then(({safety})=>{
      if(earlyAllowed&&live.current&&critical(safety))setAlert(safety);
    }).catch(()=>{}).finally(()=>{if(earlyAllowed&&live.current)setProgress('REVIEWING');});
    try{
      const report=await diagnose({message,language,conversationId:detail?.case.id,vehicleId:detail?undefined:selected?.id,answerTo:question||undefined,document},event=>{
        if(!live.current)return;
        if(event.type==='phase')setProgress(event.phase);
        if(event.type==='safety')setAlert(event.safety);
      },controller.signal);
      earlyAllowed=false;
      if(!live.current||controller.signal.aborted)return;
      if(critical(report.safety))setAlert(report.safety);
      setProgress('RECEIVED');
      drafts.current.delete(detail?.case.id??'');
      try{
        const saved=await getCase(report.conversationId);
        if(!live.current||controller.signal.aborted)return;
        setKnownCases(current=>({...current,[saved.case.id]:saved}));
        setArrivedTurn(saved.turns.find(turn=>turn.report)?.id??'');
        setDetail(saved);setExpanded('');setAlert(undefined);
      }catch{
        if(!live.current||controller.signal.aborted)return;
        const id=report.conversationId,revision=(detail?.case.revision??0)+1;
        setArrivedTurn('received-'+revision);
        setDetail({case:{id,revision,updatedAt:new Date().toISOString(),vehicleId:detail?.case.vehicleId??selected?.id??null,
          vehicleSnapshot:detail?.case.vehicleSnapshot??selected??null},next:detail?.next??null,
          turns:[{id:'received-'+revision,revision,message,language,status:'COMPLETE',report},...(detail?.turns??[])]});
        setExpanded('');setAlert(undefined);
      }
      void refreshHistory();
    }catch(e){
      if(live.current){
        setDraft(current=>current||draft);
        setDocument(document);
        const missingVehicle=e instanceof MechanicApiError&&e.code==='VEHICLE_NOT_FOUND'&&!detail;
        setRetryDraft(!controller.signal.aborted&&!missingVehicle);
        if(missingVehicle){setUnavailableVehicle(selected?.id);setVehiclePicker(true);}
        if(controller.signal.aborted){setQuestion(question);void refreshHistory();return;}
        setError(failure(e));
        if(!(e instanceof MechanicApiError&&e.code==='QUESTION_UNAVAILABLE'))setQuestion(question);
        void refreshHistory();}
    }finally{
      earlyAllowed=false;working.current=false;request.current=null;
      if(live.current){setBusy(false);setPending('');}
    }
  }
  const historyDate=useMemo(()=>new Intl.DateTimeFormat(m.ar?'ar':'en',{dateStyle:'medium'}),[m.ar]);
  const today=new Date().toDateString();
  const yesterday=new Date();
  yesterday.setDate(yesterday.getDate()-1);
  const dateGroup=(value:string)=>{
    const date=new Date(value);
    if(Number.isNaN(date.valueOf()))return t('Earlier conversations','محادثات سابقة');
    if(date.toDateString()===today)return t('Today','اليوم');
    if(date.toDateString()===yesterday.toDateString())return t('Yesterday','أمس');
    return historyDate.format(date);
  };
  const history=<View style={{flex:1,minHeight:0,minWidth:0,gap:9,padding:12}}>
    <View style={{flexDirection:m.row,alignItems:'center',gap:4}}>
      <Text accessibilityRole="header" style={{...heading,flex:1,fontSize:m.ar?19:26,lineHeight:34}}>{t('Conversations','المحادثات')}</Text>
      {!wide&&<IntelligenceAction quiet iconOnly icon="close-outline" label={t('Close history','أغلق السجل')} onPress={()=>setHistoryOpen(false)}/>}
    </View>
    <IntelligenceAction accent icon="add-outline" label={t('New conversation','محادثة جديدة')} onPress={newCase} disabled={blocked}/>
    {historyLoading&&<ActivityIndicator color={m.bronze}/>}
    {historyError&&<OwnerButton secondary label={t('Retry history','أعد تحميل السجل')} onPress={()=>{setHistoryLoading(true);void refreshHistory();}}/>}
    {historyOpen&&!!error&&<MechanicNote error>{error}</MechanicNote>}
    {!historyLoading&&!historyError&&!cases.length&&<View style={{alignItems:'center',gap:8,padding:15}}>
      <Ionicons name="chatbubbles-outline" size={25} color={m.bronze} accessible={false}/>
      <Text style={{color:m.muted,textAlign:'center',fontSize:14,lineHeight:22}}>{t('Your saved cases will appear here.','تظهر حالاتك المحفوظة هنا.')}</Text>
    </View>}
    <ScrollView style={{flex:1,minHeight:0}} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:4,paddingBottom:12}}>
    {cases.map((item,index)=>{
      const current=detail?.case.id===item.id;
      const name=item.vehicleSnapshot?vehicleName(item.vehicleSnapshot):t('General conversation','محادثة عامة');
      const group=dateGroup(item.updatedAt);
      const completed=knownCases[item.id]?.turns.filter(turn=>turn.status==='COMPLETE'&&turn.report);
      const known=completed?.[0];
      const title=item.title??name;
      const fuel=fuelLabel(item.vehicleSnapshot?.fuel,m);
      const safety=known?.report?.safety.level;
      const safetyLabel=safety==='EMERGENCY'?t('Emergency','حالة طارئة'):safety==='STOP_DRIVING'?t('Stop driving','توقّف عن القيادة'):
        safety==='CAUTION'?t('Use caution','يلزم الحذر'):safety==='UNKNOWN'?t('Driving safety unassessed','سلامة القيادة غير محددة'):'';
      return <View key={item.id} style={{gap:3}}>
        {(index===0||group!==dateGroup(cases[index-1].updatedAt))&&<Text accessibilityRole="header" style={{color:m.muted,fontSize:12,lineHeight:19,textAlign:m.align,paddingHorizontal:8,paddingTop:index?9:1}}>{group}</Text>}
        <View style={{flexDirection:m.row,alignItems:'center',gap:3}}>
        <Pressable testID={'intelligence-case-'+item.id} focusVisibleOnly
        accessibilityRole="button" accessibilityLabel={[name,fuel,group,safetyLabel,title===name?undefined:title].filter(Boolean).join(' · ')} accessibilityState={{selected:current,disabled:blocked}}
        disabled={blocked} onPress={()=>void openCase(item.id)} style={({pressed})=>({
          flex:1,minWidth:0,minHeight:55,flexDirection:m.row,alignItems:'center',gap:9,paddingHorizontal:9,paddingVertical:7,borderRadius:12,
          backgroundColor:current?(m.dark?'#453224':'#EEDBC6'):pressed?m.soft:'transparent',
          borderLeftWidth:m.ar?0:2,borderRightWidth:m.ar?2:0,borderColor:current?m.bronze:'transparent',
          opacity:blocked?.55:1,
        })}>
        <Ionicons name={item.vehicleSnapshot?'car-outline':'chatbubble-outline'} color={current?m.bronze:m.muted} size={17} accessible={false}/>
        <View style={{flex:1,minWidth:0}}>
          <Text numberOfLines={2} style={{color:m.ink,fontWeight:'600',textAlign:m.align,lineHeight:21}}>{title}</Text>
          {(title!==name||!!fuel)&&<Text style={{color:m.muted,textAlign:m.align,fontSize:12,lineHeight:18}}>
            {[title!==name?name:'',fuel].filter(Boolean).join(' · ')}
          </Text>}
          {!!safetyLabel&&<Text style={{color:critical(known?.report?.safety)?(m.dark?'#FFC3AC':'#842F23'):m.muted,
            textAlign:m.align,fontWeight:'700',fontSize:12}}>{safetyLabel}</Text>}
        </View>
      </Pressable>
      {item.revision>0&&<IntelligenceAction iconOnly quiet icon="document-text-outline"
        label={t('Open assessment','افتح التقييم')+' · '+name} disabled={blocked} onPress={()=>void openCase(item.id,undefined,true)}/>}
      </View></View>;
    })}
    </ScrollView>
  </View>;
  const bubble=(message:string)=>{
    const writingDirection=messageDirection(message,m.ar?'ar':'en');
    return <View testID="intelligence-user-message" style={{alignSelf:'flex-end',maxWidth:compact?'78%':'72%',
      backgroundColor:m.dark?'#533C2C':'#EED9C1',
      paddingHorizontal:13,paddingVertical:8,borderRadius:17,borderBottomRightRadius:6}}>
      <Text selectable style={{color:m.ink,textAlign:writingDirection==='rtl'?'right':'left',writingDirection,lineHeight:23,fontSize:15}}>
        {message}
      </Text>
    </View>;
  };
  const welcomePrompts=[
    ['speedometer-outline',t('Where do I find the recommended tire pressure?','وين بلاقي ضغط الكفرات الموصى فيه لسيارتي؟')],
    ['warning-outline',t('What does this dashboard warning mean?','شو معنى لمبة التحذير اللي طلعت؟')],
    ['battery-charging-outline',t('What’s the difference between the battery and the alternator?','شو الفرق بين البطارية والدينامو؟')],
  ] as const;
  const name=ownerName?.trim();
  const welcome=!detail&&!pending&&!reading;
  const typing=composerFocused&&!!draft.trim();
  const processingState=progress==='RECEIVED'?'responding':progress==='SENT'||progress==='SAVING'?'sent':'thinking';
  const showVehicleScan=busy&&processingState==='thinking'&&!critical(pinnedSafety)&&
    !rows.some(turn=>turn.status==='COMPLETE'&&turn.report);
  const processingCopy={
    SENT:t('Sending your message…','جارٍ إرسال رسالتك…'),
    SAVING:t('Saving your observation…','جارٍ حفظ ملاحظتك…'),
    CHECKING:t('Checking for urgent risks…','جارٍ التحقق من المخاطر العاجلة…'),
    REVIEWING:t('Analyzing your observations…','جارٍ تحليل ملاحظاتك…'),
    RECEIVED:t('Opening your assessment…','جارٍ فتح تقييمك…'),
  };
  const chatWidth={width:'100%' as const,maxWidth:704,alignSelf:'center' as const};
  const composerLabel=question?t('Your answer','إجابتك'):t('Ask about your car','اسأل عن سيارتك');
  const vehiclePickerPanel=vehiclePicker&&!detail&&!critical(pinnedSafety)&&<View
    style={{gap:7,padding:10,backgroundColor:m.surface,borderRadius:13,borderWidth:1,borderColor:m.border}}>
    <Text accessibilityRole="header" style={{color:m.ink,textAlign:m.align,fontWeight:'700',fontSize:15,lineHeight:23,paddingHorizontal:5}}>
      {t('Vehicle for this diagnosis','مركبة هذا التشخيص')}
    </Text>
    <ScrollView nestedScrollEnabled style={{maxHeight:205}} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:3}}>
      {[null,...vehicles].map(vehicle=>{
        const unavailable=!!vehicle&&vehicle.id===unavailableVehicle;
        const active=!needsVehicleChoice&&(vehicle?vehicle.id===selected?.id:!selected);
        return <Pressable key={vehicle?.id??'general'} focusVisibleOnly accessibilityRole="radio" accessibilityState={{checked:active,disabled:unavailable}} disabled={unavailable}
          onPress={()=>{setVehicleChoice(vehicle?.id??'');setVehiclePicker(false);if(needsVehicleChoice)setError('');}}
          style={{minHeight:49,flexDirection:m.row,alignItems:'center',gap:9,padding:9,borderRadius:11,backgroundColor:active?m.soft:'transparent',opacity:unavailable?.52:1}}>
          <Ionicons name={vehicle?'car-outline':'chatbubble-outline'} size={19} color={m.bronze} accessible={false}/>
          <View style={{flex:1,minWidth:0}}>
            <Text style={{color:m.ink,textAlign:m.align,fontWeight:'700'}}>{vehicle?vehicleName(vehicle):t('General automotive question','سؤال عام عن المركبات')}</Text>
            {!!vehicle&&<Text style={{color:m.muted,textAlign:m.align}}>{fuelLabel(vehicle.fuel,m)}</Text>}
          </View>
          <Ionicons name={active?'checkmark-circle':'ellipse-outline'} size={19} color={m.bronze} accessible={false}/>
        </Pressable>;
      })}
    </ScrollView>
    <View style={{alignItems:m.ar?'flex-end':'flex-start'}}><IntelligenceAction quiet icon="car-outline" label={t('Open garage','افتح المرآب')} onPress={onGarage}/></View>
  </View>;
  const messageInput=<PremiumTextInput ref={input} accessibilityLabel={composerLabel} multiline
    placeholder={question?t('Type your answer…','اكتب إجابتك…'):t('Ask about your car…','اسأل عن سيارتك…')} placeholderTextColor={m.muted}
    onFocus={()=>setComposerFocused(true)} onBlur={()=>setComposerFocused(false)}
    onContentSizeChange={event=>setInputHeight(Math.max(44,Math.min(126,Math.ceil(event.nativeEvent.contentSize.height))))}
    style={{flex:compact?undefined:1,width:compact?'100%':undefined,minWidth:0,height:draft?inputHeight:44,maxHeight:126,
      paddingHorizontal:6,paddingVertical:10,color:m.ink,fontSize:15,lineHeight:22,textAlign:m.align,textAlignVertical:'top',
      fontFamily:fontsReady?(m.ar?'MechanicArabic':'MechanicLatin'):undefined}}
    value={draft} maxLength={1200} editable={!blocked} onChangeText={setDraft}/>;
  const voiceError=dictation.error&&(
    ({
      'not-allowed':t('Allow microphone access to dictate your message.','اسمح بالوصول إلى الميكروفون لإملاء رسالتك.'),
      'service-not-allowed':t('Speech recognition is unavailable in this browser or device.','التعرّف على الكلام غير متاح في هذا المتصفح أو الجهاز.'),
      'unavailable':Platform.OS==='web'&&typeof window!=='undefined'&&!window.isSecureContext
        ?t('Open MOTEXA over HTTPS to use the microphone.','افتح MOTEXA عبر HTTPS لاستخدام الميكروفون.')
        :t('Speech recognition is unavailable on this browser or device.','الإملاء الصوتي غير متاح في هذا المتصفح أو الجهاز.'),
      'audio-capture':t('No microphone was available. Check your audio settings.','لم يتوفّر ميكروفون. تحقّق من إعدادات الصوت.'),
      'speech-server-unavailable':t('MOTEXA could not transcribe the recording. Try again.','تعذّر على MOTEXA تحويل التسجيل إلى نص. حاول مرة أخرى.'),
      'network':t('The speech service could not connect. You can still type.','تعذّر اتصال خدمة الإملاء. يمكنك متابعة الكتابة.'),
      'language-not-supported':t('Speech recognition is unavailable in this language.','الإملاء الصوتي غير متاح بهذه اللغة.'),
      'no-speech':t('No speech was recognized. Try speaking again.','لم يُلتقط كلام واضح. حاول التحدث مرة أخرى.'),
      'speech-timeout':t('No speech was recognized. Try speaking again.','لم يُلتقط كلام واضح. حاول التحدث مرة أخرى.'),
    } as Record<string,string>)[dictation.error]||
    t('Could not start or finish dictation. You can still type.','تعذّر بدء الإملاء أو إتمامه. يمكنك متابعة الكتابة.')
  );
  const voiceStatus=dictation.phase==='starting'
    ?t('Starting the microphone…','جارٍ تشغيل الميكروفون…')
    :dictation.phase==='finishing'
      ?t('Finishing transcription…','جارٍ إنهاء تحويل الكلام إلى نص…')
      :t('Listening. Stop to add your words to the draft.','جارٍ الاستماع. أوقف الإملاء لإضافة كلامك إلى المسودة.');
  const composer=<View style={{gap:5}}>
    {!!question&&<View style={{flexDirection:m.row,alignItems:'center',gap:8}}>
      <Text style={{flex:1,color:m.ink,textAlign:m.align,lineHeight:23,fontWeight:'600'}}>{question}</Text>
      <IntelligenceAction iconOnly quiet icon="close-outline" label={t('Clear reply','إلغاء ربط الإجابة')} onPress={()=>setQuestion('')}/>
    </View>}
    {guided&&<View style={{flexDirection:m.row,flexWrap:'wrap',gap:5}}>
      {[
        [t('Cranks without starting','يدور ولا يشتغل'),t('The engine cranks but does not start.','السلف بدور والسيارة ما بتشتغل.')],
        [t('Vibration while driving','رجفة أثناء القيادة'),t('I noticed a vibration while driving.','لاحظت رجفة أثناء القيادة.')],
        [t('Delayed engagement','تأخر التعشيق'),t('There is a delay when shifting into gear.','في تأخير عند التعشيق.')],
        [t('Weak A/C cooling','ضعف تبريد المكيف'),t('The A/C is not cooling as expected.','المكيف ما ببرد بالشكل المعتاد.')],
      ].map(([label,observation])=><IntelligenceAction key={label} icon="add-outline" disabled={blocked} label={label}
        onPress={()=>addObservation(observation)}/>)}
    </View>}
    {document&&<View style={{flexDirection:m.row,alignItems:'center',gap:6,paddingHorizontal:8}}>
      <Ionicons name="document-text-outline" size={18} color={m.ink}/>
      <Text numberOfLines={1} style={{flex:1,color:m.ink,textAlign:m.align}}>{document.name}</Text>
      <IntelligenceAction iconOnly quiet icon="close-outline" label={t('Remove document','إزالة المستند')}
        disabled={blocked} onPress={()=>setDocument(undefined)}/>
    </View>}
    <View testID="intelligence-mobile-composer" style={{flexDirection:compact?'column':m.row,
      alignItems:compact?'stretch':'flex-end',gap:compact?0:6,borderRadius:21,borderWidth:1,
      borderColor:composerFocused?m.bronze:m.border,backgroundColor:m.surface,paddingHorizontal:7,paddingVertical:3,
      boxShadow:composerFocused?(m.dark?'0 2px 12px #D3A27129':'0 2px 12px #B27B4029'):
        m.dark?'0 3px 12px #00000030':'0 3px 12px #573C2516'}}>
      {messageInput}
      <View style={{flexDirection:m.row,alignItems:'center',gap:2}}>
      <IntelligenceAction iconOnly quiet icon={guided?'close-outline':'options-outline'} expanded={guided} disabled={blocked}
        label={guided?t('Hide examples','إخفاء الأمثلة'):t('Symptom examples','أمثلة على الأعراض')}
        onPress={()=>setGuided(current=>!current)}/>
      <IntelligenceDocumentPicker
        key={JSON.stringify([detail?.case.id, vehicleId, question, reportOpen, historyOpen, vehiclePicker])}
        disabled={blocked||dictating||needsVehicleChoice}
        onError={setError}
        onDocument={setDocument}/>
      {(Platform.OS==='web'||dictation.available)&&<IntelligenceAction testID="intelligence-dictate" iconOnly quiet
        icon={dictating?'stop-circle-outline':'mic-outline'} expanded={dictating}
        disabled={blocked||needsVehicleChoice||dictation.phase==='finishing'||(!dictating&&draft.length>=1200)}
        label={dictating?t('Stop dictation','إيقاف الإملاء'):t('Dictate message','إملاء الرسالة')}
        onPress={dictating?dictation.stop:dictation.start}/>}
      {compact&&<View style={{flex:1}}/>}
      <IntelligenceAction accent iconOnly circular icon="arrow-up-outline"
        disabled={blocked||dictating||needsVehicleChoice||(!draft.trim()&&!document)} label={t('Send','إرسال')} onPress={()=>void send()}/>
      </View>
    </View>
    {(dictating||!!voiceError)&&<View style={{flexDirection:m.row,alignItems:'center',gap:8,paddingHorizontal:8}}>
      <Text accessibilityLiveRegion="polite" style={{flex:1,color:m.ink,textAlign:m.align,fontSize:12,lineHeight:19}}>
        {voiceError||voiceStatus}
        {Platform.OS==='web'&&dictating&&dictation.phase!=='finishing'&&' '+t('Audio is sent to MOTEXA for transcription when you stop.','يُرسل الصوت إلى MOTEXA لتحويله إلى نص عند إيقاف التسجيل.')}
      </Text>
      {dictating&&<IntelligenceAction iconOnly quiet icon="close-outline"
        label={t('Cancel dictation','إلغاء الإملاء')} onPress={dictation.cancel}/>}
    </View>}
  </View>;
  function jumpToLatest(){
    tail.current=true;setAway(false);list.current?.scrollToEnd({animated:!reduced});
  }
  async function copyResponse(id:string,response:string){
    const ok=await setStringAsync(response).catch(()=>false);
    if(live.current)setCopyStatus({id,ok});
  }
  return <KeyboardAvoidingView style={{flex:1,minHeight:0}} behavior={Platform.OS==='ios'?'padding':undefined}>
    <View testID="intelligence-workspace" style={{direction:'ltr',flex:1,minHeight:0,
      paddingLeft:(wide?22:12)+insets.left,paddingRight:(wide?22:12)+insets.right,
      paddingTop:insets.top+4,paddingBottom:insets.bottom+9,gap:8}}>
      <Modal visible={!wide&&historyOpen} transparent animationType={reduced?'none':'fade'} onRequestClose={()=>setHistoryOpen(false)}>
        <View style={{flex:1,direction:'ltr',backgroundColor:'#2A1B1280'}}>
          <Pressable accessible={false} onPress={()=>setHistoryOpen(false)} style={{position:'absolute',inset:0}}/>
          <Animated.View entering={reduced?undefined:m.ar?historyEnterRight:historyEnterLeft}
            accessibilityViewIsModal style={{width:'86%',maxWidth:360,alignSelf:m.ar?'flex-end':'flex-start',flex:1,backgroundColor:m.surface}}>
            <SafeAreaView style={{flex:1}}>{history}</SafeAreaView>
          </Animated.View>
        </View>
      </Modal>
      <View style={{flexDirection:m.row,justifyContent:'space-between',alignItems:'center',
        gap:wide?12:2,paddingVertical:wide?8:3,paddingHorizontal:wide?4:0,borderBottomWidth:1,borderColor:m.border,backgroundColor:m.surface}}>
        <View style={{flexDirection:m.row,alignItems:'center',gap:4,flex:1,minWidth:0}}>
          <IntelligenceAction quiet iconOnly icon={m.ar?'arrow-forward':'arrow-back'} label={t('Back','رجوع')} onPress={onBack}/>
          {(wide||width>=410)&&<IntelligenceMark size={wide?31:25}/>}
          <Text accessibilityRole="header" accessibilityLabel={t('MOTEXA Intelligence','موتكسا إنتليجنس')} numberOfLines={1}
            style={{...heading,flexShrink:1,fontSize:m.ar?wide?24:15:wide?28:19,lineHeight:wide?34:23}}>
            {wide?t('MOTEXA Intelligence','موتكسا إنتليجنس'):t('Intelligence','إنتليجنس')}
          </Text>
        </View>
        <View style={{flexDirection:m.row,gap:1,alignItems:'center'}}>
          <IntelligenceAction quiet iconOnly icon={wide?'albums-outline':'time-outline'} expanded={wide?sidebar:historyOpen}
            label={wide&&sidebar?t('Hide history','أخفِ السجل'):t('History','السجل')}
            onPress={()=>{if(wide)setSidebar(value=>!value);else{setHistoryOpen(true);setVehiclePicker(false);setPreferences(false);input.current?.blur();}}}/>
          {detail&&latest&&(!historyOpen||wide)&&<IntelligenceAction testID="intelligence-assessment-toggle" iconOnly={!wide}
            icon={reportOpen?'chatbubble-ellipses-outline':'document-text-outline'}
            label={reportOpen?t('Chat','المحادثة'):t('Report','التقرير')} expanded={reportOpen}
            disabled={blocked} onPress={()=>{input.current?.blur();setShowAssessment(current=>!current);}}/>}
          <IntelligenceAction accent iconOnly circular icon="add-outline" disabled={blocked} label={t('New diagnosis','تشخيص جديد')} onPress={newCase}/>
          <IntelligenceAction quiet iconOnly icon="ellipsis-horizontal" expanded={preferences} label={t('Language and appearance','اللغة والمظهر')}
            onPress={()=>setPreferences(value=>!value)}/>
        </View>
      </View>
      {preferences&&<View style={{...chatWidth,flexDirection:m.row,flexWrap:'wrap',gap:3,padding:5,borderRadius:14,backgroundColor:m.surface}}>
        <IntelligenceAction quiet icon="language-outline" label={m.ar?'English':'العربية'}
          onPress={()=>{setPreferences(false);toggleLanguage();}}/>
        <IntelligenceAction quiet icon={m.dark?'sunny-outline':'moon-outline'} label={m.dark?t('Light mode','المظهر الفاتح'):t('Dark mode','المظهر الداكن')}
          onPress={()=>{setPreferences(false);setMode(m.dark?'light':'dark');}}/>
      </View>}
      {critical(pinnedSafety)&&(!reportOpen||!!alert)&&pinnedSafety&&<ScrollView style={{flexGrow:0,maxHeight:Math.min(310,height*.36)}}>
        <SafetyNotice safety={pinnedSafety} language={alert?alertLanguage:latest?.report?.language}/>
      </ScrollView>}
      {!!error&&<View accessibilityLiveRegion="polite" style={{...chatWidth,gap:5}}>
        <View style={{flexDirection:m.row,gap:8,alignItems:'center'}}>
          {retryDraft&&<IntelligenceOrb size={42} state="error"/>}
          <View style={{flex:1,minWidth:0}}><MechanicNote error>{error}</MechanicNote></View>
        </View>
        {retryDraft&&<IntelligenceAction icon="refresh-outline" disabled={blocked||needsVehicleChoice||!draft.trim()} label={t('Retry message','أعد إرسال الرسالة')}
          onPress={()=>void send()}/>}</View>}
      <View style={{flex:1,minHeight:0,flexDirection:m.row,gap:wide?23:0}}>
        {wide&&sidebar&&<View style={{width:244,minHeight:0,borderRadius:19,backgroundColor:m.surface}}>{history}</View>}
        <View accessibilityElementsHidden={!wide&&historyOpen} importantForAccessibility={!wide&&historyOpen?'no-hide-descendants':'auto'}
          style={{...chatWidth,flex:1,minHeight:0,minWidth:0,alignSelf:'stretch',marginHorizontal:'auto'}}>
          {reportOpen&&detail&&latest&&<VehicleAssessmentPanel key={detail.case.id+':'+(m.ar?'ar':'en')}
            caseId={detail.case.id} revision={latest.revision} photo={vehiclePhoto} vehicle={attached} latestReport={latest.report}
            consultation={onlineAdvice?{reason:onlineAdvice.reason,disabled:blocked,onOpen:()=>{setShowAssessment(false);setShareMode('ONLINE');}}:undefined}
            bookingOffer={serviceAllowed&&latest.report?<IntelligenceBookingOffer key={latest.id}
              caseId={detail.case.id} report={latest.report} linkedVehicle={linkedVehicle} busy={sharing}
              onContinue={(mode,draft)=>void continueToService(mode,draft)} onDecline={()=>setShowAssessment(false)}/>:undefined}/>}
          <View style={{flex:1,minHeight:0,display:reportOpen?'none':'flex'}}>
            {!!detail&&<View testID="intelligence-case-vehicle" style={{flexDirection:m.row,alignItems:'center',gap:8,
              paddingHorizontal:2,paddingVertical:7,borderBottomWidth:1,borderColor:m.border}}>
              <Ionicons name={attached?'car-outline':'chatbubble-outline'} color={m.bronze} size={19} accessible={false}/>
              <View style={{flex:1,minWidth:0}}>
                <Text style={{color:m.muted,textAlign:m.align,fontSize:12,lineHeight:18}}>{t('Saved diagnosis','تشخيص محفوظ')}</Text>
                <Text style={{color:m.ink,textAlign:m.align,fontSize:14,lineHeight:21,fontWeight:'700'}}>
                  {attached?[vehicleName(attached),fuelLabel(attached.fuel,m)].filter(Boolean).join(' · '):t('General automotive question','سؤال عام عن المركبات')}
                </Text>
              </View>
            </View>}
            <ScrollView ref={list} testID="intelligence-transcript" keyboardShouldPersistTaps="handled" style={{flex:1,minHeight:0}}
              onLayout={()=>{if(!reportOpen&&tail.current&&(detail||pending))list.current?.scrollToEnd({animated:false});}}
              contentContainerStyle={{flexGrow:welcome?1:0,justifyContent:welcome?'center':'flex-start',gap:wide?22:16,paddingVertical:wide?16:11,paddingHorizontal:3}}
              onScrollBeginDrag={()=>{tail.current=false;}}
              onScroll={({nativeEvent})=>{
                const {contentSize,contentOffset,layoutMeasurement}=nativeEvent;
                const offset=Math.max(0,contentOffset.y);
                const content=contentSize.height,viewport=layoutMeasurement.height;
                const previous=lastChatLayout.current;
                const atEnd=content-offset-viewport<96;
                // A streaming update or keyboard resize should not resume following the transcript.
                if(content===previous.content&&viewport===previous.viewport){
                  if(atEnd&&offset>=previous.offset)tail.current=true;
                  else if(offset<previous.offset-1)tail.current=false;
                }
                lastChatLayout.current={offset,content,viewport};
                setAway(!atEnd&&!tail.current);
              }} scrollEventThrottle={64}
              onContentSizeChange={()=>{if(!reportOpen&&tail.current&&(!!detail||!!pending))list.current?.scrollToEnd({animated:false});}}>
              {detail?.next&&<OwnerButton secondary disabled={blocked} label={t('Load earlier messages','حمّل الرسائل السابقة')} onPress={()=>void openCase(detail.case.id,detail.next??undefined)}/>}
              {welcome&&<View style={{gap:wide?20:13,width:'100%',maxWidth:530,alignSelf:'center'}}>
                <IntelligenceHero wide={wide} typing={typing}
                  greeting={name?t('Welcome, '+name,'أهلًا، '+name):undefined}
                  title={t('How can I help with your car today?','كيف بقدر أساعدك بسيارتك اليوم؟')}/>
                <Pressable testID="intelligence-selected-vehicle" focusVisibleOnly accessibilityRole="button"
                  accessibilityState={{expanded:vehiclePicker,disabled:blocked}} disabled={blocked}
                  accessibilityLabel={t('Change vehicle','تغيير المركبة')+' · '+(attached?vehicleName(attached):t('General automotive question','سؤال عام عن المركبات'))}
                  onPress={()=>{tail.current=false;setVehiclePicker(current=>!current);setHistoryOpen(false);input.current?.blur();}}
                  style={({pressed})=>({position:'relative',overflow:'hidden',flexDirection:m.row,alignItems:'center',gap:9,
                    minHeight:selectedVehicleImage?72:58,padding:8,borderRadius:15,borderWidth:vehiclePicker?1:0,borderColor:m.bronze,
                    backgroundColor:pressed||vehiclePicker?m.surface:m.soft,opacity:pressed?.82:1})}>
                  <View style={{width:selectedVehicleImage?(compact?68:90):38,height:selectedVehicleImage?(compact?52:62):38,borderRadius:11,
                    overflow:'hidden',backgroundColor:m.surface,alignItems:'center',justifyContent:'center'}}>
                    {selectedVehicleImage?<Image source={selectedVehicleImage} resizeMode="cover" accessible={false}
                      style={{width:'100%',height:'100%'}}/>:
                      <Ionicons name={attached?'car-sport-outline':'chatbubble-outline'} size={19} color={m.bronze} accessible={false}/>}
                  </View>
                  <View style={{flex:1,minWidth:0,gap:2}}>
                    <Text style={{color:m.bronze,textAlign:m.align,fontSize:12,lineHeight:17,fontWeight:'600'}}>
                      {[t('Vehicle','المركبة'),attached&&!needsVehicleChoice?fuelLabel(attached.fuel,m):''].filter(Boolean).join(' · ')}
                    </Text>
                    <Text style={{color:m.ink,textAlign:m.align,fontWeight:'700',fontSize:14,lineHeight:20}}>
                      {needsVehicleChoice?t('Choose a vehicle again','اختر المركبة مجددًا'):attached?vehicleName(attached):t('General automotive question','سؤال عام عن المركبات')}
                    </Text>
                  </View>
                  <Text style={{color:m.bronze,textAlign:m.align,fontWeight:'700',fontSize:12,lineHeight:18}}>{t('Change','تغيير')}</Text>
                  <Ionicons name={vehiclePicker?'chevron-up':'chevron-down'} size={15} color={m.bronze} accessible={false}/>
                </Pressable>
                {vehiclePickerPanel}
                <View style={{gap:4}}>
                  <Text accessibilityRole="header" style={{color:m.ink,textAlign:m.align,fontWeight:'700',fontSize:15,lineHeight:22}}>
                    {t('Start with a question','ابدأ بسؤال')}
                  </Text>
                  {welcomePrompts.map(([icon,prompt],index)=><Pressable key={icon} focusVisibleOnly
                    accessibilityRole="button" accessibilityLabel={prompt} disabled={blocked} onPress={()=>addObservation(prompt)}
                    style={({pressed,hovered})=>({minHeight:46,paddingHorizontal:10,paddingVertical:7,
                      flexDirection:m.row,alignItems:'center',gap:9,borderRadius:12,
                      backgroundColor:pressed||hovered?m.soft:index===0?m.surface:'transparent',opacity:blocked?.55:1})}>
                    <Ionicons name={icon} size={17} color={m.bronze} accessible={false}/>
                    <Text style={{flex:1,minWidth:0,color:m.ink,textAlign:m.align,fontSize:13,lineHeight:19,fontWeight:'600'}}>{prompt}</Text>
                    <Ionicons name={m.ar?'chevron-back':'chevron-forward'} size={16} color={m.bronze} accessible={false}/>
                  </Pressable>)}
                </View>
              </View>}
              {reading&&<ActivityIndicator color={m.bronze}/>}
              {rows.map(turn=>{
                const report=turn.report;
                const replyArabic=(report?.language??turn.language)==='ar';
                const t=(en:string,ar:string)=>replyArabic?ar:en;
                const reveal=turn.id===arrivedTurn&&!reduced&&!critical(report?.safety);
                const orbState=report?.generation==='UNAVAILABLE'?'error':typing?'typing':turn.id===arrivedTurn?'completed':'idle';
                const showDetails=expanded===turn.id;
                const pinnedDuplicate=critical(pinnedSafety)&&report?.safety.warning===pinnedSafety?.warning&&
                  report?.safety.actions.join('\n')===pinnedSafety?.actions.join('\n');
                const hasReply=report?.generation!=='SAFETY_ONLY'||!!report?.assistant?.text;
                const showService=turn.id===latest?.id&&report?.serviceDecision&&report.serviceDecision.primary!=='INFORMATION';
                const showSharing=shareMode&&turn.id===latest?.id&&serviceAllowed&&!busy;
                const replyRow=replyArabic?'row-reverse':'row';
                const hasDetails=!!report&&report.assistant?.intent!=='ADVISORY'&&(!!report.vehicleNeeds?.some(need=>need.status==='REQUIRED'||need.status==='POTENTIALLY_REQUIRED')
                  ||!!report.maintenanceHistory?.entries.length||!!report.knowledge?.differential.length||!!report.possibleCauses.length);
                return <View key={turn.id} style={{gap:9}}>
                  {!!turn.report?.answeredQuestion&&<Text testID="intelligence-answered-question"
                    style={{color:m.muted,textAlign:m.align,fontSize:12,lineHeight:22}}>{turn.report.answeredQuestion}</Text>}
                  {bubble(turn.message)}
                  {report?<View style={{gap:8}}>
                    {!pinnedDuplicate&&<SafetyNotice safety={report.safety} language={report.language}/>}
                    {(hasReply||showService||showSharing)&&<AssistantMessageCard language={report.language}
                      wideContent={!!(hasDetails||showService||showSharing||(report.assistant?.text.length??0)>180)}
                      state={turn.id===latest?.id&&!busy&&!historyOpen&&!reportOpen&&!retryDraft?orbState:undefined}
                      actions={!!report.assistant?.text&&<View style={{flexDirection:replyRow,alignItems:'center',gap:5}}>
                        <IntelligenceAction iconOnly quiet icon={copyStatus?.id===turn.id&&copyStatus.ok?'checkmark-outline':'copy-outline'}
                          label={t('Copy response','انسخ الرد')} onPress={()=>void copyResponse(turn.id,report.assistant!.text)}/>
                        {copyStatus?.id===turn.id&&<Text accessibilityLiveRegion="polite" style={{color:m.muted,fontSize:12,flexShrink:1}}>
                          {copyStatus.ok?t('Copied','تم النسخ'):t('Could not copy the response','تعذّر نسخ الرد')}
                        </Text>}
                      </View>}>
                      {hasReply&&<>
                      <DiagnosticReport report={report} systems={vehicleIllustrations.get(turn.id)} expanded={showDetails} reveal={reveal}
                        actionable={turn.id===latest?.id&&detail?.turns[0]?.status==='COMPLETE'&&!blocked&&!critical(alert)&&!critical(latest?.report?.safety)}
                        onQuestion={selectReply}
                        onService={serviceAllowed&&turn.id===latest?.id?mode=>{tail.current=false;setShareMode(mode);}:undefined}
                        onError={()=>setError(t('Could not open this citation.','تعذّر فتح هذا المرجع.'))}/>
                      {hasDetails&&<View style={{flexDirection:replyRow}}>
                        <IntelligenceAction icon={showDetails?'chevron-up':'chevron-down'} quiet expanded={showDetails}
                          label={showDetails?t('Hide details','إخفاء التفاصيل'):t('Assessment details','تفاصيل التقييم')}
                          onPress={()=>{tail.current=false;setExpanded(showDetails?'':turn.id);}}/>
                      </View>}
                      {(report.decisionTrace?.model?.status==='REJECTED'||report.decisionTrace?.languageInference?.status==='REJECTED')&&<MechanicNote>
                        {t('The language model was unavailable for this reply. This preliminary assessment uses the available diagnostic evidence.',
                          'لم يتوفر رد من النموذج اللغوي لهذه الرسالة. التقييم الأولي مبني على أدلة التشخيص المتاحة.')}
                      </MechanicNote>}
                      </>}
                      {showService&&report.serviceDecision&&<View style={{gap:6,paddingTop:7,
                        borderTopWidth:1,borderColor:m.border}}>
                      {!report.recommendations?.some(item=>item.reason===report.serviceDecision?.reason&&
                        (item.action==='CONTACT_ROADSIDE_ASSISTANCE'||isIntelligenceBookingMode(item.mode)&&!requiresRoadsideAssistance(report)))&&
                        <MechanicNote>{report.serviceDecision.reason}</MechanicNote>}
                      {showDetails&&!!report.serviceDecision.specialtyNote&&<MechanicNote>{report.serviceDecision.specialtyNote}</MechanicNote>}
                      {report.serviceDecision.availability==='NOT_INTEGRATED'&&<MechanicNote>{t('Requests for this service are currently unavailable through MOTEXA.',
                        'إرسال طلب لهذه الخدمة عبر موتكسا غير متاح حاليًا.')}</MechanicNote>}
                      {report.serviceDecision.primary==='TOWING'&&report.safety.level!=='EMERGENCY'&&
                        pinnedSafety?.level!=='EMERGENCY'&&report.recommendations?.some(item=>item.action==='CONTACT_ROADSIDE_ASSISTANCE')&&<>
                        <OwnerButton secondary disabled={blocked} label={t('Copy details for roadside assistance','انسخ التفاصيل لمساعدة الطريق')}
                          onPress={()=>void copyResponse('tow-'+turn.id,[
                            t('Professional transport requested.','أحتاج إلى نقل المركبة بواسطة مختص.'),
                            detail?.case.vehicleSnapshot?t('Vehicle','المركبة')+' · '+vehicleName(detail.case.vehicleSnapshot)+' · '+fuelLabel(detail.case.vehicleSnapshot.fuel,m):null,
                            report.safety.warning,
                            t('Please verify the correct transport method for this vehicle.','يرجى التحقق من طريقة النقل المناسبة لهذه المركبة.'),
                          ].filter(Boolean).join('\n'))}/>
                        {copyStatus?.id==='tow-'+turn.id&&<Text accessibilityLiveRegion="polite" style={{color:m.muted,fontSize:12}}>
                          {copyStatus.ok?t('Details copied. Send them to your roadside provider when safe.','تم النسخ. أرسل التفاصيل لمزود المساعدة عندما يكون ذلك آمنًا.'):
                            t('Could not copy the roadside details.','تعذّر نسخ تفاصيل مساعدة الطريق.')}
                        </Text>}
                      </>}
                      {report.serviceDecision.availability==='UNAVAILABLE'&&<MechanicNote>{t('No matching provider is currently available.',
                        'لا يوجد مزوّد مطابق متاح حاليًا.')}</MechanicNote>}
                      {report.serviceDecision.availability==='UNCHECKED'&&<MechanicNote>{t('Provider availability could not be verified.',
                        'تعذّر التحقق من توفّر مزوّد للخدمة.')}</MechanicNote>}
                      {showDetails&&report.serviceDecision.next.map(step=><MechanicNote key={step.mode+step.condition}>{step.condition}</MechanicNote>)}
                      {!!onlineAdvice&&!shareMode&&<OwnerButton secondary disabled={blocked}
                        label={t('Continue to online consultation','تابع للاستشارة أونلاين')} onPress={()=>setShareMode('ONLINE')}/>}
                    </View>}
                    {showSharing&&
                      <OwnerSurface>
                        <MechanicNote>{t('Share the selected vehicle, reported symptoms and provisional assessment with the assigned mechanic. Your full chat and maintenance history stay private.','شارك المركبة المحددة والأعراض المبلّغ عنها والتقييم الأولي مع الميكانيكي المكلّف. تبقى المحادثة الكاملة وسجلّ الصيانة خاصّين.')}</MechanicNote>
                        {!linkedVehicle&&<MechanicNote>{t('Sharing requires a case linked to a saved vehicle.','تتطلب المشاركة حالة مرتبطة بمركبة محفوظة.')}</MechanicNote>}
                        {linkedVehicle&&<OwnerButton busy={sharing} disabled={blocked}
                          label={t('Share assessment and continue','شارك التقييم وتابع')} onPress={()=>void continueToService(shareMode,true)}/>}
                        <OwnerButton secondary disabled={blocked} label={t('Continue without sharing','تابع دون مشاركة')}
                          onPress={()=>void continueToService(shareMode)}/>
                        <OwnerButton secondary disabled={blocked} label={t('Cancel','إلغاء')} onPress={()=>setShareMode(null)}/>
                      </OwnerSurface>}
                    </AssistantMessageCard>}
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
              {!!pending&&<Animated.View entering={reduced?undefined:messageEnter}>{bubble(pending)}</Animated.View>}
              {busy&&<View testID="intelligence-processing" style={{gap:5,paddingVertical:7}}>
                {showVehicleScan&&<Animated.View entering={reduced?undefined:responseEnter}
                  style={{width:'100%',maxWidth:height<560?174:270,alignSelf:'center'}}>
                  <IntelligenceVehicleScene scanning={!historyOpen&&!reportOpen}/>
                </Animated.View>}
                <View style={{alignSelf:'flex-start',maxWidth:'96%',flexDirection:m.row,gap:7,alignItems:'center',
                  paddingLeft:8,paddingRight:5,backgroundColor:m.soft,borderRadius:16}}>
                  <IntelligenceOrb state={processingState} size={32} active={!historyOpen&&!reportOpen}/>
                  <View style={{flexShrink:1,minWidth:0,gap:1,paddingVertical:6}}>
                    <Text style={{color:m.bronze,textAlign:m.align,fontSize:12,lineHeight:17,fontWeight:'700'}}>{t('Intelligence','إنتليجنس')}</Text>
                    <Text accessibilityLiveRegion="polite" style={{color:m.ink,textAlign:m.align,lineHeight:21,fontSize:14}}>{processingCopy[progress]}</Text>
                  </View>
                  <IntelligenceAction quiet circular iconOnly icon="stop-outline" label={t('Cancel assessment','ألغِ التقييم')} onPress={()=>request.current?.abort()}/>
                </View>
              </View>}
            </ScrollView>
            {away&&!welcome&&<Animated.View entering={reduced?undefined:messageEnter} style={{alignItems:'center',paddingTop:4}}>
              <IntelligenceAction circular iconOnly icon="arrow-down-outline" label={t('Jump to latest message','انتقل إلى أحدث رسالة')} onPress={jumpToLatest}/>
            </Animated.View>}
            <View style={{paddingTop:6,marginTop:4,gap:7}}>
              {composer}
              <Text style={{color:m.muted,textAlign:'center',fontSize:11,lineHeight:16}}>
                {t('Preliminary assessments. Follow any safety alerts.','التقييمات أولية. اتبع تنبيهات السلامة.')}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  </KeyboardAvoidingView>;
}

