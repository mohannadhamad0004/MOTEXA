// Requests v1: REST clients for part inquiries ("Ask the shop") and tow requests.
// customerRequests* are used by the CUSTOMER app, providerInquiries / providerTowRequests by the shop and the
// tow company. The server scopes every call to the caller, hides the customer's email from providers and the
// plate / provider phone from customers.

import { api } from "../shared/api";
import type { TruckType } from "../tow/towService";
import type { DriverCardData } from "../tow/dispatchService";

// ---- part inquiries ----

export type InquiryStatus = "OPEN" | "ANSWERED" | "CLOSED";

export type ThreadMessage = { id: string; from: "CUSTOMER" | "SHOP"; mine: boolean; body: string; createdAt: string };

export type InquirySummary = {
  id: string;
  status: InquiryStatus;
  canReply?: boolean;
  quantity: number;
  product: { id: string | null; name: string; partNumber: string };
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  lastMessage: string | null;
  messages?: ThreadMessage[];
};
export type CustomerInquiry = InquirySummary & { shop: { id: string; name: string; city: string } };
export type ShopInquiry = InquirySummary & { customerName: string };

/** The server's 409 for "you already have this question open" carries the thread to open instead. */
export const existingIdOf = (e: any, key: "existingInquiryId" | "existingRequestId"): string | null => (e?.status === 409 && e?.data?.[key]) || null;

export const customerInquiries = {
  async create(input: { productId: string; quantity: number; question: string }, key: string) {
    return (await api<{ inquiry: CustomerInquiry }>("POST", "/requests/part-inquiries", input, key)).inquiry;
  },
  async list() {
    return (await api<{ inquiries: CustomerInquiry[] }>("GET", "/requests/part-inquiries")).inquiries;
  },
  async get(id: string) {
    return (await api<{ inquiry: CustomerInquiry }>("GET", `/requests/part-inquiries/${id}`)).inquiry;
  },
  async reply(id: string, body: string) {
    return (await api<{ inquiry: CustomerInquiry }>("POST", `/requests/part-inquiries/${id}/messages`, { body })).inquiry;
  },
  async close(id: string) {
    return (await api<{ inquiry: CustomerInquiry }>("PATCH", `/requests/part-inquiries/${id}/close`)).inquiry;
  },
};

export const shopInquiries = {
  async list(status?: InquiryStatus) {
    return (await api<{ inquiries: ShopInquiry[] }>("GET", `/parts/me/inquiries${status ? `?status=${status}` : ""}`)).inquiries;
  },
  async get(id: string) {
    return (await api<{ inquiry: ShopInquiry }>("GET", `/parts/me/inquiries/${id}`)).inquiry;
  },
  async reply(id: string, body: string) {
    return (await api<{ inquiry: ShopInquiry }>("POST", `/parts/me/inquiries/${id}/messages`, { body })).inquiry;
  },
  async close(id: string) {
    return (await api<{ inquiry: ShopInquiry }>("PATCH", `/parts/me/inquiries/${id}/close`)).inquiry;
  },
};

// ---- tow requests ----

export type TowStatus = "REQUESTED" | "ACCEPTED" | "DECLINED" | "EN_ROUTE" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type TowTimelineStatus = TowStatus | "ARRIVED" | "LOADING" | "DELIVERED";

export const TOW_PROBLEMS = ["WONT_START", "ACCIDENT", "FLAT_TIRE", "OVERHEATING", "OUT_OF_FUEL", "OTHER"] as const;
export type TowProblem = (typeof TOW_PROBLEMS)[number];

type TowBase = {
  id: string;
  status: TowStatus;
  vehicle: { make: string; model: string; year: number | null };
  problemType: TowProblem;
  /** Trip pins. Staff views round them before acceptance and hide them in history. */
  pickup: { lat: number; lng: number } | null;
  dropoff: { lat: number; lng: number } | null;
  notes: string | null;
  declineReason: string | null;
  cancelReason: string | null;
  cancelledBy: "CUSTOMER" | "COMPANY" | "SYSTEM" | "ADMIN" | null;
  timeline: { status: TowTimelineStatus; at: string }[];
  /** the driver reached the customer (the status stays EN_ROUTE until towing starts) */
  arrivedAt?: string | null;
  loadingAt?: string | null;
  deliveredAt?: string | null;
  /** the step the status bar shows (ON_THE_WAY, ARRIVED, LOADING, TOWING, DELIVERED or the status itself) */
  stage?: string;
  createdAt: string;
  updatedAt: string;
};
/** a driver's last point; `stale` = older than 2 minutes (shown as "last seen") */
export type DriverLive = { lat: number; lng: number; at: string; stale: boolean };
type AssignedTruck = { type: TruckType; make: string | null; model: string | null; year: number | null };

