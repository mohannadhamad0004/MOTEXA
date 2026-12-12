import {useState,type ReactNode} from 'react';
import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import Animated,{FadeInDown,ReduceMotion,runOnJS} from 'react-native-reanimated';
import {Gesture,GestureDetector,GestureHandlerRootView} from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import {Text,useReducedMotion} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import Pressable from './MotionPressable';
import OwnerMechanicPhotoHero from './OwnerMechanicPhotoHero';
import OwnerDriveModeScene from './OwnerDriveModeScene';
import {driveModes,resolveDriveMode} from './OwnerMechanicLanding';
import type {OwnerVehicle} from './OwnerTypes';

type Props={tools?:ReactNode;vehicle?:string;car?:OwnerVehicle;initialMode?:string;selectionReady:boolean;paused:boolean;busy?:boolean;onChangeVehicle?:()=>void;onModeChange:(mode:string)=>void;onChoose:(mode:string)=>void};
const routes=[
 {mode:driveModes[1],title:'To the workshop',titleAr:'إلى الورشة',detail:'Choose the expertise. Drive to it.',detailAr:'اختر الخبرة، وانطلق إليها.'},
 {mode:driveModes[0],title:'Care at your car',titleAr:'العناية عند سيارتك',detail:'The mechanic comes to your location.',detailAr:'الميكانيكي يأتي إلى موقعك.'},
 {mode:driveModes[2],title:'Advice from a distance',titleAr:'استشارة عن بُعد',detail:'Understand before your next move.',detailAr:'افهم المشكلة قبل خطوتك التالية.'},
];

