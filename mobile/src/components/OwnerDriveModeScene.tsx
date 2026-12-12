import {useEffect,useState} from 'react';
import {AppState,View} from 'react-native';
import Svg,{Circle,Path,Rect,Line,G,Defs,LinearGradient as SvgGradient,Stop} from 'react-native-svg';
import Animated,{cancelAnimation,Easing,ReduceMotion,useAnimatedProps,useAnimatedStyle,useSharedValue,withRepeat,withTiming} from 'react-native-reanimated';
import {Text,useReducedMotion} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';

export type DriveMode='ON_SITE'|'WORKSHOP'|'ONLINE';
const AP=Animated.createAnimatedComponent(Path),AC=Animated.createAnimatedComponent(Circle),AG=Animated.createAnimatedComponent(G);
const gold='#D9B58B',ground='#151C22',road='#343E47';
function routePoint(p:number){
 'worklet';
 const second=p>.5,t=second?(p-.5)*2:p*2,u=1-t;
 const x=second?u*u*u*184+3*u*u*t*258+3*u*t*t*262+t*t*t*310:u*u*u*42+3*u*u*t*112+3*u*t*t*110+t*t*t*184;
 const y=second?u*u*u*58+3*u*u*t*58+3*u*t*t*116+t*t*t*54:u*u*u*148+3*u*u*t*148+3*u*t*t*58+t*t*t*58;
 const dx=second?3*u*u*74+6*u*t*4+3*t*t*48:3*u*u*70-12*u*t+3*t*t*74;
 const dy=second?348*u*t-186*t*t:-540*u*t;
 return{x,y,angle:Math.atan2(dy,dx)*180/Math.PI+90};
}
const route='M42 148 C112 148 110 58 184 58 S262 116 310 54';

