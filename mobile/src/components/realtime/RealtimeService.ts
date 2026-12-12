import type {TrackingEvent} from '../workshop-models';

export type ConnectionStatus='connected'|'gps-lost'|'offline'|'reconnecting';
export type PreviewFault='gps-lost'|'offline'|'arrived'|'reconnect';

export interface RealtimeService {
  getSnapshot():TrackingEvent|null;
  getConnectionStatus():ConnectionStatus;
  subscribe(listener:(event:TrackingEvent)=>void):()=>void;
  subscribeConnection(listener:(status:ConnectionStatus)=>void):()=>void;
  start():void;
  pause():void;
  reset():void;
}

export interface PreviewRealtimeService extends RealtimeService {
  trigger?: (fault:PreviewFault)=>void;
}
