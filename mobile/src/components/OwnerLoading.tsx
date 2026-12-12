import {View} from 'react-native';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import {ownerShowcase} from './DesignTokens';

export default function OwnerLoading() {
  const m=useMechanicTheme();
  return (
    <View testID="owner-loading-skeleton" accessibilityState={{busy:true}} style={{gap:ownerShowcase.spacing.gap,paddingTop:ownerShowcase.spacing.section}}>
      <Text accessibilityLiveRegion="polite" accessibilityRole="header"
        style={{fontSize:ownerShowcase.typography.heading,fontWeight:'700',color:m.ink,textAlign:m.align}}>
        {m.t('Getting everything ready','بنجهّز رحلتك')}
      </Text>
      <Text style={{fontSize:ownerShowcase.typography.body,color:m.muted,textAlign:m.align}}>
        {m.t('Loading your vehicles and service requests.','بنحمّل سياراتك وطلبات الخدمة.')}
      </Text>
      <View aria-hidden style={{height:172,borderRadius:ownerShowcase.radius.hero,borderWidth:1,borderColor:m.border,backgroundColor:m.soft}}/>
      {[0,1,2].map(item=>(
        <View key={item} aria-hidden style={{minHeight:57,borderRadius:ownerShowcase.radius.card,borderWidth:1,borderColor:m.border,
          padding:12,gap:9,flexDirection:m.row,alignItems:'center',backgroundColor:m.surface}}>
          <View style={{width:31,height:31,borderRadius:10,backgroundColor:m.soft}}/>
          <View style={{flex:1,gap:7,alignItems:m.ar?'flex-end':'flex-start'}}>
            <View style={{height:8,width:'60%',borderRadius:5,backgroundColor:m.soft}}/>
            <View style={{height:6,width:'40%',borderRadius:5,backgroundColor:m.soft}}/>
          </View>
        </View>
      ))}
    </View>
  );
}
