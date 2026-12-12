import type {ReactNode} from 'react';
import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import {ownerShowcase} from './DesignTokens';
import Pressable from './MotionPressable';

type Icon=keyof typeof Ionicons.glyphMap;

export function OwnerHeading({children,large=false,onDark=false}:{children:ReactNode;large?:boolean;onDark?:boolean}){
  const m=useMechanicTheme();
  return <Text accessibilityRole="header" style={{
    fontFamily:m.ar?undefined:'MotexaCormorant',fontWeight:m.ar?'600':undefined,
    fontSize:large?(m.ar?32:46):(m.ar?24:34),lineHeight:large?52:(m.ar?37:40),
    letterSpacing:m.ar?0:-.55,color:onDark?ownerShowcase.color.cream:m.ink,textAlign:m.align,
  }}>{children}</Text>;
}

export function OwnerIntro({eyebrow,en,ar,description}:{eyebrow:string;en:string;ar:string;description?:string}){
  const m=useMechanicTheme();
  return <View style={{gap:5,paddingTop:12,paddingBottom:4}}>
    {!!eyebrow&&<Text style={{fontSize:11,lineHeight:18,letterSpacing:m.ar?0:1.25,color:m.bronze,textAlign:m.align}}>{eyebrow}</Text>}
    <OwnerHeading>{m.t(en,ar)}</OwnerHeading>
    {!!description&&<Text style={{fontSize:13,lineHeight:22,color:m.muted,textAlign:m.align}}>{description}</Text>}
  </View>;
}

export function OwnerLine({label,value,icon}:{label:string;value:string;icon?:Icon}){
  const m=useMechanicTheme();
  return <View style={{flexDirection:m.row,gap:10,paddingVertical:7}}>
    {!!icon&&<Ionicons name={icon} size={17} color={m.bronze} style={{marginTop:2}}/>}
    <View style={{gap:2,flex:1,minWidth:0}}>
      <Text style={{fontSize:12,lineHeight:18,color:m.muted,textAlign:m.align}}>{label}</Text>
      <Text selectable style={{fontSize:14,lineHeight:23,color:m.ink,textAlign:m.align}}>{value||'—'}</Text>
    </View>
  </View>;
}

export function OwnerPill({children,icon}:{children:ReactNode;icon?:Icon}){
  const m=useMechanicTheme();
  return <View style={{flexDirection:m.row,alignItems:'center',alignSelf:m.ar?'flex-end':'flex-start',gap:5,
    backgroundColor:m.soft,borderRadius:99,paddingHorizontal:9,paddingVertical:4}}>
    {!!icon&&<Ionicons name={icon} size={13} color={m.bronze}/>}
    <Text style={{fontSize:11,lineHeight:18,color:m.muted,textAlign:m.align}}>{children}</Text>
  </View>;
}

export function OwnerIconButton({label,icon,onPress,disabled=false,primary=false,expanded}:{
  label:string;icon:Icon;onPress:()=>void;disabled?:boolean;primary?:boolean;expanded?:boolean;
}){
  const m=useMechanicTheme();
  return <Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{disabled,expanded}} onPress={onPress} disabled={disabled}
    style={({pressed})=>({width:48,height:48,borderRadius:24,borderWidth:1,borderColor:primary?m.primary:m.border,
      backgroundColor:primary?m.primary:m.surface,
      alignItems:'center',justifyContent:'center',opacity:disabled?.45:pressed?.78:1})}>
    <Ionicons name={icon} size={20} color={primary?m.primaryInk:m.ink}/>
  </Pressable>;
}

export function OwnerAlternateAction({label,detail,icon,onPress,disabled=false,testID,expanded}:{
  label:string;detail?:string;icon:Icon;onPress:()=>void;disabled?:boolean;testID?:string;expanded?:boolean;
}){
  const m=useMechanicTheme();
  return <Pressable testID={testID} focusVisibleOnly accessibilityRole="button" accessibilityLabel={label}
    accessibilityHint={detail} accessibilityState={{disabled,expanded}} disabled={disabled} onPress={onPress}
    style={({pressed})=>({minHeight:56,flexDirection:m.row,alignItems:'center',gap:12,
      paddingVertical:10,paddingHorizontal:8,borderBottomWidth:1,borderColor:m.border,
      backgroundColor:pressed?m.soft:'transparent',opacity:disabled?.45:1})}>
    <Ionicons name={icon} size={18} color={m.bronze}/>
    <View style={{flex:1,minWidth:0}}>
      <Text style={{fontSize:14,lineHeight:22,fontWeight:'600',color:m.ink,textAlign:m.align}}>{label}</Text>
      {!!detail&&<Text style={{fontSize:12,lineHeight:18,color:m.muted,textAlign:m.align}}>{detail}</Text>}
    </View>
    <Ionicons name={expanded===undefined?(m.ar?'arrow-back':'arrow-forward'):expanded?'chevron-up':'chevron-down'} size={16} color={m.muted}/>
  </Pressable>;
}
