export type InvitationDepartment = "MANAGE_SPARE_PARTS" | "MANAGE_TOWING";
export type InvitationDraft = { fullName: string; email: string; permission: InvitationDepartment | null };

export const emptyInvitation: InvitationDraft = { fullName: "", email: "", permission: null };

export function prepareInvitation(draft: InvitationDraft) {
  const fullName = draft.fullName.trim();
  const email = draft.email.trim().toLowerCase();
  const invalidName = !fullName;
  const emailError = !email ? "empty" : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? null : "invalid";
  const body = !invalidName && !emailError && draft.permission ? { fullName, email, permission: draft.permission } : null;
  return { invalidName, emailError, body };
}
