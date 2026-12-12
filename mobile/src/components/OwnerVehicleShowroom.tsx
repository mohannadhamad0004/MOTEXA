import {View} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import {workshopJourney} from './DesignTokens';
import OwnerMakeBadge from './OwnerMakeBadge';
import OwnerReferenceCar from './OwnerReferenceCar';
import OwnerVehiclePhoto from './OwnerVehiclePhoto';
import {ownerVehicleArt} from './OwnerVehicleCard';
import {ownerFuel} from './OwnerVehicleCard';
import type {OwnerVehicle} from './OwnerTypes';

export default function OwnerVehicleShowroom({vehicle,context}:{vehicle:OwnerVehicle;context:string}) {
  const m=useMechanicTheme();
  const colors=m.dark?workshopJourney.dark:workshopJourney.light;
  const photo=!!(vehicle.photoUpdatedAt||vehicle.photoDataUri);
  const reference=photo?null:ownerVehicleArt(vehicle);
  return <View style={{backgroundColor:colors.surface,borderRadius:24,overflow:'hidden',borderWidth:1,borderColor:colors.border}}>
    <LinearGradient colors={[colors.surface,colors.highlight,colors.surface]} locations={[0,.57,1]} style={{position:'absolute',inset:0}}/>
    <View style={{paddingHorizontal:16,paddingTop:15,gap:4}}>
      <Text style={{fontSize:11,lineHeight:20,color:m.bronze,textAlign:m.align}}>{context}</Text>
      <Text accessibilityRole="header" testID="drive-selected-vehicle" style={{fontSize:24,lineHeight:33,fontWeight:'700',color:m.ink,textAlign:m.align}}>
        {vehicle.make+' '+vehicle.model}
      </Text>
    </View>
    {photo?<OwnerVehiclePhoto key={vehicle.id+':'+vehicle.photoUpdatedAt} vehicle={vehicle} height={151}/>:reference?
      <View testID="owner-vehicle-reference" style={{paddingHorizontal:12}}>
        <View style={{height:132}}><OwnerReferenceCar make={vehicle.make} source={reference.source}/></View>
        <Text style={{fontSize:10,lineHeight:16,color:m.muted,textAlign:m.align,paddingHorizontal:4,paddingBottom:9}}>
          {m.t('Model reference photo','صورة مرجعية للموديل')}
        </Text>
      </View>:<View style={{minHeight:100,justifyContent:'center',alignItems:'center'}}>
        <OwnerMakeBadge make={vehicle.make} size={60}/>
      </View>}
    <View style={{flexDirection:m.row,borderTopWidth:1,borderColor:colors.border,paddingHorizontal:16,paddingVertical:11,gap:14}}>
      {[
        {label:m.t('Model year','سنة الصنع'),value:String(vehicle.year)},
        {label:m.t('Fuel','الوقود'),value:m.t(...(ownerFuel[vehicle.fuel]||['Unspecified','غير محدد']))},
      ].map(field=><View key={field.label} style={{flex:1,gap:2}}>
        <Text style={{fontSize:11,lineHeight:18,color:m.muted,textAlign:m.align}}>{field.label}</Text>
        <Text style={{fontSize:14,lineHeight:20,fontWeight:'600',color:m.ink,textAlign:m.align}}>{field.value}</Text>
      </View>)}
    </View>
  </View>;
}
