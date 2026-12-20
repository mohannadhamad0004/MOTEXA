
import {useState} from 'react';
import {Ionicons} from '@expo/vector-icons';
import {Linking,View} from 'react-native';
import {useMechanicTheme,MechanicNote} from './MechanicUI';
import {HeroReveal,Text} from './MotexaVisual';
import {IntelligenceAction} from './IntelligenceVisuals';
import {OwnerSurface} from './OwnerControls';
import type {DecisionTrace,Safety} from './intelligence-api';

export const isUrgent=(safety?:Safety)=>safety?.level==='EMERGENCY'||safety?.level==='STOP_DRIVING';

export function useIntelligenceTheme(language?:'ar'|'en'){
 const theme=useMechanicTheme();
 const ar=language?language==='ar':theme.ar;
 return {...theme,ar,t:(en:string,arabic:string)=>ar?arabic:en,
   align:ar?'right' as const:'left' as const,row:ar?'row-reverse' as const:'row' as const};
}

export function SafetyNotice({safety,language,showUnknown=false}:{safety:Safety;language?:'ar'|'en';showUnknown?:boolean}){
 const m=useIntelligenceTheme(language),urgent=isUrgent(safety);
 if(!urgent&&!showUnknown&&!safety.warning&&!safety.actions.length)return null;
 const caution=safety.level==='CAUTION';
 const color=urgent?(m.dark?'#FFC3AC':'#842F23'):caution?(m.dark?'#FFD59B':'#795013'):m.ink;
 const title=safety.level==='EMERGENCY'?m.t('Emergency','حالة طارئة'):
  safety.level==='STOP_DRIVING'?m.t('Stop driving','توقّف عن القيادة'):
  safety.level==='CAUTION'?m.t('Use caution','يلزم الحذر'):m.t('Driving safety unassessed','سلامة القيادة غير محددة');
 return <View testID="intelligence-safety" accessibilityLiveRegion={urgent?'assertive':'polite'}
  style={{padding:urgent?9:13,gap:urgent?4:8,borderRadius:15,borderWidth:1,borderStartWidth:3,borderColor:urgent||caution?color:m.border,
   backgroundColor:urgent?(m.dark?'#38241F':'#FFF1E9'):caution?(m.dark?'#3A2C1A':'#FFF1D9'):m.soft}}>
  <View style={{flexDirection:m.row,alignItems:'center',gap:9}}>
   {caution?<HeroReveal><Ionicons name="warning-outline" size={21} color={color} accessible={false}/></HeroReveal>:
    <Ionicons name={urgent?'warning-outline':'shield-outline'} size={21} color={color} accessible={false}/>}
   <Text accessibilityRole={urgent?'alert':'header'} style={{flex:1,textAlign:m.align,color,fontWeight:'700',fontSize:16}}>{title}</Text>
  </View>
  {!!safety.warning&&<Text selectable style={{color:m.ink,textAlign:m.align,lineHeight:urgent?19:24}}>{safety.warning}</Text>}
  {safety.actions.map((action,index)=><View key={action} style={{flexDirection:m.row,gap:9}}>
   <Text style={{color,fontWeight:'700',lineHeight:urgent?19:24}}>{new Intl.NumberFormat(m.ar?'ar':'en').format(index+1)}</Text>
   <Text selectable style={{flex:1,color:m.ink,textAlign:m.align,lineHeight:urgent?19:24}}>{action}</Text>
  </View>)}
 </View>;
}

export function fuelLabel(fuel:string|undefined,m:ReturnType<typeof useMechanicTheme>){
 const labels:Record<string,string>={PETROL:m.t('Petrol','بنزين'),GASOLINE:m.t('Petrol','بنزين'),
  DIESEL:m.t('Diesel','ديزل'),HYBRID:m.t('Hybrid','هجينة'),PHEV:m.t('Plug-in hybrid','هجينة قابلة للشحن'),
  ELECTRIC:m.t('Electric','كهربائية'),BEV:m.t('Electric','كهربائية'),
  LPG:m.t('LPG','غاز بترولي مسال'),CNG:m.t('Natural gas','غاز طبيعي')};
 return fuel?(labels[fuel.toUpperCase()]??fuel):'';
}

