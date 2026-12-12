import {useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent} from 'react';
import {Button,GlassPanel} from './design-system';
import ServiceSelectionScene from './ServiceSelectionScene.web';
import {useFonts} from 'expo-font';
import {Ionicons} from '@expo/vector-icons';
import Animated, {useAnimatedStyle} from 'react-native-reanimated';
import {useMechanicTheme} from './MechanicUI';
import {useReducedMotion} from './MotexaVisual';
import {ownerShowcase} from './DesignTokens';
import {useOwnerMotion} from './OwnerMotion';
import {resolveDriveMode} from './OwnerMechanicLanding';
import s from './OwnerMechanicSelection.module.css';

const tokens = ownerShowcase;
const serviceVariables = {
  '--mx-espresso': tokens.color.espresso,
  '--mx-copper': tokens.color.copper,
  '--mx-gold': tokens.color.gold,
  '--mx-ink-dark': tokens.color.dark.ink,
  '--mx-line': tokens.color.light.border,
  '--mx-surface': tokens.color.light.surface,
  '--mx-muted': tokens.color.light.muted,
  '--mx-radius': tokens.radius.panel + 'px',
  '--mx-space': tokens.spacing.gap + 'px',
  '--mx-sticky': tokens.spacing.stickyControl + 'px',
  '--mx-shadow': tokens.shadows.surface,
  '--mx-ease': 'cubic-bezier(' + tokens.motion.curve.join(',') + ')',
  '--mx-scene': tokens.motion.scene + 'ms',
  '--mx-feedback': tokens.motion.feedback + 'ms',
  '--mx-ui': tokens.typography.ui + ',system-ui,sans-serif',
  '--mx-ar': tokens.typography.arabic + ',system-ui,sans-serif',
} as CSSProperties;

const scenes = [
  {
    key: 'WORKSHOP',
    icon: 'storefront-outline',
    en: 'Workshop visit',
    ar: 'زيارة الورشة',
    summary: 'You go to the workshop.',
    summaryAr: 'إنت بتروح للورشة.',
    preview: 'Directions after acceptance',
    previewAr: 'الطريق بعد قبول الطلب',
    title: 'Visit the workshop',
    titleAr: 'زور ورشة صيانة',
    detailHeading: 'Care at the workshop',
    detailHeadingAr: 'العناية داخل الورشة',
    description: 'Choose a workshop and describe the issue. Once they accept your request, open directions to get there.',
    descriptionAr: 'اختر الورشة واحكِ شو لاحظت بسيارتك. بعد قبول الطلب، بتقدر تفتح الطريق للورشة.',
    steps: [['car-sport-outline', 'Confirm car', 'تأكيد السيارة'], ['storefront-outline', 'Choose workshop', 'اختيار الورشة'], ['paper-plane-outline', 'Send request', 'إرسال الطلب']],
  },
  {
    key: 'ON_SITE',
    icon: 'location-outline',
    en: 'Mobile mechanic',
    ar: 'ميكانيكي لموقعي',
    summary: 'The mechanic comes to you.',
    summaryAr: 'الميكانيكي بيجيك.',
    preview: 'Visit arranged after acceptance',
    previewAr: 'ترتيب الزيارة بعد القبول',
    title: 'We come to your car',
    titleAr: 'الصيانة عند سيارتك',
    detailHeading: 'Your car stays where it is',
    detailHeadingAr: 'سيارتك بتضل بمكانها',
    description: 'Share your car’s location and explain the issue. The mechanic can arrange a visit after accepting the request.',
    descriptionAr: 'حدّد وين سيارتك وصِف المشكلة. بعد قبول الطلب، الميكانيكي بيرتّب الزيارة معك.',
    steps: [['car-sport-outline', 'Confirm car', 'تأكيد السيارة'], ['person-outline', 'Choose mechanic', 'اختيار ميكانيكي'], ['location-outline', 'Set location', 'تحديد الموقع']],
  },
  {
    key: 'ONLINE',
    icon: 'chatbubble-ellipses-outline',
    en: 'Remote advice',
    ar: 'استشارة عن بُعد',
    summary: 'Ask about a noise or warning light.',
    summaryAr: 'اسأل عن صوت أو لمبة.',
    preview: 'Follow the reply in My requests',
    previewAr: 'تابع الرد من طلباتي',
    title: 'Ask a mechanic',
    titleAr: 'اسأل ميكانيكي',
    detailHeading: 'Start with what you noticed',
    detailHeadingAr: 'ابدأ باللي لاحظته',
    description: 'A strange noise or a warning light? Tell the mechanic what you noticed and follow their reply in My requests.',
    descriptionAr: 'صوت غريب أو لمبة تحذير؟ احكِ للميكانيكي شو لاحظت وتابع ردّه من صفحة طلباتي.',
    steps: [['car-sport-outline', 'Confirm car', 'تأكيد السيارة'], ['document-text-outline', 'Describe issue', 'وصف المشكلة'], ['paper-plane-outline', 'Send question', 'إرسال السؤال']],
  },
] as const;

