import {View,Image} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import {OwnerButton,OwnerSurface,OwnerTag} from './OwnerControls';
import {OwnerIconButton} from './OwnerUI';
import OwnerVehicleFacts from './OwnerVehicleFacts';
import OwnerVehiclePhoto from './OwnerVehiclePhoto';
import OwnerMakeBadge from './OwnerMakeBadge';
import {ownerReferencePhotography} from './OwnerReferencePhotography';
import {type OwnerVehicle,type OwnerRequest} from './OwnerTypes';

type Props={vehicle:OwnerVehicle;requests:OwnerRequest[];busy:boolean;onEdit:()=>void;onUse:()=>void;onRequests:()=>void;onRemove:()=>void};
const statuses:Record<string,[string,string]>={NEW:['Awaiting response','بانتظار الرد'],ACCEPTED:['Accepted','مقبول'],IN_PROGRESS:['In progress','قيد التنفيذ'],COMPLETED:['Completed','مكتمل'],DECLINED:['Declined','اعتذر الميكانيكي'],CANCELLED:['Cancelled','ملغي']};
const current=(r:OwnerRequest)=>['NEW','ACCEPTED','IN_PROGRESS'].includes(r.status);
function dateLabel(value:string,ar:boolean){const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleDateString(ar?'ar':'en-GB',{year:'numeric',month:'short',day:'numeric'}):'—';}

