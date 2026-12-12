import {View} from 'react-native';
import {Image} from 'expo-image';
import {LinearGradient} from 'expo-linear-gradient';
import {Ionicons} from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {Text} from './MotexaVisual';
import {OwnerEditorial} from './CustomerType';
import {useMechanicTheme} from './MechanicUI';
import Pressable from './MotionPressable';

type Service='mechanic'|'parts'|'towing'|'ai';
type Props={onOpen:(key:Service)=>void;onRequests?:()=>void};

/** Four equal direct entrances, raised over the existing cinematic ending. */
export default function OwnerHomeServiceGrid({onOpen,onRequests}:Props){
 const m=useMechanicTheme();
 const services=[
  {key:'mechanic' as const,en:'Mechanics',ar:'الميكانيكي',body:'Workshop · Mobile · Online',arabic:'ورشة · لموقعك · استشارة',image:require('../../assets/images/home-service-workshop-wide.jpg'),position:{left:'65%',top:'60%'}},
  {key:'parts' as const,en:'Spare parts',ar:'قطع الغيار',body:'Parts for your next mile',arabic:'القطع المناسبة لسيارتك',image:require('../../assets/images/home-service-parts-shelves.jpg'),position:{left:'55%',top:'60%'}},
  {key:'towing' as const,en:'Towing',ar:'الونشات',body:'Roadside assistance',arabic:'المساعدة على الطريق',image:require('../../assets/images/towing-fr0ggy5.jpg'),position:{left:'33%',top:'50%'}},
  {key:'ai' as const,en:'AI Assistant',ar:'المساعد الذكي',body:'Preliminary vehicle guidance',arabic:'إرشاد أولي لأعراض سيارتك',image:require('../../assets/images/home-service-computer-inspection.jpg'),position:{left:'60%',top:'55%'}},
 ];
 return <View testID="owner-quick-help" style={{marginTop:-96,zIndex:3,borderRadius:33,borderWidth:1,borderColor:m.dark?'#E6CDA94D':'#FFFFFF',backgroundColor:m.dark?'#211A16F5':'#FFF9EFF5',padding:14,gap:19,boxShadow:'0px 16px 35px #21150C25'}}>
  <View pointerEvents="none" style={{height:2,marginHorizontal:54,backgroundColor:m.bronze,borderRadius:2}}/>
  <View style={{paddingHorizontal:5,gap:8}}><View style={{flexDirection:m.row,alignItems:'center',gap:13}}><View style={{flex:1,height:1,backgroundColor:m.border}}/><Text style={{fontFamily:'MechanicEditorial',fontSize:22,letterSpacing:4,color:m.ink}}>MOTEXA</Text><View style={{flex:1,height:1,backgroundColor:m.border}}/></View><OwnerEditorial style={{fontSize:m.ar?25:36,lineHeight:m.ar?42:48}}>{m.t('Care, crafted for your car.','عناية تليق بسيارتك.')}</OwnerEditorial><Text style={{fontSize:12,lineHeight:24,color:m.muted,textAlign:m.align}}>{m.t('Your next step, in the right hands.','خطوتك القادمة، بين أيدي أهل الخبرة.')}</Text></View>
  <View testID="home-service-grid" style={{gap:12}}>{[0,2].map(start=><View key={start} style={{flexDirection:m.row,gap:12}}>{services.slice(start,start+2).map((s,i)=><View testID={'service-slot-'+s.key} key={s.key} style={{flex:1,minWidth:0,height:244}}><Pressable testID={'console-'+s.key} focusVisibleOnly accessibilityRole="button" accessibilityLabel={m.t(s.en,s.ar)} accessibilityHint={s.key==='mechanic'?m.t('Choose your mechanic service','اختيار طريقة خدمة الميكانيكي'):m.t('Service introduction. Requests are not available yet.','تعريف بالخدمة، الطلبات غير متاحة بعد.')} onPress={()=>{void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(()=>{});onOpen(s.key);}} style={({pressed})=>({flex:1,borderRadius:21,borderWidth:1,borderColor:m.border,backgroundColor:m.canvas,overflow:'hidden',opacity:pressed?.86:1})}>
   <View style={{height:145,overflow:'hidden',backgroundColor:'#211A16'}}><Image accessible={false} source={s.image} contentPosition={s.position} contentFit="cover" transition={0} style={{position:'absolute',inset:0}}/><LinearGradient pointerEvents="none" colors={['#17100C88','#17100C00','#17100C44']} locations={[0,.55,1]} style={{position:'absolute',inset:0}}/><Text style={{position:'absolute',top:10,left:m.ar?undefined:12,right:m.ar?12:undefined,fontSize:10,lineHeight:20,fontVariant:['tabular-nums'],letterSpacing:1,color:'#FFF5EA'}}>{'0'+(start+i+1)}</Text></View>
   <View style={{paddingHorizontal:11,paddingTop:10,gap:3}}><View style={{flexDirection:m.row,alignItems:'center',gap:4}}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} style={{flex:1,minWidth:0,fontSize:m.ar?17:19,lineHeight:27,fontWeight:'600',color:m.ink,textAlign:m.align}}>{m.t(s.en,s.ar)}</Text><Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={17} color={m.bronze}/></View><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.72} style={{fontSize:10,lineHeight:20,color:m.muted,textAlign:m.align}}>{m.t(s.body,s.arabic)}</Text><Text style={{fontSize:9,lineHeight:19,color:m.bronze,textAlign:m.align}}>{s.key==='mechanic'?m.t('Explore service','اختر طريقة العناية'):s.key==='ai'?m.t('In development','قيد التطوير'):m.t('Coming soon','قريبًا')}</Text></View>
  </Pressable></View>)}</View>)}</View>
  {!!onRequests&&<Pressable accessibilityRole="button" accessibilityLabel={m.t('Quick track requests','متابعة الطلبات سريعًا')} onPress={onRequests} style={{minHeight:53,paddingHorizontal:6,borderTopWidth:1,borderColor:m.border,flexDirection:m.row,gap:11,alignItems:'center'}}><Ionicons name="navigate-outline" size={17} color={m.bronze}/><Text style={{flex:1,fontSize:12,lineHeight:24,color:m.ink,textAlign:m.align}}>{m.t('Continue your service journey','تابع رحلة العناية بسيارتك')}</Text><Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={18} color={m.bronze}/></Pressable>}
 </View>;
}
