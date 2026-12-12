import type {GeoPoint} from './workshop-map';

export type WorkshopRoute={route:number[][];meters:number;minutes:number};
export function workshopPoint(latitude?:number|null,longitude?:number|null):GeoPoint|null{
  if(typeof latitude!=='number'||typeof longitude!=='number'||!Number.isFinite(latitude)||
    !Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)return null;
  return {latitude,longitude};
}

export async function getWorkshopDirections(origin:GeoPoint,destination:GeoPoint,signal:AbortSignal):Promise<WorkshopRoute>{
  const endpoint=(process.env.EXPO_PUBLIC_OSRM_URL||'https://router.project-osrm.org').replace(/\/$/,'');
  const path=[origin,destination].map(point=>point.longitude+','+point.latitude).join(';');
  const response=await fetch(endpoint+'/route/v1/driving/'+path+'?overview=full&geometries=geojson',{signal});
  const data=await response.json();
  const first=data.routes?.[0];
  const coordinates:unknown=first?.geometry?.coordinates;
  if(!response.ok||data.code!=='Ok'||!Array.isArray(coordinates)||coordinates.length<2||
    !Number.isFinite(first.distance)||first.distance<0||!Number.isFinite(first.duration)||first.duration<0){
    throw new Error('Route unavailable');
  }
  const route=coordinates.map(pair=>{
    const point=Array.isArray(pair)&&workshopPoint(pair[1],pair[0]);
    if(!point)throw new Error('Invalid route point');
    return [point.latitude,point.longitude];
  });
  return {route,meters:first.distance,minutes:Math.max(1,Math.round(first.duration/60))};
}
