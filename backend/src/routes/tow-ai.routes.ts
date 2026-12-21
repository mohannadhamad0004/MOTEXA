import { analyzeReviews, suggestProblem } from "../services/tow-language.js";
import { json, Router, type RequestHandler } from "express";
import { requireAuth, requireCustomer, requireTowAdmin, requireTowProvider } from "../middleware/auth.middleware.js";
import { prisma } from "../prisma.js";
import { createLimiter } from "../services/auth-session.service.js";
import { errorBody } from "../services/error-codes.js";
import { requireApprovedProvider } from "../services/provider-onboarding.js";
import { dispatchPick, workload, cancellationPatterns, companyForecast } from "../services/tow-insights.js";

const router = Router();
router.use(requireAuth, (_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

function limit(name: string, max: number): RequestHandler {
  const counter = createLimiter("tow-insights-" + name, max, 60_000);
  return async (_req, res, next) => {
    if (await counter.hit(res.locals.authUser.id)) return next();
    res.set("Retry-After", "60").status(429).json(errorBody("Too many requests. Wait a moment and try again.", { code: "RATE_LIMITED" }));
  };
}
const reads = limit("read", 30);
const owner: RequestHandler[] = [requireTowProvider, requireApprovedProvider, async (_req, res, next) => {
  const company = await prisma.towCompanyProfile.findUnique({
    where: { userId: res.locals.authUser.id }, select: { id: true },
  });
  if (!company) return res.status(404).json(errorBody("Company not found."));
  res.locals.companyId = company.id;
  next();
}];

router.get("/dispatch/:id", ...owner, reads, async (req, res) => {
  const result = await dispatchPick(res.locals.companyId, String(req.params.id));
  if (!result) return res.status(404).json(errorBody("Request not found."));
  return res.json({ success: true, ...result });
});

const language = limit("model", 6);
router.post("/problem", requireCustomer, language, json({ limit: "4kb" }), async (req, res) => {
  const notes = req.body?.notes;
  if (typeof notes !== "string" || notes.trim().length < 3 || notes.length > 500) {
    return res.status(400).json(errorBody("Enter 3 to 500 characters."));
  }
  return res.json({ success: true, ...await suggestProblem(notes) });
});

router.get("/forecast", ...owner, reads, async (_req, res) => {
  return res.json({ success: true, ...await companyForecast(res.locals.companyId) });
});

router.get("/patterns", requireTowAdmin, reads, async (_req, res) => {
  return res.json({ success: true, patterns: await cancellationPatterns() });
});

router.get("/reviews", ...owner, language, async (_req, res) => {
  return res.json({ success: true, ...await analyzeReviews(res.locals.companyId) });
});

router.get("/reviews/:companyId", requireTowAdmin, language, async (req, res) => {
  const companyId = String(req.params.companyId);
  const company = await prisma.towCompanyProfile.findUnique({ where: { id: companyId }, select: { id: true } });
  if (!company) return res.status(404).json(errorBody("Company not found."));
  return res.json({ success: true, ...await analyzeReviews(companyId) });
});

router.get("/workload", ...owner, reads, async (_req, res) => {
  return res.json({ success: true, ...await workload(res.locals.companyId) });
});

export default router;
