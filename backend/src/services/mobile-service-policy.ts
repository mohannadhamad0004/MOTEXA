const transitions = {
  ACCEPT: ['MECHANIC', 'PENDING', 'ACCEPTED', 'ACCEPTED'],
  DECLINE: ['MECHANIC', 'PENDING', 'DECLINED', 'DECLINED'],
  DEPART: ['MECHANIC', 'ACCEPTED', 'EN_ROUTE', 'ACCEPTED'],
  ARRIVE: ['MECHANIC', 'EN_ROUTE', 'ARRIVED', 'ACCEPTED'],
  CONFIRM_ARRIVAL: ['CUSTOMER', 'ARRIVED', 'DIAGNOSING', 'IN_PROGRESS'],
  PROPOSE: ['MECHANIC', 'DIAGNOSING', 'AWAITING_APPROVAL', 'IN_PROGRESS'],
  APPROVE: ['CUSTOMER', 'AWAITING_APPROVAL', 'APPROVED', 'IN_PROGRESS'],
  REJECT: ['CUSTOMER', 'AWAITING_APPROVAL', 'REPAIR_REJECTED', 'CANCELLED'],
  START_REPAIR: ['MECHANIC', 'APPROVED', 'REPAIRING', 'IN_PROGRESS'],
  PROGRESS: ['MECHANIC', 'REPAIRING', 'REPAIRING', 'IN_PROGRESS'],
  FINISH: ['MECHANIC', 'REPAIRING', 'AWAITING_COMPLETION', 'IN_PROGRESS'],
  CONFIRM_COMPLETION: ['CUSTOMER', 'AWAITING_COMPLETION', 'COMPLETED', 'COMPLETED'],
  REVIEW: ['CUSTOMER', 'COMPLETED', 'COMPLETED', 'COMPLETED'],
} as const;

export type ParticipantRole = 'CUSTOMER' | 'MECHANIC';
export const openStatuses = ['NEW', 'ACCEPTED', 'IN_PROGRESS'];
export const assignedStatuses = ['ACCEPTED', 'IN_PROGRESS'];
export const cancellable = ['PENDING', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'DIAGNOSING', 'AWAITING_APPROVAL', 'APPROVED'];
export const destinationStages = ['ACCEPTED', 'EN_ROUTE', 'ARRIVED'];
export const clearPosition = {travelToken:null, mechanicLatitude:null, mechanicLongitude:null, positionAt:null};
export const clearDestination = {address:null, latitude:null, longitude:null};

export function transition(action: string, role: ParticipantRole, stage: string) {
  if (action === 'CANCEL' && cancellable.includes(stage)) return ['CANCELLED', 'CANCELLED'] as const;
  if (!Object.hasOwn(transitions, action)) return null;
  const [actor, from, to, status] = transitions[action as keyof typeof transitions];
  return actor === role && stage === from ? [to, status] as const : null;
}

export type Point = {latitude: number; longitude: number};
export const mobileCoverageMeters=60_000;

export function metersBetween(a: Point, b: Point) {
  const radians = (n: number) => n * Math.PI / 180;
  const h = Math.sin(radians(b.latitude - a.latitude) / 2) ** 2
    + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude))
    * Math.sin(radians(b.longitude - a.longitude) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}
