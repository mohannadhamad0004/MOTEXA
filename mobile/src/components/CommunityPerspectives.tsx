import {useEffect,useState,type ReactNode} from 'react';
import {ActivityIndicator,Image,Pressable,StyleSheet,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text} from './MotexaVisual';
import {OwnerButton} from './OwnerControls';
import {useMechanicTheme} from './MechanicUI';
import {WorkshopBlurScope,WorkshopBlurTarget,WorkshopGlass} from './design-system/WorkshopGlass';
import {mechanicApi} from './mechanic-api';

const angles={
  DIAGNOSIS:{en:'Diagnosis perspective',ar:'زاوية التشخيص',icon:'pulse-outline'},
  INSPECTION:{en:'Inspection perspective',ar:'زاوية الفحص',icon:'search-outline'},
  NEXT_STEP:{en:'Next steps',ar:'الخطوة التالية',icon:'construct-outline'},
} as const;

type Reply = {angle:keyof typeof angles; headline?:string; text:string};
type Perspectives = {perspectives:Reply[]; safety:{warning:string|null;actions:string[]}};

type ReplyLanguage = 'ar'|'en';
export type InstantPerspectives = {language:ReplyLanguage;data:Perspectives};
export type PerspectiveTranslations = Record<ReplyLanguage,Perspectives>;

export function ConsultationChat({children}:{children:ReactNode}){
  const m=useMechanicTheme();
  return <WorkshopBlurScope>
    <View testID="consultation-chat" style={{position:'relative',minHeight:296,justifyContent:'center',
      padding:13,borderRadius:24,borderWidth:1,borderColor:m.border,overflow:'hidden',backgroundColor:'#30251E'}}>
      <WorkshopBlurTarget>
        <Image source={require('../../public/hero/consultation.jpg')} resizeMode="cover" accessible={false}
          style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',opacity:.54}]}/>
      </WorkshopBlurTarget>
      <View style={{paddingHorizontal:12,paddingVertical:10,gap:9,borderRadius:24}}>
        <WorkshopGlass smoked radius={24}/>
        <View style={{flexDirection:m.row,alignItems:'center',gap:8,paddingBottom:8,borderBottomWidth:1,borderColor:'#FFF0DC35'}}>
          <View style={{width:30,height:30,borderRadius:15,backgroundColor:'#F1D3AE30',alignItems:'center',justifyContent:'center'}}>
            <Ionicons name="construct-outline" size={15} color="#F4D5AD"/>
          </View>
          <View style={{flex:1,minWidth:0}}>
            <Text accessibilityRole="header" style={{fontSize:14,lineHeight:20,color:'#FFF6E8',fontWeight:'700',textAlign:m.align}}>
              {m.t('Service advisor','مستشار الصيانة')}
            </Text>
            <Text style={{fontSize:11,lineHeight:16,color:'#F0D9BD',textAlign:m.align}}>
              {m.t('Mechanic community','مجتمع الميكانيكيين')}
            </Text>
          </View>
          <Ionicons name="chatbubbles-outline" size={17} color="#F0D9BD"/>
        </View>
        {children}
      </View>
    </View>
  </WorkshopBlurScope>;
}

export function ConsultationBubble({children,outgoing=false}:{children:ReactNode;outgoing?:boolean}){
  const m=useMechanicTheme();
  const right=outgoing!==m.ar;
  return <View style={{alignSelf:right?'flex-end':'flex-start',maxWidth:'96%',minWidth:0,gap:4,
    borderRadius:13,borderBottomLeftRadius:right?13:3,borderBottomRightRadius:right?3:13,
    borderWidth:1,borderColor:outgoing?'#E8C49C':'#FFF0DC42',backgroundColor:outgoing?'#E8C49C':'#4D392EF5',
    paddingHorizontal:10,paddingVertical:7}}>
    {children}
  </View>;
}

