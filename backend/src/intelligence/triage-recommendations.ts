import {prisma} from '../prisma.js';
import type {DiagnosticRecommendation,DiagnosticResult,VehicleSnapshot} from './contracts.js';
import {rank} from '../services/consultation-policy.js';
import {assignedStatuses,metersBetween,mobileCoverageMeters} from '../services/mobile-service-policy.js';
import {verifiedRecommendations} from './recommendation-safety.js';
import {decideService,isMechanicMode,type ServiceContext} from './service-decision.js';

export async function recommendServices(result:DiagnosticResult,vehicle:VehicleSnapshot|undefined,context:ServiceContext) {
  const decision=decideService(result,vehicle,context);
  let recommendations:DiagnosticRecommendation[]=[];
  if(decision.primary==='TOWING'){
    recommendations=verifiedRecommendations(result,[{mode:'TOWING',action:'CONTACT_ROADSIDE_ASSISTANCE',reason:decision.reason}]);
  }else if(isMechanicMode(decision.primary)){
    const mode=decision.primary;
    const offered=decision.specialties;
    const active={role:'MECHANIC',status:'ACTIVE'} as const;
    const verified={verificationStatus:'VERIFIED',...(offered.length?{specializations:{hasSome:offered}}:{})} as const;
    let supported:string[]=[];
    try{
      let available=false;
      if(mode==='ONLINE'){
        const groups=await Promise.all((offered.length?offered:[null]).map(async specialty=>({specialty,providers:await rank(prisma,specialty)})));
        available=groups.some(group=>group.providers.length>0);
        supported=groups.flatMap(group=>group.specialty&&group.providers.length?[group.specialty]:[]);
      }else{
        const cutoff=new Date(Date.now()-8*60*60_000);
        const profiles=await prisma.mechanicProfile.findMany({
          where:mode==='WORKSHOP'?{...verified,offersWorkshop:true,user:active}:{
            ...verified,offersOnSite:true,mobileAvailableAt:{gte:cutoff},mobileLatitude:{not:null},mobileLongitude:{not:null},
            user:{...active,receivedServiceRequests:{none:{OR:[{status:{in:assignedStatuses}},
              {mobileWorkflow:true,status:'NEW',mobile:{expiresAt:{gt:new Date()}}}]}}},
          },
          select:{mobileLatitude:true,mobileLongitude:true,specializations:true},
        });
        const location=context.location;
        const matching=mode==='ON_SITE'&&location?profiles.filter(profile=>profile.mobileLatitude!==null&&profile.mobileLongitude!==null&&
          metersBetween(location,{latitude:profile.mobileLatitude,longitude:profile.mobileLongitude})<=mobileCoverageMeters):profiles;
        available=matching.length>0;
        supported=offered.filter(specialty=>matching.some(profile=>profile.specializations.includes(specialty)));
      }
      decision.availability=available?mode==='ON_SITE'&&!context.location?'CHECK_COVERAGE':'AVAILABLE':'UNAVAILABLE';
      if(available){
        const localized=mode==='ON_SITE'&&!context.location?
          result.language==='ar'?'تحقّق من تغطية العنوان داخل رحلة الحجز قبل إرسال الطلب.':'Check address coverage in the booking flow before sending a request.':
          decision.reason;
        recommendations=verifiedRecommendations(result,[{mode,action:'OPEN_SERVICE',specialties:supported,reason:localized}]);
      }
    }catch{
      // The service remains suitable even when the provider directory cannot be queried.
      decision.availability='UNCHECKED';
    }
  }
  return {decision,recommendations};
}
