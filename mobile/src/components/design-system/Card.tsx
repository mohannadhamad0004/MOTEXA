import {View,type ViewProps} from 'react-native';
import {ownerShowcase} from '../DesignTokens';
import {useMechanicTheme} from '../MechanicUI';

export type CardProps=ViewProps&{padding?:number};

export function Card({style,padding=18,...props}:CardProps){
  const m=useMechanicTheme();
  return <View {...props} style={[{
    minWidth:0,borderRadius:ownerShowcase.radius.panel,borderWidth:1,borderColor:m.border,
    backgroundColor:m.surface,overflow:'hidden',padding,gap:14,
  },style]}/>;
}
