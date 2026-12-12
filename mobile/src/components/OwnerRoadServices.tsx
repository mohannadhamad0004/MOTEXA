import {useCallback,useRef,useState} from 'react';
import {View,useWindowDimensions} from 'react-native';
import {Image} from 'expo-image';
import {LinearGradient} from 'expo-linear-gradient';
import {Ionicons} from '@expo/vector-icons';
import Svg,{Path,Rect} from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import Animated,{Extrapolation,interpolate,runOnJS,useAnimatedReaction,useAnimatedStyle,useDerivedValue,useSharedValue,withTiming,type SharedValue} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Text,useReducedMotion} from './MotexaVisual';
import {OwnerEditorial} from './CustomerType';
import {useOwnerMotion} from './OwnerMotion';
import {useMechanicTheme} from './MechanicUI';
import Pressable from './MotionPressable';

export type OwnerDriveMode='ON_SITE'|'WORKSHOP'|'ONLINE';
type Service='mechanic'|'parts'|'towing'|'ai';
type Props={onOpen:(key:Service)=>void;onRequests?:()=>void;onMechanicMode?:(mode:OwnerDriveMode)=>void};
const CARD=302,GAP=18,STEP=CARD+GAP;
// In-memory only: returning Home never replays the sweep; a fresh app launch does.
const swept=new Set<Service>();
const services=[
 {key:'mechanic',en:'Mechanics',ar:'الميكانيكي',enBody:'Expert care, your way.',arBody:'الخبرة المناسبة، بالطريقة التي تناسبك.',image:require('../../assets/images/owner-workshop-engine-fring-6870298.jpg')},
 {key:'parts',en:'Spare parts',ar:'قطع الغيار',enBody:'The right part for your next mile.',arBody:'القطعة المناسبة لطريقك القادم.',image:require('../../assets/images/department-brake-lucas.jpg')},
 {key:'towing',en:'Towing',ar:'الونشات',enBody:'Support when your car stops.',arBody:'عونك عندما تتوقف سيارتك.',image:require('../../assets/images/department-towing-jonathan.jpg')},
 {key:'ai',en:'AI Assistant',ar:'المساعد الذكي',enBody:'Preliminary guidance for your car.',arBody:'إرشاد أولي لفهم أعراض سيارتك.',image:require('../../assets/images/mechanic-diagnostics-fatih.jpg')},
] as const;

