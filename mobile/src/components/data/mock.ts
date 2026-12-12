import type {OwnerMechanic} from '../OwnerTypes';
import {distance} from '../workshop-distance';
import nab from '../service-route-nablus.json';

const roads=nab.coordinates.map(([longitude,latitude])=>({latitude,longitude}));
export const workshopPreviewMap={origin:roads[0],roads};

const workshops=[
  {id:'preview-workshop',en:'Al Tareeq Workshop',ar:'ورشة الطريق',mechanic:['Omar Khalil','عمر خليل'],
    area:['Rafidia, Nablus','رفيديا، نابلس'],rating:4.8,open:true,years:8,index:28,minutes:6,
    photo:'/photos/al-tareeq.webp',specializations:['PETROL_ENGINES','AUTO_ELECTRICAL']},
  {id:'preview-rafidia',en:'Rafidia Auto Care',ar:'رفيديا لصيانة السيارات',mechanic:['Rami Odeh','رامي عودة'],
    area:['Al Makhfiya, Nablus','المخفية، نابلس'],rating:4.9,open:true,years:11,index:47,minutes:9,
    photo:'/photos/rafidia.webp',specializations:['PETROL_ENGINES','TRANSMISSION']},
  {id:'preview-balata',en:'East Gate Garage',ar:'ورشة البوابة الشرقية',mechanic:['Samer Nasser','سامر ناصر'],
    area:['Balata, Nablus','بلاطة، نابلس'],rating:4.6,open:false,years:6,index:roads.length-1,minutes:12,
    photo:'/photos/east-gate.webp',specializations:['SUSPENSION','AUTO_ELECTRICAL']},
] as const;

export function previewWorkshops(ar:boolean): (OwnerMechanic&{mode:'WORKSHOP'})[]{
  const lang=ar?1:0;
  return workshops.map(item=>({
    userId:item.id,city:ar?'نابلس':'Nablus',workshopName:ar?item.ar:item.en,workshopAddress:item.area[lang],
    workshopLatitude:roads[item.index].latitude,workshopLongitude:roads[item.index].longitude,
    rating:item.rating,openNow:item.open,workshopPhoto:item.photo,workshopPhotos:[item.photo.replace(".webp","-inside.webp")],
    workshopHours:ar?"السبت–الخميس · 9 ص–5 م":"Sat–Thu · 9 AM–5 PM",
    workshopReviews:item.id==="preview-workshop"?[
      {id:"a",name:ar?"هبة عودة":"Hiba Odeh",rating:5,comment:ar?"شرح لي سبب الصوت قبل ما يبلّش الشغل.":"They explained where the noise was coming from before starting work."},
      {id:"b",name:ar?"أحمد دويكات":"Ahmad Dweikat",rating:4,comment:ar?"استلموا السيارة بوقت الزيارة واتصلوا لما خلص الفحص.":"They took the car at the booked time and called when the inspection was done."},
    ]:undefined,offersWorkshop:true,
    yearsOfExperience:item.years,specializations:[...item.specializations],user:{fullName:item.mechanic[lang]},mode:'WORKSHOP',
  }));
}

export function previewWorkshopRoute(id:string){
  const workshop=workshops.find(item=>item.id===id);
  if(!workshop)return null;
  const points=roads.slice(0,workshop.index+1);
  return {
    route:points.map(({latitude,longitude})=>[latitude,longitude]),
    meters:points.reduce((meters,point,index)=>index?meters+distance(points[index-1],point):meters,0),
    minutes:workshop.minutes,
  };
}
