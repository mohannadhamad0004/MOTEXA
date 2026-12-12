import {useState} from 'react';
import {View,Modal} from 'react-native';
import Animated,{useAnimatedScrollHandler,useAnimatedStyle,useSharedValue,interpolate,Extrapolation} from 'react-native-reanimated';
import {Image} from 'expo-image';
import {LinearGradient} from 'expo-linear-gradient';
import {Ionicons} from '@expo/vector-icons';
import Svg,{Path,Rect,Ellipse,Line} from 'react-native-svg';
import {router} from 'expo-router';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import CustomerType from './CustomerType';
import {Text,useReducedMotion} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import {useLanguage} from '../i18n/LanguageContext';
import {useAppearance} from './Appearance';
import Pressable from './MotionPressable';
import CustomerJourneyMotion from './CustomerJourneyMotion';
import {modes} from './OwnerServiceRequestReview';

const symptoms=[
 {key:'warning',en:'Warning light',ar:'لمبة تحذير',short:'Dashboard',shortAr:'العدادات',icon:'speedometer-outline',top:43,left:57},
 {key:'maintenance',en:'Routine care',ar:'صيانة دورية',short:'Engine',shortAr:'المحرك',icon:'construct-outline',top:17,left:40},
 {key:'noise',en:'Noise or vibration',ar:'صوت أو اهتزاز',short:'Wheels',shortAr:'العجلات',icon:'ellipse-outline',top:73,left:34},
 {key:'other',en:'Something else',ar:'شيء آخر',short:'Other',shortAr:'غير ذلك',icon:'ellipsis-horizontal',top:0,left:0},
] as const;

