import {useState,type ReactNode} from 'react';
import {View} from 'react-native';
import {Image} from 'expo-image';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import {OwnerEditorial} from './CustomerType';
import {OwnerButton} from './OwnerControls';
import OwnerMakeBadge from './OwnerMakeBadge';
import CustomerJourneyMotion from './CustomerJourneyMotion';
import Pressable from './MotionPressable';
import type {OwnerVehicle} from './OwnerTypes';
import OwnerServiceRoute from './OwnerServiceRoute';

type Mode='WORKSHOP'|'ON_SITE'|'ONLINE';
type Props={tools?:ReactNode;vehicle?:string;car?:OwnerVehicle;initialMode?:string;paused:boolean;busy?:boolean;onChangeVehicle?:()=>void;onChoose:(mode:string)=>void};
const modes=[
 {key:'WORKSHOP' as const,en:'Visit a workshop',ar:'أروح للورشة',shortEn:'At the workshop',shortAr:'إلى الورشة',captionEn:'YOU DRIVE. WE CONNECT.',captionAr:'أنت تقود، ونحن نصلك بالخبرة',titleEn:'A clear route to expert care.',titleAr:'طريق واضح إلى أهل الخبرة.',descriptionEn:'Choose an approved mechanic with a workshop. Send your request; once accepted, open the workshop route and share your journey if you choose.',descriptionAr:'اختر ميكانيكيًا معتمدًا لديه ورشة، ثم أرسل طلبك. بعد القبول، افتح طريق الورشة وشارك رحلتك إذا رغبت.',fromEn:'Your car',fromAr:'سيارتك',toEn:'Workshop',toAr:'الورشة',hintEn:'Directions after acceptance',hintAr:'الاتجاهات بعد قبول الطلب',image:require('../../assets/images/department-workshop-mathias.jpg'),credit:'Mathias Reding · Unsplash',stepsEn:['Choose your mechanic','Send your request','Navigate after acceptance'],stepsAr:['اختيار الميكانيكي','إرسال الطلب','الطريق بعد القبول']},
 {key:'ON_SITE' as const,en:'A mechanic comes to me',ar:'الميكانيكي يجي لعندي',shortEn:'At your car',shortAr:'إلى سيارتك',captionEn:'KEEP YOUR CAR WHERE IT IS.',captionAr:'تبقى سيارتك، وتأتيها العناية',titleEn:'Expertise comes to your car.',titleAr:'الخبرة تصل إلى سيارتك.',descriptionEn:'Choose a mechanic offering mobile service. Describe the problem and add your visit address, then follow the response to your request.',descriptionAr:'اختر ميكانيكيًا يقدّم خدمة متنقلة. صف المشكلة وأضف عنوان الزيارة، ثم تابع الرد على طلبك.',fromEn:'Mechanic',fromAr:'الميكانيكي',toEn:'Your car',toAr:'سيارتك',hintEn:'Visit address required',hintAr:'عنوان الزيارة مطلوب',image:require('../../assets/images/owner-mobile-meshkov.jpg'),credit:'Sergey Meshkov · Pexels',stepsEn:['Choose a mobile mechanic','Add your visit address','Follow the request response'],stepsAr:['اختيار ميكانيكي متنقل','تحديد عنوان الزيارة','متابعة الرد على الطلب']},
 {key:'ONLINE' as const,en:'An online consultation',ar:'استشارة أونلاين',shortEn:'From a distance',shortAr:'عن بُعد',captionEn:'UNDERSTAND BEFORE YOU MOVE.',captionAr:'فهم أوضح قبل أن تتحرك',titleEn:'A clearer next step for your car.',titleAr:'خطوة أوضح لسيارتك.',descriptionEn:'Choose a mechanic offering online advice. Describe the symptoms and send a consultation request. This is not an instant voice or video call.',descriptionAr:'اختر ميكانيكيًا يقدّم استشارات أونلاين. صف الأعراض وأرسل طلب استشارة. إرسال الطلب لا يبدأ مكالمة صوت أو فيديو فورية.',fromEn:'Your question',fromAr:'استفسارك',toEn:'Mechanic',toAr:'الميكانيكي',hintEn:'A consultation request',hintAr:'طلب استشارة عن بُعد',image:require('../../assets/images/owner-mode-online-call-fring.jpg'),credit:'Gustavo Fring · Pexels',stepsEn:['Choose an advisor','Describe the symptoms','Send a consultation request'],stepsAr:['اختيار الميكانيكي','وصف الأعراض','إرسال طلب الاستشارة']},
];

