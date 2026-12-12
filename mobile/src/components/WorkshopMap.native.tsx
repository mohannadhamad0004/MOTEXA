import {useEffect,useMemo,useRef,useState} from 'react';
import {Image,Linking,Platform,StyleSheet,View} from 'react-native';
import Constants,{ExecutionEnvironment} from 'expo-constants';
import MapView,{Marker,Polyline,UrlTile,type LatLng} from 'react-native-maps';
import Animated,{useAnimatedStyle,useSharedValue,withSpring} from 'react-native-reanimated';
import {Text} from './MotexaVisual';
import LegacyMap from './WorkshopLegacyMap';
import type {DirectoryPin,MapProps} from './workshop-map';
import {driveMarker} from './data/driveMarker';

const android=Platform.OS==='android';
// Expo Go uses the shared map provider on Android. App builds can opt into the native Google SDK.
const hasNativeSdk=!android||(Constants.executionEnvironment!==ExecutionEnvironment.StoreClient&&
  Constants.expoConfig?.extra?.motexaAndroidMaps===true);
const dayTiles=process.env.EXPO_PUBLIC_MOTEXA_OSM_DAY_TILES;
const nightTiles=process.env.EXPO_PUBLIC_MOTEXA_OSM_NIGHT_TILES;
const nightRoads=[
  {elementType:'geometry',stylers:[{color:'#221B16'}]},
  {elementType:'labels.text.fill',stylers:[{color:'#F0DECB'}]},
  {elementType:'labels.text.stroke',stylers:[{color:'#241B15'}]},
  {featureType:'poi',stylers:[{visibility:'off'}]},
  {featureType:'transit',stylers:[{visibility:'off'}]},
  {featureType:'road',elementType:'geometry',stylers:[{color:'#615145'}]},
  {featureType:'road.highway',elementType:'geometry',stylers:[{color:'#8A7360'}]},
  {featureType:'water',elementType:'geometry',stylers:[{color:'#292D29'}]},
];
const dayRoads=[
  {elementType:'geometry',stylers:[{color:'#F3EBDE'}]},
  {elementType:'labels.text.fill',stylers:[{color:'#432D1E'}]},
  {elementType:'labels.text.stroke',stylers:[{color:'#FBF4EA'}]},
  {featureType:'poi',stylers:[{visibility:'off'}]},
  {featureType:'transit',stylers:[{visibility:'off'}]},
  {featureType:'road',elementType:'geometry',stylers:[{color:'#D9C6B2'}]},
  {featureType:'water',elementType:'geometry',stylers:[{color:'#DBDDD3'}]},
];

function WorkshopPin({pin,active,light,reduced,onPress}:{pin:DirectoryPin;active:boolean;light:boolean;reduced:boolean;onPress:()=>void}){
  const [tracking,setTracking]=useState(true);
  const stopTracking=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>()=>clearTimeout(stopTracking.current),[]);
  const scale=useSharedValue(1);
  useEffect(()=>{
    scale.set(reduced?(active?1.1:1):withSpring(active?1.1:1,{damping:19,stiffness:250}));
  },[active,reduced,scale]);
  const motion=useAnimatedStyle(()=>({transform:[{scale:scale.value}]}));
  return <Marker coordinate={pin.point} onPress={onPress} identifier={pin.id} tracksViewChanges={tracking}
    zIndex={active?2:1} accessibilityLabel={pin.name} anchor={{x:.5,y:.6}}>
    <View style={styles.pinHit} onLayout={()=>{clearTimeout(stopTracking.current);stopTracking.current=setTimeout(()=>setTracking(false),reduced?60:290);}}>
      <Animated.View style={[styles.pin,{backgroundColor:active?'#C89B6A':light?'#FBF4EA':'#2A1B12'},motion]}>
        <Text style={{fontSize:13,fontWeight:'700',color:active||light?'#2A1B12':'#FAE9D7',fontVariant:['tabular-nums']}}>
          {pin.rating==null?'◆':'★ '+pin.rating.toFixed(1)}
        </Text>
        {active&&<View style={{position:'absolute',bottom:-3,start:'50%',width:6,height:6,backgroundColor:'#C89B6A',transform:[{rotate:'45deg'}]}}/>}
      </Animated.View>
    </View>
  </Marker>;
}

export default function WorkshopMap(props:MapProps){
  return hasNativeSdk&&props.directory?.viewportInsets?<NativeDirectoryMap {...props}/>:<LegacyMap {...props}/>;
}