/** Isolated interaction/design review. No API, GPS, diagnostic or request state is simulated. */
export default function OwnerServiceExperienceReview(){return <CustomerType><Experience/></CustomerType>;}
function Experience(){
 const m=useMechanicTheme(),safe=useSafeAreaInsets(),language=useLanguage(),appearance=useAppearance(),reduced=useReducedMotion();
 const [selected,setSelected]=useState(0),[reason,setReason]=useState(''),[sheet,setSheet]=useState(false);
 const current=modes[selected],scroll=useSharedValue(0);
 const onScroll=useAnimatedScrollHandler(e=>{scroll.value=e.contentOffset.y;});
 const sceneStyle=useAnimatedStyle(()=>({transform:[{translateY:reduced?0:interpolate(scroll.value,[0,480],[0,95],Extrapolation.CLAMP)},{scale:reduced?1:interpolate(scroll.value,[0,480],[1.04,1.13],Extrapolation.CLAMP)}]}));
 const titleStyle=useAnimatedStyle(()=>({opacity:reduced?1:interpolate(scroll.value,[0,270],[1,.2],Extrapolation.CLAMP),transform:[{translateY:reduced?0:interpolate(scroll.value,[0,300],[0,-32],Extrapolation.CLAMP)}]}));
 const choose=(i:number)=>{setSelected(i);void Haptics.selectionAsync().catch(()=>{});};
 const selectedSymptom=symptoms.find(v=>v.key===reason);
 return <View testID="care-concept" style={{flex:1,backgroundColor:m.canvas}}>
  <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom:30,width:'100%',maxWidth:600,alignSelf:'center'}}>
   <View testID="care-service-scene" style={{height:440+safe.top,backgroundColor:'#171410',overflow:'hidden'}}>
    <Animated.View style={[{position:'absolute',inset:-8},sceneStyle]}><CustomerJourneyMotion key={current.key}><View style={{height:470+safe.top}}><Image accessible={false} source={current.image} contentFit="cover" contentPosition={selected===1?{left:'55%',top:'50%'}:'center'} transition={0} style={{position:'absolute',inset:0}}/></View></CustomerJourneyMotion></Animated.View>
    <LinearGradient pointerEvents="none" colors={['#0D100EC9','#0D100E05','#0D100E33','#0D100EF5']} locations={[0,.3,.5,1]} style={{position:'absolute',inset:0}}/>
    <View style={{paddingTop:safe.top+8,paddingHorizontal:19,flexDirection:m.row,alignItems:'center',gap:10}}>
     <Pressable accessibilityRole="button" accessibilityLabel={m.t('Back to current experience','العودة للتجربة الحالية')} onPress={()=>router.push('/customer-preview')} style={{width:38,height:44,justifyContent:'center'}}><Ionicons name={m.ar?'arrow-forward':'arrow-back'} size={21} color="#FAF5E9"/></Pressable>
     <Text style={{fontFamily:'MechanicEditorial',fontSize:19,letterSpacing:3,color:'#FAF5E9',flex:1}}>MOTEXA</Text>
     <Pressable accessibilityRole="button" accessibilityLabel={m.t('Switch to Arabic','Switch to English')} onPress={language.toggleLanguage} style={{minWidth:44,height:44,alignItems:'center',justifyContent:'center'}}><Text style={{color:'#FAF5E9',fontSize:12}}>{m.ar?'EN':'عربي'}</Text></Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel={m.t('Change appearance','تغيير المظهر')} onPress={()=>appearance.setMode(m.dark?'light':'dark')} style={{width:38,height:44,alignItems:'center',justifyContent:'center'}}><Ionicons name={m.dark?'sunny-outline':'moon-outline'} size={18} color="#FAF5E9"/></Pressable>
    </View>
    <View style={{position:'absolute',top:safe.top+78,left:23,right:23,flexDirection:m.row,alignItems:'center',gap:9}}><View style={{width:5,height:5,borderRadius:3,backgroundColor:'#D8B58A'}}/><Text style={{fontSize:9,letterSpacing:m.ar?0:1.8,color:'#F6E9D7'}}>{m.t('THE SERVICE ATELIER','رحلة العناية بسيارتك')}</Text><View style={{flex:1,height:1,backgroundColor:'#F5E7D346'}}/><Text style={{fontSize:11,color:'#E0C39F',fontVariant:['tabular-nums']}}>{'0'+(selected+1)+' / 03'}</Text></View>
    <Animated.View style={[{position:'absolute',bottom:55,left:24,right:24,gap:10},titleStyle]}>
     <Text style={{fontSize:9,letterSpacing:m.ar?0:2,color:'#E0C39F',textAlign:m.align}}>{m.t(['AT THE WORKSHOP','EXPERTISE AT YOUR DOOR','ADVICE BEFORE THE DRIVE'][selected],['في الورشة','الخبرة تأتي إليك','استشارة قبل الانطلاق'][selected])}</Text>
     <Text accessibilityRole="header" style={{fontFamily:m.ar?'CustomerEditorialArabic':'MechanicEditorial',fontSize:m.ar?34:44,lineHeight:m.ar?48:48,color:'#FFF7EB',textAlign:m.align}}>{m.t(['Back to\nyour best drive.','Care comes\nto your car.','A clearer\nway forward.'][selected],['لتعود سيارتك\nبأفضل حال.','العناية تصل\nإلى سيارتك.','خطوة أوضح\nنحو الحل.'][selected])}</Text>
     <Text style={{fontSize:11,lineHeight:22,color:'#E9DECF',textAlign:m.align}}>{m.t('Your car. The right expertise. Your choice.','سيارتك. الخبرة المناسبة. والاختيار لك.')}</Text>
    </Animated.View>
   </View>
   <View style={{marginTop:-27,marginHorizontal:13,borderTopLeftRadius:27,borderTopRightRadius:8,backgroundColor:m.surface,borderWidth:1,borderColor:m.border,padding:18,gap:21}}>
    <View style={{flexDirection:m.row,alignItems:'center',gap:10}}><Text style={{fontSize:9,letterSpacing:m.ar?0:1.4,color:m.bronze}}>{m.t('01 — CHOOSE HOW','01 — اختر طريقة العناية')}</Text><View style={{flex:1,height:1,backgroundColor:m.border}}/><Text style={{fontSize:8,color:m.muted}}>{m.t('DESIGN PREVIEW','معاينة تصميم')}</Text></View>
    <View accessibilityRole="tablist" accessibilityLabel={m.t('Choose a care route','اختيار طريقة العناية')} style={{flexDirection:m.row,gap:5}}>{modes.map((mode,i)=>{const active=selected===i;return <Pressable key={mode.key} testID={'care-mode-'+mode.key} accessibilityRole="tab" accessibilityLabel={m.t(mode.label,mode.labelAr)} accessibilityState={{selected:active}} aria-selected={active} onPress={()=>choose(i)} style={{flex:1,minWidth:0,minHeight:90,padding:9,gap:9,borderBottomWidth:2,borderColor:active?m.bronze:m.border,backgroundColor:active?m.soft:'transparent',borderTopLeftRadius:13,borderTopRightRadius:5}}><View style={{flexDirection:m.row,alignItems:'center',justifyContent:'space-between'}}><Text style={{fontSize:9,color:active?m.bronze:m.muted,fontVariant:['tabular-nums']}}>{'0'+(i+1)}</Text><Ionicons name={active?'radio-button-on':'radio-button-off'} size={15} color={active?m.bronze:m.muted}/></View><Text style={{fontSize:12,lineHeight:20,color:active?m.ink:m.muted,fontWeight:active?'600':'400',textAlign:m.align}}>{m.t(mode.en,mode.ar)}</Text></Pressable>;})}</View>
    <View testID="care-route-description" accessibilityLiveRegion="polite" style={{gap:14}}><Text style={{fontSize:13,lineHeight:25,color:m.ink,textAlign:m.align}}>{m.t(current.body,current.bodyAr)}</Text>
     <View style={{flexDirection:m.row,gap:0}}>{(m.ar?current.stepsAr:current.steps).map((step,i)=><View key={step} style={{flex:1,gap:9}}><View style={{flexDirection:m.row,alignItems:'center'}}><View style={{width:20,height:20,borderRadius:10,borderWidth:1,borderColor:m.bronze,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:9,color:m.bronze}}>{i+1}</Text></View><View style={{flex:1,height:1,backgroundColor:i<2?m.border:'transparent'}}/></View><Text style={{fontSize:10,lineHeight:19,color:m.muted,paddingEnd:8,textAlign:m.align}}>{step}</Text></View>)}</View>
    </View>
   </View>
   <View style={{paddingHorizontal:26,paddingTop:31,gap:13}}>
    <View style={{flexDirection:m.row,alignItems:'center',gap:12}}><Text style={{fontSize:9,letterSpacing:m.ar?0:1.3,color:m.bronze}}>{m.t('02 — YOUR CAR’S SIGNALS','02 — إشارات سيارتك')}</Text><View style={{flex:1,height:1,backgroundColor:m.border}}/></View>
    <Text style={{fontFamily:m.ar?'CustomerEditorialArabic':'MechanicEditorial',fontSize:m.ar?25:30,lineHeight:39,color:m.ink,textAlign:m.align}}>{m.t('Every detail tells a story.','كل تفصيل، يساعدنا نفهم.')}</Text>
    <Text style={{fontSize:11,lineHeight:22,color:m.muted,textAlign:m.align}}>{m.t('Touch an area, or choose what you noticed below.','المس نقطة على السيارة، أو اختر ما لاحظته أدناه.')}</Text>
    <View testID="care-vehicle-inspection" style={{height:248,borderRadius:20,backgroundColor:m.surface,borderWidth:1,borderColor:m.border,overflow:'hidden'}}>
     <View pointerEvents="none" style={{position:'absolute',inset:0,opacity:.5}}>{[0,1,2,3,4,5,6,7].map(i=><View key={i} style={{position:'absolute',left:i*48,top:0,bottom:0,width:1,backgroundColor:m.border}}/>)}</View>
     <View pointerEvents="none" style={{position:'absolute',top:12,bottom:12,left:'28%',width:'44%'}}><VehicleDrawing color={m.bronze} fill={m.soft}/></View>
     <Text style={{position:'absolute',left:14,top:11,color:m.muted,fontSize:8,letterSpacing:1}}>{m.t('VEHICLE MAP','مخطط السيارة')}</Text>
     {symptoms.slice(0,3).map(s=><Pressable key={s.key} testID={'care-hotspot-'+s.key} accessibilityRole="button" accessibilityLabel={m.t(s.en,s.ar)} accessibilityState={{selected:reason===s.key}} onPress={()=>{setReason(s.key);void Haptics.selectionAsync().catch(()=>{});}} style={{position:'absolute',top:(s.top+'%') as `${number}%`,left:(s.left+'%') as `${number}%`,minWidth:72,minHeight:44,flexDirection:'row',alignItems:'center',gap:5}}><View style={{width:24,height:24,borderRadius:12,backgroundColor:reason===s.key?m.bronze:m.surface,borderWidth:1,borderColor:m.bronze,alignItems:'center',justifyContent:'center'}}><View style={{width:6,height:6,borderRadius:3,backgroundColor:reason===s.key?m.primaryInk:m.bronze}}/></View><Text style={{fontSize:9,color:m.ink,backgroundColor:m.surface,paddingHorizontal:5,paddingVertical:4,borderRadius:5}}>{m.t(s.short,s.shortAr)}</Text></Pressable>)}
     <Text style={{position:'absolute',bottom:10,left:14,right:14,fontSize:8,lineHeight:16,color:m.muted,textAlign:m.align}}>{m.t('Symptom selection · Not a diagnostic scan','تحديد الأعراض · ليس فحصًا تشخيصيًا')}</Text>
    </View>
    <View style={{flexDirection:m.row,flexWrap:'wrap',gap:7}}>{symptoms.map(s=><Pressable key={s.key} testID={'care-reason-'+s.key} accessibilityRole="button" accessibilityLabel={m.t(s.en,s.ar)} accessibilityState={{selected:reason===s.key}} aria-pressed={reason===s.key} onPress={()=>setReason(reason===s.key?'':s.key)} style={{minHeight:44,paddingHorizontal:12,paddingVertical:8,flexDirection:m.row,alignItems:'center',gap:7,borderWidth:1,borderColor:reason===s.key?m.bronze:m.border,borderRadius:12,backgroundColor:reason===s.key?m.soft:m.surface}}><Ionicons name={s.icon} size={15} color={m.bronze}/><Text style={{fontSize:11,color:m.ink}}>{m.t(s.en,s.ar)}</Text></Pressable>)}</View>
    <Text accessibilityLiveRegion="polite" style={{fontSize:11,lineHeight:23,color:m.muted,textAlign:m.align}}>{selectedSymptom?m.t('Selected: '+selectedSymptom.en+'. This helps describe your request; a mechanic still needs to assess the vehicle.','اخترت: '+selectedSymptom.ar+'. يساعد هذا في وصف طلبك؛ تقييم السيارة يبقى للميكانيكي.'):m.t('You can also describe the issue in your request.','يمكنك أيضًا شرح المشكلة عند تجهيز طلبك.')}</Text>
   </View>
  </Animated.ScrollView>
  <View style={{backgroundColor:m.surface,paddingHorizontal:20,paddingTop:11,paddingBottom:Math.max(12,safe.bottom),borderTopWidth:1,borderColor:m.border,width:'100%',maxWidth:600,alignSelf:'center',gap:7}}><View style={{flexDirection:m.row,justifyContent:'space-between',gap:10}}><Text style={{fontSize:9,color:m.muted}}>{m.t('NEXT / YOUR SPECIALIST','التالي / الميكانيكي المناسب')}</Text><Text style={{fontSize:9,color:m.bronze}}>{m.t(current.en,current.ar)}</Text></View><Pressable testID="care-review-selection" accessibilityRole="button" accessibilityLabel={m.t('Review this design selection','مراجعة الاختيار في التصميم')} onPress={()=>setSheet(true)} style={{minHeight:52,paddingHorizontal:17,borderRadius:15,backgroundColor:m.primary,flexDirection:m.row,alignItems:'center',gap:8}}><Text style={{flex:1,color:m.primaryInk,fontSize:12,fontWeight:'600',lineHeight:24,textAlign:m.align}}>{m.t(current.next,current.nextAr)}</Text><Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={21} color={m.primaryInk}/></Pressable></View>
  <Modal visible={sheet} transparent animationType={reduced?'none':'slide'} onRequestClose={()=>setSheet(false)}><View style={{flex:1,justifyContent:'flex-end',backgroundColor:'#10100EC0'}}><Pressable accessibilityRole="button" accessibilityLabel={m.t('Close review','إغلاق المراجعة')} onPress={()=>setSheet(false)} style={{position:'absolute',inset:0}}/><View testID="care-review-sheet" style={{width:'100%',maxWidth:600,alignSelf:'center',padding:25,paddingBottom:Math.max(25,safe.bottom),gap:16,borderTopLeftRadius:28,borderTopRightRadius:10,backgroundColor:m.surface}}><Text style={{fontFamily:'MechanicEditorial',fontSize:26,lineHeight:38,color:m.ink,textAlign:m.align}}>{m.t(current.label,current.labelAr)}</Text>{selectedSymptom&&<Text style={{fontSize:14,color:m.bronze,textAlign:m.align}}>{m.t(selectedSymptom.en,selectedSymptom.ar)}</Text>}<Text style={{fontSize:12,lineHeight:25,color:m.muted,textAlign:m.align}}>{m.t('Design preview only. No request is sent, no diagnosis is performed, and no location is shared.','هذه معاينة للتصميم فقط. لا يتم إرسال طلب أو تشخيص السيارة أو مشاركة الموقع.')}</Text><Pressable accessibilityRole="button" accessibilityLabel={m.t('Return to this design','العودة لهذا التصميم')} onPress={()=>setSheet(false)} style={{minHeight:50,backgroundColor:m.soft,borderRadius:14,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:14,color:m.ink}}>{m.t('Continue reviewing','متابعة المراجعة')}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={m.t('Open the current customer journey','فتح رحلة المستخدم الحالية')} onPress={()=>{setSheet(false);router.push('/customer-preview');}} style={{minHeight:44,alignItems:'center',justifyContent:'center'}}><Text style={{color:m.bronze,fontSize:12}}>{m.t('Open the current customer journey','فتح رحلة المستخدم الحالية')}</Text></Pressable></View></View></Modal>
 </View>;
}

