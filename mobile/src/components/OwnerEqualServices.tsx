import {useCallback,useRef,useState} from 'react';
import {View,useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Image} from 'expo-image';
import {LinearGradient} from 'expo-linear-gradient';
import {Ionicons} from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated,{Extrapolation,interpolate,runOnJS,useAnimatedReaction,useAnimatedStyle,useDerivedValue,useSharedValue,withTiming} from 'react-native-reanimated';
import {Text,useReducedMotion} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import {useOwnerMotion} from './OwnerMotion';
import {OwnerEditorial} from './CustomerType';
import Pressable from './MotionPressable';

type Service='mechanic'|'parts'|'towing'|'ai';
type Props={onOpen:(key:Service)=>void;onRequests?:()=>void};
const shots=[
 {key:'mechanic',en:'Mechanics',ar:'الميكانيكي',body:'Workshop · At your car · Online advice',arabic:'ورشة · لموقعك · استشارة',image:require('../../assets/images/owner-workshop-podrez.jpg')},
 {key:'parts',en:'Spare parts',ar:'قطع الغيار',body:'The right part for your next mile.',arabic:'القطعة المناسبة لطريقك القادم.',image:require('../../assets/images/department-tires-tuccera.jpg')},
 {key:'towing',en:'Towing',ar:'الونشات',body:'A way forward when your car stops.',arabic:'عونك عندما تتوقف سيارتك.',image:require('../../assets/images/department-towing-jonathan.jpg')},
 {key:'ai',en:'AI assistance',ar:'المساعد الذكي',body:'Preliminary guidance for your car.',arabic:'إرشاد أولي لفهم أعراض سيارتك.',image:require('../../assets/images/owner-diagnostics.jpg')},
] as const;

/** Equal photographic entrances. Scroll drives reveal/parallax; shimmer runs once, never loops. */
export default function OwnerEqualServices({onOpen,onRequests}:Props){
 const m=useMechanicTheme(),[opening,setOpening]=useState(false);
 const open=useCallback((key:Service)=>{setOpening(true);onOpen(key);},[onOpen]);
 return <View testID="owner-quick-help" style={{marginTop:-30,zIndex:3,paddingTop:25,paddingHorizontal:2,gap:20,paddingBottom:12}}>
  <View style={{padding:17,borderRadius:23,borderWidth:1,borderColor:m.border,backgroundColor:m.surface,gap:8}}>
   <View style={{flexDirection:m.row,alignItems:'center',gap:14}}><Text style={{fontFamily:'MechanicEditorial',fontSize:17,letterSpacing:3,color:m.ink}}>MOTEXA</Text><View style={{flex:1,height:1,backgroundColor:m.border}}/><Text style={{fontSize:9,lineHeight:20,color:m.bronze}}>{m.t('YOUR NEXT MOVE','خطوتك القادمة')}</Text></View>
   <OwnerEditorial style={{fontSize:m.ar?24:34,lineHeight:m.ar?40:46}}>{m.t('Care, in every direction.','العناية تبدأ من هنا.')}</OwnerEditorial>
   <Text style={{fontSize:12,lineHeight:24,color:m.muted,textAlign:m.align}}>{m.t('Choose the service that belongs to your journey.','اختر الخدمة المناسبة لرحلتك مع سيارتك.')}</Text>
  </View>
  {shots.map((shot,index)=><ServiceScene key={shot.key} shot={shot} index={index} disabled={opening} onStart={()=>setOpening(true)} onOpen={open}/>)}
  {!!onRequests&&<Pressable accessibilityRole="button" accessibilityLabel={m.t('Quick track requests','متابعة الطلبات سريعًا')} onPress={onRequests} style={{minHeight:60,flexDirection:m.row,alignItems:'center',gap:12,paddingHorizontal:15,borderTopWidth:1,borderColor:m.border}}><Ionicons name="navigate-outline" size={19} color={m.bronze}/><Text style={{flex:1,fontSize:13,lineHeight:24,color:m.ink,textAlign:m.align}}>{m.t('Continue your service journey','تابع رحلة العناية بسيارتك')}</Text><Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={18} color={m.bronze}/></Pressable>}
 </View>;
}

