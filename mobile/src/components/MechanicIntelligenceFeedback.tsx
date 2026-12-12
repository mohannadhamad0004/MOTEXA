import {useEffect,useState} from 'react';
import {View} from 'react-native';
import {Text} from './MotexaVisual';
import {MechanicNote,useMechanicTheme} from './MechanicUI';
import {OwnerButton,OwnerField,OwnerSurface} from './OwnerControls';
import {getAssignedFeedback,confirmAssignedFeedback,type Feedback} from './intelligence-api';

export default function MechanicIntelligenceFeedback({serviceId}:{serviceId:string}){
  const m=useMechanicTheme(),{t}=m;
  const [entry,setEntry]=useState<Feedback|null>(null),[draft,setDraft]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(false),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    void getAssignedFeedback(serviceId).then(result=>{if(active){setEntry(result.feedback);setError(false);}})
      .catch(()=>{if(active)setError(true);});
    return()=>{active=false;};
  },[serviceId,retry]);
  async function save(){
    if(busy||draft.trim().length<10)return;
    setBusy(true);setError(false);
    try{setEntry((await confirmAssignedFeedback(serviceId,draft.trim())).feedback);}
    catch{setError(true);}
    finally{setBusy(false);}
  }
  if(!entry&&!error)return null;
  return <OwnerSurface><View style={{gap:8}}>
    <Text accessibilityRole="header" style={{fontSize:22,fontFamily:m.ar?undefined:'MotexaCormorant',color:m.ink,textAlign:m.align}}>
      {t('Intelligence diagnosis feedback','تأكيد تشخيص موتكسا')}
    </Text>
    {error&&<><MechanicNote error>{t('Could not load or save the feedback.','تعذّر تحميل التأكيد أو حفظه.')}</MechanicNote>
      <OwnerButton secondary label={t('Refresh feedback','حدّث التأكيد')} onPress={()=>setRetry(n=>n+1)}/></>}
    {entry?.diagnosis?<Text selectable style={{color:m.ink,textAlign:m.align,lineHeight:23}}>{entry.diagnosis}</Text>:entry&&<>
      <MechanicNote>{t('Record only what you verified during this service.','سجّل فقط ما تحققت منه أثناء هذه الخدمة.')}</MechanicNote>
      <OwnerField multiline label={t('Confirmed findings','النتائج المؤكدة')} value={draft} onChangeText={setDraft} maxLength={1600} editable={!busy}/>
      <OwnerButton disabled={busy||draft.trim().length<10} busy={busy} label={t('Confirm diagnosis','أكّد التشخيص')} onPress={()=>void save()}/>
    </>}
  </View></OwnerSurface>;
}
