import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import {View} from 'react-native';
import {ownerShowcase} from './DesignTokens';
import {useMechanicTheme} from './MechanicUI';
import Pressable from './MotionPressable';
import {HeroReveal,Text} from './MotexaVisual';
import {IntelligenceOrb} from './IntelligenceOrb';

export type IntelligenceIcon = keyof typeof Ionicons.glyphMap;

export function IntelligenceAction({icon,label,onPress,disabled,accent,quiet,expanded,testID,iconOnly=false,circular=false}:{
  icon:IntelligenceIcon;label:string;onPress:()=>void;disabled?:boolean;accent?:boolean;quiet?:boolean;expanded?:boolean;testID?:string;iconOnly?:boolean;circular?:boolean;
}){
  const m=useMechanicTheme();
  return <Pressable testID={testID} focusVisibleOnly accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{disabled,expanded}} disabled={disabled} onPress={onPress}
    style={({pressed,hovered})=>({minHeight:44,maxWidth:'100%',minWidth:iconOnly?44:0,paddingHorizontal:iconOnly?0:11,paddingVertical:7,
      flexDirection:m.row,alignItems:'center',justifyContent:'center',gap:7,borderRadius:circular?22:iconOnly?14:10,
      borderWidth:quiet?0:1,borderColor:accent?m.primary:m.border,
      backgroundColor:accent?m.primary:pressed||hovered||expanded?m.soft:quiet?'transparent':m.surface,
      opacity:disabled?.48:pressed?.83:1})}>
    <Ionicons name={icon} size={iconOnly?20:17} color={accent?m.primaryInk:m.bronze} accessible={false}/>
    {!iconOnly&&<Text style={{flexShrink:1,color:accent?m.primaryInk:m.ink,textAlign:m.align,fontWeight:'700',fontSize:13,lineHeight:20}}>{label}</Text>}
  </Pressable>;
}

export function IntelligenceMark({size=42}:{size?:number}){
  const {espresso,cream,gold}=ownerShowcase.color;
  return <View accessible={false} aria-hidden style={{width:size,height:size,borderRadius:size*.30,
    alignItems:'center',justifyContent:'center',overflow:'hidden',backgroundColor:espresso}}>
    <LinearGradient pointerEvents="none" colors={['#523723',espresso]} start={{x:0,y:0}} end={{x:1,y:1}}
      style={{position:'absolute',inset:0}}/>
    <View pointerEvents="none" style={{position:'absolute',inset:size*.09,borderWidth:1,borderRadius:size*.23,borderColor:gold+'50'}}/>
    <Text allowFontScaling={false} style={{color:cream,fontFamily:'MotexaCormorant',fontSize:size*.66,lineHeight:size*.79}}>M</Text>
    {size>=55&&<Ionicons name="pulse-outline" size={size*.26} color={gold}
      style={{position:'absolute',right:size*.1,bottom:size*.08}}/>}
  </View>;
}

export function IntelligenceHero({title,greeting,wide,typing=false}:{
  title:string;greeting?:string;wide:boolean;typing?:boolean;
}){
  const m=useMechanicTheme();
  return <HeroReveal style={{alignItems:'center',gap:wide?9:5,paddingHorizontal:8}}>
    <IntelligenceOrb size={wide?88:62} state={typing?'typing':'idle'}/>
    {!!greeting&&<Text style={{color:m.bronze,textAlign:'center',fontSize:13,lineHeight:20,fontWeight:'600'}}>{greeting}</Text>}
    <Text accessibilityRole="header" style={{color:m.ink,textAlign:'center',fontWeight:'700',fontFamily:m.ar?undefined:'MotexaCormorant',
      fontSize:m.ar?(wide?32:23):(wide?44:31),lineHeight:m.ar?(wide?46:34):(wide?50:36),maxWidth:520}}>{title}</Text>
  </HeroReveal>;
}
