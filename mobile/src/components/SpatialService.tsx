import type {ReactNode} from 'react';
import {Image,ScrollView,View} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import Animated,{FadeIn,ReduceMotion} from 'react-native-reanimated';
import {Text,useReducedMotion} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import {automotiveEditorial as palette} from './design-system/automotiveEditorial';
import {WorkshopBlurTarget,WorkshopGlass} from './design-system/WorkshopGlass';
import Pressable from './MotionPressable';
import OwnerServiceCinematicScene from './OwnerServiceCinematicScene';

const services=[
 {id:'WORKSHOP',icon:'storefront-outline',label:['Workshop','زيارة الورشة'],headline:['Care in the workshop','عناية داخل الورشة'],detail:['Choose a workshop and send your request. Once it’s accepted, open directions.','اختر ورشة وأرسل طلبك. بعد القبول، افتح اتجاهات الطريق.'],steps:['Choose car · Pick workshop · Request visit','تأكيد السيارة · اختيار الورشة · إرسال الطلب'],image:require('../../public/hero/workshop.jpg')},
 {id:'ON_SITE',icon:'location-outline',label:['Mobile mechanic','ميكانيكي متنقّل'],headline:['Help where you are','المساعدة لموقعك'],detail:['Tell us where the car is and what happened. The mechanic will confirm the visit.','حدّد موقع السيارة وصف المشكلة. الميكانيكي يؤكد الزيارة بعد مراجعة الطلب.'],steps:['Choose car · Pick mechanic · Add location','تأكيد السيارة · اختيار ميكانيكي · إضافة الموقع'],image:require('../../public/hero/at-my-car.jpg')},
 {id:'ONLINE',icon:'chatbubble-ellipses-outline',label:['Remote advice','استشارة عن بُعد'],headline:['Start with a question','ابدأ بسؤال'],detail:['Describe what you noticed and follow the mechanic’s reply in My requests.','صِف ما لاحظته وتابع ردّ الميكانيكي في «طلباتي».'],steps:['Choose car · Pick specialist · Send question','تأكيد السيارة · اختيار مختص · إرسال سؤال'],image:require('../../public/hero/consultation.jpg')},
] as const;
export default function SpatialService({mode,onSelect,ready,paused=false,action}:{
 mode:string;onSelect:(mode:string)=>void;ready:boolean;paused?:boolean;action?:ReactNode;
}){
 const m=useMechanicTheme();
 const insets=useSafeAreaInsets();
 const reduced=useReducedMotion();
 const selected=services.find(item=>item.id===mode)??services[0];

 return <ScrollView testID="owner-service-modes" showsVerticalScrollIndicator={false}
  contentContainerStyle={{paddingTop:insets.top+84,paddingLeft:12+insets.left,paddingRight:12+insets.right,paddingBottom:insets.bottom+24}}>
  <View style={{width:'100%',maxWidth:520,alignSelf:'center',gap:12}}>
   <Text accessibilityRole="header" style={{paddingHorizontal:5,fontSize:24,lineHeight:33,color:m.ink,
    fontFamily:m.ar?undefined:'MotexaCormorant',textAlign:m.align}}>
    {m.t('Mechanic services','خدمات الميكانيكي')}
   </Text>
   <View style={{borderRadius:24,overflow:'hidden',borderWidth:1,borderColor:m.border,backgroundColor:m.surface}}>
    <View testID={'drive-scene-'+selected.id.toLowerCase()}
     style={{minHeight:296,backgroundColor:palette.espresso}}>
     {ready ? (
      selected.id==='ONLINE' ? (
       <View style={{minHeight:296,justifyContent:'center',padding:14,backgroundColor:palette.espresso}}>
        <WorkshopBlurTarget>
         <Image source={selected.image} resizeMode="cover" accessible={false}
          style={{position:'absolute',height:'100%',width:'100%',opacity:.42}}/>
        </WorkshopBlurTarget>
        <OwnerServiceCinematicScene key={selected.id} mode={selected.id} paused={paused} compact/>
       </View>
      ) : (
       <OwnerServiceCinematicScene key={selected.id} mode={selected.id} paused={paused}/>
      )
     ) : (
      <View style={{minHeight:296,justifyContent:'flex-end',paddingHorizontal:14,paddingBottom:24}}>
       <WorkshopBlurTarget>
        <Animated.View entering={reduced||paused?undefined:FadeIn.duration(240).reduceMotion(ReduceMotion.System)}
         style={{position:'absolute',inset:0}}>
         <Image source={selected.image} resizeMode="cover" accessible={false}
          style={{position:'absolute',height:'100%',width:'100%'}}/>
         <LinearGradient pointerEvents="none" colors={['#211A1615','#211A1610','#211A16EA']} locations={[0,.35,1]}
          style={{position:'absolute',inset:0}}/>
        </Animated.View>
       </WorkshopBlurTarget>
       <Text accessibilityRole="header" style={{color:palette.ivory,fontSize:27,lineHeight:38,
        fontFamily:m.ar?undefined:'MotexaCormorant',textAlign:m.align}}>
        {m.t('How can we help?', 'كيف نعتني بسيارتك؟')}
       </Text>
      </View>
     )}
    </View>
   <View accessibilityRole="tablist" accessibilityLabel={m.t('Service type','نوع الخدمة')}
    style={{flexDirection:m.row,gap:4,marginTop:8,marginHorizontal:10,padding:4,borderRadius:23,zIndex:1}}>
    <WorkshopGlass radius={23}/>
    {services.map(service=>{
     const active=ready&&selected.id===service.id;
     return <Pressable key={service.id} testID={'choose-service-'+service.id.toLowerCase()} accessibilityRole="tab"
      accessibilityLabel={m.t(service.label[0],service.label[1])} accessibilityState={{selected:active}}
      focusVisibleOnly onPress={()=>onSelect(service.id)}
      style={({pressed})=>({flex:1,minWidth:0,minHeight:64,paddingHorizontal:5,paddingVertical:7,gap:4,
       alignItems:'center',justifyContent:'center',borderRadius:17,overflow:'hidden',
       backgroundColor:active?(m.dark?'#70533B':'#E8DCCB'):undefined,opacity:pressed?.77:1})}>
      <Ionicons accessible={false} name={service.icon} size={19} color={active&&m.dark?'#F4D5AD':m.bronze}/>
      <Text style={{fontSize:11,lineHeight:16,fontWeight:'600',textAlign:'center',color:active&&m.dark?'#FFF6E8':m.ink}}>
       {m.t(service.label[0],service.label[1])}
      </Text>
     </Pressable>;
    })}
   </View>
    {action&&<View testID="drive-inline-continue" style={{paddingHorizontal:12,paddingTop:9}}>{action}</View>}
    <View testID="drive-mode-description" accessibilityLiveRegion="polite" style={{padding:14,gap:7,marginTop:4}}>
     <WorkshopGlass radius={0}/>
     <Text accessibilityRole="header" style={{fontSize:17,lineHeight:24,fontWeight:'700',color:m.ink,textAlign:m.align}}>
      {m.t(selected.headline[0],selected.headline[1])}
     </Text>
     <Text style={{fontSize:13,lineHeight:22,color:m.muted,textAlign:m.align}}>
      {m.t(selected.detail[0],selected.detail[1])}
     </Text>
     <View style={{flexDirection:m.row,alignItems:'center',gap:8,borderTopWidth:1,borderColor:m.border,paddingTop:9}}>
      <Ionicons name="git-commit-outline" size={16} color={m.bronze} accessible={false}/>
      <Text style={{flex:1,fontSize:11,lineHeight:17,color:m.muted,textAlign:m.align}}>
       {m.t(selected.steps[0],selected.steps[1])}
      </Text>
     </View>
    </View>
   </View>
   {!ready&&<Text style={{fontSize:12,lineHeight:19,color:m.muted,textAlign:m.align}}>
    {m.t('Select a service to continue.','اختاري الخدمة للمتابعة.')}
   </Text>}
  </View>
 </ScrollView>;
}
