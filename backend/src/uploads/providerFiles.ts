import { createHash, randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

// DEV STORAGE: provider files live on local disk, outside any static route. They are only reachable through
// /api/files/* (looked up by id in ProviderFile). Replace with object storage before production.
export const PROVIDER_STORAGE_DIR = path.resolve(process.cwd(), "storage", "provider-files");
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
// base64 text is ~4/3 of the bytes; reject oversized strings before decoding them.
const MAX_BASE64_CHARS = Math.ceil((MAX_FILE_BYTES * 4) / 3) + 8;
export const PHOTO_MAX_SIDE = 1800;
const PHOTO_MAX_PIXELS = 25_000_000;

/** Decide the type from the actual bytes (never from what the client declares). JPEG and PNG only. */
export function sniffImage(buf: Buffer): { mime: "image/jpeg" | "image/png" | "image/webp"; ext: "jpg" | "png" | "webp" } | null {
  if (buf.length >= 12 && buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", ext: "png" };
  return null;
}

export type ParsedUpload = {
  buffer: Buffer;
  mimeType: string;
  ext: string;
  originalName: string;
  sha256: string;
};

const cleanName = (v: unknown, fallback: string) => {
  const base = typeof v === "string" ? v.split(/[\\/]/).pop() ?? "" : "";
  const name = base.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 120);
  return name || fallback;
};

/** Validates one { name, dataBase64 } upload. Returns the parsed file or a message for a 400. */
export function parseUpload(input: unknown, fallbackName: string): { file: ParsedUpload } | { error: string } {
  const o = input as { name?: unknown; dataBase64?: unknown } | null;
  if (!o || typeof o !== "object" || typeof o.dataBase64 !== "string" || !o.dataBase64) return { error: "File data is missing." };
  if (o.dataBase64.length > MAX_BASE64_CHARS) return { error: "Each file must be a JPEG, PNG or WEBP image of at most 5 MB." };
  const buffer = Buffer.from(o.dataBase64, "base64");
  if (!buffer.length || buffer.length > MAX_FILE_BYTES) return { error: "Each file must be a JPEG, PNG or WEBP image of at most 5 MB." };
  const type = sniffImage(buffer);
  if (!type) return { error: "Only JPEG, PNG and WEBP images are accepted." };
  return {
    file: {
      buffer,
      mimeType: type.mime,
      ext: type.ext,
      originalName: cleanName(o.name, `file.${type.ext}`),
      sha256: createHash("sha256").update(buffer).digest("hex"),
    },
  };
}

/** Decode and orient the image, re-encode in the detected format, and discard metadata. */
export async function normalizePhoto(bytes: Buffer) {
  const type = sniffImage(bytes);
  if (!type || bytes.length > MAX_FILE_BYTES) throw new Error("Choose a JPEG, PNG or WebP photo of at most 5 MB.");
  const photo = sharp(bytes, { limitInputPixels: PHOTO_MAX_PIXELS, failOn: "error" });
  const metadata = await photo.metadata();
  if (!metadata.width || !metadata.height) throw new Error("Invalid photo dimensions.");
  const resized = photo.rotate().resize({ width: PHOTO_MAX_SIDE, height: PHOTO_MAX_SIDE, fit: "inside", withoutEnlargement: true });
  const buffer = await resized.toFormat(type.ext === "jpg" ? "jpeg" : type.ext).toBuffer();
  if (buffer.length > MAX_FILE_BYTES) throw new Error("The resized photo exceeds 5 MB.");
  return { ...type, buffer, sha256: createHash("sha256").update(buffer).digest("hex") };
}

export async function parsePhotoUpload(input: unknown, fallbackName: string): Promise<{ file: ParsedUpload } | { error: string }> {
  const parsed = parseUpload(input, fallbackName);
  if ("error" in parsed) return parsed;
  try {
    return { file: { ...parsed.file, ...await normalizePhoto(parsed.file.buffer) } };
  } catch {
    return { error: "Choose a decodable JPEG, PNG or WebP photo within the 5 MB size limit." };
  }
}

/** Optional expiry: empty/missing = none; otherwise YYYY-MM-DD and a real calendar date. */
export function parseExpiry(v: unknown): { date: Date | null } | { error: string } {
  if (v === undefined || v === null || v === "") return { date: null };
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { error: "Expiry date must use YYYY-MM-DD." };
  const d = new Date(`${v}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return { error: "Expiry date is not a real calendar date." };
  return { date: d };
}

export async function storeFile(file: ParsedUpload): Promise<string> {
  const storageKey = `${randomUUID()}.${file.ext}`;
  await mkdir(PROVIDER_STORAGE_DIR, { recursive: true });
  await writeFile(path.join(PROVIDER_STORAGE_DIR, storageKey), file.buffer);
  return storageKey;
}

/** Deletes exactly one stored file. Never throws if it is already gone; never touches anything else. */
export async function removeStoredFile(storageKey: string): Promise<void> {
  try {
    await unlink(path.join(PROVIDER_STORAGE_DIR, path.basename(storageKey)));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") console.error("Could not delete stored file:", e);
  }
}

export const removeStoredFiles = (keys: string[]) => Promise.all(keys.map(removeStoredFile));

/** Relative API path for a file row; the mobile client prepends its API base URL. */
export const filePath = (f: { id: string; visibility: "PUBLIC" | "PRIVATE" }) =>
  `/files/${f.visibility === "PUBLIC" ? "public" : "private"}/${f.id}`;

/** A product photo smaller than this is not a real photo (a 1 px or tile placeholder): not accepted, and a product whose only image is that small is not shown to customers. */
export const MIN_PHOTO_BYTES = 2048;

/** Prisma filter for "has a real, public product photo": every customer-facing product query includes it. */
export const hasPhoto = { files: { some: { purpose: "PRODUCT_IMAGE", visibility: "PUBLIC", mimeType: { startsWith: "image/" }, sizeBytes: { gte: MIN_PHOTO_BYTES } } } } as const;

export const TOW_PURPOSES = ["TRUCK_PHOTO", "TRUCK_REGISTRATION", "TRUCK_INSURANCE", "TRUCK_OPERATING_LICENSE", "TOW_COMPANY_DOCUMENT", "DRIVER_PHOTO", "DRIVER_LICENCE"] as const;
export const PARTS_PURPOSES = ["PRODUCT_IMAGE", "PARTS_SHOP_DOCUMENT"] as const;
export const GARAGE_PURPOSES = ["GARAGE_DOCUMENT", "GARAGE_MECHANIC_PHOTO", "GARAGE_MECHANIC_ID"] as const;
