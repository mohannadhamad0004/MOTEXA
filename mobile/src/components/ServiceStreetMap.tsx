import {useEffect,useMemo,useState} from 'react';
import {Linking,Platform,View} from 'react-native';
import {Image} from 'expo-image';
import {Ionicons} from '@expo/vector-icons';
import {useMechanicTheme} from './MechanicUI';
import Svg,{Circle,Path,Rect,Defs,LinearGradient,Stop} from 'react-native-svg';
import Animated,{cancelAnimation,Easing,useAnimatedProps,useAnimatedStyle,useSharedValue,withRepeat,withTiming} from 'react-native-reanimated';
import {Text} from './MotexaVisual';
import route from './service-route-nablus.json';
import type {ServiceMapProps} from './service-journey-map';

const zoom=14,tileSize=256,world=tileSize*2**zoom,padding=64,height=248;
const AnimatedPath=Animated.createAnimatedComponent(Path);
function project(lon:number,lat:number){const sin=Math.sin(lat*Math.PI/180);return{x:(lon+180)/360*world,y:(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*world};}
const projected=route.coordinates.map(([lon,lat])=>project(lon,lat));
const center={x:(Math.min(...projected.map(p=>p.x))+Math.max(...projected.map(p=>p.x)))/2,y:(Math.min(...projected.map(p=>p.y))+Math.max(...projected.map(p=>p.y)))/2};
type Geometry={points:{x:number;y:number}[];distances:number[];total:number;path:string};
function positionAt(progress:number,g:Geometry){
 'worklet';
 const distance=progress*g.total;let i=1;while(i<g.distances.length-1&&g.distances[i]<distance)i++;
 const a=g.points[i-1],b=g.points[i],t=(distance-g.distances[i-1])/(g.distances[i]-g.distances[i-1]||1);
 return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,angle:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI+90};
}

