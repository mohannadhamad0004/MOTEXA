import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useMechanicTheme} from '../MechanicUI';
import {Text} from '../MotexaVisual';

export function Rating({value,count}:{value?:number|null;count?:number|null}){
  const m=useMechanicTheme();
  if(value==null||!Number.isFinite(value))return null;
  return <View style={{flexDirection:m.row,alignItems:'center',gap:4}}>
    <Ionicons aria-hidden name="star" size={13} color={m.bronze}/>
    <Text style={{fontSize:12,fontWeight:'700',color:m.ink}}>{value.toFixed(1)}</Text>
    {count!=null&&<Text style={{fontSize:11,color:m.muted}}>{'('+count+')'}</Text>}
  </View>;
}
