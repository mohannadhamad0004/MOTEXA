import {View} from 'react-native';
import {useLanguage} from '../i18n/LanguageContext';
import BrandWordmark from './BrandWordmark';

export default function Logo({light=false, size=21, rule=false}:{light?:boolean;size?:number;rule?:boolean}) {
  const {isArabic}=useLanguage();
  return <View testID="motexa-logo" style={{flex:1,minWidth:0}}>
    <BrandWordmark mirrored={isArabic} light={light} size={size} rule={rule} style={rule?{flex:1}:undefined}/>
  </View>;
}
