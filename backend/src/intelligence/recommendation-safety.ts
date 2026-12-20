
import type {DiagnosticRecommendation, DiagnosticResult} from './contracts.js';
import {riskyText} from './automotive-assistant.js';
import {requiresEmergencyResponders} from './automotive-safety.js';

export function verifiedRecommendations(report:DiagnosticResult, proposed:readonly DiagnosticRecommendation[]=[]):DiagnosticRecommendation[] {
  const {codes,level}=report.safety;
  if(level==='EMERGENCY'||requiresEmergencyResponders(codes))return [];
  if(level==='STOP_DRIVING'){
    return [{mode:'TOWING',action:'CONTACT_ROADSIDE_ASSISTANCE',
      reason:report.language==='ar'?'بعد التوقّف بأمان، اطلب مساعدة الطريق لنقل المركبة دون قيادتها. خلّي مختص النقل يتأكد من طريقة النقل المناسبة لطرازها.':
        'Once stopped safely, arrange professional transport without driving the vehicle. Ask the operator to verify the transport method for your model.'}];
  }
  return proposed.filter(({mode,action,reason})=>
    (mode==='TOWING'?action==='CONTACT_ROADSIDE_ASSISTANCE':
      (mode==='WORKSHOP'||mode==='ON_SITE'||mode==='ONLINE')&&action==='OPEN_SERVICE')&&
    typeof reason==='string'&&reason.length<=500&&!riskyText(reason));
}

