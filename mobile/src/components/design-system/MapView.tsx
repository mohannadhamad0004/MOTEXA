import {useEffect,useState} from 'react';
import {Image,Linking,View,useWindowDimensions} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import Svg,{Circle,Defs,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import Animated,{cancelAnimation,Easing,FadeInUp,useAnimatedProps,useAnimatedStyle,useSharedValue,withRepeat,withTiming} from 'react-native-reanimated';
import {useMechanicTheme} from '../MechanicUI';
import {Text,useReducedMotion} from '../MotexaVisual';
import {mapProvider} from '../map-provider';
import {MapMarker} from './MapMarker';
import type {DirectoryPin,GeoPoint,MapViewportInsets} from '../workshop-map';
import {JourneyState} from './JourneyState';
import streetData from '../data/workshop-streets-nablus.json';
import {driveMarker} from '../data/driveMarker';

type NavigationDestination={name:string;address?:string|null};
type Props={pins:DirectoryPin[];selectedId?:string;origin:GeoPoint|null;route?:number[][];onSelect:(id:string)=>void;
  offlineRoad?:GeoPoint[];vehicleMarker?:boolean;routeLabel?:string;navigation?:NavigationDestination;useLivePreview?:boolean;useBundledStreets?:boolean;fullBleed?:boolean;mapSize?:{width:number;height:number};viewportInsets?:MapViewportInsets};
const WorkshopMap=mapProvider.Map;
const width=400,height=246;
const AnimatedPath=Animated.createAnimatedComponent(Path);

function departureHeading(route?:number[][]){
  if(!route||route.length<2)return undefined;
  const [lat,lon]=route[0];
  const next=route.find(([a,b])=>Math.hypot(a-lat,b-lon)>.00004);
  if(!next)return undefined;
  return (Math.atan2((next[1]-lon)*Math.cos(lat*Math.PI/180),next[0]-lat)*180/Math.PI+360)%360;
}

export function MapView(props:Props){

  const m=useMechanicTheme();
  const reduced=useReducedMotion();
  const viewport=useWindowDimensions();
  const [tiles,setTiles]=useState<'loading'|'ready'|'error'>('loading');
  const [attempt,setAttempt]=useState(0);
  const hasMapPoint=props.pins.length>0||!!props.origin;
  useEffect(()=>{
    if(props.useBundledStreets||tiles!=='loading'||(props.offlineRoad&&!props.useLivePreview)||!hasMapPoint)return;
    const timer=setTimeout(()=>setTiles('error'),8500);
    return()=>clearTimeout(timer);
  },[tiles,attempt,props.offlineRoad,hasMapPoint,props.useLivePreview,props.useBundledStreets]);
  if(props.useBundledStreets)return <RouteOverview {...props} road={props.offlineRoad||[]}/>;
  const destination=props.pins.find(pin=>pin.id===props.selectedId)?.point||props.pins[0]?.point||props.origin;
  if(!destination&&props.fullBleed)return <View style={{position:'absolute',inset:0,backgroundColor:m.dark?m.canvas:m.soft}}/>;
  if(!destination)return <View style={{gap:8}}>{props.navigation&&<View style={{borderRadius:15,overflow:'hidden'}}><NavigationHeader {...props.navigation}/></View>}<JourneyState kind="empty" title={m.t('No workshop pins yet','مواقع الورش غير مضافة')} detail={m.t('You can still choose from the list.','بتقدر تختار من القائمة.')}/></View>;
  if(props.offlineRoad&&!props.useLivePreview)return <RouteOverview {...props} road={props.offlineRoad}/>;
  const showingSavedRoute=!!props.offlineRoad&&tiles!=='ready';
  const liveMap=<View testID={showingSavedRoute?undefined:'workshop-directory-map'} style={{backgroundColor:props.fullBleed&&!m.dark?'#EEE3D4':'#251D18',borderRadius:props.fullBleed?0:22,overflow:'hidden'}}>
    {props.navigation&&<NavigationHeader {...props.navigation}/>}
    <View style={{position:'relative'}}>
    <WorkshopMap key={attempt} height={props.fullBleed?(props.mapSize?.height||viewport.height):props.navigation?179:275} destination={destination} position={props.origin} route={props.route} heading={props.vehicleMarker?departureHeading(props.route):undefined}
      directory={{vehicleMarker:props.vehicleMarker,pins:props.pins,selectedId:props.selectedId,reduced,viewportInsets:props.viewportInsets,light:props.fullBleed&&!m.dark,language:m.ar?'ar':'en'}}
      title={m.t('Workshop locations','مواقع الورش')} onSelect={props.onSelect}
      onReady={()=>setTiles('ready')} onError={()=>setTiles(current=>current==='ready'?current:'error')}/>
    {!showingSavedRoute&&tiles!=='ready'&&<View style={{position:'absolute',inset:0,justifyContent:'center',padding:13,backgroundColor:'#2C2119'}}>
      {tiles==='loading'?<JourneyState kind="loading" title={m.t('Loading the map','بنحمّل الخريطة')}/>:
        <JourneyState kind="error" title={m.t('Map unavailable','الخريطة غير متاحة')}
          detail={m.t('You can still choose a workshop from the list.','بتقدر تختار ورشة من القائمة.')}
          action={{label:m.t('Reload map','إعادة تحميل الخريطة'),onPress:()=>{setTiles('loading');setAttempt(value=>value+1);}}}/>}
    </View>}
    </View>
    {props.navigation&&<NavigationReadout label={props.routeLabel}/>}
  </View>;
  if(!props.offlineRoad)return liveMap;
  return <View>
    <View aria-hidden={showingSavedRoute} pointerEvents={showingSavedRoute?'none':'auto'} style={showingSavedRoute?{
      position:'absolute',top:0,left:0,right:0,opacity:0,
    }:undefined}>{liveMap}</View>
    {showingSavedRoute&&<RouteOverview {...props} road={props.offlineRoad}/>}
  </View>;
}

function RouteOverview({road,pins,selectedId,origin,route,onSelect,routeLabel,navigation,useLivePreview,useBundledStreets,fullBleed,mapSize,viewportInsets,vehicleMarker}:Props&{road:GeoPoint[]}){
  const viewport=useWindowDimensions();
  const shortScreen=viewport.height<700;
  const m=useMechanicTheme();
  const day=fullBleed&&!m.dark;
  const reduced=useReducedMotion();
  const [west,south,east,north]=streetData.bounds;
  const focus=road[0]?.latitude??(south+north)/2;
  const horizontal=Math.cos(focus*Math.PI/180);
  const streetBounds=[{latitude:south,longitude:west},{latitude:north,longitude:east}];
  const bounds=useBundledStreets
    ? [...streetBounds,...road,...pins.map(pin=>pin.point),...(origin?[origin]:[])]
    : road.length ? road : streetBounds;
  const lats=bounds.map(point=>point.latitude);
  const lons=bounds.map(point=>point.longitude);
  const minX=Math.min(...lons)*horizontal;
  const maxX=Math.max(...lons)*horizontal;
  const minY=Math.min(...lats);
  const maxY=Math.max(...lats);
  const mapWidth=fullBleed?(mapSize?.width||Math.min(viewport.width,430)):width;
  const mapHeight=fullBleed?(mapSize?.height||viewport.height):height;
  const room=fullBleed?viewportInsets:undefined;
  const available=Math.max(180,mapWidth-(room?.left||36)-(room?.right||36));
  const scale=Math.min((fullBleed?available*.86:306)/Math.max(.00001,maxX-minX),(fullBleed?150:118)/Math.max(.00001,maxY-minY));
  const centerX=room?room.left+available/2:mapWidth/2;
  const centerY=room?(room.top+mapHeight-room.bottom)/2:119;
  const project=(p:GeoPoint)=>[centerX+(p.longitude*horizontal-(minX+maxX)/2)*scale,centerY-((p.latitude-(minY+maxY)/2)*scale)];
  const path=(points:number[][])=>points.map(([x,y],i)=>(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join(' ');
  const trace=(route||[]).map(([latitude,longitude])=>project({latitude,longitude}));
  const length=Math.max(1,trace.reduce((sum,[x,y],index)=>index?sum+Math.hypot(x-trace[index-1][0],y-trace[index-1][1]):sum,0));
  const routePath=path(trace);
  const routeProgress=useSharedValue(0);
  const pulse=useSharedValue(0);
  useEffect(()=>{
    routeProgress.set(reduced?1:0);
    if(!reduced)routeProgress.set(withTiming(1,{duration:670,easing:Easing.bezier(.22,1,.36,1)}));
    return()=>cancelAnimation(routeProgress);
  },[routePath,reduced,routeProgress]);
  useEffect(()=>{
    pulse.set(0);
    if(!reduced&&origin)pulse.set(withRepeat(withTiming(1,{duration:2000}),-1));
    return()=>cancelAnimation(pulse);
  },[origin,pulse,reduced]);
  const routeProps=useAnimatedProps(()=>({strokeDashoffset:(1-routeProgress.value)*length}));
  const pulseStyle=useAnimatedStyle(()=>({opacity:.7-.65*pulse.value,transform:[{scale:1+.8*pulse.value}]}));
  const [x,y]=origin?project(origin):[0,0];
  const onMap=(pointX:number,pointY:number)=>pointX>=0&&pointX<=mapWidth&&pointY>=0&&pointY<=mapHeight;
  const visibleOrigin=!!origin&&(!useBundledStreets||onMap(x,y));
  const streets=(ways:number[][][])=>ways.map(way=>path(way.map(([longitude,latitude])=>project({longitude,latitude})))).join(' ');
  return <View testID="workshop-directory-map" style={{backgroundColor:'#1C1916',borderRadius:fullBleed?0:23,overflow:'hidden',borderWidth:fullBleed?0:1,borderColor:'#705540'}}>
    {navigation&&<NavigationHeader {...navigation}/>}
    <View style={{height:fullBleed?mapHeight:navigation?(shortScreen?126:168):208,overflow:'hidden',borderTopWidth:navigation?1:0,borderColor:'#6A513B'}}>
    <Svg aria-hidden pointerEvents="none" width="100%" height="100%" viewBox={'0 0 '+mapWidth+' '+mapHeight} preserveAspectRatio="none" style={{position:'absolute',inset:0}}>
      <Defs><LinearGradient id="workshop-road-ground" x1="0" x2="1" y1="0" y2="1">
        <Stop offset="0" stopColor={day?'#F3EBDE':'#302A22'}/><Stop offset="1" stopColor={day?'#E9DFD0':'#1B201B'}/>
      </LinearGradient></Defs>
      <Rect width={mapWidth} height={mapHeight} fill="url(#workshop-road-ground)"/>
      <Path d={streets(streetData.buildings)} fill={day?'#D6C5B0':'#41382E'} fillOpacity={.66}/>
      <Path d={streets(streetData.local)} fill="none" stroke={day?'#AA9A87':'#8D7761'} strokeWidth={1} strokeOpacity={.66}/>
      <Path d={streets(streetData.major)} fill="none" stroke={day?'#D2C3B0':'#262019'} strokeWidth={5.5} strokeLinecap="round"/>
      <Path d={streets(streetData.major)} fill="none" stroke={day?'#FFFAEF':'#A08567'} strokeWidth={2.2} strokeOpacity={.74} strokeLinecap="round"/>
      {road.length>0&&<Path d={path(road.map(project))} stroke={day?'#B6A086':'#19140F'} fill="none" strokeWidth={12} strokeLinecap="round" strokeLinejoin="round"/>}
      {road.length>0&&<Path d={path(road.map(project))} stroke={day?'#EADDC9':'#98744F'} fill="none" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round"/>}
      {road.length>0&&<Path d={path(road.map(project))} stroke="#B18A62" fill="none" strokeWidth={1} strokeDasharray="3 5"/>}
      {trace.length>1&&<AnimatedPath d={routePath} animatedProps={routeProps} strokeDasharray={[length,length]}
        stroke="#FFD399" fill="none" strokeWidth={4.2} strokeLinecap="round" strokeLinejoin="round"/>}
      {visibleOrigin&&!vehicleMarker&&<Circle cx={x} cy={y} r={5} fill="#F9F1D9" stroke="#473325" strokeWidth={1.5}/>}
    </Svg>
    {(!fullBleed||!useLivePreview)&&<View pointerEvents="none" style={{position:'absolute',left:13,right:13,top:fullBleed?68:10,flexDirection:m.row,alignItems:'center',gap:7}}>
      <View style={{flexDirection:m.row,alignItems:'center',gap:6,paddingHorizontal:8,paddingVertical:3,borderRadius:8,backgroundColor:'#241D16EE'}}>
        <Ionicons name="map-outline" size={13} color="#F1C18F"/>
        <Text style={{color:'#FCE8CC',fontSize:11,lineHeight:18,fontWeight:'700'}}>{useLivePreview?m.t('Nablus · Saved route','نابلس · مسار محفوظ'):useBundledStreets?m.t('Nablus · Offline map','نابلس · خريطة محفوظة'):m.t('Nablus','نابلس')}</Text>
      </View>
      <View style={{flex:1}}/>
      <Ionicons name="compass-outline" size={24} color="#E3B78C"/>
    </View>}
    {visibleOrigin&&<Animated.View pointerEvents="none" style={[{position:'absolute',left:(x/mapWidth*100+'%') as `${number}%`,top:(y/mapHeight*100+'%') as `${number}%`,
      width:22,height:22,marginLeft:-11,marginTop:-11,borderRadius:11,borderWidth:1,borderColor:'#F0BC82'},pulseStyle]}/>}
    {visibleOrigin&&vehicleMarker&&<View pointerEvents="none" style={{position:'absolute',left:x-8,top:y-16,width:16,height:32}}>
      <Image accessible={false} source={{uri:driveMarker}} resizeMode="contain" style={{width:16,height:32,transform:[{rotate:(departureHeading(route)??0)+'deg'}]}}/>
    </View>}
    {pins.map((pin,i)=>{
      const [pinX,pinY]=project(pin.point);
      if(useBundledStreets&&!onMap(pinX,pinY))return null;
      const selected=selectedId===pin.id;
      return <Animated.View key={pin.id} entering={reduced?undefined:FadeInUp.duration(230).delay(Math.min(i,5)*65)}
        style={{position:'absolute',left:(pinX/mapWidth*100+'%') as `${number}%`,top:(pinY/mapHeight*100+'%') as `${number}%`,marginLeft:-24,marginTop:-44,zIndex:selected?2:1}}>
        <MapMarker pin={pin} selected={selected} onSelect={()=>onSelect(pin.id)}/>
      </Animated.View>;
    })}
    <View style={{position:'absolute',left:11,right:11,bottom:fullBleed?(room?.bottom||64):8,gap:5,alignItems:m.ar?'flex-end':'flex-start'}} pointerEvents="box-none">
      {!navigation&&!!routeLabel&&<View style={{alignSelf:m.ar?'flex-end':'flex-start',flexDirection:m.row,alignItems:'center',gap:7,paddingHorizontal:10,paddingVertical:6,borderRadius:9,backgroundColor:'#392B21',borderWidth:1,borderColor:'#735139'}}>
        <Ionicons name="navigate-outline" size={14} color="#F0BA82"/>
        <Text style={{color:'#FFF0DC',fontWeight:'700',fontSize:11,lineHeight:16}}>{routeLabel}</Text>
      </View>}
      <Text accessibilityRole="link" onPress={()=>{void Linking.openURL('https://www.openstreetmap.org/copyright').catch(()=>{});}}
        style={{color:'#F1D5B6',backgroundColor:'#201911DE',fontSize:9,lineHeight:13,paddingHorizontal:5,borderRadius:4}}>© OpenStreetMap</Text>
    </View>
   </View>
    {navigation&&<NavigationReadout label={routeLabel}/>}
  </View>;
}

function NavigationHeader({name,address}:NavigationDestination){
  const m=useMechanicTheme();
  return <View style={{backgroundColor:'#2C2119',paddingHorizontal:13,paddingVertical:10,flexDirection:m.row,alignItems:'center',gap:10}}>
    <View style={{height:38,width:38,borderRadius:11,backgroundColor:'#4C3525',borderWidth:1,borderColor:'#856044',alignItems:'center',justifyContent:'center'}}>
      <Ionicons aria-hidden name="flag-outline" size={20} color="#FFD4A7"/>
    </View>
    <View style={{flex:1,minWidth:0,gap:2}}>
      <Text style={{fontSize:10,lineHeight:14,color:'#E2BC99',fontWeight:'600',textAlign:m.align}}>{m.t('Choose your workshop','اختاري ورشتك')}</Text>
      <Text testID="workshop-navigation-destination" accessibilityRole="header"
        style={{fontSize:18,lineHeight:24,fontWeight:'700',color:'#FFF1DB',textAlign:m.align}}>{name}</Text>
      {!!address&&<Text style={{fontSize:11,lineHeight:15,color:'#DBC2AA',textAlign:m.align}}>{address}</Text>}
    </View>
  </View>;
}

function NavigationReadout({label}:{label?:string}){
  const m=useMechanicTheme();
  return <View style={{backgroundColor:'#2C211A',borderTopWidth:1,borderColor:'#6F5138',flexDirection:m.row,alignItems:'center',gap:9,paddingHorizontal:13,paddingVertical:7}}>
    <View style={{height:32,width:32,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:'#513727'}}>
      <Ionicons aria-hidden name="navigate-outline" size={17} color="#FFD399"/>
    </View>
    <View style={{flex:1,minWidth:0}}>
      <Text style={{fontSize:10,lineHeight:14,color:'#E4BA95',textAlign:m.align}}>{m.t('Drive to the workshop','الطريق إلى الورشة')}</Text>
      <Text testID="workshop-route-readout" style={{fontSize:14,lineHeight:20,color:'#FFECD6',fontWeight:'700',textAlign:m.align}}>{label||m.t('Trip estimate unavailable','تقدير الرحلة غير متاح')}</Text>
    </View>
  </View>;
}
