import type {ReactNode} from 'react';
import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {MotexaJourneyLine} from './design-system/MotexaJourneyLine';
import {WorkshopGlass} from './design-system/WorkshopGlass';
import {automotiveEditorial as palette} from './design-system/automotiveEditorial';
import {Text} from './MotexaVisual';
import {workshopJourney} from './DesignTokens';
import {useMechanicTheme} from './MechanicUI';

export default function WorkshopDriveOverview({name,address,stage,steps,preview=false,readout,children}:{
  name:string;address?:string|null;stage:number;steps?:string[];preview?:boolean;readout?:ReactNode;children?:ReactNode;
}){
  const m=useMechanicTheme();
  const colors=m.dark?workshopJourney.dark:workshopJourney.light;
  const labels=[m.t('Discovery','اختيار الورشة'),m.t('Request','إرسال الطلب'),...(steps||[m.t('Accepted','تم القبول'),m.t('On the road','في الطريق'),m.t('Arrived','تم الوصول')])];
  return <View testID="workshop-drive-overview" style={{borderRadius:20,borderWidth:1,borderColor:colors.border,overflow:'hidden',backgroundColor:colors.surface}}>
    <View style={{position:'relative'}}>
    {children}
    <View pointerEvents="none" style={{position:'absolute',top:10,start:10,end:10,padding:10,gap:3}}>
      <WorkshopGlass radius={19}/>
      <View style={{flexDirection:m.row,alignItems:'center',gap:7}}>
        <Ionicons name="navigate-circle-outline" size={19} color={m.bronze}/>
        <Text style={{flex:1,fontSize:12,lineHeight:20,color:m.bronze,fontWeight:'700',textAlign:m.align}}>
          {preview?m.t('Workshop drive preview','معاينة رحلة الورشة'):m.t('Workshop drive','الطريق للورشة')}
        </Text>
      </View>
      <Text accessibilityRole="header" style={{fontSize:23,lineHeight:30,fontFamily:m.ar?undefined:palette.serif,fontWeight:'600',color:m.ink,textAlign:m.align}}>{name}</Text>
      {!!address&&<Text style={{fontSize:12,lineHeight:20,color:m.muted,textAlign:m.align}}>{address}</Text>}
    </View>
    {readout&&<View pointerEvents="none" style={{position:'absolute',bottom:21,start:10,end:10}}>{readout}</View>}
    </View>
    <MotexaJourneyLine labels={labels} stage={stage+2}/>
  </View>;
}
