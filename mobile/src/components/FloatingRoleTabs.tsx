import {useEffect, useState} from 'react';
import {View, Pressable, StyleSheet} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import Svg, {Path, Defs, LinearGradient, Stop} from 'react-native-svg';
import Animated, {useSharedValue, useAnimatedStyle, useAnimatedProps, withTiming} from 'react-native-reanimated';
import {Text, useReducedMotion} from './MotexaVisual';
import MotionPressable from './MotionPressable';
import {useMechanicTheme} from './MechanicUI';

const AnimatedPath=Animated.createAnimatedComponent(Path);
type Item={key:string; icon:keyof typeof Ionicons.glyphMap; label:string; badge?:number};
/** Shared navigation presentation; routing and permissions remain with its caller. */
export default function FloatingRoleTabs({items, selected, onSelect,onLongPress,tabSemantics=false,compact=false}:{items:Item[];selected:string;onSelect:(key:string)=>void;onLongPress?:(key:string)=>void;tabSemantics?:boolean;compact?:boolean}) {
 const m=useMechanicTheme(), reduced=useReducedMotion();
 const [width,setWidth]=useState(0);
 const index=Math.max(0,items.findIndex(item=>item.key===selected));
 const visualIndex=m.ar?items.length-1-index:index;
 const center=useSharedValue(0);
 useEffect(()=>{if(width)center.value=withTiming((visualIndex+.5)*width/items.length,{duration:reduced?0:280});},[width,visualIndex,items.length,reduced,center]);
 const shape=useAnimatedProps(()=>{
  const x=center.value, y=15, r=Math.min(26,width/items.length/2-12);
  return {d:`M 30 ${y} H ${x-r-12} C ${x-r-4} ${y} ${x-r-4} 46 ${x} 46 C ${x+r+4} 46 ${x+r+4} ${y} ${x+r+12} ${y} H ${width-30} Q ${width} ${y} ${width} 48 V 52 Q ${width} 76 ${width-30} 76 H 30 Q 0 76 0 52 V 48 Q 0 ${y} 30 ${y} Z`};
 });
 const formatBadge=new Intl.NumberFormat(m.ar?'ar':'en');
 const bubble=useAnimatedStyle(()=>({transform:[{translateX:center.value-22}]}));
 if(compact)return <View style={{flexDirection:m.row,minHeight:56,borderRadius:19,borderWidth:1,borderColor:m.border,backgroundColor:m.surface}}>
  {items.map((item,i)=><MotionPressable key={item.key} focusVisibleOnly accessibilityRole="button" accessibilityLabel={item.label}
    accessibilityState={{selected:i===index}} onPress={()=>onSelect(item.key)} style={({pressed})=>({flex:1,minHeight:54,alignItems:'center',justifyContent:'center',gap:2,transform:[{scale:pressed&&!reduced?.97:1}]})}>
    <Ionicons name={item.icon} size={16} color={i===index?m.bronze:m.muted}/><Text style={{fontSize:11,lineHeight:14,fontWeight:i===index?'700':'400',color:i===index?m.ink:m.muted}}>{item.label}</Text>
    <View aria-hidden style={{width:4,height:4,borderRadius:2,backgroundColor:i===index?m.bronze:'transparent'}}/>
  </MotionPressable>)}
 </View>;
 return <View onLayout={event=>setWidth(event.nativeEvent.layout.width)} style={{height:80,width:'100%'}}>
  {width>0&&<>
   <Svg pointerEvents="none" width={width} height={80} style={StyleSheet.absoluteFill}>
    <Defs><LinearGradient id="motexa-tab-glass" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={m.dark?'#2B1C16':'#FFFCF5'} stopOpacity={.96}/><Stop offset="1" stopColor={m.dark?'#211611':'#F2E3CB'} stopOpacity={.94}/></LinearGradient></Defs>
    <AnimatedPath animatedProps={shape} fill="url(#motexa-tab-glass)" stroke={m.dark?'#D6B68B66':'#FFFFFF'} strokeWidth={1.2}/>
   </Svg>
   <Animated.View accessible={false} pointerEvents="none" style={[{position:'absolute',top:0,left:0,width:44,height:44,borderRadius:22,backgroundColor:m.dark?'#E0A36F':'#C99B68',borderWidth:1.5,borderColor:m.dark?'#E0A36F':'#FFF1DC',alignItems:'center',justifyContent:'center',boxShadow:'0px 3px 10px rgba(72,43,25,0.18)'},bubble]}><Ionicons name={items[index].icon} size={22} color={m.dark?'#241A12':'#362519'}/></Animated.View>
  </>}
  <View style={{flexDirection:m.row,height:80}}>{items.map((item,i)=><Pressable key={item.key} accessibilityRole={tabSemantics?"tab":"button"} accessibilityLabel={item.badge?item.label+' · '+formatBadge.format(item.badge):item.label} accessibilityState={{selected:i===index}} aria-selected={tabSemantics?i===index:undefined} onPress={()=>onSelect(item.key)} onLongPress={()=>onLongPress?.(item.key)} style={({pressed})=>({flex:1,minHeight:56,alignItems:'center',justifyContent:'flex-end',paddingBottom:8,gap:3,opacity:pressed?.65:1})}>
   {i===index?<View accessible={false} pointerEvents="none" style={{height:20,width:20}}/>:<Ionicons accessible={false} name={item.icon} size={20} color={m.dark?'#BFA99B':m.muted}/>}
   {!!item.badge&&<View pointerEvents="none" accessible={false} style={{position:'absolute',bottom:40,
      end:4,minWidth:17,height:17,paddingHorizontal:3,borderRadius:9,alignItems:'center',
      justifyContent:'center',backgroundColor:m.dark?'#F0C395':'#704726'}}>
    <Text style={{color:m.dark?'#2A1B12':'#FFF6E8',fontSize:9,lineHeight:13,fontWeight:'700'}}>
     {item.badge>99?formatBadge.format(99)+'+':formatBadge.format(item.badge)}
    </Text>
   </View>}
   <Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:10,lineHeight:17,fontWeight:i===index?'700':'500',color:i===index?m.ink:m.muted,paddingHorizontal:2}}>{item.label}</Text>
  </Pressable>)}</View>
 </View>;
}