function ServiceScene({shot,index,disabled,onStart,onOpen}:{shot:typeof shots[number];index:number;disabled:boolean;onStart:()=>void;onOpen:(key:Service)=>void}){
 const m=useMechanicTheme(),reduced=useReducedMotion(),{scroll}=useOwnerMotion(),{height:screenHeight}=useWindowDimensions(),insets=useSafeAreaInsets();
 const host=useRef<View>(null),origin=useSharedValue(100000),measured=useSharedValue(false),pressed=useSharedValue(1),exit=useSharedValue(0),shimmer=useSharedValue(0),spent=useSharedValue(false),opening=useRef(false);
 const height=336,ready=shot.key==='mechanic';
 const measure=useCallback(()=>host.current?.measureInWindow((_x,y)=>{origin.set(y+scroll.get()-insets.top);measured.set(true);}),[origin,scroll,insets.top,measured]);
 const entry=useDerivedValue(()=>reduced?1:measured.get()?interpolate(scroll.get()+screenHeight-120-origin.get(),[0,220],[0,1],Extrapolation.CLAMP):0);
 useAnimatedReaction(()=>entry.get()>.35,(visible)=>{if(visible&&!spent.get()&&!reduced){spent.set(true);shimmer.set(withTiming(1,{duration:1050}));}});
 const frame=useAnimatedStyle(()=>({opacity:reduced?1:interpolate(entry.get(),[0,1],[.3,1]),transform:[{translateY:reduced?0:(1-entry.get())*36},{scale:pressed.get()}]}));
 const photo=useAnimatedStyle(()=>({transform:[{translateY:reduced?0:interpolate(scroll.get()-origin.get(),[-screenHeight,height],[-18,18],Extrapolation.CLAMP)},{scale:1+exit.get()*.045}]}));
 const departure=useAnimatedStyle(()=>({opacity:1-exit.get()*.85}));
 const underline=useAnimatedStyle(()=>({width:48*entry.get()}));
 const shine=useAnimatedStyle(()=>({opacity:reduced?0:Math.sin(shimmer.get()*Math.PI)*.16,transform:[{translateX:interpolate(shimmer.get(),[0,1],[-500,550])},{rotate:'18deg'}]}));
 function navigate(){if(opening.current||disabled)return;opening.current=true;onStart();void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(()=>{});if(reduced){onOpen(shot.key);return;}exit.set(withTiming(1,{duration:180},finished=>{if(finished)runOnJS(onOpen)(shot.key);}));}
 return <View ref={host} collapsable={false} onLayout={measure} testID={'service-slot-'+shot.key} style={{height}}>
  <Animated.View testID={'service-reveal-'+shot.key} style={[{flex:1},frame]}>
   <Pressable focusVisibleOnly testID={'console-'+shot.key} accessibilityRole="button" accessibilityLabel={m.t(shot.en,shot.ar)} accessibilityHint={ready?m.t('Choose your existing mechanic service','اختر طريقة خدمة الميكانيكي'):m.t('Coming soon. Opens service information only.','قريبًا. يعرض معلومات الخدمة فقط.')} disabled={disabled} onPress={navigate} onPressIn={()=>pressed.set(withTiming(reduced?1:.982,{duration:100}))} onPressOut={()=>pressed.set(withTiming(1,{duration:160}))} style={{flex:1,borderRadius:26,overflow:'hidden',backgroundColor:m.surface,borderWidth:1,borderColor:m.border}}>
    <Animated.View testID={'service-departure-'+shot.key} style={[{position:'absolute',inset:0},departure]}>
     <Animated.View testID={'service-image-'+shot.key} style={[{position:'absolute',left:0,right:0,top:-20,bottom:-20},photo]}><Image accessible={false} source={shot.image} contentFit="cover" transition={0} style={{position:'absolute',inset:0,opacity:ready?1:.8}}/></Animated.View>
     <View pointerEvents="none" style={{position:'absolute',inset:0,backgroundColor:'#9A683222'}}/>
     <LinearGradient pointerEvents="none" colors={['#100E0CE8','#100E0C16','#100E0C9C','#100E0CF5']} locations={[0,.28,.59,1]} style={{position:'absolute',inset:0}}/>
     <Animated.View pointerEvents="none" testID={'service-shimmer-'+shot.key} style={[{position:'absolute',top:-50,bottom:-50,width:100},shine]}><LinearGradient colors={['#FFFFFF00','#FFFFFF','#FFFFFF00']} start={{x:0,y:0}} end={{x:1,y:0}} style={{flex:1}}/></Animated.View>
     <View style={{position:'absolute',top:19,left:21,right:21,flexDirection:m.row,justifyContent:'space-between',alignItems:'center',gap:14}}>
      <Text testID={'service-index-'+shot.key} style={{fontSize:11,lineHeight:23,letterSpacing:2,color:'#FFF5EA'}}>{'0'+(index+1)}</Text>
      <View testID={'service-state-'+shot.key} style={{paddingHorizontal:11,paddingVertical:3,borderRadius:15,borderWidth:1,borderColor:'#E5C49A88',backgroundColor:'#17100C88'}}><Text style={{fontSize:10,lineHeight:20,color:'#FFF5EA'}}>{ready?m.t('Explore service','اكتشف الخدمة'):m.t('Coming soon','قريبًا')}</Text></View>
     </View>
     <View style={{position:'absolute',bottom:24,left:21,right:21,flexDirection:m.row,alignItems:'flex-end',gap:14}}>
      <View style={{flex:1,minWidth:0,gap:10}}><Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.75} style={{fontSize:m.ar?26:29,lineHeight:42,fontWeight:'600',color:'#FFF5EA',textAlign:m.align}}>{m.t(shot.en,shot.ar)}</Text><View style={{height:1,alignItems:m.ar?'flex-end':'flex-start'}}><Animated.View testID={'service-line-'+shot.key} style={[{height:1,backgroundColor:'#E0A36F'},underline]}/></View><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} style={{fontSize:12,lineHeight:24,color:'#FFF5EA',textAlign:m.align}}>{m.t(shot.body,shot.arabic)}</Text></View>
      <View testID={'service-arrow-'+shot.key} style={{width:44,height:44,borderRadius:22,borderWidth:1,borderColor:'#E5C49A99',backgroundColor:'#17100C80',alignItems:'center',justifyContent:'center'}}><Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={20} color="#FFF5EA"/></View>
     </View>
    </Animated.View>
   </Pressable>
  </Animated.View>
 </View>;
}