export default function OwnerRoadServices({onOpen,onRequests,onMechanicMode}:Props){
 const m=useMechanicTheme(),reduced=useReducedMotion(),{scroll}=useOwnerMotion(),{height}=useWindowDimensions(),insets=useSafeAreaInsets();
 const list=useRef<View>(null),origin=useSharedValue(100000),measured=useSharedValue(false),marker=useSharedValue(CARD/2),[mode,setMode]=useState<OwnerDriveMode>('WORKSHOP');
 const measure=useCallback(()=>list.current?.measureInWindow((_x,y)=>{origin.set(y+scroll.get()-insets.top);measured.set(true);}),[origin,scroll,insets.top,measured]);
 const nearest=useDerivedValue(()=>Math.max(0,Math.min(3,Math.round((scroll.get()+(height-110)/2-origin.get()-CARD/2)/STEP))));
 useAnimatedReaction(()=>nearest.get(),(next,prev)=>{if(next!==prev)marker.set(withTiming(CARD/2+next*STEP,{duration:reduced?0:320}));});
 const carStyle=useAnimatedStyle(()=>({opacity:measured.get()?1:0,transform:[{translateY:marker.get()-19}]}));
 function enter(key:Service){void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(()=>{});if(key==='mechanic'&&onMechanicMode)onMechanicMode(mode);else onOpen(key);}
 return <View testID="owner-quick-help" style={{marginTop:-38,zIndex:3,borderRadius:28,borderWidth:1,borderColor:m.border,backgroundColor:m.surface,padding:14,paddingBottom:32,gap:21}}>
  <View style={{paddingHorizontal:5,paddingTop:7,gap:8}}><View style={{flexDirection:m.row,alignItems:'center',gap:12}}><Text style={{fontFamily:'MechanicEditorial',fontSize:18,letterSpacing:3,color:m.ink}}>MOTEXA</Text><View style={{height:1,flex:1,backgroundColor:m.border}}/><Text style={{fontSize:9,lineHeight:20,color:m.bronze}}>{m.t('YOUR SERVICE JOURNEY','رحلة العناية بسيارتك')}</Text></View><OwnerEditorial style={{fontSize:m.ar?24:35,lineHeight:m.ar?40:46}}>{m.t('Every mile, taken care of.','لكل طريق، عناية تليق به.')}</OwnerEditorial><Text style={{fontSize:12,lineHeight:24,color:m.muted,textAlign:m.align}}>{m.t('Four services. One road built around your car.','أربع خدمات، وطريق يبدأ من احتياج سيارتك.')}</Text></View>
  <View ref={list} collapsable={false} onLayout={measure} testID="service-road" style={{gap:GAP,paddingLeft:m.ar?0:31,paddingRight:m.ar?31:0}}>
   <View pointerEvents="none" style={{position:'absolute',left:m.ar?undefined:12,right:m.ar?12:undefined,top:CARD/2,bottom:CARD/2,width:1,backgroundColor:m.bronze,opacity:.45}}/>
   {services.map((s,i)=><View key={s.key} pointerEvents="none" style={{position:'absolute',left:m.ar?undefined:9,right:m.ar?9:undefined,top:CARD/2+i*STEP-3,width:7,height:7,borderRadius:4,borderWidth:1,borderColor:m.bronze,backgroundColor:m.surface}}/>)}
   <Animated.View pointerEvents="none" testID="service-road-car" style={[{position:'absolute',top:0,left:m.ar?undefined:-1,right:m.ar?-1:undefined,width:27,height:38,borderRadius:11,alignItems:'center',justifyContent:'center',backgroundColor:m.surface,borderWidth:1,borderColor:m.bronze,zIndex:3},carStyle]}><Svg width={17} height={30} viewBox="0 0 17 30"><Rect x={3} y={1} width={11} height={28} rx={4} fill={m.bronze}/><Path d="M5 7 H12 L13 12 H4 Z M4 21 H13 L12 25 H5 Z" fill={m.canvas}/><Rect x={5} y={14} width={7} height={6} rx={2} fill={m.canvas}/><Path d="M1 6 V11 M16 6 V11 M1 20 V25 M16 20 V25" stroke={m.bronze} strokeWidth={2}/></Svg></Animated.View>
   {services.map((shot,index)=><RoadCard key={shot.key} shot={shot} index={index} origin={origin} mode={mode} onMode={setMode} onEnter={()=>enter(shot.key)}/>)}
  </View>
  {!!onRequests&&<Pressable accessibilityRole="button" accessibilityLabel={m.t('Quick track requests','متابعة الطلبات سريعًا')} onPress={onRequests} style={{minHeight:55,flexDirection:m.row,gap:12,alignItems:'center',borderTopWidth:1,borderColor:m.border,paddingHorizontal:7}}><Ionicons name="navigate-outline" size={18} color={m.bronze}/><Text style={{flex:1,fontSize:12,lineHeight:24,color:m.ink,textAlign:m.align}}>{m.t('Continue your service journey','تابع رحلة العناية بسيارتك')}</Text><Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={18} color={m.bronze}/></Pressable>}
 </View>;
}

