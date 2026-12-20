import {getApiOrigin} from './api-origin';
import * as Store from "./SessionStore";
export type MechanicDocument = {
  id: string;
  kind: string;
  fileName: string;
  mimeType: string;
  size: number;
};
export type AcademicVerification = {
  documentFields?: {qualificationNumber:string|null;issueDate:string|null;expiryDate:string|null;
    fullName?:string|null;nationalId?:string|null;specialty?:string|null;issuer?:string|null};
  recommendation?: AcademicVerification["decision"];
  finalized?: boolean;
  documentId?: string;
  reviewerSuggestion?: "CONSISTENT_FIELDS" | "CHECK_REGISTRATION" | "CHECK_EXPIRY" | "RETAKE_IMAGE" | "REVIEW_FIELDS";
  score: number | null;
  decision: "AWAITING_LICENSE_REVIEW" | "AWAITING_REQUIREMENTS" | "APPROVED" | "REJECTED" | "REUPLOAD_REQUIRED" | "MANUAL_REVIEW";
  reason: "MATCH" | "MISMATCH" | "EXPIRED" | "UNREADABLE" | "INCOMPLETE" | "UNSUPPORTED" | "UNCERTAIN" | "UNAVAILABLE";
  evidence: Record<"id" | "name" | "specialty" | "expiry", "match" | "mismatch" | "unclear" | "valid" | "expired"> | null;
  submissionVersion: number;
};
export type MechanicProfile = {
  id: string;
  userId: string;
  city: string;
  phoneNumber: string;
  specializations: string[];
  yearsOfExperience: number | null;
  experienceSummary: string;
  offersWorkshop: boolean;
  offersOnSite: boolean;
  offersOnline: boolean;
  workshopName: string;
  workshopAddress: string;
  coverageAreas: string[];
  verificationStatus: string;
  submittedAt: string | null;
  submissionVersion: number;
  reviewNotes: string | null;
  interviewResult: string | null;
  interviewRecorded?: boolean;
  interviewScheduleId?:string|null;
  interviewScheduledAt?:string|null;
  interviewMethod?:string|null;
  interviewLocation?:string|null;
  interviewTimeZone?:string|null;
  interviewConfirmedAt?:string|null;
  interviewSimulation?:boolean;
  interviewNotes: string | null;
  canReceiveServices: boolean;
  academicVerification?: AcademicVerification;
  academicLicenseApproval?: boolean;
  documents: MechanicDocument[];
  user: { fullName: string; email: string; status: string };
  history: {
    id: string;
    action: string;
    createdAt: string;
    details: { notes?: string } | null;
  }[];
};
export class MechanicApiError extends Error {
  constructor(message:string,public readonly status:number,public readonly code?:string){super(message);this.name='MechanicApiError';}
}
async function readProgress(response: Response, onProgress: (frame: unknown) => void) {
  let report: unknown;
  function parse(line: string) {
    if (!line.trim()) return;
    let frame;
    try {
      frame = JSON.parse(line);
    } catch {
      throw new MechanicApiError('The assessment stream contained an invalid response.',response.status,'API_RESPONSE');
    }
    if (frame.type==='error') throw new MechanicApiError('The assessment could not be completed.',frame.status,frame.code);
    if (frame.type==='report') report=frame.data;
    else onProgress(frame);
  }
  const reader=response.body?.getReader();
  if (!reader) {
    (await response.text()).split('\n').forEach(parse);
  } else {
    const decoder=new TextDecoder();
    let pending='';
    try {
      while (true) {
        const chunk=await reader.read();
        if (chunk.done) break;
        pending+=decoder.decode(chunk.value,{stream:true});
        const lines=pending.split('\n');
        pending=lines.pop()??'';
        lines.forEach(parse);
      }
      parse(pending+decoder.decode());
    } finally {
      reader.releaseLock();
    }
  }
  if (!report) throw new MechanicApiError('The saved assessment did not finish streaming.',response.status,'API_INCOMPLETE');
  return report;
}

export async function mechanicApi<T = any>(
  route: string,
  method = "GET",
  body?: unknown,
  publicRequest = false,
  timeoutMs = 30_000,
  onProgress?: (frame: unknown) => void,
  signal?: AbortSignal,
): Promise<T> {
  const base = getApiOrigin();
  if (!base) throw new MechanicApiError("API address is not configured.",0,"API_CONFIG");
  const token = publicRequest ? null : await Store.getItemAsync("motexa_access_token").catch(error => {
    if (!(error instanceof Store.SessionConnectionError)) throw error;
    throw new MechanicApiError(error.message, 0, 'API_CONNECTION');
  });
  if (!publicRequest && !token) throw new MechanicApiError("Sign in again to continue.",401);
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), timeoutMs);
  const cancel=()=>controller.abort();
  signal?.addEventListener("abort",cancel,{once:true});
  if(signal?.aborted) cancel();
  try {
    const response = await fetch(base + route, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(onProgress ? {Accept:"application/x-ndjson"} : {}),
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    });
    const data = onProgress && response.ok && response.headers.get('content-type')?.includes('application/x-ndjson')
      ? await readProgress(response,onProgress) as {success?:boolean;message?:string;code?:string}
      : await response.json().catch(() => null);
    if (!data || typeof data !== "object") throw new MechanicApiError("The API returned an invalid response.",response.status,"API_RESPONSE");
    if (!response.ok || !data.success)
      throw new MechanicApiError(data.message || "The request could not be completed.",response.status,typeof data.code==='string'?data.code:undefined);
    return data;
  } catch(error) {
    if(signal?.aborted)throw new MechanicApiError("Request cancelled.",0,"API_CANCELLED");
    if(error instanceof MechanicApiError)throw error;
    throw new MechanicApiError(controller.signal.aborted ? "The request timed out." : "Could not reach the API.",0,controller.signal.aborted ? "API_TIMEOUT" : "API_CONNECTION");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort",cancel);
  }
}
export const mechanicSpecializations = [
  ["PETROL_ENGINES", "Petrol engines", "محركات البنزين"],
  ["DIESEL_ENGINES", "Diesel engines", "محركات الديزل"],
  ["ELECTRIC_VEHICLES", "Electric vehicles", "المركبات الكهربائية"],
  ["TRANSMISSION", "Transmission", "ناقل الحركة"],
  ["AUTO_ELECTRICAL", "Auto electrical", "كهرباء السيارات"],
  ["SUSPENSION", "Suspension", "الهيئة ونظام التعليق"],
] as const;
