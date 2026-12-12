import {WorkshopGlass} from './design-system/WorkshopGlass';
import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text} from './MotexaVisual';
import {OwnerEditorial} from './CustomerType';
import {useMechanicTheme} from './MechanicUI';
import Pressable from './MotionPressable';

export default function OwnerAccountIntro({name,vehicles,requests,onGarage,onRequests,onSettings}:{onSettings?:()=>void;name:string;vehicles:number;requests:number;onGarage:()=>void;onRequests:()=>void}){
 const m=useMechanicTheme();
 return <View style={{borderRadius:24,minHeight:255,overflow:'hidden',borderWidth:1,borderColor:m.border}}>
  <WorkshopGlass radius={24}/>
  {onSettings&&<Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={m.t('Account settings','إعدادات الحساب')} onPress={onSettings} style={{position:'absolute',zIndex:2,top:55,right:m.ar?undefined:22,left:m.ar?22:undefined,width:46,height:46,borderRadius:23,borderWidth:1,borderColor:'#D9AD7F66',backgroundColor:m.soft,alignItems:'center',justifyContent:'center'}}><Ionicons name="settings-outline" size={21} color="#E5BB8C"/></Pressable>}
  <View style={{padding:22,flex:1,justifyContent:'space-between'}}>
   <View style={{gap:3}}><Text style={{fontSize:10,letterSpacing:m.ar?0:2,color:m.bronze,textAlign:m.align}}>MOTEXA / PERSONAL SPACE</Text><OwnerEditorial style={{fontSize:m.ar?30:42,lineHeight:52,color:m.ink}}>{m.t('My account','حسابي')}</OwnerEditorial></View>
   <View style={{flexDirection:m.row,alignItems:'center',gap:15}}><View style={{width:64,height:64,borderRadius:32,borderWidth:1,borderColor:m.bronze,backgroundColor:m.soft,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:27,color:m.bronze}}>{name.trim().slice(0,1).toUpperCase()||'M'}</Text></View><View style={{flex:1,gap:5}}><Text style={{fontSize:10,letterSpacing:m.ar?0:1.8,color:m.bronze,textAlign:m.align}}>{m.t('CAR OWNER','صاحب السيارة')}</Text><Text numberOfLines={2} style={{fontSize:26,lineHeight:36,fontWeight:'600',color:m.ink,textAlign:m.align}}>{name}</Text></View></View>
   <View style={{flexDirection:m.row,gap:12,borderTopWidth:1,borderColor:'#E2B17B33',paddingTop:13}}>{[{n:vehicles,label:m.t('My cars','سياراتي'),icon:'car-sport-outline',action:onGarage},{n:requests,label:m.t('My requests','طلباتي'),icon:'navigate-outline',action:onRequests}].map((v,i)=><Pressable key={v.label} accessibilityRole="button" accessibilityLabel={v.label} onPress={v.action} style={{flex:1,flexDirection:m.row,alignItems:'center',gap:12,minHeight:58,borderEndWidth:i===0?1:0,borderColor:'#E2B17B33'}}><Ionicons name={v.icon as 'car-sport-outline'} size={23} color={m.bronze}/><View style={{gap:2}}><Text style={{fontSize:28,lineHeight:34,color:m.ink,fontWeight:'600'}}>{String(v.n).padStart(2,'0')}</Text><Text style={{fontSize:12,lineHeight:21,color:m.muted}}>{v.label}</Text></View></Pressable>)}</View>
  </View>
 </View>;
}
