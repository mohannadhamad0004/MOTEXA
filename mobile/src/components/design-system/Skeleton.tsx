import {useEffect} from 'react';
import {View} from 'react-native';
import Animated,{cancelAnimation,useAnimatedStyle,useSharedValue,withRepeat,withTiming} from 'react-native-reanimated';
import {useMechanicTheme} from '../MechanicUI';
import {useReducedMotion} from '../MotexaVisual';

export function Skeleton(){
  const m=useMechanicTheme();
  const reduced=useReducedMotion();
  const light=useSharedValue(1);
  useEffect(()=>{
    if(!reduced)light.set(withRepeat(withTiming(.57,{duration:320}),-1,true));
    return()=>cancelAnimation(light);
  },[light,reduced]);
  const style=useAnimatedStyle(()=>({opacity:reduced?1:light.value}));
  return <Animated.View aria-hidden style={[{gap:8},style]}>
    <View style={{height:13,width:'72%',borderRadius:6,backgroundColor:m.soft}}/>
    <View style={{height:13,width:'46%',borderRadius:6,backgroundColor:m.soft}}/>
  </Animated.View>;
}
