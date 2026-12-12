import {useCallback, useRef, useState} from 'react';
import {StyleSheet, View, useWindowDimensions, type LayoutChangeEvent} from 'react-native';
import {Image} from 'expo-image';
import {Ionicons} from '@expo/vector-icons';
import Animated, {
  Extrapolation, interpolate, runOnJS, useAnimatedReaction, useAnimatedStyle,
  useDerivedValue, useSharedValue, type SharedValue,
} from 'react-native-reanimated';
import {LinearGradient} from 'expo-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useOwnerMotion} from './OwnerMotion';
import {Text, useReducedMotion} from './MotexaVisual';
import {OwnerEditorial} from './CustomerType';
import {useMechanicTheme} from './MechanicUI';
import {automotive} from './DesignTokens';
import Pressable from './MotionPressable';
import {ownerHomeMedia as media} from './owner-home-media';
import ServiceConsole from './OwnerHomeServiceGrid';

type Service = 'mechanic' | 'parts' | 'towing' | 'ai';

const markers = {
  mechanic: {icon: 'construct-outline', en: 'Mechanics', ar: 'الميكانيكي'},
  parts: {icon: 'cog-outline', en: 'Spare parts', ar: 'قطع الغيار'},
  towing: {icon: 'car-sport-outline', en: 'Towing', ar: 'الونش'},
  ai: {icon: 'sparkles-outline', en: 'AI Assistant', ar: 'المساعد الذكي'},
} as const;

// Coordinates are fractions of each source photo, measured on the visible part.
const cuts = [
  {
    id: 'exterior', shot: 'exterior', framing: 'contain', start: -.10, end: 0, pan: -12, zoom: 1.12,
    service: 'mechanic', anchor: {x: .26, y: .51}, part: ['Hood', 'غطاء المحرك'],
    en: ['You’re in good hands.', 'Welcome to MOTEXA. Scroll to explore.'],
    ar: ['هون المكان اللي يهتم بسيارتك.', 'أهلًا في موتكسا. اسحب لتكتشف الخدمات.'],
  },
  {
    id: 'front', shot: 'front', framing: 'contain', start: .24, end: .32, pan: 12, zoom: 1.09,
    service: 'parts', anchor: {x: .825, y: .92}, part: ['Front tire', 'العجلة الأمامية'],
    en: ['Every part matters.', 'Explore our upcoming spare-parts service.'],
    ar: ['كل قطعة بتفرق.', 'استكشف خدمة قطع الغيار القادمة.'],
  },
  {
    id: 'rear', shot: 'rear', framing: 'contain', start: .44, end: .52, pan: -12, zoom: 1.09,
    service: 'towing', anchor: {x: .475, y: .66}, part: ['Rear bumper', 'الصدام الخلفي'],
    en: ['When the road comes to a stop.', 'Explore our upcoming roadside assistance.'],
    ar: ['الطريق وقف؟', 'استكشف خدمة المساعدة على الطريق القادمة.'],
  },
  {
    id: 'cockpit', shot: 'interior', framing: 'cover', start: .64, end: .72, pan: 12, zoom: 1.11,
    service: 'ai', anchor: {x: .495, y: .43}, part: ['Cabin display', 'شاشة المقصورة'],
    en: ['Understand your next move.', 'Describe symptoms and explore diagnostic guidance.'],
    ar: ['افهم إشارات سيارتك.', 'صِف الأعراض واستكشف الإرشادات التشخيصية.'],
  },
  {
    id: 'dashboard', shot: 'dashboard', framing: 'cover', start: .84, end: .92, pan: -10, zoom: 1.08,
    service: 'ai', anchor: {x: .425, y: .32}, part: ['Dashboard screen', 'شاشة التابلوه'],
    en: ['Understand your next move.', 'Describe symptoms and explore diagnostic guidance.'],
    ar: ['افهم إشارات سيارتك.', 'صِف الأعراض واستكشف الإرشادات التشخيصية.'],
  },
] as const;

type Cut = (typeof cuts)[number];

function cutMidpoint(cut: Cut) {
  'worklet';
  return (cut.start + cut.end) / 2;
}

function cameraDepth(cut: Cut, nextCut: Cut | undefined, position: number, staticCuts: boolean) {
  'worklet';
  if (staticCuts) return 0;
  return interpolate(position, [cut.start, nextCut?.end ?? 2], [0, 1], Extrapolation.CLAMP);
}

