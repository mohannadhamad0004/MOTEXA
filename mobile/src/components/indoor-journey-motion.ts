import {distance} from './workshop-distance';
import type {GeoPoint} from './workshop-map';

export const indoorStepTarget = 2;

export function indoorOrigin(destination:GeoPoint):GeoPoint {
 if(Math.abs(destination.latitude)>89.99)
  return {...destination,latitude: destination.latitude-Math.sign(destination.latitude)*.002};
 const offset = destination.longitude < -179.998 ? .002 : -.002;
 return {latitude:destination.latitude,longitude:destination.longitude+offset};
}

export function nextIndoorStep(published:number,observed:number) {
 return Math.min(published+1, observed, indoorStepTarget);
}

export function indoorReadout(position:GeoPoint,destination:GeoPoint) {
 const meters = distance(position,destination);
 const total = distance(indoorOrigin(destination),destination);
 return {meters, minutes:meters>0 ? Math.max(1,Math.round(indoorStepTarget*meters/Math.max(1,total))) : 0};
}

export function indoorPosition(destination:GeoPoint,steps:number) {
 if(steps>=indoorStepTarget)return destination;
 return routePosition([indoorOrigin(destination),destination],steps/indoorStepTarget) ?? destination;
}

export function motionStepCounter(onStep:(steps:number)=>void,initialSteps=0){
 let baseline:number|undefined,armed=false,lastStep=-Infinity,steps=initialSteps;
 return (x:number,y:number,z:number,now:number)=>{
  if(steps>=indoorStepTarget)return;
  const magnitude=Math.hypot(x,y,z);
  if(!Number.isFinite(magnitude))return;
  baseline??=magnitude;
  const impulse=magnitude-baseline;
  baseline+=impulse*.08;
  if(impulse<.045)armed=true;
  if(!armed||impulse<.12||now-lastStep<300)return;
  armed=false;lastStep=now;onStep(++steps);
 };
}

export function routePosition(route:GeoPoint[],progress:number){
 const segments=route.slice(1).map((point,index)=>distance(route[index],point));
 let remaining=segments.reduce((total,length)=>total+length,0)*Math.min(1,Math.max(0,progress));
 for(const [index,length] of segments.entries()){
  if(remaining<=length&&length>0){
   const from=route[index],to=route[index+1],ratio=remaining/length;
   return {latitude:from.latitude+(to.latitude-from.latitude)*ratio,longitude:from.longitude+(to.longitude-from.longitude)*ratio,
    heading:(Math.atan2((to.longitude-from.longitude)*Math.cos(from.latitude*Math.PI/180),to.latitude-from.latitude)*180/Math.PI+360)%360};
  }
  remaining-=length;
 }
 return route.at(-1);
}
