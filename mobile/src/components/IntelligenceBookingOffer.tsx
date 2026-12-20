import {useEffect,useState} from 'react';
import {Platform} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {MechanicNote,useMechanicTheme} from './MechanicUI';
import {mechanicSpecializations} from './mechanic-api';
import {Text} from './MotexaVisual';
import {OwnerButton,OwnerField,OwnerSurface} from './OwnerControls';
import type {IntelligenceBookingDraft,IntelligenceBookingMode,Recommendation,Report} from './intelligence-api';

const declinedCases=new Set<string>();
const bookingModes:readonly IntelligenceBookingMode[]=['WORKSHOP','ON_SITE'];
export function isIntelligenceBookingMode(mode:Recommendation['mode']):mode is IntelligenceBookingMode{
  return mode==='WORKSHOP'||mode==='ON_SITE';
}
export function requiresRoadsideAssistance(report:Report){
  return report.safety.level==='EMERGENCY'||report.safety.level==='STOP_DRIVING'
    ||report.serviceDecision?.primary==='EMERGENCY'||report.serviceDecision?.primary==='TOWING'
    ||!!report.recommendations?.some(item=>item.action==='CONTACT_ROADSIDE_ASSISTANCE')
    ||!!report.vehicleNeeds?.some(need=>need.kind==='ROADSIDE'&&need.status==='REQUIRED');
}
export function recommendedIntelligenceBooking(report:Report){
  if(requiresRoadsideAssistance(report)||!report.serviceDecision&&report.assistant?.intent==='ADVISORY')return;
  const need=report.vehicleNeeds?.find(item=>item.kind==='MECHANIC');
  if(!report.serviceDecision&&need&&need.status!=='REQUIRED'&&need.status!=='POTENTIALLY_REQUIRED')return;
  if(!report.serviceDecision&&!need&&!report.possibleCauses.length&&!report.knowledge?.differential.length)return;
  for(const mode of bookingModes){
    const option=report.recommendations?.find(item=>item.action==='OPEN_SERVICE'&&item.mode===mode);
    if(!option?.reason.trim())continue;
    const specialty=(option.specialties?.length?option.specialties:need?.specialties)?.flatMap(id=>
      mechanicSpecializations.filter(([known])=>known===id))[0];
    return {mode,reason:option.reason,inspection:need?.reason,specialty};
  }
}

export default function IntelligenceBookingOffer({caseId,report,linkedVehicle,busy,onContinue,onDecline}:{
  caseId:string;report:Report;linkedVehicle:boolean;busy:boolean;
  onContinue:(mode:IntelligenceBookingMode,draft?:IntelligenceBookingDraft)=>void;onDecline:()=>void;
}){
  const m=useMechanicTheme(),{t}=m;
  const option=recommendedIntelligenceBooking(report);
  const eligible=!!option;
  const [stage,setStage]=useState<'checking'|'offer'|'review'|'declined'>(()=>declinedCases.has(caseId)?'declined':'checking');
  const [note,setNote]=useState(()=>report.reportedSymptoms?.at(-1)?.trim().slice(0,500)??'');
  const key='motexa_intelligence_booking_declined_'+caseId;
  useEffect(()=>{
    if(!eligible||declinedCases.has(caseId))return;
    let active=true;
    async function check(){
      let declined=false;
      try{
        declined=(Platform.OS==='web'?localStorage.getItem(key):await SecureStore.getItemAsync(key))==='1';
      }catch{ /* A blocked preference store must not block booking help. */ }
      if(declined)declinedCases.add(caseId);
      if(active)setStage(declinedCases.has(caseId)?'declined':'offer');
    }
    void Promise.resolve().then(()=>{if(active)void check();});
    return()=>{active=false;};
  },[caseId,key,eligible]);
  if(!option||stage==='checking'||stage==='declined')return null;
  function decline(){
    declinedCases.add(caseId);
    setStage('declined');
    onDecline();
    void Promise.resolve().then(()=>{
      if(Platform.OS==='web')localStorage.setItem(key,'1');
      else return SecureStore.setItemAsync(key,'1');
    }).catch(()=>{});
  }
  const heading={color:m.ink,textAlign:m.align,fontWeight:'700' as const,fontSize:17,lineHeight:25};
  const specialty=option.specialty?t(option.specialty[1],option.specialty[2]):t('General automotive mechanic','ميكانيكي سيارات عام');
  const service=option.mode==='WORKSHOP'?t('Workshop visit','زيارة ورشة')
    :t('Mobile mechanic','ميكانيكي متنقّل');
  const draft={specialty:option.specialty?.[0]};
  return <OwnerSurface padding={13} frosted>
    <Text accessibilityRole="header" style={heading}>{stage==='offer'
      ?t('Would you like help arranging mechanic assistance?','هل تريد مساعدة في ترتيب الخدمة مع ميكانيكي؟')
      :service+' · '+specialty}</Text>
    {stage==='offer'?<>
      <OwnerButton compact tone="copper" label={t('Show booking recommendation','اعرض توصية الحجز')} onPress={()=>setStage('review')}/>
      <OwnerButton compact secondary label={t('No, continue chatting','لا، تابع المحادثة')} onPress={decline}/>
    </>:<>
      <Text selectable style={{color:m.ink,textAlign:m.align,lineHeight:24}}>{option.reason}</Text>
      {!!option.inspection&&option.inspection!==option.reason&&<MechanicNote>{option.inspection}</MechanicNote>}
      <MechanicNote>{t('Review the details in the booking journey and confirm there to send a request.',
        'راجع التفاصيل في خطوات الحجز وأكّد الإرسال هناك.')}</MechanicNote>
      {linkedVehicle?<>
        <MechanicNote>{t('You can share the vehicle, reported symptoms and provisional findings with the assigned mechanic after acceptance. Your conversation and service history stay private.',
          'يمكنك مشاركة المركبة والأعراض المبلّغ عنها والنتائج الأولية مع الميكانيكي المكلّف بعد القبول. تبقى محادثتك وسجلّ صيانتك خاصّين.')}</MechanicNote>
        <OwnerField compact multiline label={t('Optional booking note','ملاحظة حجز اختيارية')}
          hint={t('Potential mechanics can see this note if you include it. Review it and remove any personal details.',
            'يمكن للميكانيكيين المحتملين رؤية هذه الملاحظة إذا أضفتها. راجعها واحذف أي تفاصيل شخصية.')}
          value={note} maxLength={500} editable={!busy} onChangeText={setNote}/>
        <OwnerButton compact tone="copper" busy={busy} disabled={busy||!note.trim()}
          label={t('Share assessment and use this note','شارك التقييم واستخدم هذه الملاحظة')}
          onPress={()=>onContinue(option.mode,{...draft,note:note.trim()})}/>
        <OwnerButton compact secondary disabled={busy} label={t('Share assessment privately, omit note','شارك التقييم بشكل خاص دون الملاحظة')}
          onPress={()=>onContinue(option.mode,draft)}/>
      </>:<MechanicNote>{t('A saved vehicle must be linked to the conversation to share an assessment. You can choose a vehicle in the booking journey.',
        'تتطلب مشاركة التقييم ربط مركبة محفوظة بالمحادثة. يمكنك اختيار المركبة أثناء الحجز.')}</MechanicNote>}
      <OwnerButton compact secondary disabled={busy} label={t('Continue without sharing','تابع دون مشاركة')}
        onPress={()=>onContinue(option.mode)}/>
      <OwnerButton compact secondary disabled={busy} label={t('No, continue chatting','لا، تابع المحادثة')} onPress={decline}/>
    </>}
  </OwnerSurface>;
}