/** Three equal editorial choices. A scene is disclosed only after an explicit service selection. */
export default function OwnerMechanicEditorialLanding({car,vehicle,initialMode,selectionReady,busy=false,paused,onChangeVehicle,onModeChange}:Props){
 const m=useMechanicTheme(),reduced=useReducedMotion(),current=resolveDriveMode(initialMode),index=routes.findIndex(r=>r.mode.key===current.key),[dragging,setDragging]=useState(false);
 const select=(i:number)=>{if(busy||i<0||i>2)return;onModeChange(routes[i].mode.key);void Haptics.selectionAsync().catch(()=>{});};
 const swipe=Gesture.Pan().activeOffsetX([-24,24]).failOffsetY([-16,16]).onBegin(()=>runOnJS(setDragging)(true)).onFinalize(()=>runOnJS(setDragging)(false)).onEnd(e=>{if(Math.abs(e.translationX)>35)runOnJS(select)(index+(e.translationX*(m.ar?-1:1)<0?1:-1));});
 return <View testID="owner-service-modes" style={{gap:23,paddingBottom:15}}>
  <OwnerMechanicPhotoHero car={car} vehicle={vehicle} busy={busy} onChangeVehicle={onChangeVehicle}/>
  <View style={{gap:11}}>
   <View style={{flexDirection:m.row,alignItems:'center',gap:12}}><Text style={{fontSize:10,lineHeight:22,color:m.bronze,letterSpacing:m.ar?0:1.5}}>{m.t('CHOOSE YOUR SERVICE ROUTE','اختر مسار العناية')}</Text><View style={{flex:1,height:1,backgroundColor:m.border}}/><Text style={{fontSize:10,color:m.muted,fontVariant:['tabular-nums']}}>03</Text></View>
   <View testID="drive-mode-picker" accessibilityRole="tablist" accessibilityLabel={m.t('Service routes','مسارات الخدمة')} aria-orientation="vertical">
    {routes.map((r,i)=>{const active=selectionReady&&r.mode.key===current.key;return <Pressable testID={'choose-service-'+r.mode.key.toLowerCase()} focusVisibleOnly key={r.mode.key} accessibilityRole="tab" accessibilityLabel={m.t(r.mode.label,r.mode.labelAr)} accessibilityState={{selected:active,disabled:busy}} aria-selected={active} aria-pressed={active} disabled={busy} onPress={()=>select(i)} style={{minHeight:106,flexDirection:m.row,alignItems:'center',gap:13,paddingVertical:16,paddingHorizontal:7,borderBottomWidth:1,borderColor:m.border}}>
     <View pointerEvents="none" style={{position:'absolute',top:17,bottom:17,width:2,[m.ar?'right':'left']:0,backgroundColor:active?m.bronze:'transparent'}}/>
     <View style={{width:43,gap:8,alignItems:'center'}}><Text style={{fontSize:10,lineHeight:18,color:active?m.bronze:m.muted,fontVariant:['tabular-nums']}}>{'0'+(i+1)}</Text><Ionicons name={r.mode.icon} size={24} color={active?m.bronze:m.muted}/></View>
     <View style={{flex:1,minWidth:0,gap:3}}><Text style={{fontSize:m.ar?18:19,lineHeight:30,fontWeight:active?'600':'400',color:m.ink,textAlign:m.align}}>{m.t(r.title,r.titleAr)}</Text><Text style={{fontSize:11,lineHeight:23,color:m.muted,textAlign:m.align}}>{m.t(r.detail,r.detailAr)}</Text></View>
     <View style={{width:29,height:29,borderRadius:15,borderWidth:active?1:0,borderColor:m.bronze,alignItems:'center',justifyContent:'center'}}><Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={17} color={active?m.bronze:m.muted}/></View>
    </Pressable>;})}
   </View>
  </View>
  {selectionReady&&<Animated.View testID="drive-selected-details" key={current.key} entering={reduced?undefined:FadeInDown.duration(300).reduceMotion(ReduceMotion.System)} style={{gap:16}}>
   <GestureHandlerRootView><GestureDetector gesture={swipe} touchAction="pan-y"><View testID="drive-swipe-control"><View testID={'drive-scene-'+current.key.toLowerCase()}>
    {current.key==='ONLINE'?<View testID="drive-consultation-summary" style={{minHeight:200,borderRadius:20,borderWidth:1,borderColor:m.border,backgroundColor:m.surface,padding:22,gap:13}}><View style={{flexDirection:m.row,alignItems:'center',gap:10}}><Ionicons name="headset-outline" color={m.bronze} size={23}/><Text style={{fontSize:10,lineHeight:20,color:m.bronze,letterSpacing:m.ar?0:1.2}}>{m.t('EXPERT ADVICE, CONNECTED','خبرة تساعدك على الفهم')}</Text></View><Text style={{fontFamily:m.ar?'CustomerEditorialArabic':'MechanicEditorial',fontSize:m.ar?24:29,lineHeight:39,color:m.ink,textAlign:m.align}}>{m.t('Clarity before the next mile.','فهم أوضح، قبل خطوتك التالية.')}</Text><Text style={{fontSize:12,lineHeight:25,color:m.muted,textAlign:m.align}}>{m.t('Describe what you notice. Choose a mechanic who offers online advice.','صف ما لاحظته، واختر ميكانيكيًا يقدم الاستشارة عن بُعد.')}</Text></View>:<OwnerDriveModeScene mode={current.key} paused={paused||dragging}/>}
   </View></View></GestureDetector></GestureHandlerRootView>
   <View testID="drive-mode-description" accessibilityLiveRegion="polite" style={{gap:15}}><Text style={{fontSize:12,lineHeight:25,color:m.muted,textAlign:m.align}}>{m.t(current.body,current.bodyAr)}</Text><View testID="drive-mode-timeline" style={{flexDirection:m.row,gap:9}}>{(m.ar?current.stepsAr:current.steps).map((step,i)=><View key={step} style={{flex:1,borderTopWidth:1,borderColor:m.bronze,paddingTop:10,gap:5}}><Text style={{fontSize:10,lineHeight:20,color:m.bronze,fontVariant:['tabular-nums']}}>{'0'+(i+1)}</Text><Text style={{fontSize:11,lineHeight:22,color:m.ink,textAlign:m.align}}>{step}</Text></View>)}</View></View>
  </Animated.View>}
 </View>;
}
