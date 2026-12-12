import {useEffect,useState} from 'react';
import {Image,ScrollView,StyleSheet,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {ExpertWhatsAppAction} from './ExpertCommunityContact';
import {MechanicNote,useMechanicTheme} from './MechanicUI';
import {Text} from './MotexaVisual';
import {OwnerButton} from './OwnerControls';
import {ServiceJourneyPanel} from './ServiceJourneyPanel';
import {consultations,label,type Specialist} from './consultation-api';
import {mechanicApi,mechanicSpecializations} from './mechanic-api';

const specialties=Object.fromEntries(mechanicSpecializations.map(([id,en,ar])=>[id,[en,ar]])) as Record<string,[string,string]>;

function ExpertCard({expert,onRequest}:{expert:Specialist;onRequest?:()=>void}){
  const m=useMechanicTheme(),{t}=m;
  const name=expert.name.replace(/\s+/g,' ').trim();
  const initials=name.split(' ').slice(0,2).map(part=>part.charAt(0)).join('');
  const details=[expert.city,expert.experience&&t(
    new Intl.NumberFormat('en').format(expert.experience)+' years of experience',
    'الخبرة '+new Intl.NumberFormat('ar').format(expert.experience)+' سنة',
  )].filter(Boolean).join(' · ');

  return <ServiceJourneyPanel padding={14}>
    <View style={{flexDirection:m.row,alignItems:'center',gap:12}}>
      <View style={{width:48,height:48,borderRadius:17,borderWidth:1,borderColor:m.border,backgroundColor:m.soft,
        alignItems:'center',justifyContent:'center'}}>
        <Text accessible={false} style={{color:m.bronze,fontSize:18,lineHeight:27,fontWeight:'700'}}>{initials}</Text>
      </View>
      <View style={{flex:1,minWidth:0,gap:2}}>
        <Text accessibilityRole="header" style={{color:m.ink,textAlign:m.align,fontSize:18,lineHeight:27,fontWeight:'700'}}>{name}</Text>
        {!!details&&<Text style={{color:m.muted,textAlign:m.align,fontSize:12,lineHeight:20}}>{details}</Text>}
      </View>
      {expert.verified&&<View accessibilityLabel={t('Verified mechanic','ميكانيكي معتمد')} accessible>
        <Ionicons name="shield-checkmark-outline" size={21} color={m.bronze}/>
      </View>}
    </View>
    {expert.specializations.length>0&&<View style={{flexDirection:m.row,flexWrap:'wrap',gap:6}}>
      {expert.specializations.map(id=><View key={id} style={{backgroundColor:m.soft,borderRadius:10,paddingHorizontal:8,paddingVertical:4}}>
        <Text style={{color:m.ink,fontSize:12,lineHeight:19,textAlign:m.align}}>{label(specialties,id,t)}</Text>
      </View>)}
    </View>}
    {!!expert.summary&&<Text numberOfLines={3} style={{color:m.muted,fontSize:13,lineHeight:21,textAlign:m.align}}>{expert.summary}</Text>}
    {onRequest&&<OwnerButton compact tone="copper"
      label={t('Request an in-app consultation','اطلب استشارة داخل موتكسا')} onPress={onRequest}/>}
    {expert.whatsapp?<ExpertWhatsAppAction name={name} expertId={expert.id}/>:<View
      style={{flexDirection:m.row,alignItems:'center',gap:6,borderTopWidth:1,borderColor:m.border,paddingTop:9}}>
      <Ionicons name="chatbubble-outline" size={14} color={m.muted}/>
      <Text style={{color:m.muted,fontSize:12,lineHeight:20,textAlign:m.align,flexShrink:1}}>
        {t('Replies in the community','التواصل عبر نقاشات المجتمع')}
      </Text>
    </View>}
  </ServiceJourneyPanel>;
}

function useExpertDirectory(){
  const [experts,setExperts]=useState<Specialist[]>();
  const [failed,setFailed]=useState(false);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;
    void mechanicApi<{mechanics:Specialist[]}>(consultations+'/mechanics?community=true')
      .then(result=>{if(active)setExperts([...result.mechanics].sort((first,second)=>Number(!!second.whatsapp)-Number(!!first.whatsapp)));})
      .catch(()=>{if(active)setFailed(true);});
    return()=>{active=false;};
  },[revision]);
  return {experts,failed,reload:()=>{setFailed(false);setRevision(value=>value+1);}};
}

