import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useMechanicTheme} from '../MechanicUI';
import {Text} from '../MotexaVisual';

export function Chip({label,icon,active=false}:{label:string;icon?:keyof typeof Ionicons.glyphMap;active?:boolean}){
  const m=useMechanicTheme();
  return <View style={{maxWidth:'100%',flexDirection:m.row,alignItems:'center',gap:5,minHeight:29,
    paddingHorizontal:11,paddingVertical:2,borderRadius:20,borderWidth:1,
    borderColor:active?m.bronze:m.border,backgroundColor:active?m.soft:m.surface}}>
    {icon&&<Ionicons aria-hidden name={icon} size={13} color={active?m.bronze:m.muted}/>}
    <Text style={{flexShrink:1,fontSize:12,lineHeight:20,color:active?m.ink:m.muted}}>{label}</Text>
  </View>;
}
