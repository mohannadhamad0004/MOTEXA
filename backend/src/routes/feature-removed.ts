import type { Request, Response } from "express";

export function featureRemoved(_req: Request, res: Response) {
  res.status(410).json({ success: false, code: "FEATURE_REMOVED", message: "This feature was removed" });
}
