import type {OwnerBookingValues} from './OwnerBooking';
import {createAccountDraftStore} from './mechanic-draft-store';
import * as Store from './SessionStore';

export const workshopDraftPages = ['modes','problem','vehicle','mechanics','profile','request','review'] as const;
export type WorkshopDraftPage = typeof workshopDraftPages[number];
export type WorkshopDraft = {
  version: 1;
  page: WorkshopDraftPage;
  vehicleId: string;
  mechanicId?: string;
  submissionKey?: string;
  city: string;
  modeReady: boolean;
  booking: Omit<OwnerBookingValues,'issuePhotoBase64'>;
};

function isWorkshopDraft(value: unknown): value is WorkshopDraft {
  if (!value || typeof value !== 'object') return false;
  const draft = value as Partial<WorkshopDraft>;
  const booking = draft.booking;
  return draft.version === 1 && !!draft.page && workshopDraftPages.includes(draft.page) &&
    typeof draft.vehicleId === 'string' && typeof draft.city === 'string' &&
    typeof draft.modeReady === 'boolean' &&
    (draft.mechanicId === undefined || typeof draft.mechanicId === 'string') &&
    (draft.submissionKey === undefined || typeof draft.submissionKey === 'string') &&
    !!booking && typeof booking.title === 'string' && typeof booking.description === 'string' &&
    typeof booking.phone === 'string' && typeof booking.address === 'string' &&
    (booking.preferredVisitAt === undefined || typeof booking.preferredVisitAt === 'string');
}

export const workshopDraftStore = createAccountDraftStore(Store,'motexa_workshop_draft_',isWorkshopDraft);
