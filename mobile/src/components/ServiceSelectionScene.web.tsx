import {Ionicons} from '@expo/vector-icons';
import {useMechanicTheme} from './MechanicUI';
import OwnerServiceCinematicScene from './OwnerServiceCinematicScene';
import s from './OwnerMechanicSelection.module.css';

const photos = {
  WORKSHOP: ['workshop', '59% 64%'],
  ON_SITE: ['mobile-mechanic', '52% 49%'],
} as const;

export default function ServiceSelectionScene({mode, running, active, load, replay}: {
  mode: 'WORKSHOP' | 'ON_SITE' | 'ONLINE';
  running: boolean;
  active: boolean;
  load: boolean;
  replay: number;
}) {
  const m = useMechanicTheme();
  if (mode === 'ONLINE') {
    return <>
      {load && <picture className={s.photo}>
        <source srcSet="/hero/consultation.webp" type="image/webp"/>
        <img src="/hero/consultation.jpg" alt="" loading={active ? 'eager' : 'lazy'}
          decoding="async" draggable={false} style={{objectPosition:'50% 36%'}}/>
      </picture>}
      <div className={s.photoGrade}/>
      <div className={s.restoredChat}>
        <OwnerServiceCinematicScene key={replay} mode="ONLINE" paused={!running} compact/>
      </div>
    </>;
  }
  const [source, position] = photos[mode];
  return <>
    {load && <picture className={s.photo} data-testid={mode === 'WORKSHOP' ? 'service-workshop-motion' : undefined}>
      <source srcSet={'/hero/' + source + '.webp'} type="image/webp"/>
      <img src={'/hero/' + (mode === 'ON_SITE' ? 'at-my-car' : source) + '.jpg'} alt="" loading={active ? 'eager' : 'lazy'}
        fetchPriority={active ? 'high' : 'low'} decoding="async" draggable={false} style={{objectPosition:position}}/>
    </picture>}
    <div className={s.photoGrade}/>
    <div className={s.sweep} key={replay}/>
    {mode === 'WORKSHOP' ? <svg viewBox="0 0 360 160" className={s.sparks} aria-hidden="true">
      <circle cx="229" cy="94" r="1.4"/><circle cx="250" cy="80" r="1"/><circle cx="265" cy="103" r="1.2"/><circle cx="276" cy="70" r="1"/>
    </svg> : <>
      <svg key={replay} viewBox="0 0 360 160" className={s.routeOverlay} aria-hidden="true">
        <path d="M40 131C112 140 90 81 165 99S237 116 265 79 302 75 321 57" className={s.routeBed}/>
        <path d="M40 131C112 140 90 81 165 99S237 116 265 79 302 75 321 57" className={s.route} pathLength="1" data-testid="visit-route-trace"/>
        <circle cx="321" cy="57" r="5" fill="#EAC492"/>
      </svg>
      <span className={s.sceneChip}><Ionicons name="navigate-outline" size={13} color="#F8DDB9"/>
        {m.t('Visit route','مسار الزيارة')}
      </span>
    </>}
  </>;
}