export type CustomerTowRequest = TowBase & {
  pickupAddress: string;
  dropoffAddress: string;
  company: { id: string; name: string; city: string; verified: boolean };
  truck: AssignedTruck | null;
  canCancel: boolean;
  /** cancelling still works, but the driver is already on the way: a reason is needed and the company is told */
  cancelWarning: boolean;
  canChat: boolean;
  canReadChat?: boolean;
  /** the open offer waits until this time; timedOut = nobody accepted in time */
  offerExpiresAt?: string | null;
  timedOut?: boolean;
  canReview: boolean;
  reviewed: { stars: number; comment: string | null } | null;
  choiceMode: "NEAREST" | "COMPANY" | "DRIVER" | null;
  /** straight-line distance pickup -> destination (not the road) */
  distanceKm: number | null;
  /** his card; `live` only while this job is active */
  driver?: (DriverCardData & { live: DriverLive | null }) | null;
  requestedDriver?: { id: string; firstName: string } | null;
};
export type CompanyTowRequest = TowBase & {
  pickupAddress: string | null;
  dropoffAddress: string | null;
  contactPhone: string | null;
  approximate: boolean;
  customerName: string; // never the email
  driver?: { id: string; name: string; phone: string; live: DriverLive | null } | null;
  requestedDriver?: { id: string; name: string } | null;
  canReassign?: boolean;
  truck: (AssignedTruck & { id: string | null; plateNumber: string | null }) | null;
};

export type TowRequestInput = {
  /** NEAREST needs no company; COMPANY needs companyId; DRIVER needs driverId */
  mode?: "NEAREST" | "COMPANY" | "DRIVER";
  companyId?: string;
  pickupAddress: string;
  dropoffAddress: string;
  contactPhone: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleYear: number | null;
  problemType: TowProblem;
  notes: string;
  pickupLat?: number | null;
  pickupLng?: number | null;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  /** one FREE driver of that company (else the request goes to the company) */
  driverId?: string | null;
};

export const customerTowRequests = {
  async create(input: TowRequestInput, key: string) {
    return (await api<{ request: CustomerTowRequest }>("POST", "/requests/tow", input, key)).request;
  },
  async list() {
    return (await api<{ requests: CustomerTowRequest[] }>("GET", "/requests/tow")).requests;
  },
  async get(id: string) {
    return (await api<{ request: CustomerTowRequest }>("GET", `/requests/tow/${id}`)).request;
  },
  async cancel(id: string, reason: string) {
    return (await api<{ request: CustomerTowRequest }>("PATCH", `/requests/tow/${id}/cancel`, { reason })).request;
  },
};

export const companyTowRequests = {
  async list(status?: TowStatus) {
    return (await api<{ requests: CompanyTowRequest[] }>("GET", `/tow/me/requests${status ? `?status=${status}` : ""}`)).requests;
  },
  async get(id: string) {
    return (await api<{ request: CompanyTowRequest }>("GET", `/tow/me/requests/${id}`)).request;
  },
  async accept(id: string, truckId: string) {
    return (await api<{ request: CompanyTowRequest }>("PATCH", `/tow/me/requests/${id}/accept`, { truckId })).request;
  },
  async decline(id: string, reason: string) {
    return (await api<{ request: CompanyTowRequest }>("PATCH", `/tow/me/requests/${id}/decline`, { reason })).request;
  },
  async setStatus(id: string, status: "EN_ROUTE" | "IN_PROGRESS" | "COMPLETED") {
    return (await api<{ request: CompanyTowRequest }>("PATCH", `/tow/me/requests/${id}/status`, { status })).request;
  },
  async cancel(id: string, reason: string) {
    return (await api<{ request: CompanyTowRequest }>("PATCH", `/tow/me/requests/${id}/cancel`, { reason })).request;
  },
};
