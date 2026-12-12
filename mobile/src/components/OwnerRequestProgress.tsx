import {WorkshopGlass} from './design-system/WorkshopGlass';
import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';

/** This is service-state progress, not a map, ETA or simulated GPS journey. */
export default function OwnerRequestProgress({status,arrived,workshop=false}:{status:string;arrived?:boolean;workshop?:boolean}){
 const m=useMechanicTheme();
 const standard=[{en:'Sent',ar:'أُرسل',icon:'paper-plane-outline'},{en:'Accepted',ar:'مقبول',icon:'checkmark-outline'},{en:'In service',ar:'قيد العمل',icon:'build-outline'},{en:'Complete',ar:'مكتمل',icon:'flag-outline'}] as const;
 const steps=workshop?[...standard.slice(0,2),{en:'Arrived',ar:'وصل',icon:'location-outline'} as const,...standard.slice(2)]:standard;
 const stage=status==='NEW'?0:status==='ACCEPTED'?(workshop&&arrived?2:1):status==='IN_PROGRESS'?steps.length-2:status==='COMPLETED'?steps.length-1:-1;
 if(stage<0)return <View style={{flexDirection:m.row,alignItems:'center',gap:10,paddingVertical:14,borderTopWidth:1,borderColor:m.border}}><Ionicons name={status==='DECLINED'?'close-circle-outline':'ban-outline'} size={25} color={m.muted}/><Text style={{flex:1,fontSize:13,lineHeight:25,color:m.muted,textAlign:m.align}}>{m.t(status==='DECLINED'?'The mechanic declined this request.':'This request was cancelled.',status==='DECLINED'?'الميكانيكي اعتذر عن هذا الطلب.':'تم إلغاء هذا الطلب.')}</Text></View>;
 return <View accessible accessibilityLabel={m.t(steps[stage].en,steps[stage].ar)} style={{gap:12,padding:12,borderRadius:20,overflow:'hidden',borderWidth:1,borderColor:m.border}}><WorkshopGlass radius={20}/><Text style={{fontSize:12,fontWeight:'700',color:m.ink,textAlign:m.align}}>{m.t('Request journey','رحلة الطلب')}</Text><View style={{flexDirection:m.row}}>{steps.map((step,i)=><View key={step.en} style={{flex:1,alignItems:'center',gap:8}}><View style={{width:'100%',height:40,alignItems:'center',justifyContent:'center'}}>{i>0&&<View style={{position:'absolute',width:'50%',[m.ar?'right':'left']:0,height:2,backgroundColor:i<=stage?m.bronze:m.border}}/>}{i<steps.length-1&&<View style={{position:'absolute',width:'50%',[m.ar?'left':'right']:0,height:2,backgroundColor:i<stage?m.bronze:m.border}}/>}<View style={{width:34,height:34,borderRadius:17,borderWidth:1,borderColor:i<=stage?m.bronze:m.border,backgroundColor:i<=stage?m.bronze:m.surface,alignItems:'center',justifyContent:'center'}}><Ionicons name={i<stage||stage===steps.length-1?'checkmark':step.icon} size={15} color={i<=stage?'#FFF8EF':m.muted}/></View></View><Text style={{fontSize:10,lineHeight:16,fontWeight:i===stage?'700':'400',color:i===stage?m.ink:m.muted,textAlign:'center'}}>{m.t(step.en,step.ar)}</Text></View>)}</View></View>;
}