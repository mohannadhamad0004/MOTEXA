import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import sharp from "sharp";
import { sanitizePublicPhotos } from "../scripts/sanitize-public-photos.js";
import { prisma } from "../src/prisma.js";
import { parsePhotoUpload, PHOTO_MAX_SIDE } from "../src/uploads/providerFiles.js";

after(() => prisma.$disconnect());

const photo = () => sharp({ create: { width: 200, height: 2100, channels: 3, background: "#5293aa" } })
  .withMetadata({ orientation: 6 }).jpeg().toBuffer();

test("photo upload validates a decodable image, applies orientation and strips EXIF while bounding both sides", async () => {
  const original = await photo();
  assert.ok((await sharp(original).metadata()).exif);
  const parsed = await parsePhotoUpload({ name: "photo.jpg", dataBase64: original.toString("base64") }, "photo");
  assert.ok("file" in parsed);
  const metadata = await sharp(parsed.file.buffer).metadata();
  assert.equal(metadata.exif, undefined);
  assert.equal(metadata.orientation, undefined);
  assert.equal(metadata.width, PHOTO_MAX_SIDE);
  assert.ok(metadata.height! < PHOTO_MAX_SIDE);
  const malformed = await parsePhotoUpload({ name: "fake.jpg", dataBase64: Buffer.from([0xff, 0xd8, 0xff, 0x01]).toString("base64") }, "photo");
  assert.ok("error" in malformed);
});

test("public cleanup verifies count, backs up original bytes, keeps the public ID, and leaves private files alone", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "motexa-photo-test-"));
  const media = path.join(root, "provider-files");
  const backup = path.join(root, "_backup-exif-2026-12-08");
  const files: string[] = [];
  try {
    await mkdir(media);
    const original = await photo();
    const ownerUserId = (await prisma.user.findFirstOrThrow({ select: { id: true } })).id;
    const make = async (visibility: "PRIVATE" | "PUBLIC") => {
      const storageKey = `${randomUUID()}.jpg`;
      const entry = await prisma.providerFile.create({
        data: {
          ownerUserId, visibility, purpose: visibility === "PUBLIC" ? "DRIVER_PHOTO" : "DRIVER_LICENCE",
          originalName: "photo.jpg", storageKey, mimeType: "image/jpeg", sizeBytes: original.length,
          sha256: createHash("sha256").update(original).digest("hex"),
        },
      });
      files.push(entry.id);
      await writeFile(path.join(media, storageKey), original);
      return entry;
    };
    const publicPhoto = await make("PUBLIC");
    const privatePhoto = await make("PRIVATE");
    const preview = await sanitizePublicPhotos(prisma, root, backup);
    assert.equal(preview.dryRunCount, 1);
    await assert.rejects(sanitizePublicPhotos(prisma, root, backup, 2), /candidate count/);
    await assert.rejects(readdir(backup), { code: "ENOENT" });
    assert.deepEqual(await readFile(path.join(media, publicPhoto.storageKey)), original);

    const result = await sanitizePublicPhotos(prisma, root, backup, 1);
    assert.deepEqual([result.dryRunCount, result.backupCount, result.changedCount, result.failed], [1, 1, 1, 0]);
    assert.deepEqual(await readdir(path.join(backup, "provider-files")), [publicPhoto.storageKey]);
    assert.deepEqual(await readFile(path.join(backup, "provider-files", publicPhoto.storageKey)), original);
    await assert.rejects(readFile(path.join(media, publicPhoto.storageKey)), { code: "ENOENT" });
    const changed = await prisma.providerFile.findUniqueOrThrow({ where: { id: publicPhoto.id } });
    const bytes = await readFile(path.join(media, changed.storageKey));
    assert.equal((await sharp(bytes).metadata()).exif, undefined);
    assert.equal(changed.sha256, createHash("sha256").update(bytes).digest("hex"));
    assert.deepEqual(await prisma.providerFile.findUniqueOrThrow({ where: { id: privatePhoto.id } }), privatePhoto);
    assert.deepEqual(await readFile(path.join(media, privatePhoto.storageKey)), original);
    assert.equal(await prisma.auditLog.count({ where: { targetId: publicPhoto.id, action: "PUBLIC_PHOTO_METADATA_SANITIZED" } }), 1);
    assert.equal((await sanitizePublicPhotos(prisma, root, backup)).dryRunCount, 0);
  } finally {
    if (files.length) await prisma.$transaction([
      prisma.providerFile.deleteMany({ where: { id: { in: files } } }),
      prisma.auditLog.createMany({ data: files.map((targetId) => ({ actorId: null, action: "TEST_DATA_REMOVED", targetId, details: { by: "Codex" } })) }),
    ]);
    await rm(root, { recursive: true, force: true });
  }
});
