import {useEffect,useState} from 'react';
import {Linking, View} from 'react-native';
import {Text} from './MotexaVisual';
import {MechanicNote,useMechanicTheme} from './MechanicUI';
import {OwnerButton,OwnerSurface} from './OwnerControls';
import {fuelLabel,SafetyNotice} from './IntelligenceEvidence';
import {getServiceAssessment,type SharedAssessment} from './intelligence-api';

export default function IntelligenceServiceReport({serviceId}:{serviceId:string}){
  return <ServiceReport key={serviceId} serviceId={serviceId}/>;
}

function ServiceReport({serviceId}:{serviceId:string}) {
  const m=useMechanicTheme(),{t}=m;
  const [technical,setTechnical]=useState(false);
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
  const {vehicle,symptoms,createdAt,report:assessment}=report;
  const differential=assessment.knowledge?.differential??[];
  const date=createdAt?new Date(createdAt):undefined;
  const body={color:m.ink,textAlign:m.align,lineHeight:23};
  const citations=new Map(differential.flatMap(cause=>cause.citations.map(citation=>[citation.id,citation] as const)));
  return <OwnerSurface>
    <View style={{gap:8}}>
      <Text accessibilityRole="header" style={{fontSize:22,fontFamily:m.ar?undefined:'MotexaCormorant',color:m.ink,textAlign:m.align}}>
        {t('Customer-shared Intelligence assessment','تقييم موتكسا الذي شاركه العميل')}
      </Text>
      <MechanicNote>{t('Possible causes for review. A mechanic still needs to verify the diagnosis.','أسباب محتملة للمراجعة. يتطلب التشخيص تحقّق الميكانيكي.')}</MechanicNote>
      <Text style={{color:m.ink,textAlign:m.align}}>{[vehicle.make+' '+vehicle.model,vehicle.year,fuelLabel(vehicle.fuel,m)].filter(Boolean).join(' · ')}</Text>
      {!!date&&Number.isFinite(date.getTime())&&<MechanicNote>
        {t('Assessment date','تاريخ التقييم')} · {new Intl.DateTimeFormat(m.ar?'ar':'en',{dateStyle:'medium'}).format(date)}
      </MechanicNote>}
      <Text selectable style={body}>{symptoms}</Text>
      <SafetyNotice safety={assessment.safety} showUnknown/>
      {assessment.possibleCauses.map(cause=><Text key={cause.cause} style={{color:m.ink,textAlign:m.align,lineHeight:23}}>
        {cause.cause+' — '+cause.rationale}
      </Text>)}
      {!!differential.length&&<OwnerButton secondary
        label={technical?t('Hide technical details','إخفاء التفاصيل الفنية'):t('Show technical details','عرض التفاصيل الفنية')}
        onPress={()=>setTechnical(value=>!value)}/>}
      {technical&&differential.map(cause=>{
        const groups=[
          {title:t('Supporting evidence','الأدلة المؤيدة'),items:cause.supportingEvidence.map(item=>item.excerpt)},
          {title:t('Contradictory evidence','الأدلة المتعارضة'),items:cause.contradictoryEvidence.map(item=>item.excerpt)},
          {title:t('Missing information','المعلومات الناقصة'),items:cause.missingInformation},
        ];
        return <View key={cause.id} style={{gap:6}}>
          <Text accessibilityRole="header" style={body}>{cause.cause}</Text>
          {groups.filter(group=>group.items.length).map(group=><View key={group.title} style={{gap:3}}>
            <MechanicNote>{group.title}</MechanicNote>
            <Text selectable style={body}>{group.items.join('\n')}</Text>
          </View>)}
        </View>;
      })}
      {technical&&[...citations.values()].map(citation=><OwnerButton key={citation.id} secondary label={citation.title}
        onPress={()=>{if(/^https:\/\//i.test(citation.url))void Linking.openURL(citation.url).catch(()=>setUnavailable(true));}}/>)}
    </View>
  </OwnerSurface>;
}
