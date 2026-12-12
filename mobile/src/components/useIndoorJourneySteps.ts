import {Accelerometer,Pedometer} from 'expo-sensors';
import {useEffect,type RefObject} from 'react';
import {AppState} from 'react-native';
import {indoorStepTarget,motionStepCounter} from './indoor-journey-motion';

export function useIndoorJourneySteps(enabled:boolean,observed:RefObject<number>) {
  useEffect(()=>{
    if(!enabled)return;
    let active=true;
    const initial=observed.current;
    const record=(count:number)=>{
      if(active&&(!AppState.currentState||AppState.currentState==='active'))
        observed.current=Math.max(observed.current,Math.min(indoorStepTarget,count));
    };
    let pedometer:ReturnType<typeof Pedometer.watchStepCount>|undefined;
    let accelerometer:ReturnType<typeof Accelerometer.addListener>|undefined;
    void Pedometer.isAvailableAsync().then(async available=>{
      if(!active||!available)return;
      const {granted}=await Pedometer.requestPermissionsAsync();
      if(active&&granted)pedometer=Pedometer.watchStepCount(({steps})=>record(initial+steps));
    }).catch(()=>{});
    void Accelerometer.isAvailableAsync().then(available=>{
      if(!active||!available)return;
      Accelerometer.setUpdateInterval(40);
      const count=motionStepCounter(record,initial);
      accelerometer=Accelerometer.addListener(({x,y,z})=>{
        if(!AppState.currentState||AppState.currentState==='active')count(x,y,z,Date.now());
      });
    }).catch(()=>{});
    return()=>{active=false;pedometer?.remove();accelerometer?.remove();};
  },[enabled,observed]);
}
