import {WorkshopGlass} from './design-system/WorkshopGlass';
import {View} from 'react-native';
import {Text} from './MotexaVisual';
import {OwnerEditorial} from './CustomerType';
import {useMechanicTheme} from './MechanicUI';
import {OwnerIconButton} from './OwnerUI';

export default function OwnerRequestsIntro({current,history,active,loading,onRefresh}:{current:number;history:number;active:boolean;loading:boolean;onRefresh:()=>void}){
 const m=useMechanicTheme();
 return <View style={{borderRadius:24,minHeight:170,overflow:'hidden',borderWidth:1,borderColor:m.border}}><WorkshopGlass radius={24}/>
  <View style={{padding:18,flex:1,justifyContent:'space-between'}}><View style={{flexDirection:m.row,alignItems:'center',gap:12}}><View style={{flex:1,gap:3}}><Text style={{fontSize:10,letterSpacing:m.ar?0:1.6,color:m.bronze,textAlign:m.align}}>MOTEXA / {m.t('SERVICE CONTROL','متابعة الخدمة')}</Text><OwnerEditorial style={{fontSize:m.ar?28:36,lineHeight:44,color:m.ink}}>{m.t('My requests','طلباتي')}</OwnerEditorial></View><OwnerIconButton label={m.t('Refresh requests','تحديث الطلبات')} icon="refresh-outline" onPress={onRefresh} disabled={loading}/></View>
   <View style={{flexDirection:m.row,gap:18,borderTopWidth:1,borderColor:'#E1B58040',paddingTop:10}}>{[{count:current,en:'Active requests',ar:'الطلبات الحالية',selected:active},{count:history,en:'In your history',ar:'بسجل الخدمات',selected:!active}].map((s,i)=><View key={s.en} style={{flex:1,gap:4,borderEndWidth:i===0?1:0,borderColor:'#E1B58040'}}><Text style={{fontSize:25,lineHeight:30,fontWeight:'600',color:s.selected?m.bronze:m.ink,textAlign:m.align}}>{String(s.count).padStart(2,'0')}</Text><Text style={{fontSize:12,lineHeight:22,color:m.muted,textAlign:m.align}}>{m.t(s.en,s.ar)}</Text></View>)}</View>
  </View>
 </View>;
}
