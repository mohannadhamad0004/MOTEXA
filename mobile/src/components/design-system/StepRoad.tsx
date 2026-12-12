import {createContext, useContext, useEffect, useId} from 'react';
import {View,type ViewStyle} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import Svg,{Defs,LinearGradient,Stop,Rect} from 'react-native-svg';
import Animated,{Easing,useAnimatedStyle,useSharedValue,withTiming} from 'react-native-reanimated';
import {Text,useReducedMotion} from '../MotexaVisual';
import {useMechanicTheme} from '../MechanicUI';
import {ownerShowcase,workshopJourney} from '../DesignTokens';

export type BookingRoadStep = 1|2|3|4|5;
export const BookingRoadProvided = createContext(false);

export function StepRoad({step, embedded=false,compact=false}:{step:BookingRoadStep;embedded?:boolean;compact?:boolean}) {
  const m=useMechanicTheme();
  const colors=m.dark?workshopJourney.dark:workshopJourney.light;
  const provided=useContext(BookingRoadProvided);
  const reduced=useReducedMotion();
  const gradientId=useId();
  const target=m.ar ? 90-(step-1)*20 : 10+(step-1)*20;
  const position=useSharedValue(target);
  useEffect(()=>{
    position.set(reduced?target:withTiming(target,{duration:700,easing:Easing.bezier(...ownerShowcase.motion.curve)}));
  },[position,reduced,target]);
  const car=useAnimatedStyle<ViewStyle>(()=>({left:(position.value+'%') as `${number}%`}));
  const fill=useAnimatedStyle<ViewStyle>(()=>({width:(Math.abs(position.value-(m.ar?90:10))+'%') as `${number}%`}));
  const labels=m.ar?['الخدمة','السيارة','الميكانيكي','التفاصيل','الإرسال']:['Service','Car','Mechanic','Details','Send'];
  if(provided&&!embedded)return null;
  return <View testID="owner-booking-road" accessibilityLabel={m.t('Request step '+step+' of 5','خطوة الطلب '+step+' من 5')}
    style={{
      paddingTop:compact?3:6,paddingHorizontal:9,paddingBottom:compact?3:6,gap:compact?1:3,marginTop:compact?0:4,marginBottom:compact?0:8,
      borderRadius:19,borderWidth:1,borderColor:colors.border,
      backgroundColor:colors.surface,
    }}>
    <View style={{height:28}} aria-hidden>
      <View style={{position:'absolute',left:'10%',right:'10%',top:12,height:4,borderRadius:4,
        backgroundColor:colors.track}}/>
      <Animated.View style={[{position:'absolute',left:m.ar?undefined:'10%',right:m.ar?'10%':undefined,
        top:12,height:4,overflow:'hidden',borderRadius:5},fill]}>
        <Svg width="100%" height="4">
          <Defs><LinearGradient id={gradientId} x1={m.ar?'100%':'0%'} y1="0%" x2={m.ar?'0%':'100%'} y2="0%">
            <Stop offset="0%" stopColor="#A36F43"/><Stop offset="100%" stopColor="#E0BE92"/>
          </LinearGradient></Defs>
          <Rect width="100%" height="4" fill={'url(#'+gradientId+')'}/>
        </Svg>
      </Animated.View>
      <View style={{flexDirection:m.row,position:'absolute',left:0,right:0,top:10}}>
        {labels.map((label,i)=><View key={label} style={{width:'20%',alignItems:'center'}}>
          <View style={{width:8,height:8,borderRadius:4,backgroundColor:i<step?colors.filled:colors.surface,
            borderWidth:1,borderColor:i<step?colors.filled:colors.border}}/>
        </View>)}
      </View>
      <Animated.View testID="booking-road-car" style={[{position:'absolute',top:0,marginLeft:-14,width:28,height:28,borderRadius:14,
        borderWidth:1,borderColor:'#B7865C',backgroundColor:'#E0BE92',alignItems:'center',justifyContent:'center',
        boxShadow:'0 2px 5px #83533238'},car]}>
        <Ionicons name="car-sport" size={15} color="#34231A" style={{transform:[{scaleX:m.ar?-1:1}]}}/>
      </Animated.View>
    </View>
    <View style={{flexDirection:m.row}}>
      {labels.map((label,i)=>{
        const current=i===step-1;
        return <View key={label} style={{width:'20%',alignItems:'center',paddingHorizontal:1}}>
          <Text aria-current={current?'step':undefined} style={{
            color:current?m.ink:m.muted,fontWeight:current?'700':'400',fontSize:11,lineHeight:17,textAlign:'center',
            paddingHorizontal:5,paddingVertical:1,borderRadius:7,
            backgroundColor:current?colors.highlight:'transparent',
          }}>{label}</Text>
        </View>;
      })}
    </View>
  </View>;
}