/** A record of the saved vehicle and its linked requests, never a health score or service guarantee. */
export default function OwnerVehicleRecord({vehicle:v,requests,busy,onEdit,onUse,onRequests,onRemove}:Props){
 const m=useMechanicTheme(),photo=!!(v.photoUpdatedAt||v.photoDataUri),reference=ownerReferencePhotography(v);
 const history=requests.filter(r=>r.vehicleId===v.id).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
 const active=history.filter(current),completed=history.filter(r=>r.status==='COMPLETED');
 return <View testID="owner-vehicle-record" style={{gap:23}}>
  <View style={{flexDirection:m.row,alignItems:'center',gap:12}}>
   <View style={{flex:1,gap:5}}><Text style={{fontSize:11,letterSpacing:m.ar?0:1.5,color:m.bronze,textAlign:m.align}}>{v.make.toUpperCase()}</Text><Text accessibilityRole="header" style={{fontSize:29,lineHeight:42,color:m.ink,fontWeight:'600',textAlign:m.align}}>{v.model}</Text></View>
   <OwnerIconButton icon="create-outline" label={m.t('Edit selected vehicle','تعديل السيارة المختارة')} onPress={onEdit} disabled={busy}/>
  </View>
  <View style={{borderRadius:25,overflow:'hidden',borderWidth:1,borderColor:m.border,backgroundColor:m.soft}}>
   <View style={{paddingHorizontal:17,paddingVertical:12,flexDirection:m.row,alignItems:'center',justifyContent:'space-between',gap:9,borderBottomWidth:1,borderColor:m.border}}>
    <Text style={{fontSize:10,letterSpacing:1.5,color:m.bronze}}>MOTEXA / VEHICLE FILE</Text><OwnerTag label={m.t('Selected','مختارة')} active/>
   </View>
   {photo?<OwnerVehiclePhoto key={v.id+'-'+v.photoUpdatedAt} vehicle={v} height={220}/>:reference?<View style={{height:205,alignItems:'center',justifyContent:'center',padding:12}}><Image accessible={false} source={reference.source} resizeMode="contain" style={{width:'100%',height:'100%'}}/></View>:<View style={{padding:27,gap:13,alignItems:'center'}}><OwnerMakeBadge make={v.make} size={66}/><Text style={{fontSize:13,lineHeight:24,color:m.muted,textAlign:'center'}}>{m.t('Your own photo makes this vehicle file yours.','صورتك الخاصة تمنح ملف سيارتك هويته.')}</Text><OwnerButton secondary label={m.t('Add your car photo','إضافة صورة سيارتك')} onPress={onEdit} disabled={busy}/></View>}
   {!photo&&reference&&<Text style={{paddingHorizontal:15,paddingBottom:12,fontSize:10,lineHeight:19,color:m.muted,textAlign:m.align}}>{m.t('Reference photograph · not your own vehicle','صورة مرجعية، وليست صورة سيارتك')+' · '+reference.credit}</Text>}
  </View>
  <View style={{gap:10}}>
   <Text style={{fontSize:20,lineHeight:33,fontWeight:'600',color:m.ink,textAlign:m.align}}>{m.t('Care for this car.','العناية بهذه السيارة.')}</Text>
   <Text style={{fontSize:13,lineHeight:25,color:m.muted,textAlign:m.align}}>{m.t('Start with the car you know. Choose how you want a mechanic to help.','ابدأ من سيارتك، واختر طريقة المساعدة التي تناسبك.')}</Text>
   <OwnerButton label={m.t('Request a service for this car','طلب خدمة لهذه السيارة')} onPress={onUse} disabled={busy}/>
  </View>
  <OwnerVehicleFacts vehicle={v}/>
  <OwnerSurface>
   <View style={{flexDirection:m.row,alignItems:'center',gap:8}}><Ionicons name="trail-sign-outline" size={20} color={m.bronze}/><Text accessibilityRole="header" style={{flex:1,fontSize:18,lineHeight:29,fontWeight:'600',color:m.ink,textAlign:m.align}}>{m.t('Your service roadbook','سجل العناية بسيارتك')}</Text></View>
   <Text style={{fontSize:12,lineHeight:24,color:m.muted,textAlign:m.align}}>{m.t('Requests linked to this vehicle in MOTEXA.','طلبات هذه السيارة المسجّلة في MOTEXA.')}</Text>
   <View style={{flexDirection:m.row,borderTopWidth:1,borderBottomWidth:1,borderColor:m.border,paddingVertical:14,gap:14}}>
    {[{label:m.t('Requests','الطلبات'),value:history.length},{label:m.t('Current','الجارية'),value:active.length},{label:m.t('Completed','المكتملة'),value:completed.length}].map(item=><View key={item.label} style={{flex:1,gap:4}}><Text style={{fontSize:26,lineHeight:34,color:m.ink,textAlign:m.align}}>{String(item.value).padStart(2,'0')}</Text><Text style={{fontSize:11,lineHeight:21,color:m.muted,textAlign:m.align}}>{item.label}</Text></View>)}
   </View>
   {!!active.length&&<Text style={{fontSize:11,lineHeight:22,color:m.muted,textAlign:m.align}}>{m.t('Includes requests awaiting a response, accepted, or being serviced.','تشمل طلبات انتظار الرد والمقبولة وقيد التنفيذ.')}</Text>}
   {history.length?history.slice(0,3).map(r=><View key={r.id} style={{flexDirection:m.row,gap:11,paddingVertical:9,borderBottomWidth:1,borderColor:m.border}}><View style={{width:8,height:8,borderRadius:4,backgroundColor:current(r)?m.bronze:m.inactive,marginTop:9}}/><View style={{flex:1,gap:4}}><Text style={{fontSize:14,lineHeight:25,fontWeight:'600',color:m.ink,textAlign:m.align}}>{r.title}</Text><Text style={{fontSize:12,lineHeight:23,color:m.muted,textAlign:m.align}}>{r.mechanic.fullName+' · '+dateLabel(r.createdAt,m.ar)}</Text><Text style={{fontSize:11,lineHeight:22,color:m.bronze,textAlign:m.align}}>{m.t(...(statuses[r.status]||['Request','طلب']))}</Text></View></View>):<View style={{gap:7,paddingVertical:12}}><Text style={{fontSize:16,lineHeight:28,color:m.ink,textAlign:m.align}}>{m.t('A new chapter starts with your first request.','أول طلب يفتح صفحة العناية بسيارتك.')}</Text><Text style={{fontSize:12,lineHeight:24,color:m.muted,textAlign:m.align}}>{m.t('No service requests are linked to this car yet. This does not describe its mechanical condition.','لا توجد طلبات مرتبطة بهذه السيارة بعد. السجل لا يعبّر عن حالتها الميكانيكية.')}</Text></View>}
   {!!history.length&&<OwnerButton secondary label={m.t('View requests for this car','عرض طلبات هذه السيارة')} onPress={onRequests} disabled={busy}/>}
  </OwnerSurface>
  <View style={{gap:9,borderTopWidth:1,borderColor:m.border,paddingTop:17}}><Text style={{fontSize:12,lineHeight:24,color:m.muted,textAlign:m.align}}>{m.t('Edit the details or archive this vehicle when it leaves your collection. Existing requests retain their original vehicle details.','حدّث البيانات أو أزل السيارة عند الاستغناء عنها. تحتفظ الطلبات السابقة ببيانات السيارة وقت إرسالها.')}</Text><OwnerButton secondary label={m.t('Remove selected vehicle','إزالة السيارة المختارة')} onPress={onRemove} disabled={busy}/></View>
 </View>;
}
