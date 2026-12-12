import {useEffect,useRef,useState} from 'react';
import {Image,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import Animated,{FadeIn,ReduceMotion} from 'react-native-reanimated';
import {useMechanicTheme} from '../MechanicUI';
import {ownerShowcase} from '../DesignTokens';
import {mechanicSpecializations} from '../mechanic-api';
import {Text,useReducedMotion} from '../MotexaVisual';
import type {OwnerMechanic} from '../OwnerTypes';

import {workshopGlassInk} from './workshop-glass';

function useCount(value:number|undefined,reduced:boolean){
  const shown=useRef(value);
  const [frame,setFrame]=useState({target:value,value});
  useEffect(()=>{
    const from=shown.current;
    if(value==null||from==null||reduced||value===from){shown.current=value;return;}
    let request:number;
    const start=performance.now();
    const tick=(now:number)=>{
      const step=Math.min(1,(now-start)/240);
      const position=from+(value-from)*(1-Math.pow(1-step,3));
      shown.current=position;
      setFrame({target:value,value:position});
      if(step<1)request=requestAnimationFrame(tick);
    };
    request=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(request);
  },[value,reduced]);
  return reduced||frame.target!==value?value:frame.value;
}

export function WorkshopCard({item,routeLabel,minutes,meters,detailsOnly,routeLoading,routeUnavailable}:{
  item:OwnerMechanic;routeLabel?:string;minutes?:number;meters?:number;detailsOnly?:boolean;
  routeLoading:boolean;routeUnavailable:boolean;
}){
  const m=useMechanicTheme();
  const reduced=useReducedMotion();
  const colors=workshopGlassInk(m.dark);
  const palette=ownerShowcase.color[m.dark?'dark':'light'];
  const minutesShown=useCount(minutes,reduced);
  const metersShown=useCount(meters,reduced);
  const [loadedPhoto,setLoadedPhoto]=useState('');
  const photo=item.workshopPhoto?.startsWith('/photos/')?item.workshopPhoto:undefined;
  const name=item.workshopName||item.user.fullName;
  const area=item.workshopAddress||item.city;
  const specs=item.specializations.flatMap(key=>{
    const spec=mechanicSpecializations.find(value=>value[0]===key);
    return spec?[m.t(spec[1],spec[2])]:[];
  });
  const format=new Intl.NumberFormat(m.ar?'ar':'en',{maximumFractionDigits:1});
  const estimate=minutesShown!=null&&metersShown!=null?
    m.t(format.format(Math.round(minutesShown))+' min · '+format.format(metersShown/1000)+' km',
      format.format(Math.round(minutesShown))+' دقيقة · '+format.format(metersShown/1000)+' كم'):routeLabel;
  const trip=routeLoading?m.t('Calculating route…','جارٍ حساب المسار…'):
    routeUnavailable?m.t('Drive estimate unavailable','مدة القيادة غير متاحة'):estimate;
  return <View testID={detailsOnly?'workshop-extra-details':('journey-specialist-'+item.userId)} style={{gap:8}}>
    {!detailsOnly&&<>
    <Animated.View key={item.userId} entering={reduced?undefined:FadeIn.duration(200).reduceMotion(ReduceMotion.System)}
      style={{flexDirection:m.row,alignItems:'flex-start',gap:8}}>
      <Text accessibilityRole="header" testID="workshop-navigation-destination"
        style={{flex:1,minWidth:0,fontSize:22,lineHeight:27,color:colors.ink,fontWeight:'600',textAlign:m.align}}>{name}</Text>
      {item.rating!=null&&<View style={{flexDirection:m.row,alignItems:'center',gap:4,minHeight:28,paddingHorizontal:8,borderWidth:1,borderColor:colors.outline,borderRadius:14}}>
        <Ionicons aria-hidden name="star-outline" size={14} color={colors.ink}/>
        <Text style={{fontSize:14,color:colors.ink,fontVariant:['tabular-nums']}}>{format.format(item.rating)}</Text>
      </View>}
    </Animated.View>
    <Text testID="workshop-route-readout" style={{fontSize:14,lineHeight:20,color:colors.muted,fontVariant:['tabular-nums'],textAlign:m.align}}>
      {[area,trip].filter(Boolean).join(' · ')}
    </Text>
    <View style={{flexDirection:m.row,flexWrap:'wrap',gap:8}}>
      {[m.t('Verified','معتمدة'),...(item.openNow==null?[]:[item.openNow?m.t('Open now','مفتوحة الآن'):m.t('Closed now','مغلقة الآن')])].map(label=>
        <View key={label} style={{height:28,justifyContent:'center',paddingHorizontal:8,borderRadius:14,
          borderWidth:1,borderColor:colors.outline}}>
          <Text style={{fontSize:11,lineHeight:16,color:colors.ink}}>{label}</Text>
        </View>)}
    </View>
    </>}
    {detailsOnly&&<>
      {!!photo&&<Image source={{uri:photo}} resizeMode="cover" onLoad={()=>setLoadedPhoto(photo)}
        accessibilityLabel={name} style={photo===loadedPhoto?{width:'100%',height:128,borderRadius:19,backgroundColor:palette.soft}:{position:'absolute',width:1,height:1,opacity:0}}/>}
      {!!item.workshopHours&&<Text style={{fontSize:14,lineHeight:20,color:colors.muted,textAlign:m.align}}>{item.workshopHours}</Text>}
      {!!specs.length&&<Text style={{fontSize:14,lineHeight:20,color:colors.muted,textAlign:m.align}}>{specs.join(' · ')}</Text>}
    </>}
  </View>;
}