type Props = {
  initialMode: string;
  selectionReady: boolean;
  busy: boolean;
  paused: boolean;
  onModeChange: (mode: string) => void;
};

export default function OwnerMechanicSelection({initialMode, selectionReady, busy, paused, onModeChange}: Props) {
  const m = useMechanicTheme();
  const {scroll} = useOwnerMotion();
  const reduced = useReducedMotion();
  const [fonts] = useFonts({
    ServiceJakarta: require('../../assets/fonts/PlusJakartaSans-Variable.ttf'),
    ServiceArabic: require('../../assets/fonts/IBMPlexSansArabic-Regular.ttf'),
    ServiceArabicDisplay: require('../../assets/fonts/Cairo-Bold.ttf'),
    ServiceScript: require('../../assets/fonts/GreatVibes-Regular.ttf'),
  });
  const id = useId();
  const active = scenes.findIndex(scene => scene.key === initialMode);
  const index = selectionReady && active >= 0 ? active : 0;
  const currentScene = scenes[index];
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const hero = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [visited,setVisited]=useState<Set<number>>(()=>new Set([0]));
  const [replay, setReplay] = useState(0);
  const swipeStart = useRef<{x:number; y:number} | null>(null);
  const quiet = paused || reduced || !inView;

  useEffect(() => {
    const element = hero.current;
    if (!element) return;
    let intersecting = false;
    const update = () => setInView(intersecting && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {intersecting = entry.isIntersecting; update();}, {threshold: .12});
    observer.observe(element);
    document.addEventListener('visibilitychange', update);
    return () => {observer.disconnect(); document.removeEventListener('visibilitychange', update);};
  }, []);
  const parallax = useAnimatedStyle(() => ({
    position: 'absolute', inset: -12,
    transform: [{translateY: quiet ? 0 : Math.min(Math.max(0, scroll.value) * .12, 12)}],
  }));

  function select(next: number, focus = false) {
    const scene = scenes[next];
    if (busy || !scene) return;
    setVisited(previous=>previous.has(next)?previous:new Set([...previous,next]));
    setReplay(count => count + 1);
    onModeChange(scene.key);
    if (focus) buttons.current[next]?.focus();
  }

  function handleKeys(event: KeyboardEvent<HTMLButtonElement>, current: number) {
    const direction = m.ar ? -1 : 1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? scenes.length - 1
      : event.key === 'ArrowLeft' ? (current - direction + scenes.length) % scenes.length
      : event.key === 'ArrowRight' ? (current + direction + scenes.length) % scenes.length
      : event.key === 'ArrowUp' ? (current - 1 + scenes.length) % scenes.length
      : event.key === 'ArrowDown' ? (current + 1) % scenes.length : undefined;
    if (next === undefined) return;
    event.preventDefault();
    select(next, true);
  }



  return (
    <section data-testid="owner-service-modes" className={s.screen} style={serviceVariables} dir={m.ar ? 'rtl' : 'ltr'}
      data-theme={m.dark ? 'dark' : 'light'} data-motion={quiet ? 'quiet' : 'on'} data-fonts={fonts}>

      <div ref={hero} data-testid="drive-hero" className={s.hero} data-scene={scenes[index].key}
        onPointerDown={event => {swipeStart.current = {x:event.clientX, y:event.clientY};}}
        onPointerCancel={() => {swipeStart.current = null;}}
        onPointerUp={event => {
          const start = swipeStart.current;
          swipeStart.current = null;
          if (!start) return;
          const dx = event.clientX - start.x;
          if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(event.clientY - start.y) * 1.5) {
            select(index + (dx * (m.ar ? -1 : 1) < 0 ? 1 : -1));
          }
        }}>
        <div className={s.storyRail} role="group" aria-label={m.t('Jump to a service','عرض خدمة')}>
          {scenes.map((scene,i)=><button key={scene.key} type="button" aria-label={m.t(scene.en,scene.ar)} aria-current={i===index?true:undefined} onPointerDown={event=>event.stopPropagation()} onClick={()=>select(i)} disabled={busy}><span/></button>)}
        </div>
        <div className={s.heroArt}>
          <Animated.View style={parallax} pointerEvents="none">
          {scenes.map((scene, i) => (
            <div key={scene.key} data-scene={scene.key} data-active={index === i} className={s.scene} aria-hidden="true">
              <ServiceSelectionScene mode={scene.key} running={!quiet && index === i} active={index === i} replay={index === i ? replay : 0} load={index === i || visited.has(i)}/>
            </div>
          ))}
        </Animated.View>
          <div className={s.trails} aria-hidden="true"><i/><i/><i/></div>
        </div>
        <div className={s.heroCopy}>
          <span key={selectionReady ? scenes[index].key : 'intro'} className={s.heroCaption} data-testid="service-hero-caption">
            <i aria-hidden="true"/>
            {selectionReady ? m.t(scenes[index].preview,scenes[index].previewAr) : m.t('Mechanic services','خدمات الميكانيكي')}
          </span>
          <h1>{selectionReady ? m.t(currentScene.title,currentScene.titleAr) : m.t('How can we help?','كيف نعتني بسيارتك؟')}</h1>
        </div>
      </div>

      <div className={s.serviceConsole}>
        <div data-testid="drive-mode-picker" className={s.cards} role="tablist"
          aria-label={m.t('Mechanic service type', 'طريقة خدمة الميكانيكي')}>
          {scenes.map((scene, i) => {
            const selected = selectionReady && index === i;
            return (
              <div key={scene.key} className={s.cardEntrance}>
                <button ref={button => {buttons.current[i] = button;}} id={id + '-tab-' + i}
                  type="button" role="tab" aria-label={m.t(scene.en,scene.ar)} aria-describedby={id + '-summary-' + i} data-testid={'choose-service-' + scene.key.toLowerCase()}
                  aria-controls={id + '-panel-' + i} aria-selected={selected} tabIndex={i === index ? 0 : -1}
                  disabled={busy} className={s.card} onClick={() => select(i)}
                  onKeyDown={event => handleKeys(event, i)}>
                  <span className={s.cardIcon} aria-hidden="true"><Ionicons name={scene.icon} size={21} color={selected ? m.ink : m.muted}/></span>
                  {selected && <span className={s.cardCheck} aria-hidden="true">
                    <Ionicons name="checkmark" size={11} color="#2A1B12"/>
                  </span>}
                  <span className={s.cardTitle}>{m.t(scene.en,scene.ar)}</span>
                  <span id={id + '-summary-' + i} className={s.cardSummary}>{m.t(scene.summary,scene.summaryAr)}</span>
                </button>
              </div>
            );
          })}
        </div>

        <div className={s.panels} data-ready={selectionReady} aria-live="polite">
          {scenes.map((scene, i) => {
            const shown = selectionReady && index === i;
            return (
              <section id={id + '-panel-' + i} role="tabpanel" key={scene.key} aria-hidden={!shown}
                aria-labelledby={id + '-tab-' + i} data-active={shown}
                data-testid={shown ? 'drive-mode-description' : undefined} className={s.panel}>
                <GlassPanel padding={12} style={{gap:0,borderRadius:17}}>
                <div className={s.panelContent}>
                <h2>{m.t(scene.detailHeading,scene.detailHeadingAr)}</h2>
                <p>{m.t(scene.description,scene.descriptionAr)}</p>
                <ol className={s.serviceSteps} aria-label={m.t('How it works','كيف بتتم الخدمة')}>
                  {scene.steps.map(([icon,en,ar]) => <li key={en}>
                    <span className={s.stepIcon} aria-hidden="true"><Ionicons name={icon} size={14} color={m.bronze}/></span>
                    <span>{m.t(en,ar)}</span>
                  </li>)}
                </ol>
                </div>
                </GlassPanel>
              </section>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function OwnerMechanicLandingCTA({mode, busy = false, ready = true, onChoose}: {
  mode: string; busy?: boolean; ready?: boolean; onChoose: (mode: string) => void;
}) {
  const m = useMechanicTheme();
  if (!ready) return null;
  return (
    <div data-testid="drive-pinned-cta">
      <Button testID="drive-continue" tone="copper" arrow disabled={busy}
        label={m.t('Continue to vehicle confirmation','متابعة لتأكيد السيارة')} onPress={()=>onChoose(resolveDriveMode(mode).key)}/>
    </div>
  );
}
