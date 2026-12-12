import {View} from 'react-native';
import {Text} from '../MotexaVisual';
import {useMechanicTheme} from '../MechanicUI';
import {workshopJourney} from '../DesignTokens';

export function StatusTimeline({labels,stage}:{labels:string[];stage:number}){
  const m=useMechanicTheme();
  const c=m.dark?workshopJourney.dark:workshopJourney.light;
  return <View testID="workshop-status-timeline" style={{padding:8,flexDirection:m.row,gap:4}}>
    {labels.map((label,i)=><View key={label} style={{flex:1,minWidth:0,alignItems:'center',gap:5}}>
      <View style={{width:'100%',height:2,borderRadius:2,backgroundColor:i<=stage?c.filled:c.track}}/>
      <Text aria-current={i===stage?'step':undefined} style={{fontSize:10,lineHeight:15,textAlign:'center',
        color:i===stage?m.ink:m.muted,fontWeight:i===stage?'700':'400'}}>{label}</Text>
    </View>)}
  </View>;
}
