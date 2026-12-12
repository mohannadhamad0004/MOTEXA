import {useCallback,useEffect,useState} from 'react';
import {View} from 'react-native';
import {Ionicons,MaterialCommunityIcons} from '@expo/vector-icons';
import Svg,{Path,Circle} from 'react-native-svg';
import Animated,{cancelAnimation,Easing,ReduceMotion,runOnJS,useAnimatedReaction,useAnimatedStyle,useSharedValue,withTiming} from 'react-native-reanimated';
import {Gesture,GestureDetector,GestureHandlerRootView} from 'react-native-gesture-handler';
import {Text,useReducedMotion} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import Pressable from './MotionPressable';

type Props={from:string;to:string;online:boolean;steps:readonly string[];paused?:boolean};
function position(p:number){
 'worklet';
 if(p<=.285)return{x:20+74*p/.285,y:48,angle:0};
 if(p>=.54)return{x:160+120*(p-.54)/.46,y:24,angle:0};
 const t=(p-.285)/.255,u=1-t,x=u*u*u*94+3*u*u*t*124+3*u*t*t*124+t*t*t*160,y=u*u*u*48+3*u*u*t*48+3*u*t*t*24+t*t*t*24;
 const dx=3*u*u*30+3*t*t*36,dy=-144*u*t;
 return{x,y,angle:Math.atan2(dy,dx)*180/Math.PI};
}

/** Interactive explanation only. Its progress is local UI state, never a GPS fix or request status. */
export default function OwnerServiceRoute({from,to,online,steps,paused=false}:Props){
 const m=useMechanicTheme(),reduced=useReducedMotion(),progress=useSharedValue(0),start=useSharedValue(0),width=useSharedValue(300),[step,setStep]=useState(0),direction=m.ar?-1:1;
 const move=useCallback((value:number)=>{cancelAnimation(progress);progress.set(withTiming(value,{duration:reduced||paused?0:650,easing:Easing.inOut(Easing.cubic),reduceMotion:ReduceMotion.System}));},[progress,reduced,paused]);
 const replay=useCallback(()=>{cancelAnimation(progress);progress.set(0);progress.set(withTiming(1,{duration:reduced||paused?0:1700,easing:Easing.inOut(Easing.cubic),reduceMotion:ReduceMotion.System}));},[progress,reduced,paused]);
 useEffect(()=>{replay();return()=>cancelAnimation(progress);},[progress,replay]);
 useAnimatedReaction(()=>Math.min(2,Math.floor(progress.get()*3)),(next,previous)=>{if(next!==previous)runOnJS(setStep)(next);});
 const drag=Gesture.Pan().activeOffsetX([-8,8]).failOffsetY([-14,14]).onBegin(()=>{cancelAnimation(progress);start.set(progress.get());}).onUpdate(e=>{progress.set(Math.max(0,Math.min(1,start.get()+e.translationX*direction/(width.get()*.87))));});
 const carStyle=useAnimatedStyle(()=>{const p=position(online?0:progress.get());return{transform:[{translateX:p.x*width.get()/300-17},{translateY:p.y-17},{rotate:p.angle+'deg'}]};});
 const signalStyle=useAnimatedStyle(()=>{const p=position(progress.get());return{transform:[{translateX:p.x*width.get()/300-4},{translateY:p.y-4}],opacity:online?1:0};});
 return <View testID="owner-service-route" style={{gap:8}}>
  <View style={{flexDirection:m.row,alignItems:'center',gap:10}}><Text style={{flex:1,fontSize:10,lineHeight:20,color:m.bronze,letterSpacing:m.ar?0:1,textAlign:m.align}}>{m.t('EXPLORE YOUR SERVICE ROUTE','استكشف مسار الخدمة')}</Text><Pressable testID="service-route-replay" focusVisibleOnly accessibilityRole="button" accessibilityLabel={m.t('Replay service route','إعادة عرض مسار الخدمة')} onPress={replay} style={{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}}><Ionicons name="refresh-outline" size={20} color={m.bronze}/></Pressable></View>
  <View style={{flexDirection:m.row,justifyContent:'space-between',gap:14}}><Text style={{flex:1,fontSize:11,lineHeight:23,color:m.muted,textAlign:m.align}}>{from}</Text><Text style={{flex:1,fontSize:11,lineHeight:23,color:m.ink,fontWeight:'600',textAlign:m.ar?'left':'right'}}>{to}</Text></View>
  <GestureHandlerRootView style={{height:76}}><GestureDetector gesture={drag} touchAction="pan-y"><Animated.View testID="service-route-track" onLayout={e=>width.set(e.nativeEvent.layout.width)} style={{height:76,transform:m.ar?[{scaleX:-1}]:undefined}}>
   <Svg pointerEvents="none" width="100%" height="76" viewBox="0 0 300 76" preserveAspectRatio="none"><Path d="M20 48 H94 C124 48 124 24 160 24 H280" fill="none" stroke={m.border} strokeWidth={online?2:13}/><Path d="M20 48 H94 C124 48 124 24 160 24 H280" fill="none" stroke={m.bronze} strokeWidth={1.3} strokeDasharray={online?'2 7':'6 8'}/><Circle cx={20} cy={48} r={3} fill={m.surface} stroke={m.bronze} strokeWidth={1.5}/><Circle cx={280} cy={24} r={5} fill={m.surface} stroke={m.bronze} strokeWidth={1.5}/><Circle cx={280} cy={24} r={2} fill={m.bronze}/></Svg>
   <Animated.View testID="service-route-car" pointerEvents="none" accessible={false} style={[{position:'absolute',left:0,top:0,width:34,height:34,borderRadius:11,alignItems:'center',justifyContent:'center',backgroundColor:m.surface,borderWidth:1,borderColor:m.bronze,boxShadow:'0px 3px 8px rgba(50,30,15,.12)'},carStyle]}><MaterialCommunityIcons name="car-side" size={26} color={m.bronze}/></Animated.View>
   {online&&<Animated.View testID="service-route-signal" pointerEvents="none" style={[{position:'absolute',left:0,top:0,width:8,height:8,borderRadius:4,backgroundColor:m.bronze},signalStyle]}/>}
  </Animated.View></GestureDetector></GestureHandlerRootView>
  <View style={{flexDirection:m.row,gap:7}}>{steps.map((label,i)=><Pressable key={label} testID={'service-route-stop-'+i} focusVisibleOnly accessibilityRole="button" accessibilityLabel={m.t('Explore route step '+(i+1)+': ','استكشاف الخطوة '+(i+1)+': ')+label} accessibilityState={{selected:step===i}} aria-pressed={step===i} onPress={()=>move([0,.5,1][i])} style={{flex:1,paddingVertical:9,paddingHorizontal:5,borderTopWidth:2,borderColor:step===i?m.bronze:m.border,gap:4,minHeight:64}}><Text style={{fontSize:9,lineHeight:17,color:step===i?m.bronze:m.inactive}}>{'0'+(i+1)}</Text><Text style={{fontSize:11,lineHeight:21,fontWeight:step===i?'600':'400',color:step===i?m.ink:m.muted,textAlign:m.align}}>{label}</Text></Pressable>)}</View>
  <Text style={{fontSize:10,lineHeight:21,color:m.muted,textAlign:m.align}}>{online?m.t('Explore the connection. Your car stays where it is.','استكشف الاتصال؛ تبقى سيارتك في مكانها.'):m.t('Drag the car or tap a step · Service illustration','اسحب السيارة أو اضغط على محطة · مسار توضيحي')}</Text>
 </View>;
}
