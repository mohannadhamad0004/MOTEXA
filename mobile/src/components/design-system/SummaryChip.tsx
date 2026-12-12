import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useMechanicTheme} from '../MechanicUI';
import {ownerShowcase} from '../DesignTokens';
import {Text} from '../MotexaVisual';
import {GlassPanel} from './GlassPanel';

export function SummaryChip({problem,vehicle,service,workshop,compact=false}:{problem?:string;vehicle?:string;service?:string;workshop?:string;compact?:boolean}){
  const m=useMechanicTheme();
  const fields=[
    {key:'problem',label:m.t('Problem','المشكلة'),value:problem,icon:'pulse-outline'},
    {key:'car',label:m.t('Car','السيارة'),value:vehicle,icon:'car-sport-outline'},
    {key:'service',label:workshop?m.t('Workshop','الورشة'):m.t('Service','الخدمة'),value:workshop||service,icon:workshop?'storefront-outline':'construct-outline'},
  ] as const;
  const visible=fields.filter(field=>Boolean(field.value?.trim()));
  if(!visible.length)return null;

  if(compact)return <GlassPanel frosted testID="journey-summary" padding={7} style={{borderRadius:13,marginBottom:8,gap:0}}>
    <View style={{flexDirection:m.row,alignItems:'stretch',gap:6}}>
      {visible.map(field=><View key={field.key} style={{flex:1,minWidth:0,flexDirection:m.row,alignItems:'center',gap:5,paddingHorizontal:3}}>
        <Ionicons aria-hidden name={field.icon} size={15} color={m.bronze}/>
        <Text accessibilityLabel={field.label+': '+field.value} style={{flex:1,fontSize:11,lineHeight:15,color:m.ink,textAlign:m.align}}>{field.value}</Text>
      </View>)}
    </View>
  </GlassPanel>;

  return <GlassPanel testID="journey-summary" padding={10} style={{borderRadius:16,marginBottom:10,gap:0}}>
    <View pointerEvents="none" style={{position:'absolute',width:3,top:0,bottom:0,
      left:m.ar?undefined:0,right:m.ar?0:undefined,backgroundColor:ownerShowcase.color.copper}}/>
    <View style={{flexDirection:m.row,flexWrap:'wrap',columnGap:11,rowGap:5}}>
      {visible.map(field=><View key={field.key} style={{flexDirection:m.row,alignItems:'center',gap:6,minWidth:0,maxWidth:'100%'}}>
        <View aria-hidden style={{width:22,height:22,borderRadius:8,backgroundColor:m.soft,
          alignItems:'center',justifyContent:'center'}}>
          <Ionicons name={field.icon} size={14} color={m.bronze}/>
        </View>
        <Text numberOfLines={2} style={{flexShrink:1,fontSize:11,lineHeight:17,color:m.ink,textAlign:m.align}}>
          <Text style={{fontWeight:'700',color:m.bronze}}>{field.label+' · '}</Text>{field.value}
        </Text>
      </View>)}
    </View>
  </GlassPanel>;
}