function NativeDirectoryMap({directory,destination,position,route,trail,onSelect,onReady,height,title,heading}:MapProps){
  const map=useRef<MapView>(null);
  const [ready,setReady]=useState(false);
  const [laidOut,setLaidOut]=useState(false);
  const [carReady,setCarReady]=useState(false);
  const light=!!directory?.light;
  const url=light?dayTiles:nightTiles;
  const routePoints=useMemo(()=>coordinates(route),[route]);
  const trailPoints=useMemo(()=>coordinates(trail),[trail]);
  const pins=directory?.pins;
  const padding=directory?.viewportInsets;
  const top=padding?.top??96,bottom=padding?.bottom??40,left=padding?.left??32,right=padding?.right??32;
  const reduced=!!directory?.reduced;
  useEffect(()=>{
    if(!ready||!laidOut)return;
    const points=[...routePoints,...(pins||[]).map(pin=>pin.point),...(position?[position]:[])];
    if(points.length>1)map.current?.fitToCoordinates(points,{edgePadding:{top,bottom,left,right},animated:!reduced});
    else map.current?.animateCamera({center:destination,zoom:15},{duration:reduced?0:280});
  },[ready,laidOut,pins,routePoints,position,destination,top,bottom,left,right,reduced]);
  return <View style={{height:height??290,backgroundColor:light?'#F3EBDE':'#221B16'}} onLayout={()=>setLaidOut(true)}>
    <MapView ref={map} style={StyleSheet.absoluteFill} accessibilityLabel={title}
      initialRegion={{...destination,latitudeDelta:.055,longitudeDelta:.055}}
      customMapStyle={android&&!url?(light?dayRoads:nightRoads):undefined}
      userInterfaceStyle={light?'light':'dark'} mapType={android&&url?'none':'standard'}
      showsCompass={false} showsPointsOfInterests={false} toolbarEnabled={false}
      onMapReady={()=>{setReady(true);if(!android)onReady?.();}} onMapLoaded={android?()=>onReady?.():undefined}>
      {!!url&&<UrlTile urlTemplate={url} tileSize={256} maximumZ={19} shouldReplaceMapContent={!android}/>}
      {routePoints.length>1&&<>
        <Polyline coordinates={routePoints} strokeColor={light?'#76583F':'#BB9872'} strokeWidth={9} lineCap="round"/>
        <Polyline coordinates={routePoints} strokeColor="#C89B6A" strokeWidth={5} lineCap="round"/>
      </>}
      {trailPoints.length>1&&<Polyline coordinates={trailPoints} strokeColor="#E0BE92" strokeWidth={5} lineCap="round"/>}
      {position&&(directory?.vehicleMarker?<Marker coordinate={position} anchor={{x:.5,y:.5}} rotation={heading??0} flat tracksViewChanges={!carReady}>
        <Image source={{uri:driveMarker}} resizeMode="contain" onLoad={()=>setCarReady(true)} style={{width:20,height:36}}/>
      </Marker>
      :<Marker coordinate={position} anchor={{x:.5,y:.5}} tracksViewChanges={false}>
        <View style={styles.locationHalo}><View style={styles.locationDot}/></View>
      </Marker>)}
      {pins?.map(pin=><WorkshopPin key={pin.id+':'+(pin.id===directory?.selectedId)+':'+light}
        pin={pin} active={pin.id===directory?.selectedId} light={light} reduced={reduced} onPress={()=>onSelect?.(pin.id)}/>)}
    </MapView>
    {!!url&&<Text accessibilityRole="link" onPress={()=>void Linking.openURL('https://www.openstreetmap.org/copyright')}
      style={{position:'absolute',bottom:bottom+3,end:6,color:light?'#432D1E':'#FAE9D7',fontSize:10,
        borderRadius:8,paddingHorizontal:5,backgroundColor:light?'#FAF3E8':'#2A1B12'}}>© OpenStreetMap</Text>}
  </View>;
}

function coordinates(points:number[][]|undefined):LatLng[]{
  return (points||[]).map(([latitude,longitude])=>({latitude,longitude}));
}

const styles=StyleSheet.create({
  pinHit:{height:48,width:64,alignItems:'center',justifyContent:'center'},
  pin:{minWidth:43,height:28,paddingHorizontal:8,borderRadius:13,alignItems:'center',justifyContent:'center',elevation:3},
  locationHalo:{width:22,height:22,borderRadius:11,alignItems:'center',justifyContent:'center',backgroundColor:'#FAE9D745'},
  locationDot:{width:9,height:9,borderRadius:5,backgroundColor:'#FAE9D7',borderColor:'#432D1E',borderWidth:1},
});

