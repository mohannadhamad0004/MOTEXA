import type {ConnectionStatus,RealtimeService} from './RealtimeService';
import type {TrackingEvent} from '../workshop-models';

/** Unwired protocol stub. It cannot produce positions without a real transport. */
export class RemoteRealtimeService implements RealtimeService {
  getSnapshot():TrackingEvent|null{return null;}
  getConnectionStatus():ConnectionStatus{return 'offline';}
  // TODO Negotiate an authenticated per-booking channel with the server.
  subscribe():()=>void{return ()=>{};}
  // TODO Forward transport state and authorize each booking subscription.
  subscribeConnection(listener:(status:ConnectionStatus)=>void){listener('offline');return ()=>{};}
  start(){}
  pause(){}
  reset(){}
}
