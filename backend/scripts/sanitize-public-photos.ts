import "dotenv/config";
import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, lstat, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import type { Prisma, PrismaClient } from "../src/generated/prisma/client.js";
import { MAX_FILE_BYTES, MIN_PHOTO_BYTES, PHOTO_MAX_SIDE, normalizePhoto } from "../src/uploads/providerFiles.js";

const mediaScope = {
  mimeType: { startsWith: "image/" },
  OR: [
    { towCompany: { verificationStatus: "APPROVED" } },
    { partsShop: { verificationStatus: "APPROVED" } },
    { truck: { verificationStatus: "APPROVED", archivedAt: null, company: { verificationStatus: "APPROVED" } } },
  ],
} satisfies Prisma.ProviderMediaWhereInput;
const fileScope = { visibility: "PUBLIC", mimeType: { startsWith: "image/" } } satisfies Prisma.ProviderFileWhereInput;
const installedScope = {
  kind: "INSTALLED",
  accessory: { installedApprovedAt: { not: null }, product: { isHidden: false, shop: { verificationStatus: "APPROVED", user: { status: "ACTIVE" } } } },
} satisfies Prisma.ProductAccessory3DPhotoWhereInput;

type Photo = {
  id: string;
  key: string;
  table: "ProviderFile" | "ProviderMedia" | "ProductAccessory3DPhoto";
  preserveProductVisibility?: boolean;
};
type Candidate = { photo: Photo; relativePath: string; originalHash: string };
const hash = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

async function publicPhotos(db: PrismaClient): Promise<Photo[]> {
  const [files, media, installed] = await Promise.all([
    db.providerFile.findMany({ where: fileScope, select: { id: true, storageKey: true, purpose: true, sizeBytes: true } }),
    db.providerMedia.findMany({ where: mediaScope, select: { id: true, storageKey: true } }),
    db.productAccessory3DPhoto.findMany({ where: installedScope, select: { id: true, path: true } }),
  ]);
  return [
    ...files.map((f): Photo => ({ id: f.id, key: f.storageKey, table: "ProviderFile", preserveProductVisibility: f.purpose === "PRODUCT_IMAGE" && f.sizeBytes >= MIN_PHOTO_BYTES })),
    ...media.map((f): Photo => ({ id: f.id, key: f.storageKey, table: "ProviderMedia" })),
    ...installed.map((f): Photo => ({ id: f.id, key: f.path, table: "ProductAccessory3DPhoto" })),
  ];
}

async function photoBytes(filename: string) {
  const stat = await lstat(filename);
  if (!stat.isFile() || stat.size > MAX_FILE_BYTES) throw new Error("Unreadable photo.");
  return readFile(filename);
}

async function needsRewrite(bytes: Buffer) {
  const m = await sharp(bytes, { limitInputPixels: 25_000_000 }).metadata();
  if (!m.width || !m.height) throw new Error("Invalid photo dimensions.");
  return !!(m.exif || m.iptc || m.xmp || m.icc || m.comments?.length || m.orientation || Math.max(m.width, m.height) > PHOTO_MAX_SIDE);
}

async function scan(db: PrismaClient, storage: string) {
  const photos = await publicPhotos(db);
  const candidates: Candidate[] = [];
  let unreadable = 0;
  let visibilityBlocked = 0;
  const seen = new Set<string>();
  for (const photo of photos) {
    const folder = photo.table === "ProductAccessory3DPhoto" ? "vehicle3d" : "provider-files";
    if (!/^[a-z0-9][a-z0-9._-]*\.(jpg|jpeg|png|webp)$/i.test(photo.key)) {
      unreadable++;
      continue;
    }
    const relativePath = path.join(folder, photo.key);
    if (seen.has(relativePath)) throw new Error("Multiple public rows refer to the same photo. Review duplicate references before applying.");
    seen.add(relativePath);
    try {
      const bytes = await photoBytes(path.join(storage, relativePath));
      if (!await needsRewrite(bytes)) continue;
      const clean = await normalizePhoto(bytes);
      if (await needsRewrite(clean.buffer)) throw new Error("Photo verification failed.");
      if (photo.preserveProductVisibility && clean.buffer.length < MIN_PHOTO_BYTES) {
        visibilityBlocked++;
        continue;
      }
      candidates.push({ photo, relativePath, originalHash: hash(bytes) });
    } catch {
      unreadable++;
    }
  }
  return { candidates, scanned: photos.length, unreadable, visibilityBlocked };
}