function photoFrame(cut: Cut, width: number, height: number) {
  const asset = media[cut.shot];
  const outside = cut.framing === 'contain';
  const top = outside ? height * (cut.service === 'parts' ? .055 : .09) : 0;
  const viewportHeight = outside ? height * .63 : height;
  const factor = (outside ? Math.min : Math.max)(width / asset.width, viewportHeight / asset.height);
  const photoWidth = asset.width * factor;
  const photoHeight = asset.height * factor;
  return {left: (width - photoWidth) / 2, top: top + (viewportHeight - photoHeight) / 2, width: photoWidth, height: photoHeight};
}


export default function OwnerAutomotiveHome({onMechanic, onService, onRequests, paused}: {
  onMechanic: () => void;
  onService?: (key: Exclude<Service, 'mechanic'>) => void;
  onRequests?: () => void;
  paused: boolean;
}) {
  const theme = useMechanicTheme();
  const {scroll} = useOwnerMotion();
  const {height: screenHeight, width: screenWidth} = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const staticCuts = reduced || paused;
  const root = useRef<View>(null);
  const origin = useSharedValue(0);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [stageWidth, setStageWidth] = useState(0);
  const width = stageWidth || Math.min(screenWidth, 520);

  const height = Math.max(380, Math.min(650, screenHeight - insets.top - insets.bottom - 158));
  const travel = height * 3;
  const offset = useDerivedValue(() => Math.max(0, Math.min(travel, scroll.get() - origin.get())));
  const progress = useDerivedValue(() => offset.get() / travel);
  const pin = useAnimatedStyle(() => ({transform: [{translateY: offset.get()}]}));
  const bar = useAnimatedStyle(() => ({width: `${progress.get() * 100}%`}));

  useAnimatedReaction(
    () => cuts.reduce((index, cut, next) => progress.get() >= cutMidpoint(cut) ? next : index, 0),
    (next, previous) => { if (next !== previous) runOnJS(setChapterIndex)(next); },
  );

  const measure = useCallback((event: LayoutChangeEvent) => {
    setStageWidth(event.nativeEvent.layout.width);
    root.current?.measureInWindow((_x, y) => origin.set(Math.max(0, y + scroll.get() - insets.top)));
  }, [insets.top, origin, scroll]);

  function open(service: Service) {
    if (service === 'mechanic') onMechanic();
    else onService?.(service);
  }

  const chapter = cuts[chapterIndex];
  const [title, detail] = theme.ar ? chapter.ar : chapter.en;
  const service = chapter.service;

  return <View>
    <View ref={root} onLayout={measure} collapsable={false} testID="owner-automotive-story"
      style={{height: height + travel, marginHorizontal: -18, backgroundColor: automotive.dark.canvas}}>
      <Animated.View testID="owner-story-stage" style={[styles.stage, {height}, pin]}>
        {cuts.map((cut, index) =>
          <Shot key={cut.id} cut={cut} nextCut={cuts[index + 1]} progress={progress} frame={photoFrame(cut, width, height)} staticCuts={staticCuts}/>,
        )}
        <LinearGradient pointerEvents="none"
          colors={['#17100AE0', '#17100A00', '#17100A00', '#17100AF0', automotive.dark.canvas]}
          locations={[0, .24, .54, .78, 1]} style={StyleSheet.absoluteFill}/>
        <View pointerEvents="none" style={styles.masthead}>
          <Text style={{fontSize: 11, letterSpacing: theme.ar ? 0 : 1.6, color: automotive.dark.ink, textAlign: theme.align}}>
            {theme.t('MOTEXA / YOUR CAR, CONNECTED', 'MOTEXA / عالم سيارتك')}
          </Text>
          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, bar]}/>
          </View>
        </View>
        <Hotspot key={chapter.id} cut={chapter} nextCut={cuts[chapterIndex + 1]} progress={progress}
          frame={photoFrame(chapter, width, height)} staticCuts={staticCuts} width={width} height={height}
          onPress={() => open(service)}/>
        <View pointerEvents="none" style={[styles.copy, service === 'ai' && styles.finalCopy]}>
          <OwnerEditorial numberOfLines={2} adjustsFontSizeToFit
            style={{fontSize: theme.ar ? 30 : 37, lineHeight: theme.ar ? 43 : 41, color: automotive.dark.ink, textAlign: theme.align}}>
            {title}
          </OwnerEditorial>
          <Text style={{fontSize: 13, lineHeight: 21, color: automotive.dark.muted, textAlign: theme.align}}>
            {detail}
          </Text>
        </View>
      </Animated.View>
    </View>
    <ServiceConsole onOpen={open} onRequests={onRequests}/>
  </View>;
}

