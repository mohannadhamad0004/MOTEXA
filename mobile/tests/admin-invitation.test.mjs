import assert from "node:assert/strict";
import test from "node:test";
import { emptyInvitation, prepareInvitation } from "../src/features/admin/invitationForm.ts";

test("an invitation opens without a department and sends only the chosen permission", () => {
  const draft = { ...emptyInvitation, fullName: " Test Admin ", email: " INVITEE@motexa.test " };
  assert.equal(prepareInvitation(draft).body, null);
  for (const permission of ["MANAGE_TOWING", "MANAGE_SPARE_PARTS"]) {
    assert.deepEqual(prepareInvitation({ ...draft, permission }).body, {
      fullName: "Test Admin", email: "invitee@motexa.test", permission,
    });
  }
  assert.equal(emptyInvitation.permission, null);
});
