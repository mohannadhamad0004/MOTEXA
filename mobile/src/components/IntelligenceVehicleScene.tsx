import {memo,useEffect,useId,useState} from 'react';
import {AppState,Image,Platform,StyleSheet,View} from 'react-native';
import Animated,{cancelAnimation,Easing,useAnimatedStyle,useSharedValue,withRepeat,withTiming} from 'react-native-reanimated';
import Svg,{Circle,Defs,Ellipse,G,Path,RadialGradient,Stop} from 'react-native-svg';
import {useMechanicTheme} from './MechanicUI';
import {useReducedMotion} from './MotexaVisual';
import type {Report} from './intelligence-api';

const mercedes=require('../../assets/images/intelligence-mercedes-gclass.webp');
type VehicleSystem='braking'|'wheels'|'engine'|'cooling'|'electrical';

const systemsByHypothesis:Partial<Record<string,VehicleSystem>>={
  'brake-disc-variation':'braking',
  'wheel-balance':'wheels',
  'misfire-injector-compression':'engine',
  'cooling-fan':'cooling',
  'coolant-circulation':'cooling',
  'thermostat-open':'cooling',
  'starting-supply':'electrical',
  'charging-circuit':'electrical',
};

export const vehicleSystemCopy:Record<VehicleSystem,[string,string]>={
  braking:['Braking','الفرامل'],wheels:['Wheels & tires','العجلات والإطارات'],
  engine:['Engine','المحرّك'],cooling:['Cooling','التبريد'],electrical:['Starting & charging','التشغيل والشحن'],
};

export function supportedVehicleSystems(report:Report):VehicleSystem[]{
  if(report.knowledge?.status!=='GROUNDED')return [];
  const systems=new Set<VehicleSystem>();
  for(const hypothesis of report.knowledge.differential){
    const system=systemsByHypothesis[hypothesis.id];
    if(system&&hypothesis.supportingEvidence.length&&hypothesis.uncertainty!=='CONFLICTING')systems.add(system);
  }
  return [...systems];
}

const regions:Record<VehicleSystem,{x:number;y:number;rx:number;ry:number}[]>={
  braking:[{x:922,y:724,rx:53,ry:72},{x:1358,y:679,rx:32,ry:58}],
  wheels:[{x:922,y:724,rx:85,ry:125},{x:1358,y:679,rx:48,ry:91}],
  engine:[{x:604,y:380,rx:278,ry:36}],
  cooling:[{x:398,y:497,rx:164,ry:51}],
  electrical:[{x:590,y:392,rx:258,ry:37}],
};

