import {useEffect,useState} from 'react';
import {AppState,View} from 'react-native';
import {MechanicButton,MechanicNote,useMechanicTheme} from './MechanicUI';
import {mechanicApi} from './mechanic-api';
import {askPosition} from './workshop-location';
import {mobileError,mobileService} from './mobile-service-api';

type Availability = {allowed:boolean;available:boolean};

export default function MobileMechanicAvailability({onChange}:{onChange:()=>void}) {
  const {t}=useMechanicTheme();
  const [data,setData]=useState<Availability|null>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  const path=mobileService+'/availability';

  useEffect(()=>{
    let active=true;
    async function load() {
      try {const state=await mechanicApi<Availability>(path);if(active){setData(state);setError('');}}
      catch {if(active)setError('load');}
    }
    void load();
    const listener=AppState.addEventListener('change',status=>{if(status==='active')void load();});
    return ()=>{active=false;listener.remove();};
  },[path,revision]);

  async function update(available:boolean) {
    setBusy(true);
    setError('');
    try {
      let position;
      if (available) {
        try {
          const {coords}=await askPosition();
          if (coords.accuracy!=null && coords.accuracy>200) throw Error();
          position={latitude:coords.latitude,longitude:coords.longitude};
        } catch {setError('location');return;}
      }
      await mechanicApi(path,'PUT',{available,position});
      setData({available,allowed:true});
      onChange();
    } catch (e) {setError(mobileError(e,t));}
    finally {setBusy(false);}
  }

  if (data && !data.allowed) return null;
  return <View style={{gap:8}}>
    <MechanicNote>{data
      ? data.available?t('Available for mobile services. Your availability location is private.','متاح للخدمات المتنقلة. موقع التوفر خاص.')
        :t('Enable mobile availability using your current GPS location. Availability lasts 8 hours.','فعّل التوفر للخدمات المتنقلة باستخدام موقعك الحالي. يستمر التوفر ٨ ساعات.')
      :error?t('Could not load mobile availability.','تعذّر تحميل حالة التوفر للخدمات المتنقلة.')
        :t('Loading mobile availability…','جارٍ تحميل حالة التوفر للخدمات المتنقلة…')}</MechanicNote>
    {data ? <>
      <MechanicButton secondary busy={busy} label={data.available?t('Disable mobile availability','أوقف التوفر للخدمات المتنقلة'):t('Enable mobile availability','فعّل التوفر للخدمات المتنقلة')} onPress={()=>void update(!data.available)}/>
      {data.available&&<MechanicButton secondary disabled={busy} label={t('Refresh my availability location','حدّث موقع التوفر')} onPress={()=>void update(true)}/>}
    </> : error && <MechanicButton secondary label={t('Retry','إعادة المحاولة')} onPress={()=>{setError('');setRevision(value=>value+1);}}/>}
    {!!error && error!=='load' && <MechanicNote error>{error==='location'
      ?t('Allow GPS access and move to an area with a clear signal, then retry.','اسمح بالوصول للموقع وانتقل لمكان بإشارة واضحة ثم حاول مجددًا.')
      :error}</MechanicNote>}
  </View>;
}
