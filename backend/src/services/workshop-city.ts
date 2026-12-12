import {fail} from './mechanic-policy.js';

const names={nablus:'Nablus',ramallah:'Ramallah'} as const;
type City=keyof typeof names;
type Point={latitude:number;longitude:number};
const cache=new Map<City,{at:number;point:Point}>();
const pending=new Map<City,Promise<Point>>();
let lastRequest=0;

export async function workshopCity(value:unknown):Promise<Point>{
  if(value!=='nablus'&&value!=='ramallah')fail(400,'Choose a listed city.');
  const city=value as City;
  const saved=cache.get(city);
  if(saved&&Date.now()-saved.at<86400000)return saved.point;
  const inFlight=pending.get(city);
  if(inFlight)return inFlight;
  if(Date.now()-lastRequest<1100)fail(429,'Wait a moment before looking up another city.');
  lastRequest=Date.now();

  const lookup=(async()=>{
    const endpoint=new URL(process.env.NOMINATIM_SEARCH_URL||'https://nominatim.openstreetmap.org/search');
    endpoint.search=new URLSearchParams({q:names[city],format:'jsonv2',limit:'1',viewbox:'34.2,33.4,36.3,31.0',bounded:'1'}).toString();
    try{
      const response=await fetch(endpoint,{headers:{'User-Agent':'MOTEXA/1.0 (+https://motexa.app/)'},signal:AbortSignal.timeout(6500)});
      if(!response.ok)throw Error('Geocoder unavailable');
      const entries=await response.json() as {lat:string;lon:string}[];
      const latitude=Number(entries[0]?.lat),longitude=Number(entries[0]?.lon);
      if(!Number.isFinite(latitude)||!Number.isFinite(longitude))throw Error('No city match');
      const point={latitude,longitude};
      cache.set(city,{at:Date.now(),point});
      return point;
    }catch{fail(503,'The city location is temporarily unavailable.');}
  })();
  pending.set(city,lookup);
  try{return await lookup;}finally{pending.delete(city);}
}
