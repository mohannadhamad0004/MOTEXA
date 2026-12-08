import { Router, type Request, type Response } from "express";
import { requireAuth, requireCustomer, requirePartsAdmin } from "../middleware/auth.middleware.js";
import { mergeZones } from "../services/accessory3d.js";
import { createHash } from "node:crypto";
import { publishedVehicleModels } from "../services/vehicle3d-revisions.js";
import { featureRemoved } from "./feature-removed.js";
import { Vehicle3DError } from "../services/vehicle3d-validation.js";

export function createVehicle3DRouter(guards = { auth: requireAuth, customer: requireCustomer, admin: requirePartsAdmin }) {
  const router = Router();
  const handle = (work: (req: Request, res: Response, uid: string) => Promise<unknown>) => async (req: Request, res: Response) => {
    try { await work(req, res, res.locals.authUser.id); }
    catch (error) {
      if (error instanceof Vehicle3DError) { res.status(error.status).json({ success: false, code: error.code, message: error.message }); return; }
      // Avoid accidental storage/provider/token leakage from low-level exception messages.
      res.status(500).json({ success: false, message: "Could not complete the 3D request." });
    }
  };
  router.use(guards.auth);
  router.get("/catalog/3d-models", handle(async (_req, res) => {
    // Crash-safe visibility: catalog files alone never publish an uncommitted promotion.
    // admin-tuned accessory zones (DB) ride along, so a fixed zone reaches the app without a rebuild
    const models=await mergeZones(await publishedVehicleModels());
    const revision=createHash("sha256").update(JSON.stringify(models)).digest("hex");
    res.setHeader("Cache-Control", "no-store"); res.json({revision,activeKeys:models.map(m=>m.key),models});
  }));
  // REMOVED FROM UX (Dec 2026) – delete after the defense
  router.use("/catalog/vehicle-3d-submissions", guards.customer, featureRemoved);
  router.use("/admin/parts/vehicle-3d-submissions", guards.admin, featureRemoved);
  return router;
}
export default createVehicle3DRouter();