export function CommunityMembers(){
  const m=useMechanicTheme(),{t}=m;
  const {experts}=useExpertDirectory();
  if(!experts?.length)return null;
  return <View style={{gap:8}}>
    <Text accessibilityRole="header" style={{color:m.ink,textAlign:m.align,fontSize:15,fontWeight:'700'}}>
      {t('In the community','خبراء المجتمع')}
    </Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{flexDirection:m.row,gap:8}}>
      {experts.slice(0,8).map(expert=><View key={expert.id} style={{width:136,padding:10,gap:5,
        borderWidth:1,borderColor:m.border,borderRadius:16,backgroundColor:m.surface,alignItems:m.ar?'flex-end':'flex-start'}}>
        <View style={{width:31,height:31,borderRadius:11,backgroundColor:m.soft,alignItems:'center',justifyContent:'center'}}>
          <Text accessible={false} style={{color:m.bronze,fontWeight:'700',fontSize:14}}>{expert.name.trim().charAt(0)}</Text>
        </View>
        <Text numberOfLines={1} style={{color:m.ink,fontWeight:'700',fontSize:13,textAlign:m.align}}>{expert.name}</Text>
        <Text numberOfLines={1} style={{color:m.muted,fontSize:11,textAlign:m.align}}>
          {label(specialties,expert.specializations[0],t)}
        </Text>
      </View>)}
    </ScrollView>
  </View>;
}

export default function ExpertDirectory({onRequest}:{onRequest?:(expert:Specialist)=>void}){
  const m=useMechanicTheme(),{t}=m;
  const {experts,failed,reload}=useExpertDirectory();
  return <View style={{gap:13}} testID="consultation-expert-directory">
    <View style={{position:'relative',minHeight:115,justifyContent:'flex-end',padding:15,gap:3,
      overflow:'hidden',borderRadius:23,backgroundColor:'#2A1B12'}}>
      <Image source={require('../../public/hero/consultation.jpg')} accessible={false} resizeMode="cover"
        style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',opacity:.36}]}/>
      <Text accessibilityRole="header" style={{color:'#FFF6E8',textAlign:m.align,fontSize:22,lineHeight:31,
        fontWeight:m.ar?'700':'400',fontFamily:m.ar?undefined:'MotexaCormorant'}}>
        {t('Talk to a mechanic','تواصل مع ميكانيكي')}
      </Text>
      <Text style={{color:'#F0D9BD',textAlign:m.align,fontSize:12,lineHeight:20}}>
        {t('Send a consultation to a mechanic and follow the reply in MOTEXA.','ابعث طلب استشارة لميكانيكي وتابع ردّه داخل موتكسا.')}
      </Text>
    </View>
    {failed?<ServiceJourneyPanel padding={13}>
      <MechanicNote error>{t('Could not load the expert directory.','تعذّر تحميل دليل الخبراء.')}</MechanicNote>
      <OwnerButton compact secondary label={t('Retry','حاول مجددًا')} onPress={reload}/>
    </ServiceJourneyPanel>:!experts?<MechanicNote>{t('Loading experts…','جارٍ تحميل الخبراء…')}</MechanicNote>:null}
    {experts?.length===0&&<MechanicNote>{t('No experts are listed yet.','ما في خبراء بالقائمة حاليًا.')}</MechanicNote>}
    {!!experts?.length&&<View style={{flexDirection:m.row,flexWrap:'wrap',gap:10,alignItems:'flex-start'}}>
      {experts.map(expert=><View key={expert.id} style={{flexBasis:280,flexGrow:1,minWidth:0}}>
        <ExpertCard expert={expert} onRequest={onRequest?()=>onRequest(expert):undefined}/>
      </View>)}
    </View>}
  </View>;
}
