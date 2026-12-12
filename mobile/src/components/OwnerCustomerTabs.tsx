import type {ComponentProps} from 'react';
import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import FloatingRoleTabs from './FloatingRoleTabs';
import {useMechanicTheme} from './MechanicUI';
import {Text} from './MotexaVisual';
import Pressable from './MotionPressable';

/** Home-only containment fix; other pages keep their existing navigation presentation. */
export default function OwnerCustomerTabs({homePresentation=false,...props}:ComponentProps<typeof FloatingRoleTabs>&{homePresentation?:boolean}){
 const m=useMechanicTheme();
 if(!homePresentation)return <FloatingRoleTabs {...props}/>;
 return <View testID="home-contained-tabs" style={{height:76,borderRadius:27,borderWidth:1,borderColor:m.border,backgroundColor:m.surface,padding:6,flexDirection:m.row,gap:3}}>
  {props.items.map(item=>{const active=item.key===props.selected;return <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{selected:active}} onPress={()=>props.onSelect(item.key)} onLongPress={()=>props.onLongPress?.(item.key)} style={{flex:1,minWidth:0,borderRadius:21,backgroundColor:active?m.soft:'transparent',alignItems:'center',justifyContent:'center',gap:4}}><Ionicons name={item.icon} size={21} color={active?m.bronze:m.muted}/><Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:10,lineHeight:18,color:active?m.ink:m.muted,fontWeight:active?'600':'400'}}>{item.label}</Text></Pressable>;})}
 </View>;
}