export default function CommunityPerspectives({path,initial,translations}:{
  path:string;initial?:InstantPerspectives;translations?:PerspectiveTranslations;
}){
  const m=useMechanicTheme(),{t}=m;
  const [selected,setSelected]=useState<ReplyLanguage>();
  const [results,setResults]=useState<Record<string,{data?:Perspectives}|undefined>>({});
  const language=selected??(m.ar?'ar':'en');
  const request=path+'/perspectives?language='+language;
  const initialData=translations?.[language]??(initial?.language===language?initial.data:undefined);
  const result=results[request];
  const align=language==='ar'?'right':'left';
  const direction=language==='ar'?'rtl':'ltr';

  useEffect(()=>{
    if(initialData||result)return;
    const controller=new AbortController();
    void mechanicApi<Perspectives>(request,'GET',undefined,false,12_000,undefined,controller.signal)
      .then(data=>{if(!controller.signal.aborted)setResults(previous=>({...previous,[request]:{data}}));})
      .catch(()=>{if(!controller.signal.aborted)setResults(previous=>({...previous,[request]:{}}));});
    return ()=>controller.abort();
  },[request,initialData,result]);

  const data=initialData??result?.data;
  const loaded=!!initialData||!!result;
  const warning=data?.safety.warning;
  return <View testID="consultation-perspectives" style={{gap:10}}>
    <Text accessibilityRole="header" style={{fontSize:11,lineHeight:17,color:'#F0D9BD',textAlign:m.align}}>
      {t('MOTEXA Assistant · Initial guidance','مساعد موتكسا · قراءة مبدئية')}
    </Text>
    <View accessibilityRole="tablist" accessibilityLabel={t('Reply language','لغة الرد')} style={{flexDirection:m.row,gap:6}}>
      {(['ar','en'] as const).map(locale=><Pressable key={locale} accessibilityRole="tab"
        accessibilityState={{selected:language===locale}} onPress={()=>setSelected(locale)}
        style={{paddingHorizontal:12,minHeight:44,justifyContent:'center',borderRadius:12,borderWidth:1,
          borderColor:language===locale?'#E8C49C':'#FFF0DC42',backgroundColor:language===locale?'#E8C49C':'#4D392E'}}>
        <Text style={{color:language===locale?'#2A1B12':'#FFF6E8',fontWeight:'600'}}>
          {locale==='ar'?'العربية':'English'}
        </Text>
      </Pressable>)}
    </View>
    {!loaded&&<View style={{alignItems:'center',flexDirection:m.row,gap:9,padding:12}}>
      <ActivityIndicator size="small" color={m.bronze}/>
      <Text accessibilityLiveRegion="polite" style={{color:'#FFF6E8',textAlign:m.align,flex:1}}>
        {t('Reviewing your question…','جارٍ قراءة سؤالك…')}
      </Text>
    </View>}
    {loaded&&!data&&<ConsultationBubble>
      <Text style={{color:'#FFF6E8',textAlign:m.align}}>{t('Replies could not load.','تعذّر تحميل الردود الفورية.')}</Text>
      <OwnerButton compact secondary label={t('Try again','حاول مجددًا')} onPress={()=>setResults(previous=>({...previous,[request]:undefined}))}/>
    </ConsultationBubble>}
    {warning&&<View accessibilityRole="alert" style={{padding:14,gap:6,borderRadius:17,borderWidth:1,
      borderColor:m.dark?'#B07B67':'#A9553E',backgroundColor:m.dark?'#422922':'#FCEBE3'}}>
      <Text style={{color:m.ink,textAlign:align,writingDirection:direction,fontSize:15,lineHeight:23,fontWeight:'700'}}>{warning}</Text>
      {data?.safety.actions.map(action=><Text key={action} style={{color:m.ink,textAlign:align,writingDirection:direction,fontSize:14,lineHeight:23}}>{action}</Text>)}
    </View>}
    {data?.perspectives.map(reply=>{
      const angle=angles[reply.angle];
      return <ConsultationBubble key={reply.angle}>
        <View style={{flexDirection:m.row,gap:6,alignItems:'center'}}>
          <Ionicons name={angle.icon} size={13} color="#F0D9BD"/>
          <Text style={{color:'#F0D9BD',textAlign:m.align,fontWeight:'700',fontSize:12,lineHeight:19}}>
            {angle[language]}
          </Text>
        </View>
        {!!reply.headline&&<Text style={{color:'#FFF6E8',fontWeight:'700',textAlign:align,writingDirection:direction,fontSize:14,lineHeight:22}}>{reply.headline}</Text>}
        <Text style={{color:'#FFF6E8',textAlign:align,writingDirection:direction,fontSize:13,lineHeight:22}}>{reply.text}</Text>
      </ConsultationBubble>;
    })}
  </View>;
}

