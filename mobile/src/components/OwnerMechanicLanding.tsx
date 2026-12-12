import {View} from 'react-native';
import {Button,GlassPanel} from './design-system';
import {Ionicons} from '@expo/vector-icons';
import {Gesture, GestureDetector, GestureHandlerRootView} from 'react-native-gesture-handler';
import Animated, {FadeInUp, ReduceMotion, runOnJS} from 'react-native-reanimated';
import {Text, useReducedMotion} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import OwnerMechanicPhotoHero from './OwnerMechanicPhotoHero';
import Pressable from './MotionPressable';
import {OwnerBookingRail} from './OwnerDesign';

export const driveModes=[
 {key:'ON_SITE',en:'At my car',ar:'لموقعي',label:'A mechanic comes to me',labelAr:'الميكانيكي يأتي إليّ',icon:'car-sport-outline',body:'Choose a mobile mechanic, add your visit address and describe the issue. The visit is arranged after your request is accepted.',bodyAr:'اختر ميكانيكيًا متنقلًا، وحدّد عنوان الزيارة وصِف المشكلة. يبدأ ترتيب الزيارة بعد قبول طلبك.',steps:['Choose the mechanic','Add your visit address','Follow the response'],stepsAr:['اختيار الميكانيكي','عنوان الزيارة','متابعة الرد']},
 {key:'WORKSHOP',en:'Workshop',ar:'الورشة',label:'Visit a workshop',labelAr:'إلى الورشة',icon:'storefront-outline',body:'Find an approved mechanic with a workshop and send your request. Open the route after the mechanic accepts your request.',bodyAr:'اختر ميكانيكيًا معتمدًا لديه ورشة، وأرسل طلبك. افتح مسار الوصول بعد أن يقبل الميكانيكي طلبك.',steps:['Choose the workshop','Send your request','Navigate after acceptance'],stepsAr:['اختيار الورشة','إرسال الطلب','الطريق بعد القبول']},
 {key:'ONLINE',en:'Consultation',ar:'استشارة',label:'Online consultation',labelAr:'استشارة عن بُعد',icon:'headset-outline',body:'Describe what you notice and request a mechanic’s guidance. You can follow the request in My requests.',bodyAr:'صف ما تلاحظه واطلب رأي ميكانيكي. يمكنك متابعة الطلب من صفحة طلباتي.',steps:['Choose an advisor','Describe the symptoms','Send the consultation'],stepsAr:['اختيار الميكانيكي','وصف الأعراض','إرسال الاستشارة']},
] as const;
export function resolveDriveMode(value?:string){return driveModes.find(v=>v.key===value)||driveModes[1];}
type Props = {
  initialMode: string;
  selectionReady: boolean;
  paused: boolean;
  busy: boolean;
  onModeChange: (mode: string) => void;
};

export default function OwnerMechanicLanding({
  initialMode, selectionReady, paused, busy, onModeChange,
}: Props) {
  const m = useMechanicTheme();
  const reduced = useReducedMotion();
  const current = resolveDriveMode(initialMode);
  const index = driveModes.indexOf(current);
  const rtl = m.ar;

  function select(index: number) {
    const mode = driveModes[index];
    if (mode && !busy) onModeChange(mode.key);
  }

  const swipe = Gesture.Pan().enabled(!busy).activeOffsetX([-24, 24]).failOffsetY([-16, 16]).onEnd(event => {
    if (Math.abs(event.translationX) <= 35) return;
    const direction = event.translationX * (rtl ? -1 : 1) < 0 ? 1 : -1;
    runOnJS(select)(index + direction);
  });

  return (
    <View testID="owner-service-modes" style={{gap: 14, paddingBottom: 12}}>
      <OwnerBookingRail step={1}/>
      <GestureHandlerRootView>
        <GestureDetector gesture={swipe} touchAction="pan-y">
          <View collapsable={false}>
            <OwnerMechanicPhotoHero mode={current.key} selected={selectionReady} paused={paused} busy={busy}/>
          </View>
        </GestureDetector>
      </GestureHandlerRootView>

      <View testID="drive-mode-picker" accessibilityRole="tablist"
        accessibilityLabel={m.t('Mechanic service type', 'طريقة خدمة الميكانيكي')}
        style={{flexDirection: m.row, gap: 7}}>
        {driveModes.map((mode, i) => {
          const active = selectionReady && i === index;
          return (
            <Pressable key={mode.key} testID={'choose-service-' + mode.key.toLowerCase()}
              focusVisibleOnly accessibilityRole="tab" accessibilityLabel={m.t(mode.label, mode.labelAr)}
              accessibilityState={{selected: active, disabled: busy}} aria-selected={active} aria-pressed={active}
              disabled={busy} onPress={() => select(i)}
              style={({pressed}) => ({
                flex: 1, minWidth: 0, minHeight: 79, padding: 8, gap: 6, justifyContent: 'center',
                alignItems: 'center', borderRadius: 17, borderWidth: 1,
                borderColor: active ? m.bronze : m.border,
                backgroundColor: active ? m.soft : m.surface, opacity: pressed ? .8 : 1,
              })}>
              <Ionicons name={mode.icon} size={23} color={active ? m.primary : m.muted}/>
              <Text style={{fontSize: 12, lineHeight: 21, fontWeight: active ? '700' : '500', color: m.ink, textAlign: 'center'}}>
                {m.t(mode.en, mode.ar)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {selectionReady && (
        <Animated.View key={current.key} testID="drive-mode-description"
          entering={paused || reduced ? undefined : FadeInUp.duration(260).reduceMotion(ReduceMotion.System)}
          accessibilityLiveRegion="polite">
          <GlassPanel padding={16} style={{gap:12}}>
          <Text accessibilityRole="header" style={{fontSize: 19, lineHeight: 29, fontWeight: '700', color: m.ink, textAlign: m.align}}>
            {m.t(current.label, current.labelAr)}
          </Text>
          <Text style={{fontSize: 13, lineHeight: 24, color: m.muted, textAlign: m.align}}>
            {m.t(current.body, current.bodyAr)}
          </Text>
          <View testID="drive-mode-timeline" style={{gap: 8, paddingTop: 12, borderTopWidth: 1, borderColor: m.border}}>
            {(m.ar ? current.stepsAr : current.steps).map((step, i) => (
              <View key={step} style={{flexDirection: m.row, gap: 10, alignItems: 'center'}}>
                <View style={{width: 25, height: 25, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: m.soft}}>
                  <Text style={{fontSize: 12, color: m.primary}}>{i + 1}</Text>
                </View>
                <Text style={{flex: 1, fontSize: 13, lineHeight: 24, color: m.ink, textAlign: m.align}}>{step}</Text>
              </View>
            ))}
          </View>
          </GlassPanel>
        </Animated.View>
      )}

    </View>
  );
}

export function OwnerMechanicLandingCTA({mode, busy = false, ready = true, onChoose}: {
  mode: string; busy?: boolean; ready?: boolean; onChoose: (mode: string) => void;
}) {
  const m = useMechanicTheme();
  const current = resolveDriveMode(mode);
  const label = m.t('Continue to vehicle confirmation', 'المتابعة لتأكيد السيارة');
  if (!ready) return null;
  return (
    <View testID="drive-pinned-cta">
      <Button testID="drive-continue" tone="copper" arrow label={label} disabled={busy} onPress={()=>onChoose(current.key)}/>
    </View>
  );
}
