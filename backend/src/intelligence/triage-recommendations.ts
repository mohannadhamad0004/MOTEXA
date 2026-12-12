import {prisma} from '../prisma.js';
import type {DiagnosticRecommendation, DiagnosticResult, VehicleSnapshot} from './contracts.js';
import {rank} from '../services/consultation-policy.js';

export async function recommendServices(result: DiagnosticResult,vehicle?:VehicleSnapshot): Promise<DiagnosticRecommendation[]> {
  const ar=result.language==='ar';
  if (result.safety.codes.includes('POSSIBLE_EXHAUST_EXPOSURE')) return [];
  if (result.safety.level==='EMERGENCY' || result.safety.level==='STOP_DRIVING') {
    return [{mode:'TOWING',action:'CONTACT_ROADSIDE_ASSISTANCE',
      reason:ar?'بعد التوقّف بأمان، اطلب المساعدة على الطريق لنقل المركبة دون قيادتها.':'Once stopped safely, contact roadside assistance to arrange transport without driving.'}];
  }
  const fuel=vehicle?.fuel.toUpperCase();
  const engine=fuel==='DIESEL'?['DIESEL_ENGINES']:fuel==='PETROL'?['PETROL_ENGINES']:
    fuel==='ELECTRIC'?['ELECTRIC_VEHICLES']:['PETROL_ENGINES','DIESEL_ENGINES'];
  const bySystem:Record<string,string[]>={engine,fuel:engine,emissions:engine,cooling:engine,transmission:['TRANSMISSION'],
    electrical:['AUTO_ELECTRICAL'],battery:['AUTO_ELECTRICAL'],steering:['SUSPENSION'],suspension:['SUSPENSION'],
    'air-conditioning':['AUTO_ELECTRICAL']};
  const specialties=[...new Set((result.knowledge?.differential??[]).flatMap(cause=>bySystem[cause.system]??[]))];
  const active={role:'MECHANIC',status:'ACTIVE'} as const;
  const free={...active,receivedServiceRequests:{none:{status:{in:['ACCEPTED','IN_PROGRESS']}}}};
  const verified={verificationStatus:'VERIFIED',...(specialties.length?{specializations:{hasSome:specialties}}:{})} as const;
  const [workshop,mobile,online]=await Promise.allSettled([
    prisma.mechanicProfile.findFirst({where:{...verified,offersWorkshop:true,user:active},select:{id:true}}),
    prisma.mechanicProfile.findFirst({where:{...verified,offersOnSite:true,user:free,
      mobileAvailableAt:{gte:new Date(Date.now()-8*60*60_000)},mobileLatitude:{not:null},mobileLongitude:{not:null}},
      select:{id:true}}),
    Promise.all((specialties.length?specialties:[null]).map(specialty=>rank(prisma,specialty))).then(groups=>groups.flat()),
  ]);
  const options: DiagnosticRecommendation[]=[];
  if (workshop.status==='fulfilled' && workshop.value) options.push({mode:'WORKSHOP',action:'OPEN_SERVICE',specialties,
    reason:ar?'يمكن لورشة معتمدة فحص المركبة مباشرة.':'A verified workshop can inspect the vehicle in person.'});
  if (mobile.status==='fulfilled' && mobile.value) options.push({mode:'ON_SITE',action:'OPEN_SERVICE',specialties,
    reason:ar?'تحقّق من تغطية موقعك في حجز الخدمة المتنقلة.':'Check local coverage in the mobile mechanic booking flow.'});
  if (online.status==='fulfilled' && online.value.length) options.push({mode:'ONLINE',action:'OPEN_SERVICE',specialties,
    reason:ar?'راجع الأعراض مع مختص متاح عبر الاستشارة.':'Discuss the symptoms with an available online specialist.'});
  return options;
}
