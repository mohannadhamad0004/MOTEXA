import type {ComponentType} from 'react';
import type {MapProps} from './workshop-map';
import WorkshopMap from './WorkshopMap';

export interface MapProvider {
  readonly id:string;
  readonly Map:ComponentType<MapProps>;
}

export const mapProvider:MapProvider={id:'maplibre-openfreemap',Map:WorkshopMap};
