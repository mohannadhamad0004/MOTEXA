import type {GeoPoint} from './workshop-map';
import type {OwnerMechanic} from './OwnerTypes';

export const mobileService = '/api/mobile-service';
export const mobileRequest = (id: string) => mobileService + '/requests/' + encodeURIComponent(id);

export type MobileMechanic = OwnerMechanic & {
  discoveryPoint:GeoPoint; distanceKm:number; estimatedMinutes:number; ratingCount:number; available:boolean; verified:boolean;
};
export type MobileBooking = {
  indoorAvailable?: boolean;
  consultationHandoff?:{consultationId:string}|null;
  id:string; version:number; stage:string; status:string; title:string; description:string;
  vehicle:string; vehicleDetails:{fuel:string}|null; customer:string; mechanic:string;
  specialization:string; address:string|null; destination:GeoPoint|null;
  position:(GeoPoint & {capturedAt:string;indoor?:boolean})|null; expiresAt:string; note:string|null;
  diagnosis:string|null; proposal:string|null; progress:number; progressNote:string|null;
  completedAt:string|null; rating:number|null; review:string|null; photoIds:string[];
};
export type MobileNotice = {id:string; kind:string};

export function mobileError(error: unknown, t:(en:string,ar:string)=>string) {
  const status = (error as {status?:number}|null)?.status;
  if (status === 401) return t('Sign in again to continue.','سجّل الدخول مجددًا للمتابعة.');
  if (status === 403) return t('This action is unavailable for your account.','هذا الإجراء غير متاح لحسابك.');
  if (status === 404) return t('This item is no longer available.','هذا العنصر لم يعد متاحًا.');
  if (status === 409) return t('Availability or request details changed. Refresh and try again.','تغيّر التوفر أو تفاصيل الطلب. حدّث البيانات وحاول مجددًا.');
  if (status === 400) return t('Check the required details and try again.','تحقّق من التفاصيل المطلوبة وحاول مجددًا.');
  if (status === 429) return t('Wait a moment and try again.','انتظر قليلًا ثم حاول مجددًا.');
  return t('Could not connect. Try again when you are online.','تعذر الاتصال. حاول مجددًا عند عودة الاتصال.');
}

export function mobileNoticeLabel(kind:string,t:(en:string,ar:string)=>string) {
  if (kind==='MOBILE_SERVICE_ARRIVED') return t('Your mobile mechanic has arrived.','وصل الميكانيكي المتنقل.');
  if (kind==='MOBILE_SERVICE_MESSAGE') return t('New service message.','رسالة جديدة عن الخدمة.');
  return t('There is a new mobile service update.','يوجد تحديث جديد للخدمة المتنقلة.');
}

export function mobileKey() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '-' + Math.random().toString(36).slice(2);
}

export const mobileStageLabels:Record<string,[string,string]>={
  PENDING:['Waiting for acceptance','بانتظار قبول الطلب'],
  ACCEPTED:['Request accepted','تم قبول الطلب'],
  EN_ROUTE:['Mechanic on the way','الميكانيكي في الطريق'],
  ARRIVED:['Mechanic arrived','وصل الميكانيكي'],
  DIAGNOSING:['Diagnosis in progress','جارٍ تشخيص المشكلة'],
  AWAITING_APPROVAL:['Repair awaiting approval','الإصلاح بانتظار الموافقة'],
  APPROVED:['Repair approved','تمت الموافقة على الإصلاح'],
  REPAIRING:['Repair in progress','الإصلاح جارٍ'],
  AWAITING_COMPLETION:['Repair finished · awaiting confirmation','تم الإصلاح · بانتظار تأكيد الإنجاز'],
  COMPLETED:['Service completed','اكتملت الخدمة'],
  CANCELLED:['Request cancelled','تم إلغاء الطلب'],
  DECLINED:['Mechanic declined the request','اعتذر الميكانيكي عن الطلب'],
  TIMED_OUT:['Request expired','انتهت مهلة الطلب'],
  UNAVAILABLE:['Mechanic no longer available','الميكانيكي لم يعد متاحًا'],
  REPAIR_REJECTED:['Proposed repair declined','تم رفض الإصلاح المقترح'],
};
