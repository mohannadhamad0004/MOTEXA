import {useEffect} from 'react';
import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {ownerShowcase,workshopJourney} from '../DesignTokens';
import Animated,{useAnimatedStyle,useSharedValue,withSpring} from 'react-native-reanimated';
import {Text,useReducedMotion} from '../MotexaVisual';
import Pressable from '../MotionPressable';
import type {DirectoryPin} from '../workshop-map';

export function MapMarker({pin,selected,onSelect}:{pin:DirectoryPin;selected:boolean;onSelect:()=>void}){
  const {gold,espresso}=ownerShowcase.color;
  const c=workshopJourney.dark;
  const reduced=useReducedMotion();
  const scale=useSharedValue(selected?1.12:1);
  useEffect(()=>{const target=selected?1.12:1;scale.set(reduced?target:withSpring(target,{damping:20,stiffness:240,mass:.6}));},[reduced,scale,selected]);
  const marker=useAnimatedStyle(()=>({transform:[{scale:scale.value}]}));
  return <Pressable testID={'workshop-pin-'+pin.id} focusVisibleOnly accessibilityRole="button" accessibilityLabel={pin.name}
    accessibilityState={{selected}} aria-pressed={selected} onPress={onSelect}
    style={{minWidth:48,minHeight:44,alignItems:'center',justifyContent:'center',gap:3}}>
    <Animated.View style={[{flexDirection:'row',alignItems:'center',gap:4,borderRadius:10,borderWidth:1,borderColor:gold,
      paddingHorizontal:7,backgroundColor:selected?gold:c.highlight,paddingVertical:4},marker]}>
      <Ionicons name={pin.rating!=null?'star':'storefront-outline'} size={11} color={selected?espresso:gold}/>
      {pin.rating!=null&&<Text style={{fontSize:11,lineHeight:15,fontWeight:'700',color:selected?espresso:ownerShowcase.color.dark.ink}}>{pin.rating.toFixed(1)}</Text>}
    </Animated.View>
    <View style={{width:8,height:8,borderWidth:1,borderColor:gold,borderRadius:4,backgroundColor:selected?gold:c.surface}}/>
  </Pressable>;
}
