import {motion} from './DesignTokens';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Animated, Easing, StyleSheet, Text as NativeText, TextProps, View, ViewProps } from 'react-native';
import { useFonts } from 'expo-font';

const FontsReady = createContext(false);
// A screen tree may switch the whole Text family (the mechanic workspace does); null everywhere else = the families below.
type Typeface={regular:string;medium:string;bold:string;arabic:string;arabicMedium:string;arabicBold:string};
const TypefaceContext=createContext<Typeface|null>(null);
export const TypefaceProvider=TypefaceContext.Provider;
export function VisualProvider({ children }: { children: React.ReactNode }) {
  const [loaded] = useFonts({
    MotexaDisplay: require('../../assets/fonts/Outfit-SemiBold.ttf'),
    MotexaDisplayBold: require('../../assets/fonts/Outfit-Bold.ttf'),
    MotexaRegular: require('../../assets/fonts/Outfit-Regular.ttf'),
    MotexaMedium: require('../../assets/fonts/Outfit-SemiBold.ttf'),
    MotexaBold: require('../../assets/fonts/Outfit-Bold.ttf'),
    MotexaArabic: require('../../assets/fonts/IBMPlexSansArabic-Regular.ttf'),
    MotexaArabicMedium: require('../../assets/fonts/IBMPlexSansArabic-Medium.ttf'),
    MotexaArabicBold: require('../../assets/fonts/IBMPlexSansArabic-SemiBold.ttf'),
  });
  // Font loading never hides the screen or delays interaction.
  return <FontsReady.Provider value={loaded}>{children}</FontsReady.Provider>;
}
function textContent(value: React.ReactNode): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(textContent).join('');
  if (React.isValidElement<{children?: React.ReactNode}>(value)) return textContent(value.props.children);
  return '';
}
export function Text({ style, children, ...props }: TextProps) {
  const ready = useContext(FontsReady);
  const typeface = useContext(TypefaceContext);
  const flat = StyleSheet.flatten(style) || {};
  const arabic = /[\u0600-\u06ff]/.test(textContent(children));
  const weight = flat.fontWeight === 'bold' ? 700 : Number(flat.fontWeight || 400);
  const family = typeface
    ? arabic ? weight >= 700 ? typeface.arabicBold : weight >= 500 ? typeface.arabicMedium : typeface.arabic
      : weight >= 700 ? typeface.bold : weight >= 500 ? typeface.medium : typeface.regular
    : arabic
    ? weight >= 700 ? 'MotexaArabicBold' : weight >= 500 ? 'MotexaArabicMedium' : 'MotexaArabic'
    : Number(flat.fontSize || 0) >= 20 ? (weight >= 700 ? 'MotexaDisplayBold' : 'MotexaDisplay') : weight >= 700 ? 'MotexaBold' : weight >= 500 ? 'MotexaMedium' : 'MotexaRegular';
  return <NativeText {...props} style={[style, ready && { fontFamily: flat.fontFamily || family, fontWeight: 'normal' }, arabic && {letterSpacing: 0, writingDirection: "rtl", textAlign: flat.textAlign || "right"}]}>{children}</NativeText>;
}
export function Heading({style,children,...props}:TextProps){
  return <Text {...props} style={[{fontSize:28,lineHeight:38,fontWeight:'600'},style]}>{children}</Text>;
}
export function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(v => { if(active) setReduced(v); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { active = false; subscription.remove(); };
  }, []);
  return reduced;
}
export function HeroReveal({ children, style, delay = 0, ...props }: ViewProps & {delay?:number}) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced) { progress.setValue(1); return; }
    progress.setValue(0);
    const animation = Animated.timing(progress, {toValue: 1, duration: motion.reveal, delay: Math.min(Math.max(delay,0),240), easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false});
    animation.start();
    return () => { animation.stop(); progress.setValue(1); };
  }, [progress, reduced, delay]);
  return <Animated.View {...props} style={[style, {opacity: progress, transform: [{translateY: progress.interpolate({inputRange: [0,1], outputRange: [12,0]})}]}]}>{children}</Animated.View>;
}
export function DecorativeHalo() {
  const reduced = useReducedMotion();
  const [drift] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if(reduced) { drift.setValue(0); return; }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(drift, {toValue: 1, duration: 4200, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false}),
      Animated.timing(drift, {toValue: 0, duration: 4200, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false}),
    ]));
    animation.start(); return () => animation.stop();
  }, [drift, reduced]);
  return <Animated.View pointerEvents="none" accessible={false} style={{position:'absolute', right:-120, top:35, width:280, height:280, borderRadius:140, borderWidth:1, borderColor:'#AA78452B', transform:[{translateY:drift.interpolate({inputRange:[0,1],outputRange:[0,12]})}]}}>
    <View style={{position:'absolute', inset:32, borderRadius:120, borderWidth:1, borderColor:'#AA78451C'}} />
  </Animated.View>;
}




