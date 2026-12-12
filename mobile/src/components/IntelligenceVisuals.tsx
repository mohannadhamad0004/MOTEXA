import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import {Image,StyleSheet,View} from 'react-native';
import {useMechanicTheme} from './MechanicUI';
import Pressable from './MotionPressable';
import {HeroReveal,Text} from './MotexaVisual';

export type IntelligenceIcon = keyof typeof Ionicons.glyphMap;

export function IntelligenceAction({icon,label,onPress,disabled,accent,expanded,testID}:{
  icon:IntelligenceIcon;label:string;onPress:()=>void;disabled?:boolean;accent?:boolean;expanded?:boolean;testID?:string;
}){
  const m=useMechanicTheme();
  return <Pressable testID={testID} focusVisibleOnly accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{disabled,expanded}} disabled={disabled} onPress={onPress}
    style={({pressed})=>({minHeight:44,maxWidth:'100%',minWidth:0,paddingHorizontal:11,paddingVertical:6,
      flexDirection:m.row,alignItems:'center',gap:7,borderRadius:12,borderWidth:1,
      borderColor:accent?m.bronze:m.border,backgroundColor:accent?m.soft:m.surface,
      opacity:disabled?.5:pressed?.78:1})}>
    <Ionicons name={icon} size={17} color={m.bronze} accessible={false}/>
    <Text style={{flexShrink:1,color:m.ink,textAlign:m.align,fontWeight:'600',fontSize:13,lineHeight:20}}>{label}</Text>
  </Pressable>;
}

export function IntelligenceHero({photo,eyebrow,title,detail,compact=false}:{
  photo?:string|null;eyebrow:string;title:string;detail?:string;compact?:boolean;
}){
  const m=useMechanicTheme();
  return <HeroReveal style={{minHeight:compact?126:174,backgroundColor:'#231911',overflow:'hidden',
    borderRadius:20,borderWidth:1,borderColor:m.dark?'#654632':'#BA967D',justifyContent:'flex-end'}}>
    <Image accessible={false} accessibilityIgnoresInvertColors resizeMode="cover"
      source={photo?{uri:photo}:require('../../assets/images/owner-real-r8-cockpit-v16.jpg')}
      style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>
    <LinearGradient pointerEvents="none" colors={['#1D140BE6','#20160C92','#2C1E1240']}
      start={{x:m.ar?1:0,y:1}} end={{x:m.ar?0:1,y:0}} style={StyleSheet.absoluteFill}/>
    <View style={{paddingHorizontal:16,paddingVertical:13,gap:3}}>
      <Text style={{color:'#FFCE9F',fontSize:12,lineHeight:20,textAlign:m.align,fontWeight:'700',letterSpacing:1.1}}>
        {eyebrow}
      </Text>
      <Text accessibilityRole="header" style={{color:'#FFF7EF',textAlign:m.align,fontWeight:'700',
        fontFamily:m.ar?undefined:'MotexaCormorant',fontSize:m.ar?23:compact?32:39,lineHeight:m.ar?34:compact?36:42}}>
        {title}
      </Text>
      {!!detail&&<Text style={{color:'#F5E2D2',textAlign:m.align,lineHeight:22,fontSize:14}}>{detail}</Text>}
    </View>
  </HeroReveal>;
}