/** Decorative service explanations only: not GPS, availability, QR check-in, ETA, chat or a call. */
export default function OwnerDriveModeScene({mode,paused=false,embedded=false}:{mode:DriveMode;paused?:boolean;embedded?:boolean}){
 const m=useMechanicTheme(),reduced=useReducedMotion(),p=useSharedValue(1),width=useSharedValue(324),[background,setBackground]=useState(AppState.currentState==='background');
 useEffect(()=>{const s=AppState.addEventListener('change',state=>setBackground(state!=='active'));return()=>s.remove();},[]);
 useEffect(()=>{cancelAnimation(p);if(reduced||paused||background){p.set(1);return;}p.set(0);p.set(withRepeat(withTiming(1,{duration:6500,easing:Easing.linear,reduceMotion:ReduceMotion.System}),-1,false));return()=>cancelAnimation(p);},[mode,reduced,paused,background,p]);
 const routeProps=useAnimatedProps(()=>({strokeDashoffset:420*(1-Math.min(1,p.value*1.65))}));
 const pulseProps=useAnimatedProps(()=>({r:reduced?17:13+Math.sin(p.value*Math.PI*4)**2*8,opacity:reduced?.55:.25+Math.sin(p.value*Math.PI*4)**2*.35}));
 const ringProps=useAnimatedProps(()=>({strokeDashoffset:125*(1-p.value)}));
 const pinsProps=useAnimatedProps(()=>({opacity:Math.min(1,p.value*3)}));
 const laterPinsProps=useAnimatedProps(()=>({opacity:Math.min(1,Math.max(0,(p.value-.22)*4))}));
 const lastPinProps=useAnimatedProps(()=>({opacity:Math.min(1,Math.max(0,(p.value-.38)*5))}));
 const chat1=useAnimatedProps(()=>({opacity:Math.min(1,p.value*20),transform:`translate(0 ${reduced?0:8*(1-Math.min(1,p.value*20))})`}));
 const chat2=useAnimatedProps(()=>({opacity:Math.min(1,Math.max(0,(p.value-.025)*20)),transform:`translate(0 ${reduced?0:8*(1-Math.min(1,Math.max(0,(p.value-.025)*20)))})`}));
 const carStyle=useAnimatedStyle(()=>{const pos=routePoint(p.value);return{transform:[{translateX:pos.x*width.value/360-12},{translateY:pos.y-17},{rotate:pos.angle+'deg'}]};});
 const callStyle=useAnimatedStyle(()=>({transform:[{scale:reduced?1:1+Math.sin(p.value*Math.PI*4)**2*.035}]}));
 return <View testID="drive-live-scene" accessibilityLabel={m.t('Service illustration: ','مشهد توضيحي: ')+m.t(mode==='ON_SITE'?'a mechanic travels to a car':mode==='WORKSHOP'?'discover workshops and plan a route':'consultation messages and call illustration',mode==='ON_SITE'?'الميكانيكي يتجه للسيارة':mode==='WORKSHOP'?'استكشاف الورش ومسار الوصول':'رسائل واستشارة توضيحية')} style={{height:200,overflow:'hidden',backgroundColor:ground,borderRadius:embedded?0:18}}>
  <View onLayout={e=>width.set(e.nativeEvent.layout.width)} style={{position:'absolute',inset:0,transform:m.ar?[{scaleX:-1}]:undefined}}>
   <Svg width="100%" height="200" viewBox="0 0 360 200" preserveAspectRatio="none">
    <Defs>
     <SvgGradient id="serviceTerrain" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#222D35"/><Stop offset="1" stopColor="#11191F"/></SvgGradient>
     <SvgGradient id="serviceGlass" x1="0" y1="0" x2=".8" y2="1"><Stop offset="0" stopColor="#40505B" stopOpacity={.85}/><Stop offset="1" stopColor="#202C35" stopOpacity={.95}/></SvgGradient>
     <SvgGradient id="serviceReply" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#776A57"/><Stop offset="1" stopColor="#4B463D"/></SvgGradient>
     <SvgGradient id="serviceDisplayReflection" x1="0" y1="0" x2=".85" y2="1"><Stop offset="0" stopColor="#E7F0F5" stopOpacity={.08}/><Stop offset=".42" stopColor="#E7F0F5" stopOpacity={0}/><Stop offset="1" stopColor="#E7F0F5" stopOpacity={.025}/></SvgGradient>
    </Defs>
    <Rect width={360} height={200} fill="url(#serviceTerrain)"/>
    {mode!=='ONLINE'?<>
     <Path d="M-20 175 Q80 134 130 202 L195 220 L213 174 Q248 139 278 158 L368 183 M-14 58 Q49 83 91 18 L100 -10 M146 -10 Q134 38 185 37 L390 16" stroke="#252F36" strokeWidth={27} fill="none"/>
     <Path d="M-20 113 C54 73 119 113 171 166 S289 172 380 115" stroke="#202D37" strokeWidth={24} fill="none"/>
     <Path d="M-20 113 C54 73 119 113 171 166 S289 172 380 115" stroke="#45565F" strokeWidth={.7} fill="none"/>
     <Path d="M-30 72 L390 161 M-15 179 L117 -20 M116 220 L255 -20 M270 220 L397 29 M-15 16 L390 92" stroke="#4B5358" strokeWidth={18}/>
     <Path d="M-30 72 L390 161 M-15 179 L117 -20 M116 220 L255 -20 M270 220 L397 29 M-15 16 L390 92" stroke={road} strokeWidth={15}/>
     <Path d="M-30 72 L390 161 M-15 179 L117 -20 M116 220 L255 -20 M270 220 L397 29 M-15 16 L390 92" stroke="#646C71" strokeWidth={.65}/>
     <Path d="M22 102 L78 118 L96 96 M143 14 L165 37 M225 12 L242 39 M250 108 L275 120 L262 145 M48 193 L67 162 M318 181 L327 153 M4 28 L38 38 L27 57" stroke="#424B52" strokeWidth={5} fill="none"/>
     <Path d="M145 80 L166 87 L155 111 L133 104Z M228 67 L252 72 L241 91 L220 85Z M73 125 L95 133 L81 150 L62 143Z M290 114 L305 119 L292 137 L277 132Z" fill="#262E34" stroke="#46535C" strokeWidth={.5}/>
     {[{x:17,y:23,w:26,h:27},{x:105,y:82,w:31,h:27},{x:183,y:130,w:31,h:27},{x:266,y:18,w:25,h:19},{x:281,y:155,w:30,h:25}].map((b,i)=><Rect key={i} {...{x:b.x,y:b.y,width:b.w,height:b.h}} rx={4} fill="#242F36" stroke="#46525A" strokeWidth={.6}/>)}
     <Path d="M14 88 L35 96 L27 113 L7 105Z M120 13 L137 20 L127 39 L109 32Z M166 112 L181 118 L170 139 L155 132Z M319 92 L343 99 L331 121 L309 113Z" fill="#10171C" opacity={.7}/>
     <Path d="M14 85 L35 93 L27 110 L7 102Z M120 10 L137 17 L127 36 L109 29Z M166 109 L181 115 L170 136 L155 129Z M319 89 L343 96 L331 118 L309 110Z" fill="#35434C" stroke="#54616A" strokeWidth={.5}/>
     <Path d={route} stroke="#0B1218" opacity={.85} strokeWidth={7} fill="none" strokeLinecap="round"/>
     <Path d={route} stroke={gold} opacity={.15} strokeWidth={4.5} fill="none" strokeLinecap="round"/>
     <AP testID="drive-route-draw" d={route} fill="none" stroke={gold} strokeWidth={2.5} strokeLinecap="round" strokeDasharray="420 420" animatedProps={routeProps}/>
     <Circle cx={42} cy={148} r={4} fill={gold}/>
     <AC cx={310} cy={54} fill="none" stroke={gold} strokeWidth={1} animatedProps={pulseProps}/>
     <Circle cx={310} cy={54} r={6} fill={gold}/>
     {mode==='WORKSHOP'&&<><AG animatedProps={pinsProps}><WorkshopPin x={112} y={38}/></AG><AG animatedProps={laterPinsProps}><WorkshopPin x={310} y={54}/></AG><AG animatedProps={lastPinProps}><WorkshopPin x={232} y={152}/></AG><G transform="translate(19 19)"><Rect width={34} height={34} rx={6} fill="#E8D8BC"/><Path d="M6 6 h8 v8 h-8Z M21 6 h7 v8 h-7Z M6 21 h8 v7 h-8Z" stroke="#403C2F" strokeWidth={2} fill="none"/><Path d="M20 20 h3 v3 h-3Z M26 25 h3 v4 h-3Z M21 28 h2" stroke="#403C2F" strokeWidth={2}/></G></>}
     {mode==='ON_SITE'&&<G transform="translate(310 151)"><Circle r={20} fill="#17222B" stroke="#72808B" strokeWidth={.6}/><AC r={20} fill="none" stroke={gold} strokeWidth={1.4} strokeDasharray="125 125" animatedProps={ringProps}/><Path d="M0 -10 L5 6 L0 3 L-5 6Z" fill="#D7E0E5"/><Path d="M-11 0 H-8 M8 0 H11 M0 9 V12" stroke="#71808B" strokeWidth={.7}/></G>}
    </>:<>
     <Rect x={17} y={29} width={326} height={166} rx={18} fill="#060C10" opacity={.45}/>
     <Rect x={17} y={27} width={326} height={166} rx={18} fill="#18232BD9" stroke="#637480" strokeWidth={.55}/>
     <Path d="M35 27 H325" stroke="#A4AFB5" strokeOpacity={.3} strokeWidth={.7}/>
     <AG animatedProps={chat1}>
      <Circle cx={36} cy={64} r={10} fill="#263844" stroke="#7B8B95" strokeWidth={.6}/><Path d="M32 64 H40 M36 60 V68" stroke="#CDD6DC" strokeWidth={1.2}/>
      <Rect x={54} y={43} width={190} height={43} rx={10} fill="#0C141A" opacity={.5}/>
      <Rect x={54} y={41} width={190} height={43} rx={10} fill="url(#serviceGlass)" stroke="#84939D" strokeOpacity={.55} strokeWidth={.65}/>
      <Path d="M55 70 L48 78 L61 77" fill="#31414C"/>
      <Path d="M69 54 H126" stroke={gold} strokeWidth={1.8} strokeLinecap="round"/><Path d="M69 64 H213 M69 73 H188" stroke="#D3DCE1" strokeOpacity={.8} strokeWidth={1.8} strokeLinecap="round"/>
     </AG>
     <AG animatedProps={chat2}>
      <Rect x={104} y={98} width={207} height={44} rx={10} fill="#080D11" opacity={.5}/>
      <Rect x={104} y={96} width={207} height={44} rx={10} fill="url(#serviceReply)" stroke="#BDA580" strokeOpacity={.65} strokeWidth={.65}/>
      <Path d="M310 124 L318 135 L302 133" fill="#504A40"/>
      <Path d="M120 109 H258 M120 119 H278" stroke="#EFE4D0" strokeOpacity={.85} strokeWidth={1.8} strokeLinecap="round"/>
      <Path d="M274 130 L277 133 L283 127 M280 130 L283 133 L289 127" stroke="#C9AF8D" strokeWidth={.9} fill="none"/>
     </AG>
     <Rect x={34} y={154} width={238} height={30} rx={11} fill="url(#serviceGlass)" stroke="#748692" strokeOpacity={.45} strokeWidth={.6}/>
     <Circle cx={49} cy={169} r={8} fill="#151F27" stroke="#788B97" strokeWidth={.5}/><Path d="M47 165 L53 169 L47 173Z" fill="#E3CFB2"/>
     {[8,13,6,18,11,21,9,15,23,12,18,8,16,10,20,7,12,6].map((h,i)=><WaveBar key={i} x={65+i*8.4} height={h*.72} progress={p} reduced={reduced}/>)}
     <Path d="M231 166 H253 M231 172 H246" stroke="#A9BAC4" strokeWidth={1.2} strokeLinecap="round"/>
    </>}
    <Rect pointerEvents="none" width={360} height={200} fill="url(#serviceDisplayReflection)"/>
    <Path pointerEvents="none" d="M0 .6 H360" stroke="#DBE5ED" strokeOpacity={.23} strokeWidth={.6}/>
   </Svg>
   {mode==='ON_SITE'&&<Animated.View testID="drive-car-marker" pointerEvents="none" style={[{position:'absolute',left:0,top:0,width:24,height:34},carStyle]}><TopCar/></Animated.View>}
   {mode==='ONLINE'&&<Animated.View testID="drive-call-pulse" pointerEvents="none" style={[{position:'absolute',right:19,top:148,width:36,height:36,borderRadius:18,borderWidth:1,borderColor:'#A4B4BCAA',backgroundColor:'#31454E',boxShadow:'0px 3px 9px rgba(0,0,0,.35)',alignItems:'center',justifyContent:'center'},callStyle]}><Svg width={19} height={19} viewBox="0 0 24 24"><Path d="M5 3 L9 7 L7 10 Q9 15 14 17 L17 15 L21 19 Q19 23 15 21 Q4 17 2 7 Q1 4 5 3Z" stroke="#F1E1C8" strokeWidth={1.5} fill="none"/></Svg></Animated.View>}
  </View>
  <View pointerEvents="none" style={{position:'absolute',top:10,left:12,right:12,flexDirection:m.row,justifyContent:'flex-end',gap:8}}><Text style={{fontSize:10,lineHeight:20,color:'#F4E5CF',backgroundColor:'#172027E8',paddingHorizontal:9,borderRadius:8}}>{m.t(mode==='ONLINE'?'YOUR CONSULTATION':mode==='WORKSHOP'?'YOUR WORKSHOP ROUTE':'CARE AT YOUR CAR',mode==='ONLINE'?'استشارتك':mode==='WORKSHOP'?'طريقك إلى الورشة':'العناية تصل إليك')}</Text></View>
  {mode!=='ONLINE'&&<View pointerEvents="none" style={{position:'absolute',bottom:9,left:12,right:12,flexDirection:m.row,alignItems:'center',gap:10}}><Text style={{fontSize:10,lineHeight:21,color:'#F3E9D9',backgroundColor:'#172027E8',borderRadius:6,paddingHorizontal:8}}>{m.t(mode==='ON_SITE'?'Mechanic':'Your car',mode==='ON_SITE'?'الميكانيكي':'سيارتك')}</Text><View style={{height:1,backgroundColor:'#DAB58A70',flex:1}}/><Text style={{fontSize:10,lineHeight:21,color:'#F3E9D9',backgroundColor:'#172027E8',borderRadius:6,paddingHorizontal:8}}>{m.t(mode==='ON_SITE'?'Your car':'Workshop',mode==='ON_SITE'?'سيارتك':'الورشة')}</Text></View>}
 </View>;
}
function WorkshopPin({x,y}:{x:number;y:number}){return <G transform={`translate(${x-12} ${y-17})`}><Rect x={1} y={3} width={24} height={25} rx={6} fill="#0A1218" opacity={.6}/><Rect x={0} y={0} width={24} height={25} rx={6} fill="#293943" stroke="#ADBAC1" strokeWidth={.7}/><Path d="M8 25 L12 30 L16 25" fill="#293943" stroke="#ADBAC1" strokeWidth={.6}/><Path d="M5 10 L12 5 L19 10 V20 H5Z M8 13 H16 M8 16 H16 M8 19 H16" stroke="#E3CBA8" strokeWidth={1} fill="none"/><Circle cx={12} cy={31} r={1.5} fill={gold}/></G>;}
function TopCar(){return <Svg width={24} height={34} viewBox="0 0 24 34"><Defs><SvgGradient id="driveCarSilver" x1="0" x2="1" y1="0" y2="0"><Stop offset="0" stopColor="#8E989D"/><Stop offset=".36" stopColor="#E7ECEE"/><Stop offset=".65" stopColor="#D5DDE1"/><Stop offset="1" stopColor="#737F86"/></SvgGradient></Defs><Rect x={1} y={6} width={4} height={8} rx={1} fill="#10171D"/><Rect x={19} y={6} width={4} height={8} rx={1} fill="#10171D"/><Rect x={1} y={23} width={4} height={7} rx={1} fill="#10171D"/><Rect x={19} y={23} width={4} height={7} rx={1} fill="#10171D"/><Rect x={4} y={1} width={16} height={32} rx={6} fill="url(#driveCarSilver)" stroke="#F2F4F5" strokeWidth={.5}/><Path d="M7 9 Q12 6 17 9 L16 14 H8Z M8 24 H16 L17 28 H7Z" fill="#263A48"/><Line x1={8} y1={17} x2={16} y2={17} stroke="#A5B1B8"/><Path d="M6 4 H9 M15 4 H18" stroke="#F9F2DC" strokeWidth={1.2}/><Path d="M6 30 H9 M15 30 H18" stroke="#B25043" strokeWidth={1.2}/></Svg>;}
function WaveBar({x,height,progress,reduced}:{x:number;height:number;progress:ReturnType<typeof useSharedValue<number>>;reduced:boolean}){const props=useAnimatedProps(()=>{const h=reduced?height:height*(.5+.5*Math.sin(progress.value*12+x)**2);return{y:169-h/2,height:h};});return <AnimatedRect x={x} width={1.5} rx={.75} fill="#DBC6A7" animatedProps={props}/>;}
const AnimatedRect=Animated.createAnimatedComponent(Rect);
