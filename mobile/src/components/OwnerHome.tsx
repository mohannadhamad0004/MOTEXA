import {WorkshopGlass} from './design-system/WorkshopGlass';
import {OwnerEditorial} from './CustomerType';
import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import OwnerAutomotiveHome from './OwnerAutomotiveHome';
import Pressable from './MotionPressable';
import type {OwnerVehicle,OwnerRequest} from './OwnerTypes';

type Props={name:string;vehicle?:OwnerVehicle;vehicles?:OwnerVehicle[];requests:OwnerRequest[];paused:boolean;busy?:boolean;onIntelligence?:()=>void;onVehicleDetails?:()=>void;onToggleMotion:()=>void;onServices:()=>void;onGarage:()=>void;onRequests:()=>void;onResumeWorkshop?:()=>void;onMechanic?:()=>void;onSelectVehicle?:(v:OwnerVehicle)=>Promise<void>;onService?:(key:'parts'|'towing'|'ai')=>void};
export default function OwnerHome(p:Props){
 const m=useMechanicTheme(),active=p.requests.filter(r=>['NEW','ACCEPTED','IN_PROGRESS'].includes(r.status));
 const openService=p.onIntelligence?(service:'parts'|'towing'|'ai')=>{
  if(service==='ai'){if(!p.busy)p.onIntelligence?.();}
  else p.onService?.(service);
 }:p.onService;
 return <View testID="owner-immersive-home" style={{gap:23,paddingBottom:18}}>
  <View style={{flexDirection:m.row,alignItems:'center',gap:12,minHeight:62,paddingHorizontal:14,borderRadius:22,overflow:'hidden',borderWidth:1,borderColor:m.border}}><WorkshopGlass radius={22}/><OwnerEditorial numberOfLines={1} style={{flex:1,fontSize:m.ar?23:30,lineHeight:40}}>{m.t('Your automotive world','عالمك للعناية بالسيارة')}</OwnerEditorial><Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={m.t('Open my requests','فتح طلباتي')} onPress={p.onRequests} style={{minWidth:46,minHeight:46,flexDirection:m.row,alignItems:'center',justifyContent:'center',gap:5}}><Ionicons name="notifications-outline" size={20} color={m.ink}/>{!!active.length&&<Text style={{fontSize:12,color:m.bronze}}>{active.length}</Text>}</Pressable></View>
  {p.onResumeWorkshop&&<Pressable testID="owner-resume-workshop-draft" focusVisibleOnly accessibilityRole="button"
    onPress={p.onResumeWorkshop} disabled={p.busy}
    style={{minHeight:48,paddingHorizontal:12,flexDirection:m.row,alignItems:'center',gap:10,
      overflow:'hidden',borderWidth:1,borderColor:m.border,borderRadius:16}}><WorkshopGlass radius={16}/>
    <Ionicons name="time-outline" size={19} color={m.bronze} accessible={false}/>
    <Text style={{flex:1,fontSize:13,color:m.ink,textAlign:m.align}}>
      {m.t('Continue saved request','استكمال الطلب المحفوظ')}
    </Text>
    <Ionicons name={m.ar?'chevron-back':'chevron-forward'} size={17} color={m.bronze} accessible={false}/>
  </Pressable>}
  <OwnerAutomotiveHome onRequests={p.onRequests} paused={p.paused} onMechanic={p.onMechanic||p.onServices} onService={openService}/>
 </View>;
}
