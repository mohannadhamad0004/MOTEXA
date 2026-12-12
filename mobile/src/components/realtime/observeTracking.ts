import type {ConnectionStatus,RealtimeService} from './RealtimeService';
import type {TrackingEvent} from '../workshop-models';

export function observeTracking(service:RealtimeService,update:{position:(event:TrackingEvent)=>void;connection:(status:ConnectionStatus)=>void}){
  const position=service.getSnapshot();
  if(position)update.position(position);
  update.connection(service.getConnectionStatus());
  const unsubscribeMovement=service.subscribe(update.position);
  const unsubscribeConnection=service.subscribeConnection(update.connection);
  return ()=>{unsubscribeMovement();unsubscribeConnection();};
}
