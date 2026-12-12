import {View} from 'react-native';
import {Image} from 'expo-image';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import {OwnerEditorial} from './CustomerType';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import Pressable from './MotionPressable';

type Service='mechanic'|'parts'|'towing'|'ai';
type Props={onOpen:(key:Service)=>void;onRequests?:()=>void};

/** Direct entrances. Photography illustrates each service; unfinished services stay explicit. */
export default function OwnerServiceAtelier({onOpen,onRequests}:Props){
 const m=useMechanicTheme();
 const services={
  mechanic:{image:require('../../assets/images/owner-workshop-podrez.jpg'),name:m.t('Mechanics','الميكانيكي'),detail:m.t('Workshop · At your car · Online','ورشة · لموقعك · عن بُعد'),number:'01'},
  parts:{image:require('../../assets/images/department-tires-tuccera.jpg'),name:m.t('Spare parts','قطع الغيار'),detail:m.t('Coming soon','قريبًا'),number:'02'},
  towing:{image:require('../../assets/images/department-towing-jonathan.jpg'),name:m.t('Towing','الونشات'),detail:m.t('Coming soon','قريبًا'),number:'03'},
  ai:{image:require('../../assets/images/owner-diagnostics.jpg'),name:m.t('AI assistance','المساعد الذكي'),detail:m.t('Preliminary guidance · In development','إرشاد أولي · قيد التطوير'),number:'04'},
 };
 function entrance(key:Service,height:number,featured=false){const s=services[key];return <Pressable key={key} testID={'console-'+key} accessibilityRole="button" accessibilityLabel={s.name} accessibilityHint={key==='mechanic'?m.t('Choose workshop, mobile service or online consultation','اختيار الورشة أو الخدمة لموقعك أو الاستشارة'):m.t('Explore this service. Requests are not available yet.','التعرف على الخدمة. الطلبات غير متاحة بعد.')} onPress={()=>onOpen(key)} style={({pressed})=>({height,overflow:'hidden',borderRadius:featured?24:18,backgroundColor:'#211A16',opacity:pressed?.88:1,borderWidth:1,borderColor:'#E6D1B52B'})}>
  <Image accessible={false} source={s.image} contentFit="cover" transition={0} style={{position:'absolute',inset:0}}/>
  <LinearGradient pointerEvents="none" colors={['#0C0E0C10','#10120F30','#10120FF2']} locations={[0,.35,1]} style={{position:'absolute',inset:0}}/>
  <View style={{position:'absolute',top:13,left:13,right:13,flexDirection:m.row,justifyContent:'space-between',alignItems:'center'}}><Text style={{fontSize:10,letterSpacing:1.5,color:'#FFF5E5'}}>{s.number}</Text><View style={{width:30,height:30,borderRadius:15,borderWidth:1,borderColor:'#FFFFFF65',backgroundColor:'#16171340',alignItems:'center',justifyContent:'center'}}><Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={16} color="#FFF5E5"/></View></View>
  <View style={{position:'absolute',bottom:featured?20:13,left:featured?18:13,right:13,gap:featured?10:4}}>
   {featured&&<Text style={{fontSize:9,lineHeight:18,letterSpacing:m.ar?0:1.5,color:'#ECD3AE',textAlign:m.align}}>{m.t('CARE THAT GOES FURTHER','عناية ترافق طريقك')}</Text>}
   <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{fontFamily:!m.ar&&featured?'MechanicEditorial':undefined,fontSize:featured?(m.ar?20:27):key==='ai'?22:17,lineHeight:featured?38:27,color:'#FFF9EF',fontWeight:featured?'400':'600',textAlign:m.align}}>{s.name}</Text>
   <Text style={{fontSize:featured?11:10,lineHeight:21,color:'#E6D4BE',textAlign:m.align}}>{s.detail}</Text>
   {featured&&<View style={{alignSelf:m.ar?'flex-end':'flex-start',marginTop:4,paddingBottom:5,borderBottomWidth:1,borderColor:'#E3BD89'}}><Text style={{fontSize:12,lineHeight:24,color:'#FFE4BC'}}>{m.t('Find your specialist','اختر أهل الخبرة')}</Text></View>}
  </View>
 </Pressable>;}
 return <View testID="owner-quick-help" style={{marginTop:-42,zIndex:3,borderRadius:30,borderWidth:1,borderColor:m.dark?'#E9D5BA35':'#FFFFFF',backgroundColor:m.dark?'#211A16F5':'#FFF9EFF5',padding:15,gap:19,boxShadow:'0px 12px 30px #21150C20'}}>
  <View style={{paddingHorizontal:5,paddingTop:7,gap:9}}>
   <View style={{flexDirection:m.row,gap:14,alignItems:'center'}}><Text style={{fontFamily:'MechanicEditorial',fontSize:18,letterSpacing:3,color:m.ink}}>MOTEXA</Text><View style={{height:1,flex:1,backgroundColor:m.border}}/><Text style={{fontSize:9,letterSpacing:m.ar?0:1.3,color:m.bronze}}>{m.t('SERVICE ATELIER','عناية بكل التفاصيل')}</Text></View>
   <OwnerEditorial style={{fontSize:m.ar?25:39,lineHeight:m.ar?42:53}}>{m.t('Every mile, considered.','عناية تليق بسيارتك.')}</OwnerEditorial>
   <Text style={{fontSize:12,lineHeight:24,color:m.muted,textAlign:m.align}}>{m.t('Your car. The right expertise. One clear next step.','سيارتك، والخبرة المناسبة لها. اختر من أين نبدأ.')}</Text>
  </View>
  <View accessibilityLabel={m.t('Automotive services','خدمات السيارة')} style={{gap:10}}>
   <View style={{flexDirection:m.row,gap:10}}><View style={{flex:1.15,minWidth:0}}>{entrance('mechanic',338,true)}</View><View style={{flex:1,minWidth:0,gap:10}}>{entrance('parts',164)}{entrance('towing',164)}</View></View>
   {entrance('ai',132)}
  </View>
  {!!onRequests&&<Pressable accessibilityRole="button" accessibilityLabel={m.t('Quick track requests','متابعة الطلبات سريعًا')} onPress={onRequests} style={{minHeight:52,paddingHorizontal:5,borderTopWidth:1,borderColor:m.border,flexDirection:m.row,gap:12,alignItems:'center'}}><Ionicons name="navigate-outline" size={18} color={m.bronze}/><View style={{flex:1,gap:2}}><Text style={{fontSize:13,lineHeight:24,color:m.ink,textAlign:m.align}}>{m.t('Continue your service journey','تابع رحلة العناية بسيارتك')}</Text><Text style={{fontSize:10,lineHeight:20,color:m.muted,textAlign:m.align}}>{m.t('Your requests and their latest updates','طلباتك وآخر تحديثاتها')}</Text></View><Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={19} color={m.bronze}/></Pressable>}
 </View>;
}