/** Public fixed-route service explanation. No private GPS, mechanic location or ETA. */
export default function ServiceStreetMap({ar,workshop,paused,reduced}:ServiceMapProps){
 const m=useMechanicTheme(),[width,setWidth]=useState(360),[error,setError]=useState(false),p=useSharedValue(.65);
 const geometry=useMemo(()=>{const points=projected.map(v=>({x:v.x-center.x+width/2,y:v.y-center.y+height/2}));if(workshop)points.reverse();const distances=[0];for(let i=1;i<points.length;i++)distances.push(distances[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y));return{points,distances,total:distances[distances.length-1],path:points.map((v,i)=>(i?'L':'M')+v.x.toFixed(2)+' '+v.y.toFixed(2)).join(' ')};},[width,workshop]);
 // Only the visible scene and its modest camera overscan; no city/zoom prefetch.
 const tiles=useMemo(()=>{const left=center.x-width/2,top=center.y-height/2,out=[];for(let y=Math.floor((top-padding)/256);y<=Math.floor((top+height+padding-1)/256);y++)for(let x=Math.floor((left-padding)/256);x<=Math.floor((left+width+padding-1)/256);x++)out.push({key:x+'-'+y,x:x*256-left+padding,y:y*256-top+padding,url:'https://tile.openstreetmap.org/'+zoom+'/'+x+'/'+y+'.png'});return out;},[width]);
 useEffect(()=>{cancelAnimation(p);p.set(.65);if(!paused&&!reduced){p.set(0);p.set(withRepeat(withTiming(1,{duration:16000,easing:Easing.inOut(Easing.quad)}),-1,true));}return()=>cancelAnimation(p);},[paused,reduced,workshop,p]);
 const camera=useAnimatedStyle(()=>{const pos=positionAt(p.value,geometry);return{transform:[{translateX:Math.max(-24,Math.min(24,(width/2-pos.x)*.22))},{translateY:Math.max(-10,Math.min(10,(height/2-pos.y)*.22))},{scale:1.15},{rotate:'-5deg'}]};});
 const marker=useAnimatedStyle(()=>{const pos=positionAt(p.value,geometry);return{transform:[{translateX:pos.x-11},{translateY:pos.y-20},{rotate:pos.angle+'deg'}]};});
 const progress=useAnimatedProps(()=>({strokeDashoffset:geometry.total*(1-p.value)}));
 const start=geometry.points[0],end=geometry.points[geometry.points.length-1],glass=m.dark?'#211912ED':'#FFF9EFEE',ink=m.dark?'#F3E4CB':'#63492E',muted=m.dark?'#BEAA8E':'#8C755A';
 return <View testID="service-street-map" onLayout={e=>setWidth(e.nativeEvent.layout.width)} accessibilityLabel={ar?'مسار توضيحي على شوارع نابلس':'Illustrative route on Nablus streets'} style={{height:height+48,overflow:'hidden',backgroundColor:m.dark?'#251E18':'#EEE4D3'}}>
  <View testID="service-map-viewport" style={{position:'absolute',top:48,left:0,right:0,height,overflow:'hidden'}}>
  <Animated.View testID="service-map-camera" pointerEvents="none" style={[{position:'absolute',left:0,top:0,width,height},camera]}>
   <View testID="service-map-colour-grade" style={{position:'absolute',left:-padding,top:-padding,width:width+padding*2,height:height+padding*2,filter:Platform.OS==='ios'?undefined:m.dark?'grayscale(1) invert(1) sepia(.24) brightness(.8) contrast(.88)':'grayscale(1) sepia(.22) brightness(.98) contrast(1.05)'}}>
    {tiles.map(tile=><Image key={tile.key} testID="service-map-tile" source={Platform.OS==='web'?{uri:tile.url}:{uri:tile.url,headers:{'User-Agent':'MOTEXA/1.0 (com.motexa.app; service introduction)'}}} accessible={false} contentFit="fill" cachePolicy="disk" transition={0} onError={()=>setError(true)} style={{position:'absolute',left:tile.x,top:tile.y,width:256,height:256}}/>)}
   </View>
   <View style={{position:'absolute',left:-padding,top:-padding,width:width+padding*2,height:height+padding*2,backgroundColor:m.dark?'#30221826':'#EBD9BC20'}}/>
    <Svg width={width+padding*2} height={height+padding*2} viewBox={[-padding,-padding,width+padding*2,height+padding*2].join(' ')} style={{position:'absolute',left:-padding,top:-padding}}>
     <Path d={geometry.path} fill="none" stroke={m.dark?'#100B0788':'#80664430'} strokeWidth={9} strokeLinecap="round"/>
     <Path d={geometry.path} fill="none" stroke={m.dark?'#3D2D20':'#FFFAF0'} strokeWidth={5} strokeLinecap="round"/>
     <Path d={geometry.path} fill="none" stroke={m.dark?'#91683D':'#936B38'} strokeWidth={2.5} strokeLinecap="round"/>
     <AnimatedPath d={geometry.path} fill="none" stroke={m.dark?'#F1CC8F':'#BA8B45'} strokeWidth={2.5} strokeLinecap="round" strokeDasharray={[geometry.total,geometry.total]} animatedProps={progress}/>
     <Circle cx={start.x} cy={start.y} r={4} fill={m.dark?'#D8C5AA':'#FFF9EC'} stroke="#997548" strokeWidth={1.5}/>
     <Circle cx={end.x} cy={end.y} r={11} fill="#B98C4D20" stroke="#C4A06D55" strokeWidth={.8}/><Circle cx={end.x} cy={end.y} r={5} fill="#BA8B48" stroke="#FFF7E8" strokeWidth={2}/>
    </Svg>
    {[{point:start,label:ar?'الانطلاق':'START'},{point:end,label:ar?'الوجهة':'DESTINATION'}].map((item,i)=><View key={i} style={{position:'absolute',left:item.point.x-25,top:item.point.y+14,paddingHorizontal:6,paddingVertical:2,borderRadius:5,backgroundColor:glass,borderWidth:.5,borderColor:m.dark?'#D8BB8744':'#FFFFFFAA'}}><Text style={{fontSize:7,lineHeight:13,letterSpacing:ar?0:.7,color:ink}}>{item.label}</Text></View>)}
    <Animated.View testID="drive-car-marker" style={[{position:'absolute',left:0,top:0,width:22,height:40,boxShadow:'0px 3px 5px #00000055',borderRadius:7},marker]}><NavigationCar/></Animated.View>
  </Animated.View>
  <View pointerEvents="none" style={{position:'absolute',bottom:26,left:12,width:27,height:32,backgroundColor:glass,borderRadius:9,alignItems:'center',justifyContent:'center',gap:1,borderWidth:.5,borderColor:'#B99A6D55'}}><Text style={{fontSize:7,lineHeight:9,color:muted}}>N</Text><Ionicons name="navigate" size={12} color={ink} style={{transform:[{rotate:'-5deg'}]}}/></View>
  {error&&<Text style={{position:'absolute',top:7,left:8,right:8,fontSize:10,lineHeight:17,textAlign:'center',color:ink,backgroundColor:glass,borderRadius:8}}>{ar?'تعذّر تحميل خلفية الخريطة. المسار المعروض توضيحي.':'Map background unavailable. The displayed route is illustrative.'}</Text>}
  <Text accessibilityRole="link" onPress={()=>{void Linking.openURL('https://www.openstreetmap.org/copyright');}} style={{position:'absolute',bottom:3,right:0,fontSize:9,lineHeight:16,paddingHorizontal:5,color:m.dark?'#E2CDB1':'#72583C',backgroundColor:m.dark?'#241A14EB':'#FFF9EFE8'}}>© OpenStreetMap contributors</Text>
  </View>
  <View testID="service-map-direction-bar" pointerEvents="none" style={{position:'absolute',top:0,left:0,right:0,height:48,backgroundColor:m.surface,borderBottomWidth:1,borderColor:m.border,paddingHorizontal:15,flexDirection:m.row,alignItems:'center',gap:10}}><Ionicons name={workshop?'navigate-outline':'car-sport-outline'} size={18} color={m.bronze}/><Text style={{fontSize:11,lineHeight:21,color:m.ink,fontWeight:'600',flex:1,textAlign:m.align}}>{ar?(workshop?'أنت إلى الورشة':'الميكانيكي إلى سيارتك'):(workshop?'Your route to the workshop':'Care comes to your car')}</Text><Text style={{fontSize:8,lineHeight:16,color:m.muted,textAlign:m.align}}>{ar?'نابلس · مسار توضيحي':'Nablus · Illustrative route'}</Text></View>

 </View>;
}
function NavigationCar(){return <Svg width={22} height={40} viewBox="0 0 22 40"><Defs><LinearGradient id="navigation-car-body" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#545B60"/><Stop offset={0.24} stopColor="#B6C0C4"/><Stop offset={0.47} stopColor="#F5F5EA"/><Stop offset={0.7} stopColor="#C4CDD0"/><Stop offset="1" stopColor="#5C666D"/></LinearGradient><LinearGradient id="navigation-car-glass" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#12212C"/><Stop offset={0.5} stopColor="#3A5360"/><Stop offset="1" stopColor="#192731"/></LinearGradient></Defs><Rect x={1} y={8} width={3} height={7} rx={1} fill="#13191C"/><Rect x={18} y={8} width={3} height={7} rx={1} fill="#13191C"/><Rect x={1} y={27} width={3} height={7} rx={1} fill="#13191C"/><Rect x={18} y={27} width={3} height={7} rx={1} fill="#13191C"/><Path d="M6 1 Q11 -1 16 1 Q19 3 19 9 L19 32 Q19 38 16 39 H6 Q3 38 3 32 V9 Q3 3 6 1Z" fill="url(#navigation-car-body)" stroke="#F5EFE1" strokeWidth={.5}/><Path d="M6 11 Q11 8 16 11 L15 17 H7Z" fill="url(#navigation-car-glass)"/><Path d="M7 27 H15 L16 33 Q11 35 6 33Z" fill="url(#navigation-car-glass)"/><Path d="M7 18 H15 L15 26 H7Z" fill="#93A2AA" stroke="#D9E1E2" strokeWidth={.5}/><Path d="M4 16 H2 M18 16 H20 M5 7 H8 M14 7 H17" stroke="#FAEED0" strokeWidth={1}/><Path d="M5 36 H8 M14 36 H17" stroke="#A24637" strokeWidth={1.5}/><Path d="M5 4 Q11 2 17 4 M5 20 V26 M17 20 V26" fill="none" stroke="#718089" strokeWidth={.5}/></Svg>;}
