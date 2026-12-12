import {useEffect, useRef, useState} from 'react';
import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import Pressable from './MotionPressable';
import {ownerShowcase} from './DesignTokens';

const phases = [
  ['home', 'Owner home', 'الرئيسية'],
  ['modes', 'Select service', 'اختيار الخدمة'],
  ['vehicle', 'Confirm car', 'تأكيد السيارة'],
  ['mechanics', 'Choose mechanic', 'اختيار الميكانيكي'],
  ['profile', 'Meet mechanic', 'ملف الميكانيكي'],
  ['request', 'Request details', 'تفاصيل الطلب'],
  ['review', 'Review request', 'مراجعة الطلب'],
  ['submitted', 'Request sent', 'إرسال الطلب'],
  ['requests', 'Track request', 'متابعة الطلب'],
] as const;

export type ShowcaseStage = (typeof phases)[number][0];

export default function OwnerShowcasePlayer({focused,onStage,onExit}: {
  focused:boolean; onStage:(stage:ShowcaseStage)=>Promise<void>; onExit:()=>void;
}) {
  const m = useMechanicTheme();
  const [phase,setPhase] = useState(0);
  const [playing,setPlaying] = useState(true);
  const [failed,setFailed] = useState(false);
  const [run,setRun] = useState(0);
  const stage = useRef(onStage);
  const completed = phase === phases.length - 1;
  useEffect(() => {stage.current=onStage;}, [onStage]);

  useEffect(() => {
    let current=true;
    void stage.current(phases[phase][0]).catch(() => {if(current){setFailed(true);setPlaying(false);}});
    return () => {current=false;};
  }, [phase,run]);

  useEffect(() => {
    if (!playing || !focused || completed || failed) return;
    const timer=setTimeout(()=>setPhase(value=>value+1),phase===1?4800:3700);
    return ()=>clearTimeout(timer);
  }, [completed,failed,focused,phase,playing,run]);

  function toggle() {
    if(failed||completed){
      setFailed(false);
      setPhase(failed?phase:0);
      setRun(value=>value+1);
      setPlaying(true);
      return;
    }
    setPlaying(value=>!value);
  }

  return (
    <View testID="owner-showcase-controls" style={{flexDirection:m.row,alignItems:'center',gap:8,paddingInline:8,
      borderRadius:ownerShowcase.radius.control,backgroundColor:m.surface,borderColor:m.border,borderWidth:1}}>
      <View style={{flex:1,paddingVertical:7}}>
        <Text style={{fontSize:12,fontWeight:'700',color:m.ink,textAlign:m.align}}>
          {m.t('Presentation','العرض')}
        </Text>
        <Text testID="owner-showcase-stage" accessibilityLiveRegion="polite"
          style={{fontSize:11,color:m.muted,textAlign:m.align,marginTop:2}}>
          {failed?m.t('Could not load this step.','تعذّر تحميل المرحلة.'):m.t(phases[phase][1],phases[phase][2]) + ' · ' + (phase+1) + '/' + phases.length}
        </Text>
      </View>
      <Pressable accessibilityRole="button" testID="owner-showcase-toggle" onPress={toggle}
        accessibilityLabel={failed?m.t('Retry presentation step','إعادة محاولة المرحلة'):completed?m.t('Replay presentation','إعادة العرض'):playing?m.t('Pause presentation','إيقاف العرض مؤقتًا'):m.t('Resume presentation','استئناف العرض')}
        style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}>
        <Ionicons name={failed||completed?'refresh-outline':playing?'pause-outline':'play-outline'} size={20} color={m.ink}/>
      </Pressable>
      <Pressable testID="owner-showcase-exit" onPress={onExit} accessibilityRole="button" accessibilityLabel={m.t('Exit presentation','خروج من العرض')}
        style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}>
        <Ionicons name="close-outline" size={21} color={m.ink}/>
      </Pressable>
    </View>
  );
}
