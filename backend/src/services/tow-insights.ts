import { CITY_CENTRES, haversineKm } from "../geo.js";
import { prisma } from "../prisma.js";
import { freeDriverWhere, nearestDrivers } from "./tow-dispatch.js";
import { towPointForStaff } from "./tow-privacy.js";

const day = 86_400_000;
type Candidate = { id: string; distanceKm: number | null };
type Trip = { driverId: string | null; acceptedAt: Date | null; enRouteAt: Date | null };

// Use distance as a hard bound. Only compare historical departure delays if
// every nearby candidate has enough observations. This is never a travel ETA.
export function recommendDriver(free: Candidate[], preferred: string | null, history: Trip[]) {
  if (preferred) return free.some(d => d.id === preferred) ? { id: preferred, reason: "requested" } : null;
  const known = free.filter(d => d.distanceKm !== null).sort((a, b) => a.distanceKm! - b.distanceKm!);
  if (!known.length) return null;
  const nearby = known.filter(d => d.distanceKm! <= known[0].distanceKm! + 1);
  const departures = new Map<string, number[]>();
  for (const job of history) {
    if (!job.driverId || !job.acceptedAt || !job.enRouteAt) continue;
    const delay = job.enRouteAt.getTime() - job.acceptedAt.getTime();
    if (delay < 0) continue;
    const times = departures.get(job.driverId) ?? [];
    times.push(delay);
    departures.set(job.driverId, times);
  }
  const ranked = nearby.map(d => {
    const times = (departures.get(d.id) ?? []).sort((a,b) => a - b);
    const n = times.length;
    const minutes = n < 5 ? null : Math.round((times[Math.floor((n-1)/2)] + times[Math.floor(n/2)]) / 120_000);
    return { id: d.id, minutes, samples: n };
  });
  if (ranked.length > 1 && ranked.every(d => d.minutes !== null)) {
    ranked.sort((a,b) => a.minutes! - b.minutes!);
    if (ranked[0].minutes !== ranked[1].minutes) return { ...ranked[0], reason: "departure" };
  }
  return { id: known[0].id, reason: "distance" };
}

export async function dispatchPick(companyId: string, id: string) {
  const job = await prisma.towRequest.findFirst({
    where: { companyId, id, OR: [
      { status: { in: ["ACCEPTED", "EN_ROUTE"] } },
      { status: "REQUESTED", OR: [{ offerExpiresAt: null }, { offerExpiresAt: { gt: new Date() } }] },
    ] },
    select: { driverId: true, requestedDriverId: true, triedDriverIds: true, status: true, pickupLat: true, pickupLng: true },
  });
  if (!job) return null;
  const drivers = await nearestDrivers(companyId, towPointForStaff(job.status, job.pickupLat, job.pickupLng));
  const free = drivers.filter(d => d.id !== job.driverId && !job.triedDriverIds.includes(d.id));
  const history = free.length < 2 || job.requestedDriverId ? [] : await prisma.towRequest.findMany({
    where: { companyId, status: "COMPLETED", completedAt: { gte: new Date(Date.now() - 30 * day) },
      driverId: { in: free.map(d => d.id) }, enRouteAt: { not: null }, acceptedAt: { not: null } },
    orderBy: { completedAt: "desc" }, take: 1000,
    select: { driverId: true, acceptedAt: true, enRouteAt: true },
  });
  return { pick: recommendDriver(free, job.requestedDriverId, history) };
}

const localHour = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Hebron", hour: "2-digit", hourCycle: "h23" });
const centres = Object.entries(CITY_CENTRES);
const week = day * 7;
type Pickup = { createdAt: Date; pickupLat: number | null; pickupLng: number | null };

// Predict completed-job volume for the next seven days from four rolling
// weeks. Bucket by request time (not completion), with local DST rules.
export function forecast(rows: Pickup[], now: number) {
  const groups = new Map<string, { city: string; startHour: number; counts: number[] }>();
  for (const row of rows) {
    const age = now - row.createdAt.getTime();
    if (age < 0 || age >= 4 * week || row.pickupLat === null || row.pickupLng === null) continue;
    const point = { lat: row.pickupLat, lng: row.pickupLng };
    let city = "", closest = 15;
    for (const [name, centre] of centres) {
      const distance = haversineKm(point, centre);
      if (distance < closest) { city = name; closest = distance; }
    }
    if (!city) continue;
    const startHour = Math.floor(Number(localHour.format(row.createdAt)) / 6) * 6;
    const key = city + ":" + startHour;
    const group = groups.get(key) ?? { city, startHour, counts: [0, 0, 0, 0] };
    group.counts[Math.floor(age / week)]++;
    groups.set(key, group);
  }
  return Array.from(groups.values()).flatMap(({ city, startHour, counts }) => {
    const total = counts.reduce((sum, n) => sum + n, 0);
    if (total < 5 || counts.filter(Boolean).length < 3) return [];
    const estimate = counts.reduce((sum, n, i) => sum + n * (4 - i), 0) / 10;
    return [{ city, startHour, total, estimate }];
  }).sort((a,b) => b.estimate - a.estimate || b.total - a.total).slice(0, 5);
}

