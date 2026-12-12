import {useEffect,type ReactNode} from 'react';
import {View,useWindowDimensions} from 'react-native';
import {Image} from 'expo-image';
import {LinearGradient} from 'expo-linear-gradient';
import {Ionicons} from '@expo/vector-icons';
import Animated,{Easing,FadeInLeft,FadeInRight,FadeOut,ReduceMotion,runOnJS,useAnimatedStyle,useSharedValue,withDelay,withTiming} from 'react-native-reanimated';
import {Gesture,GestureDetector,GestureHandlerRootView} from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import {Text,useReducedMotion} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import Pressable from './MotionPressable';
import OwnerReferenceCar from './OwnerReferenceCar';
import OwnerVehiclePhoto from './OwnerVehiclePhoto';
import {ownerReferencePhotography} from './OwnerReferencePhotography';
import {ownerHomeMedia} from './owner-home-media';
import {driveModes,resolveDriveMode} from './OwnerMechanicLanding';
import OwnerDriveModeScene from './OwnerDriveModeScene';
import type {OwnerVehicle} from './OwnerTypes';

type Props={tools?:ReactNode;vehicle?:string;car?:OwnerVehicle;initialMode?:string;paused:boolean;busy?:boolean;onChangeVehicle?:()=>void;onModeChange:(mode:string)=>void;onChoose:(mode:string)=>void};
const stage={canvas:'#17130F',ink:'#FFF5EA',muted:'#D0BFAD',gold:'#DAB58A',rule:'#DAB58A3D'};