function RoadCard({shot,index,origin,mode,onMode,onEnter}:{shot:typeof services[number];index:number;origin:SharedValue<number>;mode:OwnerDriveMode;onMode:(mode:OwnerDriveMode)=>void;onEnter:()=>void}){
 const m=useMechanicTheme(),reduced=useReducedMotion(),{scroll}=useOwnerMotion(),{height}=useWindowDimensions();
 const settle=useSharedValue(reduced||swept.has(shot.key)?1:0),sweep=useSharedValue(swept.has(shot.key)?1:0),scale=useSharedValue(1),sent=useSharedValue(false),ready=shot.key==='mechanic';
 const revealOnce=useCallback(()=>{if(swept.has(shot.key))return;swept.add(shot.key);settle.set(withTiming(1,{duration:380}));sweep.set(withTiming(1,{duration:950}));},[shot.key,settle,sweep]);
 useAnimatedReaction(()=>scroll.get()+height-150>origin.get()+index*STEP,(visible)=>{if(visible&&!sent.get()&&!reduced){sent.set(true);runOnJS(revealOnce)();}});
 const entrance=useAnimatedStyle(()=>({transform:[{translateY:reduced?0:(1-settle.get())*20},{scale:scale.get()}]}));
 const sheen=useAnimatedStyle(()=>({opacity:reduced?0:Math.sin(sweep.get()*Math.PI)*.2,transform:[{translateX:interpolate(sweep.get(),[0,1],[-400,500])},{rotate:'15deg'}]}));
 const picture=useAnimatedStyle(()=>({transform:[{translateY:reduced?0:interpolate(scroll.get()-origin.get()-index*STEP,[-height,CARD],[-10,10],Extrapolation.CLAMP)}]}));
 const radius={borderTopLeftRadius:m.ar?10:24,borderTopRightRadius:m.ar?24:10,borderBottomLeftRadius:m.ar?24:10,borderBottomRightRadius:m.ar?10:24};
 return <View testID={'service-slot-'+shot.key} style={{height:CARD}}><Animated.View testID={'road-card-'+shot.key} style={[{flex:1},entrance]}><LinearGradient colors={[m.bronze+'CC',m.border,m.bronze+'77']} start={{x:0,y:0}} end={{x:1,y:1}} style={{flex:1,padding:1,...radius}}><View style={{flex:1,overflow:'hidden',backgroundColor:m.canvas,...radius}}>
  <Animated.View pointerEvents="none" style={[{position:'absolute',left:0,right:0,top:-12,bottom:-12},picture]}><Image source={shot.image} accessible={false} contentFit="cover" transition={0} style={{position:'absolute',inset:0,opacity:ready?1:.84}}/></Animated.View>
  <LinearGradient pointerEvents="none" colors={['#24170E66','#70462422','#17100CD9','#17100C']} locations={[0,.36,.70,1]} style={{position:'absolute',inset:0}}/>
  <Animated.View pointerEvents="none" testID={'road-sweep-'+shot.key} style={[{position:'absolute',top:-50,bottom:-50,width:80},sheen]}><LinearGradient colors={['#E0A36F00','#FFE8C7','#E0A36F00']} start={{x:0,y:0}} end={{x:1,y:0}} style={{flex:1}}/></Animated.View>
  <View pointerEvents="none" style={{position:'absolute',top:60,bottom:23,left:m.ar?undefined:7,right:m.ar?7:undefined,justifyContent:'space-between'}}>{Array.from({length:12},(_,i)=><View key={i} style={{width:i%3===0?7:3,height:1,backgroundColor:'#E0A36F66'}}/>)}</View>
  <View style={{position:'absolute',top:17,left:19,right:19,flexDirection:m.row,alignItems:'center',justifyContent:'space-between',gap:8}}><Text testID={'service-index-'+shot.key} style={{fontSize:9,lineHeight:20,letterSpacing:1,fontVariant:['tabular-nums'],color:'#FFF5EA'}}>{'SERVICE 0'+(index+1)+' / 04'}</Text><Text style={{fontSize:9,lineHeight:20,color:'#FFF5EA',borderWidth:1,borderColor:'#D5AE7F88',borderRadius:12,paddingHorizontal:9,backgroundColor:'#17100CAA'}}>{ready?m.t('Available','متاحة'):shot.key==='ai'?m.t('In development','قيد التطوير'):m.t('Coming soon','قريبًا')}</Text></View>
  <Pressable testID={'console-'+shot.key} accessibilityRole="button" accessibilityLabel={m.t(shot.en,shot.ar)} accessibilityHint={ready?m.t('Open mechanics for the selected service mode','فتح الميكانيكيين لطريقة الخدمة المختارة'):m.t('Service information only. Requests are not available.','معلومات الخدمة فقط. الطلبات غير متاحة.')} onPress={onEnter} onPressIn={()=>scale.set(withTiming(reduced?1:.985,{duration:100}))} onPressOut={()=>scale.set(withTiming(1,{duration:160}))} style={{position:'absolute',top:65,left:19,right:19,bottom:84,justifyContent:'flex-end',gap:5}}><Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{fontSize:m.ar?23:27,lineHeight:38,fontWeight:'600',color:'#FFF5EA',textAlign:m.align}}>{m.t(shot.en,shot.ar)}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.72} style={{fontSize:11,lineHeight:23,color:'#FFF5EA',textAlign:m.align}}>{m.t(shot.enBody,shot.arBody)}</Text></Pressable>
  <View style={{position:'absolute',bottom:15,left:19,right:19,flexDirection:m.row,alignItems:'center',gap:9}}><View style={{flex:1,minWidth:0}}>{ready?<DriveSelector value={mode} onChange={onMode}/>:<View style={{gap:5}}><View style={{width:37,height:1,backgroundColor:'#E0A36F'}}/><Text style={{fontSize:9,lineHeight:22,letterSpacing:m.ar?0:1.3,color:'#EDD6B9',textAlign:m.align}}>{m.t('EXPLORE THE SERVICE','تعرّف على الخدمة')}</Text></View>}</View><Pressable testID={'service-arrow-'+shot.key} accessibilityRole="button" accessibilityLabel={ready?m.t('Explore selected mechanic mode','عرض الميكانيكيين للطريقة المختارة'):m.t('Explore '+shot.en,'استكشف '+shot.ar)} onPress={onEnter} style={{width:40,height:40,borderRadius:20,borderWidth:1,borderColor:'#E0A36FAA',backgroundColor:'#17100C88',alignItems:'center',justifyContent:'center'}}><Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={20} color="#FFF5EA"/></Pressable></View>
 </View></LinearGradient></Animated.View></View>;
}