export async function companyForecast(companyId: string, now = Date.now()) {
  const rows = await prisma.towRequest.findMany({
    where: { companyId, status: "COMPLETED", createdAt: { gt: new Date(now - 4 * week), lte: new Date(now) },
      pickupLat: { not: null }, pickupLng: { not: null } },
    take: 5001, select: { createdAt: true, pickupLat: true, pickupLng: true },
  });
  // Truncation would bias both totals and the apparent trend.
  return rows.length > 5000 ? { tooLarge: true, areas: [] } : { tooLarge: false, areas: forecast(rows, now) };
}

// Count only customer cancellations within ten minutes of creating the request.
// Send the most recent matching job per group, never the grouping identifier.
// Every authorized tow admin sees the same list. Coalesce overlapping reads
// only while the query is running. No historical snapshot survives a failure.
let pendingPatterns: ReturnType<typeof readPatterns> | undefined;
export function cancellationPatterns() {
  return pendingPatterns ??= readPatterns(Date.now()).finally(() => { pendingPatterns = undefined; });
}

async function readPatterns(now: number) {
  return prisma.$queryRaw<{ id: string; count: number; at: Date }[]>`
    WITH recent AS (
      SELECT id, "cancelledAt" AS at,
        COUNT(*) OVER (PARTITION BY "customerId")::int AS count,
        ROW_NUMBER() OVER (PARTITION BY "customerId" ORDER BY "cancelledAt" DESC, id) AS pos
      FROM "TowRequest"
      WHERE status = 'CANCELLED' AND "cancelledBy" = 'CUSTOMER'
        AND "cancelledAt" BETWEEN ${new Date(now - day)} AND ${new Date(now)}
        AND "cancelledAt" BETWEEN "createdAt" AND "createdAt" + interval '10 minutes'
    )
    SELECT id, count, at FROM recent WHERE pos = 1 AND count >= 3
    ORDER BY count DESC, at DESC LIMIT 10
  `;
}

// Compare free drivers on completed work in the same rolling 24 hours.
// Incomplete durations mean we compare job counts for the entire team.
export async function workload(companyId: string, now = Date.now()) {
  const free = await prisma.towDriver.findMany({
    where: freeDriverWhere(companyId), select: { id: true, user: { select: { fullName: true } } },
  });
  if (!free.length) return { drivers: [], mode: "jobs", balanced: true };
  const since = new Date(now - day);
  const totals = await prisma.$queryRaw<{ driverId: string; jobs: number; missing: boolean; minutes: number }[]>`
    SELECT "driverId", COUNT(*)::int AS jobs,
      BOOL_OR("acceptedAt" IS NULL OR "acceptedAt" > "completedAt") AS missing,
      ROUND(SUM(EXTRACT(EPOCH FROM ("completedAt" - GREATEST("acceptedAt", ${since})))) / 60)::int AS minutes
    FROM "TowRequest"
    WHERE "companyId" = ${companyId} AND status = 'COMPLETED'
      AND "driverId" IS NOT NULL AND "completedAt" BETWEEN ${since} AND ${new Date(now)}
    GROUP BY "driverId"
  `;
  const byId = new Map(totals.map(t => [t.driverId, t]));
  const mode = free.some(d => byId.get(d.id)?.missing) ? "jobs" : "minutes";
  const ranked = free.map(d => {
    const sum = byId.get(d.id);
    return { id: d.id, name: d.user.fullName, jobs: sum?.jobs ?? 0, minutes: sum?.minutes ?? 0 };
  }).sort((a,b) => a[mode] - b[mode] || a.jobs - b.jobs || a.name.localeCompare(b.name));
  const balanced = ranked[0][mode] === ranked[ranked.length - 1][mode];
  return { mode, balanced, drivers: ranked.map(d => ({
    id: d.id, name: d.name, jobs: d.jobs, minutes: mode === "minutes" ? d.minutes : null,
    lightest: !balanced && d[mode] === ranked[0][mode],
  })) };
}
