import {useEffect, useState} from 'react';
import {AppState, View} from 'react-native';
import {Image} from 'expo-image';
import {LinearGradient} from 'expo-linear-gradient';
import {Ionicons} from '@expo/vector-icons';
import Animated, {cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming} from 'react-native-reanimated';
import {OwnerEditorial} from './CustomerType';
import {Text, useReducedMotion} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import type {OwnerVehicle} from './OwnerTypes';

type Props = {
  mode?: string;
  selected?: boolean;
  car?: OwnerVehicle;
  vehicle?: string;
  busy: boolean;
  paused?: boolean;
  onChangeVehicle?: () => void;
};

const scenes = {
  ON_SITE: {icon: 'location-outline', en: 'Care at your location', ar: 'العناية في موقعك', tone: '#A2C3AC', focus: -4},
  WORKSHOP: {icon: 'storefront-outline', en: 'A visit to the workshop', ar: 'زيارة إلى الورشة', tone: '#E3BC86', focus: 0},
  ONLINE: {icon: 'chatbubbles-outline', en: 'Advice from a distance', ar: 'مشورة من أي مكان', tone: '#BDCBDE', focus: 4},
} as const;

const photo = require('../../assets/images/mechanic-care-workshop-hyundai.jpg');

export default function OwnerMechanicPhotoHero({paused = false, mode = 'WORKSHOP', selected = false}: Props) {
  const m = useMechanicTheme();
  const reduced = useReducedMotion();
  const [active, setActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const drift = useSharedValue(0);
  const pan = useSharedValue(0);
  const scene = mode === 'ON_SITE' ? scenes.ON_SITE : mode === 'ONLINE' ? scenes.ONLINE : scenes.WORKSHOP;
  const tone = selected ? scene.tone : scenes.WORKSHOP.tone;
  const motionEnabled = !paused && !reduced && active;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    cancelAnimation(drift);
    if (motionEnabled) {
      drift.set(withRepeat(withTiming(1, {duration: 12000, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System}), -1, true));
    }
    if (reduced) drift.set(0);
    return () => cancelAnimation(drift);
  }, [drift, motionEnabled, reduced]);

  useEffect(() => {
    pan.set(withTiming(selected ? scene.focus : 0, {duration: motionEnabled ? 400 : 0, reduceMotion: ReduceMotion.System}));
  }, [motionEnabled, pan, scene.focus, selected]);

  const movement = useAnimatedStyle(() => ({
    transform: [{scale: 1.045 + drift.value * .035}, {translateX: pan.value}],
  }));

  return (
    <View testID="drive-hero" style={{minHeight: 246, borderRadius: 25, overflow: 'hidden', backgroundColor: '#171715'}}>
      <Animated.View testID="drive-live-scene" pointerEvents="none"
        style={[{position: 'absolute', inset: 0}, movement]}>
        <Image testID="drive-editorial-workshop" accessible={false} source={photo}
          contentFit="cover" contentPosition={{left: '50%', top: '58%'}} style={{width: '100%', height: '100%'}}/>
      </Animated.View>
      <LinearGradient pointerEvents="none" colors={['#11100EC9', '#11100E03', '#11100EF2']}
        locations={[0, .42, 1]} style={{position: 'absolute', inset: 0}}/>
      <View pointerEvents="none" style={{minHeight: 246, padding: 17, justifyContent: 'space-between', gap: 70}}>
        <View style={{flexDirection: m.row, gap: 8, alignItems: 'center'}}>
          <Ionicons name="build-outline" size={15} color="#F2DAB6"/>
          <Text style={{flex: 1, fontSize: 12, lineHeight: 22, fontWeight: '600', color: '#F8EBD8', textAlign: m.align}}>
            {m.t('Mechanic services', 'خدمات الميكانيكي')}
          </Text>
        </View>
        <View style={{gap: 4}}>
          <View style={{flexDirection: m.row, gap: 7, alignItems: 'center'}}>
            <Ionicons name={selected ? scene.icon : 'git-branch-outline'} size={17} color={tone}/>
            <Text style={{flex: 1, fontSize: 12, lineHeight: 20, color: tone, fontWeight: '600', textAlign: m.align}}>
              {selected ? m.t(scene.en, scene.ar) : m.t('Three ways to get help', 'ثلاث طرق لطلب الخدمة')}
            </Text>
          </View>
          <OwnerEditorial style={{fontSize: m.ar ? 25 : 37, lineHeight: m.ar ? 40 : 46, color: '#FFF6E9'}}>
            {m.t('How can we help?', 'كيف نعتني بسيارتك؟')}
          </OwnerEditorial>
        </View>
      </View>
    </View>
  );
}
