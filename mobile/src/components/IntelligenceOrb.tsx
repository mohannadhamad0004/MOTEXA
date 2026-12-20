import {memo,useEffect,useId,useState} from 'react';
import {AppState,Platform,StyleSheet,View} from 'react-native';
import Animated,{cancelAnimation,Easing,useAnimatedStyle,useSharedValue,withRepeat,withTiming} from 'react-native-reanimated';
import Svg,{Circle,Defs,Ellipse,Line,Path,RadialGradient,Stop} from 'react-native-svg';
import {Text,useReducedMotion} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';

export type IntelligenceOrbState='idle'|'typing'|'sent'|'thinking'|'responding'|'completed'|'error';

const motion={
  idle:{seconds:18,energy:.26},
  typing:{seconds:11,energy:.55},
  sent:{seconds:7,energy:.72},
  thinking:{seconds:4.8,energy:1},
  responding:{seconds:7.5,energy:.78},
  completed:{seconds:0,energy:.38},
  error:{seconds:0,energy:.18},
};
const ticks=Array.from({length:24},(_,index)=>{
  const angle=index*Math.PI/12;
  const inner=index%6===0?51:54;
  return {x1:60+Math.cos(angle)*inner,y1:60+Math.sin(angle)*inner,
    x2:60+Math.cos(angle)*57,y2:60+Math.sin(angle)*57};
});

