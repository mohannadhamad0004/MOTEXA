import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useMechanicTheme} from '../MechanicUI';
import {Text} from '../MotexaVisual';
import {GlassPanel} from './GlassPanel';
import {Button} from './Button';
import {Skeleton} from './Skeleton';

type Props={kind:'loading'|'empty'|'error';title:string;detail?:string;
  action?:{label:string;onPress:()=>void}};

export function JourneyState({kind,title,detail,action}:Props){
  const m=useMechanicTheme();
  return <GlassPanel testID={'journey-state-'+kind} accessibilityLiveRegion="polite"
    accessibilityState={{busy:kind==='loading'}} padding={15}>
    <View style={{flexDirection:m.row,alignItems:'center',gap:8}}>
      <Ionicons aria-hidden name={kind==='error'?'alert-circle-outline':kind==='empty'?'search-outline':'time-outline'} size={20} color={m.bronze}/>
      <Text accessibilityRole="header" style={{flex:1,fontSize:16,lineHeight:24,color:m.ink,fontWeight:'700',textAlign:m.align}}>{title}</Text>
    </View>
    {!!detail&&<Text style={{fontSize:13,lineHeight:21,color:m.muted,textAlign:m.align}}>{detail}</Text>}
    {kind==='loading'&&<Skeleton/>}
    {action&&<Button secondary label={action.label} onPress={action.onPress}/>}
  </GlassPanel>;
}
