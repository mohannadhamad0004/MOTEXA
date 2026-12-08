export const WORKING = ["ACCEPTED", "EN_ROUTE", "IN_PROGRESS"] as const;

export const isActiveTow = (status: string) => WORKING.some((active) => active === status);

export function towPointForStaff(status: string, lat: number | null, lng: number | null) {
  if (lat === null || lng === null) return null;
  if (isActiveTow(status)) return { lat, lng };
  if (status !== "REQUESTED") return null;
  return { lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100 };
}

type TowLocation = {
  status: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupLat: number | null;
  pickupLng: number | null;
  dropoffLat: number | null;
  dropoffLng: number | null;
  contactPhone: string;
  notes: string | null;
};

export function towLocationForStaff(job: TowLocation) {
  const active = isActiveTow(job.status);
  return {
    pickupAddress: active ? job.pickupAddress : null,
    dropoffAddress: active ? job.dropoffAddress : null,
    pickup: towPointForStaff(job.status, job.pickupLat, job.pickupLng),
    dropoff: towPointForStaff(job.status, job.dropoffLat, job.dropoffLng),
    contactPhone: active ? job.contactPhone : null,
    notes: active ? job.notes : null,
    approximate: job.status === "REQUESTED",
  };
}

/** Share the latest point recorded for this job. Duty pings are stored on the staff record. */
export function towJobPoint(job: { status: string; trail: { lat: number; lng: number; at: Date }[] }) {
  const point = job.trail[0];
  if (!isActiveTow(job.status) || !point) return null;
  return { lat: point.lat, lng: point.lng, at: point.at.toISOString(), stale: Date.now() - point.at.getTime() > 120_000 };
}
