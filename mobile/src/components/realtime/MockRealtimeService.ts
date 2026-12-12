import {distance} from '../workshop-distance';
import type {TrackingEvent} from '../workshop-models';
import type {GeoPoint} from '../workshop-map';
import type {ConnectionStatus,PreviewFault,PreviewRealtimeService} from './RealtimeService';

export class MockRealtimeService implements PreviewRealtimeService {
  private readonly playbackMs=9200;
  private readonly cumulative=[0];
  private readonly listeners=new Set<(event:TrackingEvent)=>void>();
  private readonly connections=new Set<(status:ConnectionStatus)=>void>();
  private elapsed=0;
  private lastTick=0;
  private timer?:ReturnType<typeof setInterval>;
  private recovering?:ReturnType<typeof setTimeout>;
  private status:ConnectionStatus='connected';
  private current:TrackingEvent;
  private autoInterruption=false;

  constructor(private readonly route:GeoPoint[],private readonly travelMinutes:number){
    if(route.length<2)throw Error('A route requires two points');
    for(let i=1;i<route.length;i++)this.cumulative.push(this.cumulative[i-1]+distance(route[i-1],route[i]));
    this.current=this.frame(0);
  }

  private frame(fraction:number):TrackingEvent{
    const raw=Math.max(0,Math.min(1,fraction));
    const progress=raw-.055*Math.sin(4*Math.PI*raw);
    const last=this.route.length-1;
    const total=this.cumulative[last];
    const traveled=total*progress;
    const next=this.cumulative.findIndex((value,i)=>i>0&&value>=traveled);
    const segment=next<0?last-1:next-1;
    const a=this.route[segment],b=this.route[segment+1];
    const blend=raw===1?1:(traveled-this.cumulative[segment])/(this.cumulative[segment+1]-this.cumulative[segment]||1);
    const angle=Math.atan2((b.longitude-a.longitude)*Math.cos(a.latitude*Math.PI/180),b.latitude-a.latitude);
    const speed=Math.max(0,(total/Math.max(1,this.travelMinutes*60))*(1-.22*Math.PI*Math.cos(4*Math.PI*raw))*3.6);
    return {stage:raw>=1?'arrived':raw>0?'on-the-way':'accepted',segment,
      position:{latitude:a.latitude+(b.latitude-a.latitude)*blend,longitude:a.longitude+(b.longitude-a.longitude)*blend},
      heading:(angle*180/Math.PI+360)%360,speedKph:raw===1?0:speed,metersRemaining:Math.round(total-traveled),
      secondsRemaining:Math.round((1-raw)*this.travelMinutes*60),timestamp:Date.now()};
  }

  getSnapshot(){return this.current;}
  getConnectionStatus(){return this.status;}
  subscribe(listener:(event:TrackingEvent)=>void){this.listeners.add(listener);return ()=>{this.listeners.delete(listener);};}
  subscribeConnection(listener:(status:ConnectionStatus)=>void){this.connections.add(listener);return ()=>{this.connections.delete(listener);};}
  private emit(event:TrackingEvent){this.current=event;this.listeners.forEach(listener=>listener(event));}
  private setStatus(value:ConnectionStatus){this.status=value;this.connections.forEach(listener=>listener(value));}

  start(){
    if(this.timer||this.current.stage==='arrived')return;
    this.lastTick=Date.now();
    this.timer=setInterval(()=>{
      const now=Date.now(),delta=now-this.lastTick;this.lastTick=now;
      if(this.status!=='connected')return;
      this.elapsed=Math.min(this.playbackMs,this.elapsed+delta);
      this.emit(this.frame(this.elapsed/this.playbackMs));
      if(this.elapsed===this.playbackMs){this.pause();return;}
      if(!this.autoInterruption&&this.elapsed>=this.playbackMs*.43){
        this.autoInterruption=true;this.setStatus('gps-lost');
        this.recovering=setTimeout(()=>this.trigger('reconnect'),550);
      }
    },180);
  }

  pause(){
    if(this.timer)clearInterval(this.timer);
    if(this.recovering)clearTimeout(this.recovering);
    this.timer=undefined;this.recovering=undefined;
    if(this.status!=='connected')this.setStatus('connected');
  }
  reset(){this.pause();this.elapsed=0;this.autoInterruption=false;this.emit(this.frame(0));}

  trigger(fault:PreviewFault){
    if(this.recovering)clearTimeout(this.recovering);
    if(fault==='arrived'){this.pause();this.elapsed=this.playbackMs;this.emit(this.frame(1));return;}
    if(fault==='reconnect'){
      this.setStatus('reconnecting');this.recovering=setTimeout(()=>this.setStatus('connected'),490);return;
    }
    this.setStatus(fault);
  }
}
