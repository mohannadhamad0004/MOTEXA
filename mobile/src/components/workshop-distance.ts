export function distance(a:{latitude:number;longitude:number},b:{latitude:number;longitude:number}){const rad=(n:number)=>n*Math.PI/180,dLat=rad(b.latitude-a.latitude),dLon=rad(b.longitude-a.longitude);const h=Math.sin(dLat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dLon/2)**2;return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));}

// Keep providers without usable coordinates in the directory, after geocoded providers.
export function orderWorkshopsByDistance<T extends {userId:string}>(
  workshops:readonly T[], distances:ReadonlyMap<string,number>,
) {
  return [...workshops].sort((a,b)=>
    (distances.get(a.userId)??Infinity)-(distances.get(b.userId)??Infinity));
}
