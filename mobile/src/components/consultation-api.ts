export const consultations='/api/consultations';
export const consultation=(id:string)=>consultations+'/'+encodeURIComponent(id);
export const mediaPath=(base:string,id:string)=>base+'/media/'+encodeURIComponent(id);
export const consultationKey=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
export type Upload = {mime:string;base64:string};
export type Media = {id:string;mime:string;size:number;duration:number|null};
export type VehicleInfo={make:string;model:string;year:number;fuel:string};
export type Report={diagnosis:string;causes:string;actions:string;limitations:string;severity:string;driving:string;
 outcome:string;date:string;vehicle:VehicleInfo;mechanic:string;description:string;category:string;specialization:string|null};
export type Specialist={id:string;name:string;avatar?:string|null;status?:string;
 availability:'AVAILABLE'|'OFFLINE'|'BUSY'|'UNAVAILABLE';specializations:string[];experience:number|null;
 summary:string|null;city:string|null;whatsapp?:boolean;available:boolean;verified:boolean;rating:number|null;ratingCount:number;completed:number};
export type Room={id:string;self:string;selfRole:"CUSTOMER"|"MECHANIC";category:string;specialization:string|null;status:string;invitation:string|null;
 expiresAt:string;createdAt:string;beganAt:string|null;vehicleId:string|null;vehicleSnapshot:VehicleInfo;
 description:string;requestId:string|null;customer:string|null;mechanic:string|null;online:boolean;typing:boolean;
 report:Report|null;rating:number|null;feedback:string|null;attachments:Media[];profiles:Specialist[];totals:Record<string,number>};
export type Summary=Pick<Room,'id'|'status'|'vehicleSnapshot'|'category'|'createdAt'|'expiresAt'> & {invites:{status:string}[];peerName?:string|null;lastMessage?:{body:string;createdAt:string}|null};
export type Message={id:string;senderId:string;body:string;createdAt:string;deliveredAt:string|null;readAt:string|null;attachments:Media[]};
export type Call={id:string;callerId:string;kind:'AUDIO'|'VIDEO';status:string;createdAt:string;answeredAt:string|null;endedAt:string|null};
export type Handoff={id:string;vehicleId:string;specialization:string|null;category:string;title:string;description:string;outcome:'WORKSHOP'|'ON_SITE';attachmentCount:number};

export const categoryLabels:Record<string,[string,string]>={
 STARTING:['Starting trouble','مشكلة في التشغيل'],ENGINE:['Engine problem','مشكلة في المحرك'],
 ELECTRICAL:['Electrical problem','مشكلة كهربائية'],TRANSMISSION:['Transmission problem','مشكلة في ناقل الحركة'],
 HANDLING:['Steering or suspension','التوجيه أو نظام التعليق'],UNKNOWN:['Unknown problem','مشكلة غير معروفة'],
};
export const consultationLabels:Record<string,[string,string]>={
 MATCHING:['Waiting for specialists','بانتظار المختصين'],ACTIVE:['In consultation','الاستشارة جارية'],
 COMPLETED:['Completed','مكتملة'],CANCELLED:['Cancelled','ملغاة'],FAILED:['Connection or service failed','تعذر الاتصال أو إتمام الخدمة'],
 EXPIRED:['Invitation expired','انتهت مهلة الدعوة'],UNMATCHED:['No specialist available','لا يتوفر مختص'],
 INVITED:['Invited','تمت الدعوة'],ACCEPTED:['Accepted · waiting for selection','مقبولة · بانتظار الاختيار'],
 DECLINED:['Declined','مرفوضة'],WITHDRAWN:['Withdrawn','تم سحب الموافقة'],UNAVAILABLE:['Unavailable','غير متاح'],
 CLOSED:['Invitation closed','أُغلقت الدعوة'],SELECTED:['Selected','تم الاختيار'],
};
export const outcomeLabels:Record<string,[string,string]>={
 REMOTE:['Resolved remotely','تم الحل عن بُعد'],WORKSHOP:['Visit a workshop','زيارة ورشة'],
 ON_SITE:['Request a mobile mechanic','طلب ميكانيكي متنقل'],ASSESSMENT:['Further assessment required','يلزم تقييم إضافي'],
};
export const severityLabels:Record<string,[string,string]>={
 LOW:['Low','منخفضة'],MODERATE:['Moderate','متوسطة'],HIGH:['High','مرتفعة'],CRITICAL:['Critical','حرجة'],
};
export const drivingLabels:Record<string,[string,string]>={
 ADVISABLE:['Driving advisable','يمكن مواصلة القيادة'],DO_NOT_DRIVE:['Do not continue driving','لا تواصل القيادة'],
 ASSESSMENT:['Assess before driving','يلزم التقييم قبل القيادة'],
};
export const label=(table:Record<string,[string,string]>,value:string,t:(en:string,ar:string)=>string)=>
  table[value]?t(...table[value]):value;