/** One continuous customer service stage; navigation is delegated to the existing workspace. */
export default function OwnerMechanicCockpitLanding({vehicle,car,initialMode,paused,busy=false,onChangeVehicle,onModeChange}:Props){
 const m=useMechanicTheme(),reduced=useReducedMotion(),{height,fontScale}=useWindowDimensions(),compact=height<800&&fontScale<1.3,current=resolveDriveMode(initialMode),index=driveModes.indexOf(current),width=useSharedValue(0),indicator=useSharedValue(m.ar?2-index:index),swiping=useSharedValue(0),line=useSharedValue(1),angle=useSharedValue(index);
 const reference=car?ownerReferencePhotography(car):null,uploaded=!!(car?.photoDataUri||car?.photoUpdatedAt);
 useEffect(()=>{const config={duration:reduced?0:350,easing:Easing.out(Easing.cubic),reduceMotion:ReduceMotion.System};indicator.set(withTiming(m.ar?2-index:index,config));angle.set(withTiming(index,config));line.set(reduced?1:0);line.set(withTiming(1,{duration:reduced?0:650,reduceMotion:ReduceMotion.System}));},[index,m.ar,reduced,indicator,angle,line]);
 const indicatorStyle=useAnimatedStyle(()=>({width:Math.max(0,(width.value-8)/3),transform:[{translateX:indicator.value*Math.max(0,(width.value-8)/3)}]}));
 const carStyle=useAnimatedStyle(()=>({transform:[{translateX:reduced?0:(angle.value-1)*(m.ar?-8:8)}]}));
 const timelineStyle=useAnimatedStyle(()=>({transform:[{scaleX:line.value}],transformOrigin:m.ar?'right center':'left center'}));
 const select=(i:number)=>{if(busy||i<0||i>2||i===index)return;onModeChange(driveModes[i].key);void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(()=>{});};
 const swipe=Gesture.Pan().activeOffsetX([-24,24]).failOffsetY([-16,16]).onEnd(e=>{if(Math.abs(e.translationX)>35){swiping.set(1);swiping.set(withDelay(250,withTiming(0,{duration:0}),ReduceMotion.Never));runOnJS(select)(index+(e.translationX*(m.ar?-1:1)<0?1:-1));}});
 const entering=reduced?undefined:(m.ar?FadeInLeft:FadeInRight).duration(350).reduceMotion(ReduceMotion.System);
 return <View testID="owner-service-modes" style={{gap:20,paddingBottom:8}}>
  <View testID="drive-continuous-stage" style={{marginHorizontal:-18,backgroundColor:stage.canvas,borderBottomLeftRadius:27,borderBottomRightRadius:27,overflow:'hidden'}}>
   <View testID="drive-hero" style={{paddingTop:compact?15:21,paddingHorizontal:24}}>
    <View style={{flexDirection:m.row,alignItems:'center',gap:12}}><Text style={{fontSize:10,lineHeight:19,letterSpacing:m.ar?0:1.9,color:stage.gold}}>{m.t('01 / CHOOSE YOUR CARE','01 / اختر طريقة العناية')}</Text><View style={{height:1,backgroundColor:stage.rule,flex:1}}/><Text style={{fontSize:10,lineHeight:19,color:stage.muted,fontVariant:['tabular-nums']}}>{'0'+(index+1)+' / 03'}</Text></View>
    <Text accessibilityRole="header" style={{paddingTop:7,fontFamily:m.ar?'CustomerEditorialArabic':'MechanicEditorial',fontSize:m.ar?(compact?24:29):(compact?29:36),lineHeight:m.ar?(compact?38:45):(compact?35:42),color:stage.ink,textAlign:m.align}}>{m.t('Back to your best drive.','لتعود سيارتك بأفضل حال.')}</Text>
   </View>
   <View style={{height:compact?119:158,position:'relative',marginTop:1}}>
    <LinearGradient pointerEvents="none" colors={['#17130F','#85603929','#17130F']} locations={[0,.6,1]} start={{x:0,y:0}} end={{x:1,y:1}} style={{position:'absolute',inset:0}}/>
    <View pointerEvents="none" style={{position:'absolute',height:1,left:28,right:28,bottom:10,backgroundColor:stage.rule}}/>
    <Animated.View style={[{position:'absolute',inset:0,paddingHorizontal:12,paddingBottom:5},carStyle]}>{uploaded&&car?<OwnerVehiclePhoto key={car.id+'-'+car.photoUpdatedAt} vehicle={car} height={compact?114:153}/>:reference&&car?<OwnerReferenceCar make={car.make} source={reference.source}/>:<Image testID="drive-reference-car" source={ownerHomeMedia.exterior.source} contentFit="contain" transition={0} style={{height:'100%',width:'100%'}}/>}</Animated.View>
   </View>
   <View style={{flexDirection:m.row,alignItems:'center',gap:9,paddingHorizontal:23,minHeight:44,paddingBottom:5}}><View style={{flex:1,minWidth:0}}><Text numberOfLines={1} style={{fontSize:12,lineHeight:23,color:stage.ink,textAlign:m.align}}>{vehicle||m.t('Your service vehicle','سيارتك للخدمة')}</Text><Text style={{fontSize:9,lineHeight:16,color:stage.muted,textAlign:m.align}}>{uploaded?m.t('Your uploaded photograph','صورتك المرفوعة'):m.t('Reference photograph','صورة مرجعية')}</Text></View>{onChangeVehicle&&<Pressable testID="drive-change-vehicle" focusVisibleOnly accessibilityRole="button" accessibilityLabel={m.t('Change request vehicle','تغيير سيارة الطلب')} disabled={busy} onPress={onChangeVehicle} style={{minWidth:68,minHeight:44,flexDirection:m.row,alignItems:'center',justifyContent:'flex-end',gap:6}}><Text style={{fontSize:11,color:stage.gold}}>{m.t('Change','تغيير')}</Text><Ionicons name="swap-horizontal-outline" size={18} color={stage.gold}/></Pressable>}</View>
   <GestureHandlerRootView><GestureDetector gesture={swipe} touchAction="pan-y"><View testID="drive-swipe-control">
    <View style={{paddingHorizontal:18,paddingTop:7,paddingBottom:12}}>
     <View testID="drive-mode-picker" accessibilityRole="tablist" accessibilityLabel={m.t('Drive mode','طريقة خدمة السيارة')} onLayout={e=>width.set(e.nativeEvent.layout.width)} style={{position:'relative',flexDirection:m.row,padding:4,borderRadius:19,borderWidth:1,borderColor:stage.rule,backgroundColor:'#282018'}}>
      <Animated.View testID="drive-mode-indicator" pointerEvents="none" style={[{position:'absolute',top:4,bottom:4,left:4,borderRadius:15,backgroundColor:'#DAB58A',borderWidth:1,borderColor:'#F3D8B5'},indicatorStyle]}/>
      {driveModes.map((mode,i)=><Pressable focusVisibleOnly testID={'choose-service-'+mode.key.toLowerCase()} key={mode.key} accessibilityRole="tab" accessibilityLabel={m.t(mode.label,mode.labelAr)} accessibilityState={{selected:index===i,disabled:busy}} aria-selected={index===i} aria-pressed={index===i} disabled={busy} onPress={()=>{if(swiping.get()===0)select(i);}} style={{flex:1,minWidth:0,minHeight:69,alignItems:'center',justifyContent:'center',paddingHorizontal:3,paddingVertical:9,gap:6}}><Ionicons name={mode.icon} size={22} color={i===index?'#2B2117':stage.gold}/><Text style={{fontSize:11,lineHeight:20,color:i===index?'#2B2117':stage.ink,fontWeight:i===index?'600':'400',textAlign:'center'}}>{m.t(mode.en,mode.ar)}</Text></Pressable>)}
     </View>
    </View>
    <View style={{height:200,overflow:'hidden'}}><Animated.View testID={'drive-scene-'+current.key.toLowerCase()} key={current.key} entering={entering} exiting={reduced?undefined:FadeOut.duration(350).reduceMotion(ReduceMotion.System)} style={{position:'absolute',inset:0}}><OwnerDriveModeScene mode={current.key} paused={paused} embedded/></Animated.View></View>
   </View></GestureDetector></GestureHandlerRootView>
  </View>
  <View testID="drive-mode-description" accessibilityLiveRegion="polite" style={{gap:14}}>
   <View style={{flexDirection:m.row,alignItems:'center',gap:9}}><Ionicons name={current.icon} color={m.bronze} size={19}/><Text style={{flex:1,color:m.ink,fontSize:18,lineHeight:29,fontWeight:'600',textAlign:m.align}}>{m.t(current.label,current.labelAr)}</Text><Text style={{color:m.bronze,fontSize:10,fontVariant:['tabular-nums']}}>{'0'+(index+1)}</Text></View>
   <Text style={{fontSize:12,lineHeight:24,color:m.muted,textAlign:m.align}}>{m.t(current.body,current.bodyAr)}</Text>
   <View testID="drive-mode-timeline" style={{paddingTop:3}}><View pointerEvents="none" style={{position:'absolute',top:13,left:12,right:12,height:1,backgroundColor:m.border}}><Animated.View testID="drive-timeline-line" style={[{height:1,backgroundColor:m.bronze},timelineStyle]}/></View><View style={{flexDirection:m.row,gap:10}}>{(m.ar?current.stepsAr:current.steps).map((step,i)=><View key={step} style={{flex:1,gap:8}}><View style={{width:22,height:22,borderRadius:11,borderWidth:1,borderColor:m.bronze,backgroundColor:m.canvas,alignItems:'center',justifyContent:'center',alignSelf:m.ar?'flex-end':'flex-start'}}><Text style={{fontSize:10,color:m.bronze}}>{i+1}</Text></View><Text style={{fontSize:11,lineHeight:21,color:m.ink,textAlign:m.align}}>{step}</Text></View>)}</View></View>
  </View>
 </View>;
}