export const IntelligenceVehicleScene=memo(function IntelligenceVehicleScene({scanning=false,system}:{
  scanning?:boolean;system?:VehicleSystem;
}){
  const {dark}=useMechanicTheme();
  const reduced=useReducedMotion();
  const shadeId='mercedes-shadow-'+useId().replace(/[^a-z0-9]/gi,'');
  const highlightId=shadeId+'-system';
  const sweep=useSharedValue(0);
  const height=useSharedValue(0);
  const [foreground,setForeground]=useState(AppState.currentState!=='background'&&AppState.currentState!=='inactive');
  useEffect(()=>{
    if(!scanning)return;
    const subscription=AppState.addEventListener('change',state=>setForeground(state==='active'));
    if(Platform.OS!=='web')return ()=>subscription.remove();
    const update=()=>setForeground(!document.hidden);
    update();
    document.addEventListener('visibilitychange',update);
    return ()=>{subscription.remove();document.removeEventListener('visibilitychange',update);};
  },[scanning]);
  useEffect(()=>{
    if(reduced||!scanning||!foreground)return;
    sweep.value=0;
    sweep.value=withRepeat(withTiming(1,{duration:2300,easing:Easing.inOut(Easing.sin)}),-1,true);
    return ()=>cancelAnimation(sweep);
  },[reduced,scanning,foreground,sweep]);
  const sweepStyle=useAnimatedStyle(()=>({transform:[{translateY:height.value*(.20+.59*sweep.value)}],opacity:.4+.4*Math.sin(sweep.value*Math.PI)}));
  const bronze=dark?'#DFB481':'#98683D';
  const highlight=dark?'#FFD7A2':'#F8C684';
  return <View testID="intelligence-mercedes-scene" pointerEvents="none" accessible={false} aria-hidden
    style={{width:'100%',maxWidth:system?364:418,aspectRatio:1.5,alignSelf:'center',flexShrink:0}}
    onLayout={event=>{height.value=event.nativeEvent.layout.height;}}>
    <Svg viewBox="0 0 1536 1024" width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs><RadialGradient id={shadeId} cx="50%" cy="50%" rx="50%" ry="50%">
        <Stop offset="0%" stopColor={dark?'#080503':'#3E2519'} stopOpacity={dark?.71:.40}/>
        <Stop offset="64%" stopColor={dark?'#080503':'#3E2519'} stopOpacity={dark?.25:.15}/>
        <Stop offset="100%" stopColor={dark?'#080503':'#3E2519'} stopOpacity={0}/>
      </RadialGradient></Defs>
      <Ellipse cx={771} cy={862} rx={700} ry={100} fill={'url(#'+shadeId+')'}/>
      {!system&&<>
      <Ellipse cx={770} cy={861} rx={697} ry={111} stroke={bronze} strokeWidth={3} strokeOpacity={.28} fill="none"/>
      <Path d="M 224,917 L 1304,917 M 364,958 H 1168 M 440,906 L 386,951 M 782,910 V 962 M 1104,903 L 1150,951"
        fill="none" stroke={bronze} strokeWidth={2.5} strokeOpacity={.27}/>
      </>}
    </Svg>
    <Image source={mercedes} resizeMode="contain" fadeDuration={0}
      style={{position:'absolute',width:'100%',height:'100%',top:0,left:0}}/>
    <Svg viewBox="0 0 1536 1024" width="100%" height="100%" style={StyleSheet.absoluteFill}>
      {!system&&<>
        <Path d="M 91,367 V 285 H 191 M 1350,255 H 1452 V 341 M 95,785 V 850 H 190 M 1443,772 V 845 H 1378"
          fill="none" stroke={bronze} strokeWidth={3} strokeOpacity={.64}/>
        <Path d="M 472,151 Q 745,99 1005,116 L 1291,183 M 236,412 L 998,371 L 1265,420
          M 751,436 L 1035,407 L 1352,458 M 1036,657 L 1264,600"
          fill="none" stroke="#EDBB80" strokeWidth={3} strokeOpacity={.46}/>
        {[{x:161,y:237},{x:250,y:206},{x:1430,y:412},{x:1384,y:197},{x:67,y:695}].map(({x,y})=>
          <Circle key={x} cx={x} cy={y} r={4} fill={bronze} fillOpacity={.69}/>)}
      </>}
      {system&&<>
        <Defs><RadialGradient id={highlightId} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0%" stopColor="#F5BF76" stopOpacity={.6}/>
          <Stop offset="52%" stopColor="#DB8D42" stopOpacity={.45}/>
          <Stop offset="100%" stopColor="#C36D2B" stopOpacity={0}/>
        </RadialGradient></Defs>
        {regions[system].map(({x,y,rx,ry})=><G key={x}>
          <Ellipse cx={x} cy={y} rx={rx*1.5} ry={ry*1.5} fill={'url(#'+highlightId+')'}/>
          <Ellipse cx={x} cy={y} rx={rx} ry={ry} fill="none" stroke={highlight} strokeWidth={6}/>
          <Ellipse cx={x} cy={y} rx={rx+11} ry={ry+11} fill="none"
            stroke={highlight} strokeOpacity={.65} strokeWidth={3} strokeDasharray="17 10"/>
        </G>)}
      </>}
    </Svg>
    {scanning&&!reduced&&foreground&&<Animated.View testID="intelligence-mercedes-sweep"
      style={[{position:'absolute',width:'86%',left:'7%',top:0,height:2,backgroundColor:bronze},sweepStyle]}/>}
  </View>;
});
