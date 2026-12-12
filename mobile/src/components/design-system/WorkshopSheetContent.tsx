import type {ReactElement} from 'react';
import {BottomSheetFlatList} from '@gorhom/bottom-sheet';
import Animated,{FadeIn,ReduceMotion} from 'react-native-reanimated';
import {useState} from 'react';
import {I18nManager,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useMechanicTheme} from '../MechanicUI';
import {ownerShowcase} from '../DesignTokens';
import {Text,useReducedMotion} from '../MotexaVisual';
import Pressable from '../MotionPressable';
import {WorkshopGlass} from './WorkshopGlass';
import {workshopGlassInk} from './workshop-glass';

export function WorkshopSummary({problem,vehicle}:{problem?:string;vehicle?:string}){
  const m=useMechanicTheme();
  const reduced=useReducedMotion();
  const c=workshopGlassInk(m.dark);
  const [expanded,setExpanded]=useState(false);
  const values=[problem,vehicle].filter(Boolean);
  if(!values.length)return null;
  const label=m.t('Request details','تفاصيل الطلب');
  return <View testID="journey-summary" style={{gap:4}}>
    <Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{expanded}} onPress={()=>setExpanded(value=>!value)}
      style={({pressed})=>({alignSelf:m.ar?'flex-end':'flex-start',minHeight:44,justifyContent:'center',
        transform:pressed&&!reduced?[{scale:.97}]:undefined})}>
      <View style={{flexDirection:m.row,alignItems:'center',gap:5,paddingHorizontal:8,paddingVertical:3,
        borderRadius:14,borderWidth:1,borderColor:c.outline}}>
        <Text style={{color:c.muted,fontSize:11,lineHeight:17}}>{label}</Text>
        <Ionicons aria-hidden name={expanded?'chevron-up':'chevron-down'} color={c.muted} size={12}/>
      </View>
    </Pressable>
    {expanded&&<Text style={{color:c.muted,fontSize:11,lineHeight:17,textAlign:m.align}}>{values.join(' · ')}</Text>}
  </View>;
}

export function WorkshopList<T extends {userId:string}>({items,renderItem}:{items:T[];renderItem:(item:T)=>ReactElement}){
  const m=useMechanicTheme();
  const reduced=useReducedMotion();
  return <BottomSheetFlatList<T> horizontal data={items} inverted={m.ar!==I18nManager.isRTL}
    keyExtractor={item=>item.userId} showsHorizontalScrollIndicator={false} snapToInterval={204}
    testID={m.ar?'workshop-glass-carousel-rtl':'workshop-glass-carousel'}
    contentContainerStyle={{gap:12,paddingHorizontal:2}}
    renderItem={({item,index})=><Animated.View entering={reduced?undefined:FadeIn.duration(210)
      .delay(Math.min(index,5)*40).reduceMotion(ReduceMotion.System)}>{renderItem(item)}</Animated.View>}/>;
}

export function FilterChips<T extends string>({options,value,onChange,floating=false,showDisabled}:{
  options:readonly {id:T;label:string;enabled:boolean}[];value:T;onChange:(id:T)=>void;floating?:boolean;showDisabled?:T;
}){
  const m=useMechanicTheme();
  const reduced=useReducedMotion();
  const c=workshopGlassInk(m.dark);
  return <View style={{flexDirection:m.row,flexWrap:'wrap',gap:4}}>
    {options.filter(option=>option.enabled||option.id===showDisabled).map(option=><Pressable key={option.id} focusVisibleOnly
      accessibilityRole="button" accessibilityLabel={option.label} aria-pressed={value===option.id}
      disabled={!option.enabled} accessibilityState={{disabled:!option.enabled,selected:value===option.id}} onPress={()=>onChange(option.id)}
      style={({pressed})=>({minHeight:44,justifyContent:'center',opacity:option.enabled?1:.6,
        transform:pressed&&!reduced?[{scale:.97}]:undefined})}>
      <View style={{borderRadius:16,overflow:'hidden'}}>
       {floating&&<WorkshopGlass radius={16}/>}
       <Text style={{fontSize:11,lineHeight:16,paddingHorizontal:8,paddingVertical:6,borderRadius:16,
        borderWidth:floating?0:1,borderColor:value===option.id?ownerShowcase.color.copper:c.outline,
        fontWeight:value===option.id?'700':'500',backgroundColor:floating&&value===option.id?(m.dark?'#8A5A3561':'#C89B6A4A'):undefined,color:c.ink}}>
        {option.label}
       </Text>
      </View>
    </Pressable>)}
  </View>;
}

