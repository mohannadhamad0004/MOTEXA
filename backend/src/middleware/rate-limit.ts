import type { Request, RequestHandler } from "express";
import { createLimiter } from "../services/auth-session.service.js";

type Subject = (req: Request, actorId: string | undefined) => string | undefined;
const address: Subject = req => req.ip || req.socket.remoteAddress || "unknown";
const actor: Subject = (_req, actorId) => actorId;

function rateLimit(name: string, max: number, seconds: number, subject: Subject): RequestHandler {
  const limiter = createLimiter(`http-${name}`, max, seconds * 1000);
  return async (req, res, next) => {
    const key = subject(req, res.locals.authUser?.id);
    if (!key) return next(new Error("An authenticated actor is required for this rate limiter."));
    if (await limiter.hit(key)) return next();
    res.set("Retry-After", String(seconds)).status(429).json({
      success: false,
      errorCode: "RATE_LIMITED",
      code: "RATE_LIMITED",
      message: "Too many requests. Wait a moment and try again.",
    });
  };
}

const paymentOrderLimit = rateLimit("payment-order", 12, 60, (req, actorId) => `${actorId}:${req.params.id}`);
const perPaymentOrder: RequestHandler = (req, res, next) => {
  const id = req.params.id;
  if (typeof id !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return next();
  return paymentOrderLimit(req, res, next);
};

// Policy keys have fixed names, independent of resource IDs and supplied route parameters.
export const limits = {
  authToken: rateLimit("auth-token", 120, 60, address),
  authOtp: rateLimit("auth-otp", 30, 60, address),
  create: rateLimit("create", 40, 60, actor),
  cancel: rateLimit("cancel", 30, 60, actor),
  moderation: rateLimit("moderation", 20, 60, actor),
  payment: [rateLimit("payment", 90, 60, actor), perPaymentOrder],
  paymentWebhook: rateLimit("payment-webhook", 180, 60, address),
  chat: rateLimit("chat", 60, 60, actor),
  dispatch: rateLimit("dispatch", 60, 60, actor),
  apply: rateLimit("apply", 12, 60, actor),
  upload: rateLimit("upload", 30, 60, actor),
  // AI car assistant (mounted by the mechanics merge): one answer can hold the local model for up to 90 s.
  // ponytail: 6/min is a first guess; tune it once real use is seen.
  assistant: rateLimit("assistant", 6, 60, actor),
};