function VehicleDrawing({color,fill}:{color:string;fill:string}){
 return <Svg width="100%" height="100%" viewBox="0 0 140 250" fill="none"><Ellipse cx="70" cy="130" rx="61" ry="114" stroke={color} strokeWidth=".5" opacity=".25"/><Line x1="70" y1="0" x2="70" y2="250" stroke={color} strokeDasharray="3 7" opacity=".3"/><Rect x="22" y="53" width="10" height="31" rx="3" fill={color}/><Rect x="108" y="53" width="10" height="31" rx="3" fill={color}/><Rect x="22" y="179" width="10" height="31" rx="3" fill={color}/><Rect x="108" y="179" width="10" height="31" rx="3" fill={color}/><Path d="M43 13 Q70 4 97 13 Q109 23 109 50 L111 196 Q110 223 97 235 Q70 242 43 235 Q30 225 29 196 L31 50 Q31 22 43 13Z" fill={fill} stroke={color} strokeWidth="1.5"/><Path d="M41 69 Q70 58 99 69 L95 101 Q70 92 45 101Z M45 161 Q70 170 95 161 L100 198 Q70 210 40 198Z" fill={color} fillOpacity=".12" stroke={color}/><Path d="M46 107 Q70 101 94 107 L94 155 Q70 164 46 155Z M36 81 L36 184 M104 81 L104 184 M40 35 Q70 28 100 35 M42 224 Q70 230 98 224" stroke={color} strokeWidth=".7"/><Path d="M35 23 L49 19 M91 19 L105 23 M34 219 L47 224 M93 224 L106 219" stroke={color} strokeWidth="3"/></Svg>;
}
