import {useEffect,useState} from 'react';
import {Linking, View} from 'react-native';
import {Text} from './MotexaVisual';
import {MechanicNote,useMechanicTheme} from './MechanicUI';
import {OwnerButton,OwnerSurface} from './OwnerControls';
import {getServiceAssessment,type SharedAssessment} from './intelligence-api';

export default function IntelligenceServiceReport({serviceId}:{serviceId:string}){
  return <ServiceReport key={serviceId} serviceId={serviceId}/>;
}

function ServiceReport({serviceId}:{serviceId:string}) {
  const m=useMechanicTheme(),{t}=m;
  const [report,setReport]=useState<SharedAssessment|null>(null);
  const [unavailable,setUnavailable]=useState(false),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    void getServiceAssessment(serviceId).then(result=>{if(active)setReport(result.handoff);})
      .catch(()=>{if(active)setUnavailable(true);});
    return()=>{active=false;};
  },[serviceId,retry]);
  if(unavailable)return <OwnerButton secondary label={t('Retry loading the shared assessment','أعِد تحميل التقييم المشترك')}
    onPress={()=>{setReport(null);setUnavailable(false);setRetry(value=>value+1);}}/>;
  if(!report)return null;
  const {vehicle,symptoms,report:assessment}=report;
  const citations=new Map((assessment.knowledge?.differential??[]).flatMap(cause=>cause.citations.map(citation=>[citation.id,citation] as const)));
  return <OwnerSurface>
    <View style={{gap:8}}>
      <Text accessibilityRole="header" style={{fontSize:22,fontFamily:m.ar?undefined:'MotexaCormorant',color:m.ink,textAlign:m.align}}>
        {t('Customer-shared Intelligence assessment','تقييم موتكسا الذي شاركه العميل')}
      </Text>
      <MechanicNote>{t('Possible causes for review. A mechanic still needs to verify the diagnosis.','أسباب محتملة للمراجعة. يتطلب التشخيص تحقّق الميكانيكي.')}</MechanicNote>
      <Text style={{color:m.ink,textAlign:m.align}}>{vehicle.make+' '+vehicle.model+' · '+vehicle.year}</Text>
      <Text selectable style={{color:m.ink,textAlign:m.align,lineHeight:23}}>{symptoms}</Text>
      {!!assessment.safety.warning&&<MechanicNote>{assessment.safety.warning}</MechanicNote>}
      {assessment.possibleCauses.map(cause=><Text key={cause.cause} style={{color:m.ink,textAlign:m.align,lineHeight:23}}>
        {cause.cause+' — '+cause.rationale}
      </Text>)}
      {[...citations.values()].map(citation=><OwnerButton key={citation.id} secondary label={citation.title}
        onPress={()=>{if(/^https:\/\//i.test(citation.url))void Linking.openURL(citation.url).catch(()=>setUnavailable(true));}}/>)}
    </View>
  </OwnerSurface>;
}