function Shot({cut, nextCut, progress, frame, staticCuts}: {
  cut: Cut;
  nextCut?: Cut;
  progress: SharedValue<number>;
  frame: ReturnType<typeof photoFrame>;
  staticCuts: boolean;
}) {
  const style = useAnimatedStyle(() => {
    const position = progress.get();
    const nextEnd = nextCut ? (staticCuts ? cutMidpoint(nextCut) : nextCut.end) : 2;
    const opacity = position >= nextEnd ? 0 : staticCuts
      ? Number(position >= cutMidpoint(cut))
      : interpolate(position, [cut.start, cut.end], [0, 1], Extrapolation.CLAMP);
    const depth = cameraDepth(cut, nextCut, position, staticCuts);
    return {opacity, transform: [{translateX: cut.pan * depth}, {scale: 1 + (cut.zoom - 1) * depth}]};
  });

  return <Animated.View pointerEvents="none" testID={'owner-photo-' + cut.id} style={[StyleSheet.absoluteFill, styles.shot, style]}>
    <Image accessible={false} source={media[cut.shot].source} contentFit="fill"
      cachePolicy="memory-disk" style={[styles.image, frame]}/>
  </Animated.View>;
}

function Hotspot({cut, nextCut, progress, frame, staticCuts, width, height, onPress}: {
  cut: Cut;
  nextCut?: Cut;
  progress: SharedValue<number>;
  frame: ReturnType<typeof photoFrame>;
  staticCuts: boolean;
  width: number;
  height: number;
  onPress: () => void;
}) {
  const theme = useMechanicTheme();
  const marker = markers[cut.service];
  const label = theme.t(marker.en, marker.ar);
  const part = theme.t(cut.part[0], cut.part[1]);
  const anchorX = frame.left + frame.width * cut.anchor.x;
  const anchorY = frame.top + frame.height * cut.anchor.y;

  const position = useAnimatedStyle(() => {
    const depth = cameraDepth(cut, nextCut, progress.get(), staticCuts);
    const scale = 1 + (cut.zoom - 1) * depth;
    // Project the photo point with the same stage-centered transform as the shot.
    const x = width / 2 + (anchorX - width / 2) * scale + cut.pan * depth;
    const y = height / 2 + (anchorY - height / 2) * scale;
    return {transform: [{translateX: x}, {translateY: y}]};
  });

  return <Animated.View pointerEvents="box-none" style={[styles.marker, position]}>
    <Pressable testID={'hotspot-' + cut.service} focusVisibleOnly onPress={onPress}
      accessibilityRole="button" accessibilityLabel={label} accessibilityHint={part}
      style={({pressed}) => [styles.circle, pressed && styles.circlePressed]}>
      <Ionicons name={marker.icon} size={23} color={automotive.dark.ink} accessible={false}/>
    </Pressable>
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.markerLabel, cut.service === 'parts' && styles.labelAbove]}>
      <Text numberOfLines={1} style={styles.markerText}>{label}</Text>
    </View>
  </Animated.View>;
}


const styles = StyleSheet.create({
  stage: {overflow: 'hidden', direction: 'ltr', backgroundColor: automotive.dark.canvas},
  shot: {backgroundColor: automotive.dark.canvas},
  image: {position: 'absolute'},
  masthead: {position: 'absolute', top: 24, left: 23, right: 23, gap: 12},
  progressTrack: {height: 2, backgroundColor: automotive.dark.border},
  progressFill: {height: 2, backgroundColor: automotive.dark.bronze},
  copy: {position: 'absolute', left: 23, right: 23, bottom: 28, gap: 6},
  finalCopy: {bottom: 106},
  marker: {position: 'absolute', left: 0, top: 0, width: 126, marginLeft: -63, marginTop: -28, alignItems: 'center', gap: 5},
  circle: {
    width: 56, height: 56, borderRadius: 28, borderColor: automotive.dark.bronze, borderWidth: 2,
    backgroundColor: '#20160EEB', justifyContent: 'center', alignItems: 'center', boxShadow: '0px 0px 0px 5px #E0A36F42',
  },
  circlePressed: {backgroundColor: '#6A4930'},
  markerLabel: {borderRadius: 12, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: '#20160EED'},
  labelAbove: {position: 'absolute', bottom: 62},
  markerText: {fontSize: 11, lineHeight: 17, textAlign: 'center', color: automotive.dark.ink},
});
