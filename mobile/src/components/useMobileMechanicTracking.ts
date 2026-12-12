import {indoorPosition,indoorStepTarget,nextIndoorStep} from './indoor-journey-motion';
import {useIndoorJourneySteps} from './useIndoorJourneySteps';
import {useEffect,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import type {LocationObject,LocationSubscription} from 'expo-location';
import {mechanicApi,MechanicApiError} from './mechanic-api';
import {mobileRequest,type MobileBooking} from './mobile-service-api';
import {askPosition,watchPosition} from './workshop-location';

type TrackingState = 'starting'|'sharing'|'denied'|'offline'|'paused'|'replaced'|'waiting';

export function useMobileMechanicTracking(id?:string) {
  const [state,setState] = useState<TrackingState>('starting');
  const [indoorId,setIndoorId]=useState<string|null>(null);
  const indoor=id===indoorId;
  const indoorCapable=__DEV__&&Platform.OS!=='web';
  const [steps,setSteps]=useState(0);
  const observedSteps=useRef(0);
  const requestId=useRef<string|undefined>(undefined);
  const [attempt,setAttempt] = useState(0);
  const handover = useRef<Promise<unknown>>(Promise.resolve());
  const [active,setActive] = useState(AppState.currentState === 'active' || AppState.currentState == null);
  useEffect(()=>{
    const subscription=AppState.addEventListener('change',status=>{
      if(status==='active')setState('starting');
      setActive(status==='active');
    });
    return ()=>subscription.remove();
  },[]);
  useIndoorJourneySteps(!!id&&active&&indoor,observedSteps);
  useEffect(()=>{
    if (!id || !active) return;
    let stopped=false, running=false, blocked=false, polling=false;
    if(requestId.current!==id){requestId.current=id;observedSteps.current=0;}
    let destination:MobileBooking['destination']=null;
    let published=-1;
    let simulated=false, checked=false;
    let token='', lastSent=0, lastFix:LocationObject|undefined, watcher:LocationSubscription|undefined;
    const path=mobileRequest(id)+'/tracking/';
    const pause=(value:string)=>mechanicApi(path+'pause','POST',{token:value}).catch(()=>undefined);

    async function send() {
      if (stopped||running||blocked) return;
      running=true;
      try {
        if(!checked&&indoorCapable){
          const result=await mechanicApi<{request:MobileBooking}>(mobileRequest(id!));
          if(stopped)return;
          checked=true;
          simulated=result.request.indoorAvailable===true;
          setIndoorId(simulated?id!:null);
          if(simulated)setSteps(0);
          if(simulated)destination=result.request.destination;
        }
        if(simulated&&published===indoorStepTarget){
          const latest=await mechanicApi<{request:MobileBooking}>(mobileRequest(id!));
          if(stopped)return;
          if(latest.request.stage==='EN_ROUTE'){
            try {
              await mechanicApi(mobileRequest(id!)+'/action','POST',{action:'ARRIVE',version:latest.request.version});
            } catch(error) {
              if(error instanceof MechanicApiError&&error.status===409)return;
              throw error;
            }
          }
          blocked=true;
          return;
        }
        const sentSteps=nextIndoorStep(published,observedSteps.current);
        if(simulated){
          if(stopped||!destination)return;
          const point=indoorPosition(destination,sentSteps);
          lastFix={timestamp:Date.now(),coords:{latitude:point.latitude,longitude:point.longitude,accuracy:null,altitude:null,altitudeAccuracy:null,heading:null,speed:null}};
        }
        if (!lastFix) {
          try {lastFix=await askPosition();}
          catch (error) {
            if (!stopped) {
              blocked=error instanceof Error && error.message==='LOCATION_DENIED';
              setState(blocked?'denied':'waiting');
            }
            return;
          }
        }
        if (stopped) return;
        if (!simulated&&!watcher) {
          watcher=await watchPosition(fix=>{lastFix=fix;});
          if (stopped) {watcher.remove();return;}
        }
        const fix=lastFix;
        if (!simulated&&(Date.now()-fix.timestamp>16_000 || (fix.coords.accuracy!=null && fix.coords.accuracy>200)) && !polling) {
          polling=true;
          void askPosition().then(point=>{if(!lastFix||point.timestamp>lastFix.timestamp)lastFix=point;})
            .catch(()=>undefined).finally(()=>{polling=false;});
        }
        if (fix.timestamp===lastSent || Date.now()-fix.timestamp>24_000 ||
          (fix.coords.accuracy!=null && fix.coords.accuracy>200)) {
          if (Date.now()-lastSent>24_000) setState('waiting');
          return;
        }
        if (!token) {
          const resume=handover.current.then(async()=>{
            if(stopped)return;
            const result=await mechanicApi<{token:string}>(path+'resume','POST',{indoor:simulated});
            if(stopped)await pause(result.token);
            else token=result.token;
          });
          handover.current=resume.catch(()=>{});
          await resume;
        }
        if(stopped||!token||Date.now()-fix.timestamp>24_000)return;
        const {latitude,longitude,accuracy}=fix.coords;
        const ack=await mechanicApi<{accepted?:boolean}>(path+'position','POST',{token,latitude,longitude,accuracy,capturedAt:fix.timestamp,indoor:simulated});
        if (!stopped) {
          lastSent=fix.timestamp;
          if(simulated&&ack.accepted!==false){published=sentSteps;setSteps(sentSteps);}
          setState('sharing');
        }
      } catch(e) {
        if (stopped) return;
        if (e instanceof MechanicApiError && [401,403,404,409].includes(e.status)) {
          blocked=true;
          watcher?.remove();
          setState('replaced');
        } else setState('offline');
      } finally {running=false;}
    }

    let timer:ReturnType<typeof setTimeout>;
    async function publish(){
      await send();
      if(!stopped&&!blocked)timer=setTimeout(()=>void publish(),simulated?5000:4000);
    }
    void publish();
    return ()=>{
      stopped=true;
      clearTimeout(timer);
      watcher?.remove();
      if (token) handover.current=handover.current.then(()=>pause(token));
    };
  },[id,active,attempt,indoorCapable]);
  return {
    indoor,steps,
    state:id && active ? state : 'paused' as const,
    retry:()=>{setState('starting');setAttempt(value=>value+1);},
  };
}
