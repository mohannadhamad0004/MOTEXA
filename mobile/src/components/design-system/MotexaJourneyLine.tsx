import {useEffect} from 'react';
import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import Animated,{Easing,useAnimatedStyle,useSharedValue,withTiming} from 'react-native-reanimated';
import {useMechanicTheme} from '../MechanicUI';
import {Text,useReducedMotion} from '../MotexaVisual';
import {automotiveEditorial as palette} from './automotiveEditorial';

export function MotexaJourneyLine({labels,stage}:{labels:string[];stage:number}){
  const m=useMechanicTheme();
  const reduced=useReducedMotion();
  const active=Math.max(0,Math.min(stage,labels.length-1));
  const nextLabel=labels[active+1];
  const first=50/labels.length;
  const point=first+active*(100/labels.length);
  const position=useSharedValue(point);
  useEffect(()=>{position.set(reduced?point:withTiming(point,{duration:320,easing:Easing.out(Easing.cubic)}));},[point,position,reduced]);
  const marker=useAnimatedStyle(()=>m.ar?{right:(position.value+'%') as `${number}%`}:{left:(position.value+'%') as `${number}%`});
  const progress=useAnimatedStyle(()=>({width:(Math.max(0,position.value-first)+'%') as `${number}%`}));
  return <View testID="workshop-status-timeline" style={{paddingHorizontal:14,paddingVertical:12,gap:4}}>
    <View aria-hidden style={{height:28}}>
      <View style={{position:'absolute',top:12,left:0,right:0,marginHorizontal:first+'%' as `${number}%`,height:3,borderRadius:2,backgroundColor:m.border}}/>
      <Animated.View style={[{position:'absolute',top:12,left:m.ar?undefined:first+'%' as `${number}%`,
        right:m.ar?first+'%' as `${number}%`:undefined,height:3,borderRadius:2,backgroundColor:palette.copper},progress]}/>
      <View style={{position:'absolute',left:0,right:0,top:9,flexDirection:m.row}}>
        {labels.map((name,index)=><View key={name} style={{flex:1,alignItems:'center'}}>
          <View style={{width:9,height:9,borderRadius:5,borderWidth:1,borderColor:palette.copper,
            backgroundColor:index<=active?palette.copper:m.surface}}/>
        </View>)}
      </View>
      <Animated.View style={[{position:'absolute',top:0,marginLeft:m.ar?0:-13,marginRight:m.ar?-13:0,
        width:26,height:26,borderRadius:13,alignItems:'center',justifyContent:'center',
        backgroundColor:palette.champagne,borderWidth:1,borderColor:palette.bronze},marker]}>
        <Ionicons name="car-sport" size={14} color={palette.espresso}/>
      </Animated.View>
    </View>
    <View style={{flexDirection:m.row,alignItems:'center',justifyContent:'space-between',gap:8}}>
      <Text aria-current="step" style={{flexShrink:1,fontSize:13,fontWeight:'700',color:m.ink,textAlign:m.align}}>{labels[active]}</Text>
      {nextLabel ? <Text style={{flexShrink:1,fontSize:11,color:m.muted,textAlign:m.align}}>
        {m.t('Next · ','التالي · ')+nextLabel}
      </Text> : null}
    </View>
  </View>;
}

