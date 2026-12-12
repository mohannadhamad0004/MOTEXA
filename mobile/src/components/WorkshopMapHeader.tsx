import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useLanguage} from '../i18n/LanguageContext';
import {useAppearance} from './Appearance';
import {ownerShowcase} from './DesignTokens';
import {Text,useReducedMotion} from './MotexaVisual';
import Pressable from './MotionPressable';
import {useMechanicTheme} from './MechanicUI';
import {workshopGlassInk} from './design-system/workshop-glass';
import {WorkshopGlass} from './design-system/WorkshopGlass';

export default function WorkshopMapHeader({onBack,busy}:{onBack?:()=>void;busy:boolean}){
  const m=useMechanicTheme();
  const {isArabic,toggleLanguage}=useLanguage();
  const {setMode}=useAppearance();
  const dark=m.dark;
  const reduced=useReducedMotion();
  const colors=workshopGlassInk(m.dark);
  const control={width:44,height:44,alignItems:'center' as const,justifyContent:'center' as const};
  return <View testID="workshop-floating-header" style={{flexDirection:m.row,alignItems:'center',gap:8}}>
    <Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={m.t('Back','رجوع')} disabled={busy} onPress={onBack}
      style={({pressed})=>[control,{transform:[{scale:pressed&&!reduced?.97:1}]}]}>
      <WorkshopGlass radius={22}/>
      <Ionicons name={m.ar?'arrow-forward':'arrow-back'} size={19} color={colors.ink}/>
    </Pressable>
    <View testID="owner-booking-road" accessibilityLabel={m.t('Request step 3 of 5','خطوة الطلب 3 من 5')}
      style={{flex:1,minWidth:0,minHeight:44,justifyContent:'center',paddingHorizontal:10,paddingVertical:5,gap:4}}>
      <WorkshopGlass/>
      <Text style={{fontSize:11,lineHeight:16,color:colors.ink,fontWeight:'700',textAlign:m.align}}>
        {m.t('Step 3 of 5 · Mechanic','الخطوة ٣ من ٥ · الميكانيكي')}
      </Text>
      <View aria-hidden style={{height:3,borderRadius:3,backgroundColor:colors.outline,alignItems:m.ar?'flex-end':'flex-start'}}>
        <View style={{width:'60%',height:3,borderRadius:3,backgroundColor:ownerShowcase.color.copper}}/>
      </View>
    </View>
    <View style={{flexDirection:m.row,alignItems:'center'}}>
      <WorkshopGlass/>
      <Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={isArabic?'Switch to English':'التبديل إلى العربية'}
        onPress={toggleLanguage} style={({pressed})=>[control,{transform:[{scale:pressed&&!reduced?.97:1}]}]}>
        <Text style={{fontSize:11,color:colors.ink}}>{isArabic?'EN':'عربي'}</Text>
      </Pressable>
      <View aria-hidden style={{width:1,height:18,backgroundColor:colors.outline}}/>
      <Pressable focusVisibleOnly accessibilityRole="button"
        accessibilityLabel={dark?m.t('Use light appearance','تفعيل المظهر الفاتح'):m.t('Use dark appearance','تفعيل المظهر الليلي')}
        onPress={()=>setMode(dark?'light':'dark')} style={({pressed})=>[control,{transform:[{scale:pressed&&!reduced?.97:1}]}]}>
        <Ionicons name={dark?'sunny-outline':'moon-outline'} size={17} color={colors.ink}/>
      </Pressable>
    </View>
  </View>;
}