export function DecisionDetails({trace}:{trace:DecisionTrace}){
 const m=useMechanicTheme(),{t}=m,lang=m.ar?'ar':'en';
 const [expanded,setExpanded]=useState<string>();
 const [linkError,setLinkError]=useState(false);
 const body={color:m.ink,textAlign:m.align,lineHeight:24,fontSize:15};
 const muted={...body,color:m.muted,fontSize:13,lineHeight:21};
 const label={...body,fontWeight:'700' as const};
 const number=new Intl.NumberFormat(lang);
 const names=new Map(trace.hypotheses.map(item=>[item.id,item.name[lang]]));
 const references=(items:{url:string;title:string;detail?:string}[])=>items.filter(item=>/^https:\/\//i.test(item.url)).map(item=>
  <View key={item.url+item.title} style={{gap:2}}>
   <Text accessibilityRole="link" style={{...body,color:m.bronze,textDecorationLine:'underline',minHeight:44,paddingVertical:9}}
    onPress={()=>{setLinkError(false);void Linking.openURL(item.url).catch(()=>setLinkError(true));}}>{item.title}</Text>
   {!!item.detail&&<Text selectable style={muted}>{item.detail}</Text>}
  </View>);
 return <View style={{gap:12}} testID="intelligence-decision-trace">
  {!!trace.hypotheses.length&&<Text accessibilityRole="header" style={{...label,fontSize:18}}>{t('Preliminary hypotheses','الفرضيات الأولية')}</Text>}
  {trace.hypotheses.map(item=>{
   const open=expanded===item.id;
   const groups=[
    {title:t('Supporting evidence','الأدلة المؤيدة'),items:item.support},
    {title:t('Contradictory evidence','الأدلة المتعارضة'),items:item.conflicts},
   ];
   return <OwnerSurface key={item.id} padding={15} style={{gap:10,borderStartWidth:3,borderStartColor:m.bronze}}>
    <Text style={muted}>{item.uncertainty==='CONFLICTING'?t('Conflicting evidence','أدلة متعارضة'):
     item.uncertainty==='LIMITED'?t('Limited evidence','أدلة محدودة'):t('Open differential','احتمالات قيد التقييم')}</Text>
    <Text accessibilityRole="header" style={{...label,fontSize:17}}>{item.name[lang]}</Text>
    <Text selectable style={body}>{item.explanation[lang]}</Text>
    <IntelligenceAction icon={open?'chevron-up':'chevron-down'} expanded={open}
     label={open?t('Hide evidence and references','إخفاء الأدلة والمراجع'):t('Evidence and references','الأدلة والمراجع')}
     onPress={()=>setExpanded(open?undefined:item.id)} testID={'intelligence-evidence-'+item.id}/>
    {open&&<View style={{gap:12}}>
     {groups.filter(group=>group.items.length).map(group=><View key={group.title} style={{gap:6}}>
      <Text accessibilityRole="header" style={label}>{group.title}</Text>
      {group.items.map((e,index)=><View key={e.id+e.observation+index} style={{gap:3,padding:9,borderRadius:9,backgroundColor:m.soft}}>
       <Text style={muted}>{t('Observation','الملاحظة')} {number.format(e.observation)} · {e.source==='LINKED_ANSWER'?t('Follow-up answer','إجابة متابعة'):
        e.source==='DERIVED'?t('Derived from observations','مستنتج من الملاحظات'):e.kind==='DTC'?t('Reported code','رمز مُبلّغ عنه'):t('Reported evidence','دليل مُبلّغ عنه')}</Text>
       {!!e.question&&<Text selectable style={muted}>{e.question}</Text>}
       <Text selectable style={body}>{e.excerpt}</Text>
      </View>)}
     </View>)}
     {!!item.missing.length&&<View style={{gap:4}}><Text accessibilityRole="header" style={label}>{t('Missing information','المعلومات الناقصة')}</Text>
      {item.missing.map(question=><Text key={question.id} style={body}>{question.question[lang]}</Text>)}</View>}
     {!!item.alternatives.filter(other=>names.has(other.id)).length&&<View style={{gap:4}}>
      <Text accessibilityRole="header" style={label}>{t('Other retrieved hypotheses','فرضيات أخرى مسترجعة')}</Text>
      {item.alternatives.filter(other=>names.has(other.id)).map(other=><Text key={other.id} style={body}>{names.get(other.id)}</Text>)}
     </View>}
     {!!item.alternatives.filter(other=>!names.has(other.id)).length&&<Text style={muted}>
      {t('Additional alternatives are available for professional comparison in the decision trace.','يتضمن سجل القرار بدائل إضافية للمقارنة المهنية.')}
     </Text>}
     <View style={{gap:4}}><Text accessibilityRole="header" style={label}>{t('Professional inspection','الفحص المهني')}</Text>
      <Text selectable style={body}>{item.professionalInspection[lang]}</Text></View>
     {!!item.sources.length&&<View style={{gap:4}}><Text accessibilityRole="header" style={label}>{t('Technical references','المراجع الفنية')}</Text>
      {references(item.sources.map(source=>({url:source.citation.url,title:source.citation.publisher+' · '+source.citation.title,
       detail:[source.role==='SCOPED_EXAMPLE'?t('Vehicle-specific example','مثال خاص بمركبة أو طراز'):
        source.role==='SYSTEM_GUIDANCE'?t('System guidance','إرشاد فني للنظام'):t('Catalog reference','مرجع من الكتالوج'),
        source.supportedClaim,source.applicability,source.locator].filter(Boolean).join(' · ')})))}</View>}
    </View>}
   </OwnerSurface>;
  })}
  {!!trace.safety.technicalReferences?.length&&<OwnerSurface padding={14}>
   <Text accessibilityRole="header" style={label}>{t('Safety references','مراجع السلامة')}</Text>
   {references(trace.safety.technicalReferences.map(source=>({url:source.url,title:source.publisher,detail:source.scope})))}
  </OwnerSurface>}
  {linkError&&<MechanicNote error>{t('Could not open this reference.','تعذّر فتح هذا المرجع.')}</MechanicNote>}
  <Text selectable style={muted}>{trace.limitations[lang]}</Text>
 </View>;
}

