import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../prisma.js";

export const LOGIN_WINDOW_SECONDS = 15 * 60;
const WINDOW_MS = LOGIN_WINDOW_SECONDS * 1000;
const emailKey = (email: string) => `login-email:${email}`;
class LoginLimitReached extends Error {}

async function reserve(tx: Prisma.TransactionClient, key: string, max: number, at: Date, expired: Date) {
  const [window] = await tx.$queryRaw<{ windowStart: Date }[]>`
    INSERT INTO "RateLimit" ("key", "windowStart", "count", "inFlight")
    VALUES (${key}, ${at}, 0, 1)
    ON CONFLICT ("key") DO UPDATE SET
      "windowStart" = CASE WHEN "RateLimit"."windowStart" <= ${expired} THEN ${at} ELSE "RateLimit"."windowStart" END,
      "count" = CASE WHEN "RateLimit"."windowStart" <= ${expired} THEN 0 ELSE "RateLimit"."count" END,
      "inFlight" = CASE WHEN "RateLimit"."windowStart" <= ${expired} THEN 1 ELSE "RateLimit"."inFlight" + 1 END
    WHERE "RateLimit"."windowStart" <= ${expired} OR "RateLimit"."count" + "RateLimit"."inFlight" < ${max}
    RETURNING "windowStart"`;
  if (!window) throw new LoginLimitReached();
  return { key, windowStart: window.windowStart, inFlight: { gt: 0 } };
}

let sweepAfter = 0;
export async function admitLogin(email: string, ip: string) {
  const at = new Date();
  const expired = new Date(at.getTime() - WINDOW_MS);
  if (at.getTime() >= sweepAfter) {
    sweepAfter = at.getTime() + WINDOW_MS;
    await prisma.rateLimit.deleteMany({
      where: { windowStart: { lte: expired }, OR: [{ key: { startsWith: "login-ip:" } }, { key: { startsWith: "login-email:" } }] },
    });
  }

  try {
    // Claim both slots or roll back both. Each transaction uses the same lock order.
    const [address, account] = await prisma.$transaction(async tx => {
      const address = await reserve(tx, `login-ip:${ip}`, 20, at, expired);
      const account = await reserve(tx, emailKey(email), 5, at, expired);
      return [address, account];
    });
    return async (outcome: "failed" | "verified" | "signed-in" | "error") => {
      const failure = outcome === "failed" ? { count: { increment: 1 } } : {};
      await prisma.$transaction(async tx => {
        await tx.rateLimit.updateMany({ where: address, data: { inFlight: { decrement: 1 }, ...failure } });
        await tx.rateLimit.updateMany({
          where: account,
          data: { inFlight: { decrement: 1 }, ...(outcome === "signed-in" ? { count: 0 } : failure) },
        });
      });
    };
  } catch (error) {
    if (error instanceof LoginLimitReached) return null;
    throw error;
  }
}

export function clearLoginFailures(email: string) {
  return prisma.rateLimit.updateMany({ where: { key: emailKey(email) }, data: { count: 0 } });
}
