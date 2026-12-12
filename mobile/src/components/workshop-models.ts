import type {OwnerMechanic,OwnerRequest} from './OwnerTypes';
import type {GeoPoint} from './workshop-map';

export type Mechanic=OwnerMechanic['user']&{id:string};
export type Workshop=OwnerMechanic;
export type Booking=OwnerRequest;
export type TrackingStage='accepted'|'on-the-way'|'arrived'|'in-progress'|'done';
export type TrackingEvent={stage:TrackingStage;position:GeoPoint;heading:number;speedKph?:number;metersRemaining:number;secondsRemaining:number;
  segment:number;timestamp:number};
