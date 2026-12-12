import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useMechanicTheme} from './MechanicUI';
import {Text} from './MotexaVisual';
import {WorkshopGlass} from './design-system/WorkshopGlass';
import {automotiveEditorial as palette} from './design-system/automotiveEditorial';

export function DriveReadout({minutes,kilometers,arrived=false}:{minutes:number;kilometers:string;arrived?:boolean}){
  const m=useMechanicTheme();
  const time=new Intl.NumberFormat(m.ar?'ar':'en').format(minutes);
  const metrics=[{value:time,label:m.t('Minutes','دقائق')},{value:kilometers,label:m.t('Kilometers','كيلومترات')}];
  return <View testID="workshop-drive-readout" style={{direction:'ltr',padding:12,gap:8}}>
    <WorkshopGlass radius={19}/>
    <View style={{flexDirection:m.row,alignItems:'center',gap:8}}>
      <Ionicons name={arrived?'checkmark-circle-outline':'navigate-circle-outline'} size={22} color={m.bronze} accessible={false}/>
      <Text accessibilityLiveRegion={arrived?'polite':'none'}
        style={{flex:1,fontSize:13,lineHeight:21,fontWeight:'600',color:m.ink,textAlign:m.align}}>
        {arrived?m.t('You’ve arrived','وصلت إلى الورشة'):m.t('Estimated drive remaining','الوقت والمسافة المتبقّيان')}
      </Text>
    </View>
    {!arrived&&<View style={{flexDirection:m.row,gap:8}}>
      {metrics.map(metric=><View key={metric.label} style={{flex:1,minWidth:0,padding:8,
        borderRadius:12,backgroundColor:m.surface}}>
        <Text style={{fontSize:28,lineHeight:34,color:m.ink,fontFamily:m.ar?undefined:palette.serif,
          fontWeight:'600',fontVariant:['tabular-nums'],textAlign:m.align}}>{metric.value}</Text>
        <Text style={{fontSize:12,lineHeight:18,color:m.muted,textAlign:m.align}}>{metric.label}</Text>
      </View>)}
    </View>}
  </View>;
}

