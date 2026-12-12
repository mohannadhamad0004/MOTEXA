import {useEffect,useMemo,useState} from 'react';
import {Image,PanResponder,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import Animated,{cancelAnimation,useAnimatedStyle,useSharedValue,withTiming} from 'react-native-reanimated';
import {Chip,GlassPanel,JourneyState} from './design-system';
import {MapView} from './design-system/MapView';
import {previewWorkshopRoute,workshopPreviewMap} from './data/mock';
import {useMechanicTheme} from './MechanicUI';
import {automotiveEditorial as palette} from './design-system/automotiveEditorial';
import {mechanicSpecializations} from './mechanic-api';
import {Text,useReducedMotion} from './MotexaVisual';
import Pressable from './MotionPressable';
import type {OwnerMechanic} from './OwnerTypes';
import {workshopPoint,type WorkshopRoute} from './workshop-directions';
import type {GeoPoint} from './workshop-map';

export type WorkshopProfileRoute={origin:GeoPoint|null;trip?:WorkshopRoute|null};

export default function WorkshopProfile({workshop,preview,journey,paused}:{
  workshop:OwnerMechanic;preview:boolean;journey?:WorkshopProfileRoute;paused:boolean;
}){
  const m=useMechanicTheme();
  const title=workshop.workshopName||workshop.user.fullName;
  const address=workshop.workshopAddress||workshop.city;
  const point=workshopPoint(workshop.workshopLatitude,workshop.workshopLongitude);
  const trip=preview?previewWorkshopRoute(workshop.userId):journey?.trip;
  const photos=[...new Set([workshop.workshopPhoto,...(workshop.workshopPhotos||[])])]
    .filter((uri):uri is string=>typeof uri==='string'&&uri.startsWith('/photos/'));
  const specs=workshop.specializations.flatMap(key=>{
    const spec=mechanicSpecializations.find(value=>value[0]===key);
    return spec?[m.t(spec[1],spec[2])]:[];
  });

  return <View testID="owner-mechanic-profile" style={{gap:14,paddingBottom:8}}>
    <GlassPanel padding={0} style={{borderRadius:24,gap:0}}>
      <LinearGradient pointerEvents="none" colors={m.dark?[palette.night,palette.espresso,'#271B16']:[palette.ivory,palette.champagne,palette.ivory]}
        start={{x:0,y:1}} end={{x:1,y:.1}} style={{position:'absolute',inset:0}}/>
      {photos.length?<WorkshopPhotos photos={photos} title={title} paused={paused}/>:
        <View style={{height:174,backgroundColor:palette.espresso}}>
          <Image source={require('../../assets/images/mechanic-care-workshop-hyundai.jpg')} resizeMode="cover"
            accessible={false} style={{width:'100%',height:'100%'}}/>
          <LinearGradient pointerEvents="none" colors={['#38271F00','#38271FDB']} style={{position:'absolute',inset:0}}/>
          <Text style={{position:'absolute',bottom:12,left:14,right:14,fontSize:11,color:palette.ivory,textAlign:m.align}}>
            {m.t('Inside a workshop · editorial photo','من داخل ورشة · صورة توضيحية')}
          </Text>
        </View>}
      <View style={{padding:16,gap:12}}>
        <View style={{flexDirection:m.row,alignItems:'center',justifyContent:'space-between',gap:10}}>
          <View style={{width:44,height:44,borderRadius:13,borderWidth:1,borderColor:m.border,
            backgroundColor:m.surface,alignItems:'center',justifyContent:'center'}}>
            <Ionicons name="storefront-outline" size={22} color={m.bronze}/>
          </View>
          <Chip active icon="shield-checkmark-outline" label={m.t('Verified workshop','ورشة معتمدة')}/>
        </View>
        <View style={{gap:4}}>
          <Text accessibilityRole="header" style={{fontSize:32,lineHeight:38,fontFamily:m.ar?undefined:palette.serif,fontWeight:'600',color:m.ink,textAlign:m.align}}>{title}</Text>
          {!!address&&<View style={{flexDirection:m.row,alignItems:'center',gap:6}}>
            <Ionicons name="location-outline" size={15} color={m.bronze}/>
            <Text style={{flex:1,fontSize:13,lineHeight:20,color:m.muted,textAlign:m.align}}>{address}</Text>
          </View>}
        </View>
        {(workshop.rating!=null||workshop.openNow!=null||!!workshop.workshopHours)&&
          <View style={{flexDirection:m.row,flexWrap:'wrap',alignItems:'center',gap:7}}>
            {workshop.rating!=null&&<Chip icon="star" label={workshop.rating.toFixed(1)}/>}
            {workshop.openNow!=null&&<Chip label={workshop.openNow?m.t('Open now','مفتوحة الآن'):m.t('Closed now','مغلقة الآن')} active={workshop.openNow}/>}
            {!!workshop.workshopHours&&<Chip icon="time-outline" label={workshop.workshopHours}/>}
          </View>}
      </View>
    </GlassPanel>

    <GlassPanel padding={0} style={{gap:0,borderRadius:20,borderColor:'#896041'}}>
      <LinearGradient pointerEvents="none" colors={['#3D2A20','#302019','#231913']}
        start={{x:0,y:0}} end={{x:1,y:1}} style={{position:'absolute',inset:0}}/>
      <View style={{padding:14,gap:11}}>
        <Text accessibilityRole="header" style={{fontSize:17,lineHeight:25,fontWeight:'700',color:'#FFF0DE',textAlign:m.align}}>
          {m.t('What happens at the workshop','شو بصير بالورشة؟')}
        </Text>
        <View testID="workshop-visit-steps" style={{flexDirection:m.row,gap:7}}>
          {([
            {icon:'key-outline',label:m.t('Drop off your car','سلّمي السيارة')},
            {icon:'pulse-outline',label:m.t('Mechanic checks it','الميكانيكي بفحصها')},
            {icon:'chatbubble-ellipses-outline',label:m.t('Discuss the repair','ناقشي الإصلاح')},
          ] as const).map((step,index,array)=><View key={step.icon} style={{flex:1,minWidth:0,gap:5}}>
            <View style={{flexDirection:m.row,alignItems:'center',gap:6}}>
              <View style={{height:30,width:30,borderRadius:10,backgroundColor:'#563C2A',borderWidth:1,borderColor:'#936843',
                alignItems:'center',justifyContent:'center'}}>
                <Ionicons aria-hidden name={step.icon} size={16} color="#F2C591"/>
              </View>
              {index<array.length-1&&<View aria-hidden style={{flex:1,height:1,backgroundColor:'#936843'}}/>}
            </View>
            <Text style={{fontSize:11,lineHeight:17,fontWeight:'600',color:'#FFF0DE',textAlign:m.align}}>{step.label}</Text>
          </View>)}
        </View>
        <Text style={{fontSize:12,lineHeight:19,color:'#E7CCB3',textAlign:m.align}}>
          {m.t('Tell the mechanic when the issue happens. Ask what needs repairing and whether any parts are needed.','احكي للميكانيكي متى بتظهر المشكلة، واسأليه شو لازم يتصلّح وإذا في قطع مطلوبة.')}
        </Text>
      </View>
    </GlassPanel>

    <GlassPanel padding={14} style={{gap:10}}>
      <Text accessibilityRole="header" style={{fontSize:17,lineHeight:25,fontWeight:'700',color:m.ink,textAlign:m.align}}>{m.t('What the workshop handles','تخصصات الورشة')}</Text>
      {specs.length?<View style={{flexDirection:m.row,flexWrap:'wrap',gap:6}}>
        {specs.map(label=><Chip key={label} icon="construct-outline" label={label}/>)}
      </View>:<Text style={{fontSize:12,lineHeight:20,color:m.muted,textAlign:m.align}}>{m.t('Ask the workshop about your issue.','اسألي الورشة عن المشكلة اللي لاحظتيها.')}</Text>}
      <View style={{height:1,backgroundColor:m.border}}/>
      <View style={{flexDirection:m.row,alignItems:'center',gap:9}}>
        <View style={{height:36,width:36,borderRadius:12,backgroundColor:m.soft,alignItems:'center',justifyContent:'center'}}>
          <Ionicons name="person-outline" size={18} color={m.bronze}/>
        </View>
        <View style={{flex:1,minWidth:0,gap:2}}>
          <Text style={{fontSize:11,color:m.muted,textAlign:m.align}}>{m.t('Workshop contact','الميكانيكي المسؤول')}</Text>
          <Text style={{fontSize:14,lineHeight:21,fontWeight:'700',color:m.ink,textAlign:m.align}}>{workshop.user.fullName}</Text>
        </View>
        {workshop.yearsOfExperience!=null&&<Text style={{fontSize:11,color:m.muted,textAlign:m.align}}>
          {workshop.yearsOfExperience+' '+m.t('years in the trade','سنوات خبرة')}
        </Text>}
      </View>
      {!!workshop.experienceSummary&&<Text style={{fontSize:12,lineHeight:21,color:m.muted,textAlign:m.align}}>{workshop.experienceSummary}</Text>}
    </GlassPanel>

    <View style={{gap:9}}>
      <Text accessibilityRole="header" style={{fontSize:17,lineHeight:24,fontWeight:'700',color:m.ink,textAlign:m.align}}>{m.t('Workshop location','موقع الورشة')}</Text>
      {point?<MapView pins={[{id:workshop.userId,point,name:title,rating:workshop.rating}]} selectedId={workshop.userId}
        origin={preview?workshopPreviewMap.origin:journey?.origin||null} route={trip?.route}
        offlineRoad={preview?workshopPreviewMap.roads:undefined} routeLabel={trip?m.t(trip.minutes+' min drive',trip.minutes+' دقيقة بالسيارة'):undefined}
        onSelect={()=>{}}/>:<JourneyState kind="empty" title={m.t('Map pin unavailable','موقع الورشة على الخريطة غير متاح')}
          detail={m.t('Confirm the exact location with the workshop before travelling.','تأكّدي من الموقع الدقيق مع الورشة قبل ما تطلعي.')}/>}
      {point&&<Text style={{fontSize:12,lineHeight:19,color:m.muted,textAlign:m.align}}>
        {m.t('Driving directions are available in My requests after the workshop accepts.','بتظهر اتجاهات القيادة في «طلباتي» بعد قبول الورشة.')}
      </Text>}
    </View>

    {!!workshop.workshopReviews?.length&&<GlassPanel padding={14} style={{gap:12}}>
      <Text accessibilityRole="header" style={{fontSize:17,lineHeight:24,fontWeight:'700',color:m.ink,textAlign:m.align}}>{m.t('Recent reviews','تقييمات حديثة')}</Text>
      {workshop.workshopReviews.map(review=><View key={review.id} style={{gap:5,borderTopWidth:1,borderColor:m.border,paddingTop:9}}>
        <View style={{flexDirection:m.row,alignItems:'center',justifyContent:'space-between',gap:8}}>
          <Text style={{flex:1,fontSize:13,fontWeight:'700',color:m.ink,textAlign:m.align}}>{review.name}</Text>
          <Chip icon="star" label={review.rating.toFixed(1)}/>
        </View>
        <Text style={{fontSize:12,lineHeight:21,color:m.muted,textAlign:m.align}}>{review.comment}</Text>
      </View>)}
    </GlassPanel>}
  </View>;
}

function WorkshopPhotos({photos,title,paused}:{photos:string[];title:string;paused:boolean}){
  const m=useMechanicTheme();
  const reduced=useReducedMotion();
  const [loaded,setLoaded]=useState<string[]>([]);
  const [index,setIndex]=useState(0);
  const available=photos.filter(photo=>loaded.includes(photo));
  const active=Math.min(index,Math.max(0,available.length-1));
  const activePhoto=available[active];
  const zoom=useSharedValue(1);
  useEffect(()=>{
    zoom.set(1);
    if(activePhoto&&!reduced&&!paused)zoom.set(withTiming(1.065,{duration:8500}));
    return()=>cancelAnimation(zoom);
  },[activePhoto,paused,reduced,zoom]);
  const scale=useAnimatedStyle(()=>({transform:[{scale:zoom.value}]}));
  const gesture=useMemo(()=>PanResponder.create({
    onMoveShouldSetPanResponder:(_,movement)=>Math.abs(movement.dx)>18&&Math.abs(movement.dx)>Math.abs(movement.dy),
    onPanResponderRelease:(_,movement)=>{if(Math.abs(movement.dx)>30)setIndex(i=>Math.max(0,Math.min(available.length-1,i+((movement.dx<0)!==m.ar?1:-1))));},
  }),[available.length,m.ar]);
  return <>
    {photos.map(uri=><Image key={uri} source={{uri}} aria-hidden onLoad={()=>setLoaded(items=>items.includes(uri)?items:[...items,uri])}
      style={{position:'absolute',width:1,height:1,opacity:0}}/>)}
    {!!available.length&&<View testID="workshop-profile-gallery" {...gesture.panHandlers} style={{height:166,overflow:'hidden',backgroundColor:'#352219'}}>
      <Animated.View style={[{position:'absolute',inset:0},scale]}>
        <Image source={{uri:available[active]}} accessibilityLabel={title} resizeMode="cover" style={{width:'100%',height:'100%'}}/>
      </Animated.View>
      <LinearGradient pointerEvents="none" colors={['#25181300','#251813C9']} style={{position:'absolute',inset:0}}/>
      {available.length>1&&<View style={{position:'absolute',bottom:2,left:10,right:10,flexDirection:'row',justifyContent:'center'}}>
        {available.map((uri,i)=><Pressable key={uri} focusVisibleOnly accessibilityRole="button" accessibilityState={{selected:active===i}} aria-pressed={active===i}
          accessibilityLabel={m.t('Workshop photo ','صورة الورشة ')+(i+1)} onPress={()=>setIndex(i)}
          style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}>
          <View style={{width:active===i?17:7,height:7,borderRadius:5,backgroundColor:active===i?'#E0BE92':'#FFF1DB'}}/>
        </Pressable>)}
      </View>}
    </View>}
  </>;
}
