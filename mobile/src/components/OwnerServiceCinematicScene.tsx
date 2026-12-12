import {useEffect,useState} from 'react';
import {AppState,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import Animated,{cancelAnimation,Easing,ReduceMotion,useAnimatedStyle,useSharedValue,withTiming} from 'react-native-reanimated';
import {Text,useReducedMotion} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import ServiceJourneyMap from './ServiceJourneyMap';
import {WorkshopGlass} from './design-system/WorkshopGlass';
import type {DriveMode} from './OwnerDriveModeScene';

/** Explanatory scene only; never represents a live mechanic location or conversation. */
export default function OwnerServiceCinematicScene({mode,paused=false,compact=false}:{mode:DriveMode;paused?:boolean;compact?:boolean}){
 const m=useMechanicTheme(),reduced=useReducedMotion(),p=useSharedValue(1),[active,setActive]=useState(AppState.currentState!=='background'&&AppState.currentState!=='inactive');
 useEffect(()=>{const s=AppState.addEventListener('change',state=>setActive(state==='active'));return()=>s.remove();},[]);
 useEffect(()=>{cancelAnimation(p);p.set(1);if(!reduced&&!paused&&active){p.set(0);p.set(withTiming(1,{duration:compact?1700:1100,easing:compact?Easing.linear:Easing.out(Easing.cubic),reduceMotion:ReduceMotion.System}));}return()=>cancelAnimation(p);},[p,reduced,paused,active,mode,compact]);
 const first=useAnimatedStyle(()=>({opacity:Math.min(1,p.value*(compact?5:10)),transform:[{translateY:6*(1-Math.min(1,p.value*(compact?5:10)))}]}));
 const second=useAnimatedStyle(()=>({opacity:Math.min(1,Math.max(0,(p.value-(compact ? .37 : .15))*(compact?5:8))),transform:[{translateY:6*(1-Math.min(1,Math.max(0,(p.value-(compact ? .37 : .15))*(compact?5:8))))}]}));
 const typing=useAnimatedStyle(()=>({opacity:Math.max(0,Math.min(1,(p.value-.13)*14,(.37-p.value)*14))}));
 if(compact&&mode==='ONLINE')return <View testID="drive-live-scene"
  accessibilityLabel={m.t('Illustrative consultation conversation','محادثة توضيحية للاستشارة')}
  style={{paddingHorizontal:12,paddingTop:8,paddingBottom:12,gap:8,borderRadius:24,
   boxShadow:'0 12px 28px rgba(28, 17, 12, 0.28)'}}>
  <WorkshopGlass smoked radius={24}/>
  <View style={{flexDirection:m.row,alignItems:'center',gap:8,paddingBottom:8,borderBottomWidth:1,borderColor:'#FFF0DC35'}}>
   <View aria-hidden style={{width:30,height:30,borderRadius:15,backgroundColor:'#F1D3AE30',alignItems:'center',justifyContent:'center'}}>
    <Ionicons name="construct-outline" size={15} color="#F4D5AD"/>
   </View>
   <View style={{flex:1,minWidth:0}}>
    <Text style={{fontSize:13,lineHeight:17,color:'#FFF6E8',fontWeight:'700',textAlign:m.align}}>{m.t('Service advisor','مستشار الصيانة')}</Text>
    <Text style={{fontSize:10,lineHeight:14,color:'#F0D9BD',textAlign:m.align}}>{m.t('Consultation preview','معاينة الاستشارة')}</Text>
   </View>
   <Ionicons aria-hidden name="chatbubbles-outline" size={17} color="#F0D9BD"/>
  </View>
  <Animated.View style={[{alignSelf:m.ar?'flex-start':'flex-end',maxWidth:'94%',borderRadius:13,
   borderBottomLeftRadius:m.ar?3:13,borderBottomRightRadius:m.ar?13:3,flexDirection:m.row,alignItems:'flex-end',gap:6,
   paddingHorizontal:9,paddingVertical:6,backgroundColor:'#E8C49C'},first]}>
   <Text style={{flexShrink:1,fontSize:12,lineHeight:18,color:'#2A1B12',textAlign:m.align}}>{m.t('I hear a noise when braking.','بسمع صوت عند الفرملة.')}</Text>
   <Ionicons aria-hidden name="checkmark-done" size={14} color="#725037" style={{marginBottom:1}}/>
  </Animated.View>
  <View style={{alignSelf:m.ar?'flex-end':'flex-start',maxWidth:'94%'}}>
  <Animated.View style={[{borderRadius:13,
   borderBottomLeftRadius:m.ar?13:3,borderBottomRightRadius:m.ar?3:13,borderWidth:1,borderColor:'#FFF0DC42',
   paddingHorizontal:9,paddingVertical:5,backgroundColor:'#4D392EF5'},second]}>
   <Text style={{fontSize:12,lineHeight:18,color:'#FFF6E8',textAlign:m.align}}>{m.t('Tell us when it happens.','احكِ لنا متى بيظهر الصوت.')}</Text>
  </Animated.View>
  {!reduced&&<Animated.View aria-hidden pointerEvents="none" style={[{position:'absolute',top:0,left:m.ar?undefined:0,right:m.ar?0:undefined,
   paddingHorizontal:10,height:30,borderRadius:13,flexDirection:'row',alignItems:'center',gap:4,backgroundColor:'#4D392E'},typing]}>
   {[0,1,2].map(index=><View key={index} style={{width:4,height:4,borderRadius:2,backgroundColor:'#F0D9BD',opacity:.5+index*.2}}/>)}
  </Animated.View>}
  </View>
 </View>;
 return <View testID="drive-live-scene" accessibilityLabel={m.t(mode==='ONLINE'?'Illustrative consultation conversation':'Illustrative vehicle on real Nablus streets',mode==='ONLINE'?'محادثة توضيحية للاستشارة':'حركة سيارة توضيحية على شوارع نابلس')} style={{height:compact?undefined:mode==='ONLINE'?248:296,flex:compact?1:undefined,overflow:'hidden',backgroundColor:'#E8E1D5'}}>
 {mode!=='ONLINE'?<View pointerEvents="none" style={{flex:1}}><ServiceJourneyMap ar={m.ar} workshop={mode==='WORKSHOP'} paused={paused||!active} reduced={reduced}/></View>:<>
  <View style={{height:compact?35:47,backgroundColor:'#FBF9F2',borderBottomWidth:1,borderColor:'#D9D4C9',paddingHorizontal:14,flexDirection:m.row,alignItems:'center',gap:9}}><View style={{width:29,height:29,borderRadius:15,backgroundColor:'#E4D4BC',alignItems:'center',justifyContent:'center'}}><Ionicons name="construct-outline" size={15} color="#685038"/></View><View style={{flex:1}}><Text style={{fontSize:11,fontWeight:'600',color:'#40382D',textAlign:m.align}}>{m.t('Your mechanic consultation','استشارتك مع الميكانيكي')}</Text><Text style={{fontSize:8,lineHeight:15,color:'#766D60',textAlign:m.align}}>{m.t('How a consultation begins','كيف تبدأ الاستشارة')}</Text></View><Ionicons name="chatbubble-ellipses-outline" size={18} color="#806548"/></View>
  <View style={{paddingHorizontal:15,paddingTop:compact?5:12,gap:compact?5:10}}>
   <Animated.View style={[{alignSelf:m.ar?'flex-start':'flex-end',maxWidth:'85%',backgroundColor:'#E0E9DA',borderRadius:12,borderTopEndRadius:3,paddingHorizontal:11,paddingVertical:compact?4:8,boxShadow:'0px 1px 2px #00000015'},first]}><Text style={{fontSize:compact?10:11,lineHeight:compact?15:19,color:'#26362D',textAlign:m.align}}>{m.t('I hear a sound when braking. What details should I include?','أسمع صوتًا عند الفرملة. ما التفاصيل المطلوبة؟')}</Text><View style={{alignItems:m.ar?'flex-start':'flex-end'}}><Ionicons name="checkmark-done" size={12} color="#7B897C"/></View></Animated.View>
   <Animated.View style={[{alignSelf:m.ar?'flex-end':'flex-start',maxWidth:'88%',backgroundColor:'#FFFDF7',borderRadius:12,borderTopStartRadius:3,paddingHorizontal:11,paddingVertical:compact?4:8,boxShadow:'0px 1px 2px #00000015'},second]}><Text style={{fontSize:compact?10:11,lineHeight:compact?15:19,color:'#3D3D35',textAlign:m.align}}>{m.t('Describe when it happens and your car details in the consultation request.','اذكر متى يظهر الصوت وتفاصيل السيارة في طلب الاستشارة.')}</Text></Animated.View>
  </View>
  {!compact&&<View pointerEvents="none" style={{position:'absolute',bottom:31,left:14,right:14,flexDirection:m.row,alignItems:'center',gap:7}}><Ionicons name="information-circle-outline" size={11} color="#756D60"/><Text style={{flex:1,fontSize:8,lineHeight:15,color:'#756D60',textAlign:m.align}}>{m.t('Illustrative conversation · Request-based service','رسائل توضيحية — الطلب لا يبدأ محادثة فورية.')}</Text></View>}
 </>}
 </View>;
}