async function updatePhoto(tx: Prisma.TransactionClient, photo: Photo, newKey: string, clean: Awaited<ReturnType<typeof normalizePhoto>>) {
  const data = { storageKey: newKey, mimeType: clean.mime, sizeBytes: clean.buffer.length, sha256: clean.sha256 };
  let count: number;
  switch (photo.table) {
    case "ProviderFile":
      ({ count } = await tx.providerFile.updateMany({ where: { ...fileScope, id: photo.id, storageKey: photo.key }, data }));
      break;
    case "ProviderMedia":
      ({ count } = await tx.providerMedia.updateMany({ where: { ...mediaScope, id: photo.id, storageKey: photo.key }, data }));
      break;
    case "ProductAccessory3DPhoto":
      ({ count } = await tx.productAccessory3DPhoto.updateMany({ where: { ...installedScope, id: photo.id, path: photo.key }, data: { path: newKey } }));
      break;
  }
  if (count !== 1) throw new Error("Photo changed after the scan.");
  await tx.auditLog.create({
    data: { actorId: null, action: "PUBLIC_PHOTO_METADATA_SANITIZED", targetId: photo.id,
      details: { by: "Codex", table: photo.table, previousStorageKey: photo.key, storageKey: newKey } },
  });
}

export async function sanitizePublicPhotos(db: PrismaClient, storage: string, backup: string, expectedCount?: number) {
  const { candidates, scanned, unreadable, visibilityBlocked } = await scan(db, storage);
  const result = { scanned, dryRunCount: candidates.length, backupCount: 0, changedCount: 0, unreadable, visibilityBlocked, failed: 0, oldFilesRemaining: 0 };
  if (expectedCount === undefined) return result;
  if (expectedCount !== candidates.length) throw new Error("The current candidate count differs from the dry run. Review a new dry run before applying.");
  if (!candidates.length) return result;

  // Reserve a new backup directory. Finish and verify every copy before changing any live reference.
  await mkdir(backup, { mode: 0o700 });
  for (const c of candidates) {
    const dest = path.join(backup, c.relativePath);
    await mkdir(path.dirname(dest), { recursive: true, mode: 0o700 });
    await copyFile(path.join(storage, c.relativePath), dest, constants.COPYFILE_EXCL);
    if (hash(await photoBytes(dest)) !== c.originalHash) throw new Error("A backup copy differs from the scanned file. No live file was changed.");
    result.backupCount++;
  }
  if (result.backupCount !== expectedCount) throw new Error("Backup count differs from the dry-run count.");
  console.log(JSON.stringify({ dryRunCount: result.dryRunCount, backupCount: result.backupCount }));

  for (const c of candidates) {
    const original = path.join(storage, c.relativePath);
    let saved: string | undefined;
    try {
      if (hash(await photoBytes(original)) !== c.originalHash) throw new Error("Photo changed after backup.");
      const clean = await normalizePhoto(await photoBytes(path.join(backup, c.relativePath)));
      if (await needsRewrite(clean.buffer)) throw new Error("Photo verification failed.");
      const newKey = `${randomUUID()}.${clean.ext}`;
      if (c.photo.table === "ProductAccessory3DPhoto" && clean.ext !== "jpg") throw new Error("Unexpected installed-photo format.");
      const target = path.join(path.dirname(original), newKey);
      await writeFile(target, clean.buffer, { flag: "wx" });
      saved = target;
      await db.$transaction((tx) => updatePhoto(tx, c.photo, newKey, clean));
    } catch {
      if (saved) await unlink(saved).catch(() => { result.oldFilesRemaining++; });
      result.failed++;
      continue;
    }
    result.changedCount++;
    await unlink(original).catch(() => { result.oldFilesRemaining++; });
  }
  return result;
}

async function main() {
  const args = process.argv.slice(2);
  const expected = args[1]?.match(/^--expected-count=(\d+)$/);
  if (args.length && !(args.length === 2 && args[0] === "--apply" && expected)) throw new Error("Use no arguments for dry run, or --apply --expected-count=N.");
  const database = decodeURIComponent(new URL(process.env.DATABASE_URL ?? "").pathname.slice(1));
  if (database !== "motexa_dev") throw new Error("This command only targets motexa_dev.");
  const storage = fileURLToPath(new URL("../storage/", import.meta.url));
  const { prisma } = await import("../src/prisma.js");
  try {
    const result = await sanitizePublicPhotos(prisma, storage, path.join(storage, "_backup-exif-2026-12-08"), expected ? Number(expected[1]) : undefined);
    console.log(JSON.stringify(result));
    if (result.failed || result.oldFilesRemaining) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main().catch(() => {
    console.error("Photo cleanup stopped. Check the command, database name, candidate count and backup directory.");
    process.exitCode = 1;
  });
}