function DriveSelector({value,onChange}:{value:OwnerDriveMode;onChange:(v:OwnerDriveMode)=>void}){
 const m=useMechanicTheme(),reduced=useReducedMotion(),[width,setWidth]=useState(0),offset=useSharedValue(0);
 const modes=[{key:'ON_SITE',en:'Comes to me',ar:'لموقعي'},{key:'WORKSHOP',en:'Workshop',ar:'الورشة'},{key:'ONLINE',en:'Online consultation',ar:'استشارة'}] as const;
 const index=modes.findIndex(v=>v.key===value),visual=m.ar?2-index:index;
 useAnimatedReaction(()=>({width,visual}),next=>{offset.set(withTiming(next.visual*next.width/3,{duration:reduced?0:220}));},[width,visual,reduced]);
 const indicator=useAnimatedStyle(()=>({transform:[{translateX:offset.get()}]}));
 return <View accessibilityRole="tablist" accessibilityLabel={m.t('Mechanic drive mode','طريقة خدمة الميكانيكي')} onLayout={e=>setWidth(e.nativeEvent.layout.width-4)} style={{height:49,borderWidth:1,borderColor:'#E0A36F66',backgroundColor:'#17100CDD',borderRadius:14,padding:2}}>{width>0&&<Animated.View testID="drive-mode-indicator" pointerEvents="none" style={[{position:'absolute',left:1,top:2,bottom:2,width:width/3,borderRadius:11,backgroundColor:'#E0A36F'},indicator]}/>}<View style={{flex:1,flexDirection:m.row}}>{modes.map(v=><Pressable key={v.key} testID={'home-mode-'+v.key} accessibilityRole="tab" accessibilityLabel={m.t(v.en,v.ar)} accessibilityState={{selected:value===v.key}} aria-selected={value===v.key} onPress={()=>{void Haptics.selectionAsync().catch(()=>{});onChange(v.key);}} style={{flex:1,minWidth:0,alignItems:'center',justifyContent:'center',paddingHorizontal:2}}><Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.8} style={{fontSize:9,lineHeight:16,color:value===v.key?'#17100C':'#FFF5EA',fontWeight:value===v.key?'600':'400',textAlign:'center'}}>{m.t(v.en,v.ar)}</Text></Pressable>)}</View></View>;
}
