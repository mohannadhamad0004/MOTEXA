import {useState} from 'react';
import {View} from 'react-native';
import {Image} from 'expo-image';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import {OwnerEditorial} from './CustomerType';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import Pressable from './MotionPressable';
import CustomerJourneyMotion from './CustomerJourneyMotion';
import {ownerHomeMedia} from './owner-home-media';

type Service='mechanic'|'parts'|'towing'|'ai';
type Props={onOpen:(key:Service)=>void;onRequests?:()=>void};
const gold='#967349',ink='#4B3528',muted='#806D5C',line='#A3794B35';

/** Infotainment-style service selection. Tabs show a brief; the explicit action opens the real workflow. */
export default function OwnerServiceConsole({onOpen,onRequests}:Props){
 const m=useMechanicTheme(),[chosen,setChosen]=useState<Service>('mechanic');
 const services=[
  {key:'mechanic' as const,image:require('../../assets/images/owner-workshop-podrez.jpg'),tab:m.t('Repair','صيانة'),name:m.t('Mechanics','الميكانيكي'),chapter:m.t('EXPERT CARE','عناية متخصصة'),title:m.t('Care, on your terms.','العناية بالطريقة التي تناسبك.'),body:m.t('Visit a workshop, request a mechanic at your location, or ask for online advice. Choose your service mode, explore approved mechanics, and send your request.','زر الورشة، اطلب ميكانيكيًا لموقعك، أو استشر عن بُعد. اختر طريقة الخدمة، ثم تعرّف على الميكانيكيين المعتمدين وأرسل طلبك.'),action:m.t('Choose my mechanic service','اختيار خدمة الميكانيكي'),ready:true},
  {key:'parts' as const,image:require('../../assets/images/department-tires-tuccera.jpg'),tab:m.t('Parts','قطع'),name:m.t('Spare parts','قطع الغيار'),chapter:m.t('EVERY DETAIL MATTERS','لكل تفصيل أهميته'),title:m.t('The right part. The next mile.','القطعة المناسبة، للطريق القادم.'),body:m.t('Discover MOTEXA’s upcoming spare-parts service. Parts search, availability and ordering are not available yet.','تعرّف على خدمة قطع الغيار القادمة من MOTEXA. البحث عن القطع وتوفرها وطلبها غير متاح حاليًا.'),action:m.t('Explore the parts service','التعرّف على خدمة القطع'),ready:false},
  {key:'towing' as const,image:require('../../assets/images/department-towing-jonathan.jpg'),tab:m.t('Towing','ونش'),name:m.t('Roadside assistance','المساعدة على الطريق'),chapter:m.t('A WAY FORWARD','لتواصل طريقك'),title:m.t('Support when the road stops.','عونك عندما يتوقف الطريق.'),body:m.t('Discover the planned towing and roadside-assistance experience. Towing requests and dispatch are not available yet.','تعرّف على خدمة الونش والمساعدة على الطريق المخطّط لها. إرسال طلب ونش وتوجيهه غير متاح حاليًا.'),action:m.t('Explore roadside assistance','التعرّف على مساعدة الطريق'),ready:false},
  {key:'ai' as const,image:require('../../assets/images/owner-diagnostics.jpg'),tab:'AI',name:m.t('AI assistant','المساعد الذكي'),chapter:m.t('UNDERSTAND THE SIGNALS','افهم إشارات سيارتك'),title:m.t('Clarity before your next move.','فهم أوضح، قبل خطوتك القادمة.'),body:m.t('An introduction to preliminary vehicle guidance. This assistant is in development; automated diagnosis is not available yet.','تعرّف على فكرة الإرشاد الأولي لفهم أعراض السيارة. المساعد قيد التطوير، والتشخيص الآلي غير متاح بعد.'),action:m.t('Explore AI assistance','التعرّف على المساعد الذكي'),ready:false},
 ];
 const selected=services.find(s=>s.key===chosen)!,index=services.findIndex(s=>s.key===chosen);
 return <View testID="owner-quick-help" style={{marginTop:-64,zIndex:3,borderRadius:28,borderWidth:1,borderColor:'#FFFFFFD9',backgroundColor:'#F7EEE14A',overflow:'hidden',boxShadow:'0px 12px 30px #432D1E20'}}>
  <Image pointerEvents="none" source={ownerHomeMedia.dashboard.source} contentFit="cover" blurRadius={22} style={{position:'absolute',inset:0,opacity:.16}}/>
  <LinearGradient pointerEvents="none" colors={['#FFFFFFB8','#FFF8EB9C','#EEDCC5B8']} locations={[0,.38,1]} style={{position:'absolute',inset:0}}/>
  <View pointerEvents="none" style={{height:2,marginHorizontal:70,backgroundColor:gold,borderBottomLeftRadius:3,borderBottomRightRadius:3}}/>
  <View style={{paddingHorizontal:22,paddingTop:22,paddingBottom:19,gap:9}}>
   <View style={{flexDirection:m.row,alignItems:'center',gap:13}}><View style={{height:1,flex:1,backgroundColor:line}}/><View accessibilityLabel="MOTEXA" style={{alignItems:'center',gap:4}}><Text style={{fontFamily:'MechanicEditorial',fontSize:23,letterSpacing:3.4,color:ink}}>MOTEXA</Text><View style={{flexDirection:'row',gap:4,alignItems:'center'}}><View style={{width:18,height:1,backgroundColor:gold}}/><View style={{width:4,height:4,transform:[{rotate:'45deg'}],backgroundColor:gold}}/><View style={{width:18,height:1,backgroundColor:gold}}/></View></View><View style={{height:1,flex:1,backgroundColor:line}}/></View>
   <OwnerEditorial style={{fontSize:m.ar?27:42,lineHeight:m.ar?45:57,color:ink}}>{m.t('Care, crafted for your car.','عناية تليق بسيارتك.')}</OwnerEditorial>
   <Text style={{fontSize:12,lineHeight:24,color:muted,textAlign:m.align}}>{m.t('Select a service. Discover your next move.','اختر الخدمة، واكتشف خطوتك القادمة.')}</Text>
  </View>
  <View accessibilityRole="tablist" accessibilityLabel={m.t('Choose an automotive service','اختيار خدمة السيارة')} style={{marginHorizontal:20,flexDirection:m.row,borderTopWidth:1,borderBottomWidth:1,borderColor:line}}>
   {services.map((service,i)=><Pressable key={service.key} testID={'console-'+service.key} focusVisibleOnly accessibilityRole="tab" accessibilityLabel={service.name} accessibilityHint={m.t('Show this service summary','عرض ملخص هذه الخدمة')} accessibilityState={{selected:chosen===service.key}} aria-selected={chosen===service.key} onPress={()=>setChosen(service.key)} style={({pressed})=>({flex:1,minHeight:70,paddingVertical:11,paddingHorizontal:4,gap:5,alignItems:'center',justifyContent:'center',borderBottomWidth:2,borderBottomColor:chosen===service.key?gold:'transparent',backgroundColor:chosen===service.key?'#FFFFFF65':pressed?'#FFFFFF40':'transparent'})}>
    <Text style={{fontSize:9,letterSpacing:1,color:chosen===service.key?gold:muted}}>{String(i+1).padStart(2,'0')}</Text><Text style={{fontSize:12,lineHeight:22,fontWeight:chosen===service.key?'600':'400',color:chosen===service.key?ink:muted,textAlign:'center'}}>{service.tab}</Text>
   </Pressable>)}
  </View>
  <View accessibilityLabel={selected.name} testID="owner-service-summary" style={{padding:20}}>
   <CustomerJourneyMotion key={selected.key}>
    <View style={{gap:16}}>
     <View style={{height:176,borderRadius:19,borderTopLeftRadius:m.ar?19:5,borderTopRightRadius:m.ar?5:19,overflow:'hidden',backgroundColor:'#302720'}}>
      <Image accessible={false} source={selected.image} contentFit="cover" transition={0} style={{position:'absolute',inset:0}}/>
      <LinearGradient pointerEvents="none" colors={['#16110C00','#16110C18','#16110CEB']} locations={[0,.35,1]} style={{position:'absolute',inset:0}}/>
      <View style={{position:'absolute',left:15,right:15,bottom:13,gap:4}}><Text style={{fontSize:9,lineHeight:18,letterSpacing:m.ar?0:1.4,color:'#EBD4B3',textAlign:m.align}}>{String(index+1).padStart(2,'0')+' / '+selected.chapter}</Text><Text style={{fontSize:21,lineHeight:32,fontWeight:'600',color:'#FFF7E9',textAlign:m.align}}>{selected.name}</Text></View>
     </View>
     <View accessibilityLiveRegion="polite" style={{gap:8}}><Text accessibilityRole="header" style={{fontSize:20,lineHeight:32,fontWeight:'600',color:ink,textAlign:m.align}}>{selected.title}</Text><Text style={{fontSize:13,lineHeight:26,color:muted,textAlign:m.align}}>{selected.body}</Text></View>
     {selected.ready?<View style={{flexDirection:m.row,gap:8,borderTopWidth:1,borderBottomWidth:1,borderColor:line,paddingVertical:12}}>{[m.t('Workshop','في الورشة'),m.t('At your car','لموقعك'),m.t('Online advice','عن بُعد')].map((label,i)=><View key={label} style={{flex:1,gap:3}}><Text style={{fontSize:9,lineHeight:17,color:gold}}>{'0'+(i+1)}</Text><Text style={{fontSize:11,lineHeight:22,color:ink,textAlign:m.align}}>{label}</Text></View>)}</View>:<Text style={{fontSize:11,lineHeight:23,color:gold,textAlign:m.align}}>{m.t('COMING SOON · Requests unavailable','قريبًا · الطلب غير متاح حاليًا')}</Text>}
     <Pressable focusVisibleOnly testID="owner-service-continue" accessibilityRole="button" accessibilityLabel={selected.action} onPress={()=>onOpen(selected.key)} style={({pressed})=>({minHeight:53,paddingHorizontal:17,paddingVertical:11,borderRadius:25,borderWidth:1,borderColor:gold,backgroundColor:pressed?'#FFFFFFAA':'#FFFFFF70',flexDirection:m.row,gap:10,alignItems:'center',justifyContent:'space-between'})}><Text style={{flex:1,fontSize:13,lineHeight:25,fontWeight:'600',color:ink,textAlign:m.align}}>{selected.action}</Text><Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={20} color={gold}/></Pressable>
    </View>
   </CustomerJourneyMotion>
  </View>
  {!!onRequests&&<Pressable accessibilityRole="button" accessibilityLabel={m.t('Quick track requests','متابعة الطلبات سريعًا')} onPress={onRequests} style={{minHeight:56,paddingHorizontal:23,paddingVertical:12,borderTopWidth:1,borderTopColor:line,flexDirection:m.row,gap:12,alignItems:'center'}}><Ionicons name="navigate-outline" size={17} color={gold}/><Text style={{flex:1,fontSize:12,lineHeight:24,color:ink,textAlign:m.align}}>{m.t('Already on a journey? Track your request','بدأت رحلتك؟ تابع طلبك')}</Text><Ionicons name={m.ar?'chevron-back':'chevron-forward'} size={16} color={gold}/></Pressable>}
 </View>;
}
