import { callbackAddress, lahzaConfig } from "./payments/lahza.js";

export function startupSecurity() {
  const jwt = process.env.JWT_SECRET;
  if (!jwt || jwt.trim().length < 32) throw new Error("JWT_SECRET must contain at least 32 characters.");
  if (!/^[a-f0-9]{64}$/i.test(process.env.OTP_HASH_SECRET ?? "")) {
    throw new Error("OTP_HASH_SECRET must be a 64-character hexadecimal secret.");
  }
  if (process.env.LAHZA_SECRET_KEY?.trim()) {
    if (!lahzaConfig()) throw new Error("The configured Lahza key or currency is invalid.");
    callbackAddress();
  }

  const corsOrigins = new Set<string>();
  for (const entry of (process.env.CORS_ALLOWED_ORIGINS ?? "").split(",")) {
    const value = entry.trim();
    if (!value) continue;
    const url = URL.parse(value);
    if (!url || !["http:", "https:"].includes(url.protocol) ||
      url.username || url.password || url.pathname !== "/" || url.href !== `${url.origin}/`) {
      throw new Error("CORS_ALLOWED_ORIGINS must contain HTTP(S) origins without paths, credentials, queries or fragments.");
    }
    corsOrigins.add(url.origin);
  }
  return { corsOrigins };
}
