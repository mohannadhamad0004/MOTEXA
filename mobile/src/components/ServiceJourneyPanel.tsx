import type {ReactNode} from 'react';
import {StyleSheet,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import {ownerShowcase} from './DesignTokens';
import {WorkshopGlass} from './design-system/WorkshopGlass';

export function ServiceJourneyPanel({children,padding=16,highlighted=false}:{children:ReactNode;padding?:number;highlighted?:boolean}){
 const m=useMechanicTheme();
 const radius=ownerShowcase.radius.panel;
 return <View style={{position:'relative',overflow:'hidden',borderRadius:radius,borderWidth:1,borderColor:highlighted?m.bronze:m.border,backgroundColor:m.surface}}>
  <View pointerEvents="none" style={StyleSheet.absoluteFill}><WorkshopGlass radius={radius}/></View>
  <View style={{gap:ownerShowcase.spacing.gap,padding}}>{children}</View>
 </View>;
}

export function ServiceJourneyHeading({icon,title,subtitle}:{icon:keyof typeof Ionicons.glyphMap;title:string;subtitle?:string}){
 const m=useMechanicTheme();
 return <View style={{direction:'ltr',flexDirection:m.row,alignItems:'center',gap:11}}>
   <View style={{width:44,height:44,borderRadius:16,borderWidth:1,borderColor:m.border,
      alignItems:'center',justifyContent:'center',backgroundColor:m.soft}}>
    <Ionicons name={icon} size={21} color={m.bronze}/>
   </View>
   <View style={{flex:1,gap:3}}>
    <Text accessibilityRole="header" style={{fontSize:m.ar?19:27,lineHeight:m.ar?28:32,color:m.ink,textAlign:m.align,fontWeight:m.ar?'700':'400',fontFamily:m.ar?undefined:'MotexaCormorant'}}>{title}</Text>
    {!!subtitle&&<Text accessibilityLiveRegion="polite" style={{fontSize:13,lineHeight:21,color:m.muted,textAlign:m.align}}>{subtitle}</Text>}
   </View>
 </View>;
}

export function ServiceJourneySteps({steps,current}:{steps:string[];current:number}){
 const m=useMechanicTheme();
 const number=new Intl.NumberFormat(m.ar?'ar':'en');
 return <View style={{direction:'ltr',gap:6}}>
   <View accessibilityRole="list" style={{flexDirection:m.row,gap:5}}>
     {steps.map((step,index)=><View key={step} style={{flex:1,minWidth:0,gap:4}}>
       <View style={{height:4,borderRadius:2,backgroundColor:index<=current?m.bronze:m.border}}/>
       <Text accessibilityState={{selected:index===current}} style={{fontSize:11,lineHeight:16,
         textAlign:m.align,fontWeight:index===current?'700':'400',color:index===current?m.ink:m.muted}}>{step}</Text>
     </View>)}
   </View>
   {current>=0&&current<steps.length&&<Text accessibilityLiveRegion="polite" style={{fontSize:12,lineHeight:19,
     color:m.ink,textAlign:m.align,fontWeight:'600'}}>
     {m.t('Step '+number.format(current+1)+' of '+number.format(steps.length),
       'الخطوة '+number.format(current+1)+' من '+number.format(steps.length))}
   </Text>}
 </View>;
}
