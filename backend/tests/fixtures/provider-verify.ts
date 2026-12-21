import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { prisma } from "../../src/prisma.js";
import { storeFile, removeStoredFiles } from "../../src/uploads/providerFiles.js";
import { loadApp, type Kind } from "../../src/services/provider-onboarding.js";
import { fingerprint } from "../../src/services/provider-verification/policy.js";

// Fictional text-only specimens. The hashes are pinned by this test harness, never by an applicant.
export async function specimen(kind: Kind, pin: boolean, passwordHash = "invalid") {
  if (process.env.NODE_ENV !== "test" || process.env.MOTEXA_TEST_RUN !== "1") throw Error("Use the isolated test database");
  const user = await prisma.user.create({ data: {
    fullName: "Samir Salem", email: (pin ? "verify-" + kind.toLowerCase() : randomUUID()) + "@motexa-demo.invalid",
    passwordHash, role: "CUSTOMER", status: "ACTIVE", emailVerifiedAt: new Date(),
  } });
  const common = { userId: user.id, ownerName: user.fullName, verificationStatus: "DRAFT" as const,
    baseLat: 32.22, baseLng: 35.26, city: "Nablus", phone: "0000000000", workingHours: "08:00 - 17:00" };
  const name = kind === "PARTS" ? "Nablus Auto Parts" : "Nablus Towing";
  const profile = kind === "PARTS"
    ? await prisma.partsShopProfile.create({ data: { ...common, shopName: name, address: "Demo street", categories: ["Brakes"] } })
    : await prisma.towCompanyProfile.create({ data: { ...common, companyName: name, serviceCities: ["Nablus"], truckTypes: ["FLATBED"] } });
  const keys: string[] = [];
  const cleanup = async () => {
    if (pin) delete process.env["MOTEXA_VERIFY_DEMO_" + kind];
    await prisma.$transaction(async tx => {
      await tx.providerVerification.deleteMany({ where: { applicationId: profile.id } });
      await tx.user.delete({ where: { id: user.id } });
      await tx.auditLog.create({ data: { action: "TEST_DATA_REMOVED", targetId: profile.id,
        details: { by: "Codex", fixture: "MOTEXA Verify", kind } } });
    });
    await removeStoredFiles(keys);
  };
  try {
    const truck = kind === "TOW" ? await prisma.truck.create({ data: { companyId: profile.id, plateNumber: "7263584",
      make: "Demo", model: "Tow", truckType: "FLATBED" } }) : null;
    const documents: [string,string,string][] = [
      ["COMMERCIAL_REGISTRATION","COMMERCIAL REGISTRATION",name],
      ["OWNER_ID","NATIONAL ID",user.fullName],
    ];
    if (truck) documents.push(["DRIVER_LICENCE","DRIVING LICENCE",user.fullName],
      ["TRUCK_REGISTRATION","VEHICLE REGISTRATION",truck.plateNumber],
      ["TRUCK_INSURANCE","VEHICLE INSURANCE",truck.plateNumber], ["TRUCK_PHOTO","TRUCK PHOTO",name]);
    else documents.push(["TRADE_LICENCE","TRADE LICENCE",name], ["STOREFRONT_PHOTO","STOREFRONT PHOTO",name]);
    for (const [field,title,value] of documents) {
      const buffer = await sharp({ text: { text: [title,value,"Expires 2035-12-31","DEMO SAMPLE"].join("\n"),
        font: "Arial 48", spacing: 14, rgba: true } }).flatten({background:"white"})
        .extend({top:45,left:45,bottom:45,right:45,background:"white"}).png().toBuffer();
      const file = { buffer, mimeType: "image/png", originalName: "specimen.png", ext: "png",
        sha256: createHash("sha256").update(buffer).digest("hex") };
      const storageKey = await storeFile(file);
      keys.push(storageKey);
      const ownership = truck && field.startsWith("TRUCK_")
        ? { truckId: truck.id, purpose: field as "TRUCK_REGISTRATION" | "TRUCK_INSURANCE" | "TRUCK_PHOTO" }
        : kind === "TOW" ? { towCompanyId: profile.id, docKind: field, purpose: "TOW_COMPANY_DOCUMENT" as const }
        : { partsShopId: profile.id, docKind: field, purpose: "PARTS_SHOP_DOCUMENT" as const };
      await prisma.providerFile.create({ data: { ...ownership, storageKey, ownerUserId: user.id, visibility: "PRIVATE",
        sizeBytes: buffer.length, sha256: file.sha256, originalName: file.originalName, mimeType: file.mimeType } });
    }
    const app = (await loadApp(kind, { id: profile.id }))!;
    if (pin) process.env["MOTEXA_VERIFY_DEMO_" + kind] = fingerprint(app);
    return { app, user, cleanup, keys };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
