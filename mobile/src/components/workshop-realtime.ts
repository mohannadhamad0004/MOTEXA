import type {GeoPoint} from './workshop-map';
import type {PreviewRealtimeService} from './realtime/RealtimeService';
import {MockRealtimeService} from './realtime/MockRealtimeService';

export function createWorkshopPreviewRealtime(route:GeoPoint[],minutes:number):PreviewRealtimeService{
  return new MockRealtimeService(route,minutes);
}
