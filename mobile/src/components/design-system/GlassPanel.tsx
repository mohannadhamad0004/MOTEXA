import {Platform,View,type ViewStyle} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {ownerShowcase} from '../DesignTokens';
import {useMechanicTheme} from '../MechanicUI';
import {Card,type CardProps} from './Card';

export function GlassPanel({children,style,frosted=false,...props}:CardProps&{frosted?:boolean}){
  const m=useMechanicTheme();
  const finish:ViewStyle&{backdropFilter?:string}=frosted?{
    backgroundColor:m.dark?'#302219A6':'#F7E7D19C',
    ...(Platform.OS==='web'?{backdropFilter:'blur(15px) saturate(1.2)'}:{}),
  }:{};
  return <Card {...props} style={[{
    borderColor:m.dark?'#E0A36F40':m.border,
    boxShadow:m.dark?ownerShowcase.shadows.dark:ownerShowcase.shadows.surface,
  },finish,style]}>
    <LinearGradient pointerEvents="none" colors={frosted?(m.dark?['#F6CEA224','#70472729','#18110D50']:['#FFFFFBC7','#FFF6EB19','#E1AD7B44']):
      m.dark?['#302720','#211A16','#1B1512']:['#FFFCF7','#F9F0E4','#FDF8EF']}
      start={{x:0,y:0}} end={{x:1,y:1}} style={{position:'absolute',inset:0}}/>
    <View pointerEvents="none" style={{position:'absolute',left:24,right:24,top:0,height:1,
      backgroundColor:frosted?'#FFF5DF88':m.dark?'#F2D5B62B':'#FFF8ED'}}/>
    {children}
  </Card>;
}
