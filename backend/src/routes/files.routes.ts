import { Router } from "express";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../prisma.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { GARAGE_PURPOSES, PARTS_PURPOSES, PROVIDER_STORAGE_DIR, TOW_PURPOSES } from "../uploads/providerFiles.js";
import { openForBusiness } from "../services/provider-suspension.js";

// Serves provider files. Every request is resolved by id in the ProviderFile table: there is no directory
// listing and no raw storage path ever leaves the server.
const router = Router();

const notFound = (res: any) => res.status(404).json({ success: false, message: "File not found." });

async function send(res: any, file: { storageKey: string; mimeType: string }, cache: string) {
  const bytes = await readFile(path.join(PROVIDER_STORAGE_DIR, path.basename(file.storageKey)));
  res.setHeader("Content-Type", file.mimeType);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", cache);
  return res.send(bytes);
}

// PUBLIC files only (truck photo, product image). No login. A private id is a 404 here.
router.get("/public/:id", async (req, res) => {
  try {
    const file = await prisma.providerFile.findFirst({ where: {
      id: String(req.params.id), visibility: "PUBLIC", AND: [
        { OR: [{ productId: null }, { product: { isHidden: false, ownerPausedAt: null, shop: openForBusiness } }] },
        { OR: [{ truckId: null }, { truck: { company: { suspendedAt: null } } }] },
      ],
    } });
    if (!file) return notFound(res);
    return await send(res, file, file.productId || file.truckId ? "public, no-cache" : "public, max-age=300");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return notFound(res);
    console.error("Public file error:", e);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
});

// PRIVATE files: the owner, SUPER_ADMIN, or ADMIN with MANAGE_TOWING (tow files) / MANAGE_SPARE_PARTS (parts files) /
// MANAGE_MECHANICS (garage files: documents, mechanic ID photos, garage message attachments).
router.get("/private/:id", requireAuth, async (req, res) => {
  try {
    const user = res.locals.authUser as { id: string; role: string };
    const file = await prisma.providerFile.findFirst({ where: {
      id: String(req.params.id), OR: [{ visibility: "PRIVATE" }, { purpose: "PRODUCT_IMAGE", productId: { not: null } }],
    } });
    if (!file) return notFound(res);

    let allowed = file.ownerUserId === user.id || user.role === "SUPER_ADMIN";
    if (!allowed && user.role === "ADMIN") {
      const permission = file.purpose === "MESSAGE_ATTACHMENT"
        ? file.towCompanyId ? "MANAGE_TOWING" : file.garageId ? "MANAGE_MECHANICS" : "MANAGE_SPARE_PARTS"
        : (TOW_PURPOSES as readonly string[]).includes(file.purpose)
        ? "MANAGE_TOWING"
        : (PARTS_PURPOSES as readonly string[]).includes(file.purpose)
          ? "MANAGE_SPARE_PARTS"
          : (GARAGE_PURPOSES as readonly string[]).includes(file.purpose)
            ? "MANAGE_MECHANICS"
            : null;
      allowed = !!permission && !!(await prisma.adminPermission.findUnique({ where: { adminId_permission: { adminId: user.id, permission } } }));
    }
    if (!allowed) return res.status(403).json({ success: false, message: "You do not have access to this file." });

    return await send(res, file, "private, no-store");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return notFound(res);
    console.error("Private file error:", e);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
});

export default router;