export const IntelligenceOrb=memo(function IntelligenceOrb({state,size=66,active=true}:{
  state:IntelligenceOrbState;size?:number;active?:boolean;
}){
  const {dark}=useMechanicTheme();
  const reduced=useReducedMotion();
  const gradientId='bronze'+useId().replace(/[^a-z0-9]/gi,'');
  const [foreground,setForeground]=useState(()=>AppState.currentState!=='background'&&AppState.currentState!=='inactive');
  const phase=useSharedValue(state==='completed'?.13:0);
  const energy=useSharedValue(state==='completed'?.78:motion[state].energy);
  const {seconds,energy:targetEnergy}=motion[state];
  useEffect(()=>{
    if(!active)return;
    const subscription=AppState.addEventListener('change',value=>setForeground(value==='active'));
    if(Platform.OS!=='web')return ()=>subscription.remove();
    const update=()=>setForeground(!document.hidden);
    update();
    document.addEventListener('visibilitychange',update);
    return ()=>{subscription.remove();document.removeEventListener('visibilitychange',update);};
  },[active]);

  useEffect(()=>{
    if(reduced||!active||!foreground){
      energy.value=targetEnergy;
      return;
    }
    energy.value=withTiming(targetEnergy,{duration:460,easing:Easing.out(Easing.cubic)});
    return ()=>cancelAnimation(energy);
  },[active,energy,foreground,reduced,targetEnergy]);

  useEffect(()=>{
    if(reduced||!active||!foreground)return;
    const current=phase.get();
    if(!seconds){
      phase.value=withTiming(Math.round(current),{duration:490,easing:Easing.out(Easing.cubic)});
    }else{
      phase.value=withRepeat(withTiming(current+1,{duration:seconds*1000,easing:Easing.linear}),-1);
    }
    return ()=>cancelAnimation(phase);
  },[active,foreground,phase,reduced,seconds]);

  const outer=useAnimatedStyle(()=>({transform:[{rotate:phase.value*360+'deg'}]}));
  const inner=useAnimatedStyle(()=>({transform:[{rotate:-phase.value*360+'deg'}]}));
  const glow=useAnimatedStyle(()=>{
    const breath=(1+Math.sin(phase.value*Math.PI*2))/2;
    return {opacity:.18+energy.value*.4+breath*energy.value*.2,transform:[{scale:.88+energy.value*.08+breath*energy.value*.12}]};
  });
  const scan=useAnimatedStyle(()=>{
    const sweep=Math.sin(phase.value*Math.PI*2);
    return {opacity:energy.value*.48*(1-Math.abs(sweep)),transform:[{translateY:sweep*size*.17}]};
  });
  const bronze=state==='error'?(dark?'#E4A18F':'#974432'):(dark?'#E7B479':'#A76C34');
  const light=dark?'#FFDAB1':'#C38A50';

  return <View testID={'intelligence-orb-'+state} pointerEvents="none" accessible={false}
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
    style={{width:size,height:size,alignItems:'center',justifyContent:'center',flexShrink:0}}>
    <Svg width={size} height={size} viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
      <Circle cx={60} cy={60} r={53} stroke={bronze} strokeOpacity={.22} strokeWidth={.7} fill="none"/>
      {ticks.map((tick,index)=><Line key={index} {...tick} stroke={bronze} strokeOpacity={index%6===0?.76:.42} strokeWidth={index%6===0?1.2:.65}/>)}
    </Svg>
    <Animated.View style={[StyleSheet.absoluteFill,outer]}>
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Path d="M 9,60 A 51,51 0 0 1 60,9 M 111,60 A 51,51 0 0 1 60,111" fill="none"
          stroke={bronze} strokeWidth={1.05} strokeLinecap="round"/>
        <Circle cx={60} cy={9} r={1.7} fill={light}/>
        <Circle cx={60} cy={111} r={1.05} fill={bronze}/>
        <Circle cx={104} cy={86} r={.9} fill={light}/>
      </Svg>
    </Animated.View>
    <Animated.View style={[StyleSheet.absoluteFill,inner]}>
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Ellipse cx={60} cy={60} rx={48} ry={31} rotation={-31} originX={60} originY={60}
          stroke={bronze} strokeOpacity={.52} strokeWidth={.85} fill="none"/>
        <Circle cx={99} cy={36} r={1.4} fill={bronze}/>
        <Circle cx={21} cy={84} r={.85} fill={light}/>
      </Svg>
    </Animated.View>
    <Animated.View style={[StyleSheet.absoluteFill,glow]}>
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Defs><RadialGradient id={gradientId+'halo'} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="42%" stopColor={bronze} stopOpacity={.72}/>
          <Stop offset="100%" stopColor={bronze} stopOpacity={0}/>
        </RadialGradient></Defs>
        <Circle cx={60} cy={60} r={53} fill={'url(#'+gradientId+'halo)'}/>
      </Svg>
    </Animated.View>
    <View style={{width:size*.56,height:size*.56,borderRadius:size*.28,overflow:'hidden',
      backgroundColor:'#2A1B12',borderWidth:1,borderColor:bronze,alignItems:'center',justifyContent:'center'}}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} viewBox="0 0 64 64">
        <Defs><RadialGradient id={gradientId} cx="39%" cy="29%" rx="73%" ry="68%" fx="34%" fy="23%">
          <Stop offset="0%" stopColor={state==='error'?'#935449':'#C28349'}/>
          <Stop offset="57%" stopColor={state==='error'?'#542A21':'#684128'}/>
          <Stop offset="100%" stopColor="#25160F"/>
        </RadialGradient></Defs>
        <Circle cx={32} cy={32} r={32} fill={'url(#'+gradientId+')'}/>
        <Path d="M 9,22 Q 20,6 42,8" stroke="#FFE0BC" strokeOpacity={.54} strokeWidth={.9} fill="none"/>
        <Path d="M 26,57 Q 45,59 55,43" stroke={light} strokeOpacity={.52} strokeWidth={.8} fill="none"/>
      </Svg>
      <Animated.View style={[{position:'absolute',width:'100%',height:1,backgroundColor:'#FFE0B9'},scan]}/>
      <Text allowFontScaling={false} style={{color:'#FFEFD9',fontFamily:'MotexaCormorant',fontSize:size*.27,lineHeight:size*.35}}>M</Text>
    </View>
  </View>;
});