/** One automotive journey selector; each route preserves its existing directory and booking workflow. */
export default function CustomerServiceModes({vehicle,car,initialMode,busy=false,paused,onChangeVehicle,onChoose,tools}:Props){
 const m=useMechanicTheme(),[selected,setSelected]=useState<Mode>(()=>modes.find(v=>v.key===initialMode)?.key||'WORKSHOP');
 const mode=modes.find(v=>v.key===selected)!,index=modes.findIndex(v=>v.key===selected);
 return <View testID="owner-service-modes" style={{gap:18,paddingBottom:25}}>
  <View style={{gap:7,paddingTop:9}}>
   <View style={{flexDirection:m.row,alignItems:'center',gap:10}}><View style={{flex:1,gap:4}}><Text accessibilityLabel={m.t('Booking step 1 of 4: Service','خطوة الطلب 1 من 4: الخدمة')} style={{fontSize:10,lineHeight:20,letterSpacing:m.ar?0:1.4,color:m.bronze,textAlign:m.align}}>{m.t('01 / CHOOSE YOUR CARE','01 / اختر طريقة العناية')}</Text><OwnerEditorial style={{fontSize:m.ar?27:38,lineHeight:m.ar?43:47}}>{m.t('Your next move.','كيف نعتني بسيارتك؟')}</OwnerEditorial></View>{tools}</View>
   <Text style={{fontSize:12,lineHeight:24,color:m.muted,textAlign:m.align}}>{m.t('Three ways to connect with the right expertise. Choose what suits your car.','ثلاث طرق للوصول إلى الخبرة. اختر ما يناسب سيارتك.')}</Text>
  </View>
  <View style={{borderWidth:1,borderColor:m.border,borderRadius:25,overflow:'hidden',backgroundColor:m.surface}}>
   <View testID="owner-mode-scene" style={{height:245,backgroundColor:'#221B15'}}><Image accessible={false} source={mode.image} contentFit="cover" contentPosition={selected==='ONLINE'?{left:'45%',top:'45%'}:'center'} transition={0} style={{position:'absolute',inset:0}}/><LinearGradient pointerEvents="none" colors={['#17110B05','#17110B12','#17110BE8']} locations={[0,.35,1]} style={{position:'absolute',inset:0}}/>
    {!!vehicle&&<View style={{position:'absolute',top:12,left:12,right:12,flexDirection:m.row,alignItems:'center',gap:9,paddingHorizontal:10,paddingVertical:5,borderRadius:15,borderWidth:1,borderColor:'#FFFFFF5C',backgroundColor:'#17110CC9'}}>
     {car?<OwnerMakeBadge make={car.make} size={31}/>:<Ionicons name="car-sport-outline" size={22} color="#EBD3B2"/>}<View style={{flex:1,gap:1}}><Text style={{fontSize:8,lineHeight:16,color:'#D7C4AD',textAlign:m.align}}>{m.t('SERVICE FOR YOUR CAR','الخدمة لسيارتك')}</Text><Text style={{fontSize:12,lineHeight:23,fontWeight:'600',color:'#FFF8ED',textAlign:m.align}}>{vehicle}</Text></View>{!!onChangeVehicle&&<Pressable accessibilityRole="button" accessibilityLabel={m.t('Change request vehicle','تغيير سيارة الطلب')} onPress={onChangeVehicle} disabled={busy} style={{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}}><Ionicons name="swap-horizontal-outline" size={19} color="#EBD3B2"/></Pressable>}
    </View>}
    <View style={{position:'absolute',left:17,right:17,bottom:15,gap:5}}><Text style={{fontSize:9,lineHeight:19,letterSpacing:m.ar?0:1.2,color:'#EBD3B2',textAlign:m.align}}>{'0'+(index+1)+' / '+m.t(mode.captionEn,mode.captionAr)}</Text><Text accessibilityRole="header" style={{fontSize:25,lineHeight:37,fontWeight:'600',color:'#FFF8ED',textAlign:m.align}}>{m.t(mode.shortEn,mode.shortAr)}</Text></View>
   </View>
   <View accessibilityRole="toolbar" accessibilityLabel={m.t('Mechanic service route','مسار خدمة الميكانيكي')} style={{flexDirection:m.row,borderBottomWidth:1,borderColor:m.border}}>
    {modes.map((v,i)=>{const active=v.key===selected,icons=['storefront-outline','car-sport-outline','chatbubbles-outline'] as const;return <Pressable key={v.key} testID={'choose-service-'+v.key.toLowerCase()} accessibilityRole="button" accessibilityLabel={m.t(v.en,v.ar)} accessibilityHint={m.t('Select this route to see how it works.','اختر هذا المسار لعرض خطواته.')} accessibilityState={{selected:active,disabled:busy}} aria-pressed={active} onPress={()=>setSelected(v.key)} disabled={busy} style={({pressed})=>({flex:1,minHeight:87,paddingVertical:13,paddingHorizontal:5,borderBottomWidth:2,borderColor:active?m.bronze:'transparent',backgroundColor:active?m.soft:pressed?m.surface:'transparent',alignItems:'center',justifyContent:'center',gap:6})}>
     <Ionicons name={icons[i]} size={22} color={active?m.bronze:m.muted}/><Text style={{fontSize:12,lineHeight:23,color:active?m.ink:m.muted,fontWeight:active?'600':'400',textAlign:'center'}}>{m.t(['Workshop','At my car','Online advice'][i],['الورشة','لموقعي','استشارة'][i])}</Text>
    </Pressable>;})}
   </View>
   <CustomerJourneyMotion key={selected}>
    <View testID="owner-mode-brief" style={{padding:18,gap:16}}>
     <View accessibilityLiveRegion="polite" style={{gap:8}}><Text style={{fontSize:21,lineHeight:33,fontWeight:'600',color:m.ink,textAlign:m.align}}>{m.t(mode.titleEn,mode.titleAr)}</Text><Text style={{fontSize:13,lineHeight:26,color:m.muted,textAlign:m.align}}>{m.t(mode.descriptionEn,mode.descriptionAr)}</Text></View>
     <View style={{flexDirection:m.row,gap:8,alignItems:'center'}}><Ionicons name={selected==='WORKSHOP'?'navigate-outline':selected==='ON_SITE'?'location-outline':'chatbubbles-outline'} size={16} color={m.bronze}/><Text style={{flex:1,fontSize:11,lineHeight:22,color:m.muted,textAlign:m.align}}>{m.t(mode.hintEn,mode.hintAr)}</Text></View>
     <OwnerButton label={m.t('Explore mechanics for this route','عرض ميكانيكيي هذا المسار')} disabled={busy} onPress={()=>onChoose(selected)}/>
     <View style={{borderTopWidth:1,borderColor:m.border,paddingTop:8}}><OwnerServiceRoute from={m.t(mode.fromEn,mode.fromAr)} to={m.t(mode.toEn,mode.toAr)} online={selected==='ONLINE'} paused={paused} steps={m.ar?mode.stepsAr:mode.stepsEn}/></View>
     <Text style={{fontSize:9,lineHeight:19,color:m.inactive,textAlign:m.align}}>{m.t('Service photograph · not a participating provider','صورة توضيحية للخدمة، وليست لمقدّم خدمة مسجّل')+' · '+mode.credit}</Text>
    </View>
   </CustomerJourneyMotion>
  </View>
 </View>;
}
