// One short-lived child per submission. No network models, no saved images or text.
// The parent sets a deadline and ignores stderr (which can contain image metadata).
const fs = require("node:fs/promises");
const { createHash } = require("node:crypto");
const path = require("node:path");
const sharp = require("sharp");
const { createWorker } = require("tesseract.js");
sharp.concurrency(1);
sharp.cache(false);

async function run() {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  const { files, models } = JSON.parse(input);
  const worker = await createWorker("eng+ara", 1, {
    langPath: models, cacheMethod: "none", errorHandler: () => {},
  });
  try {
    const results = [];
    for (const file of files) {
      try {
        const { storageKey, sha256, photo } = file;
        if (!/^[a-z0-9-]+\.(png|jpg|jpeg|webp)$/i.test(storageKey)) throw Error();
        const location = path.resolve("storage", "provider-files", storageKey);
        const stat = await fs.lstat(location);
        if (!stat.isFile() || stat.size > 5 * 1024 * 1024) throw Error();
        const bytes = await fs.readFile(location);
        if (createHash("sha256").update(bytes).digest("hex") !== sha256) throw Error();
        const image = sharp(bytes, { limitInputPixels: 16000000, failOn: "error" });
        const meta = await image.metadata();
        if (!["jpeg", "png", "webp"].includes(meta.format) || meta.width < 160 || meta.height < 90) {
          results.push({ issue: "UNCLEAR" });
          continue;
        }
        const buf = await image.rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
          .flatten({ background: "white" }).greyscale().png().toBuffer();
        if (photo) {
          const stats = await sharp(buf).stats();
          results.push(stats.channels[0].stdev < 8 ? { issue: "UNCLEAR" } : { photo: true });
        } else {
          const { data } = await worker.recognize(buf);
          results.push({ text: data.text.slice(0, 6000), confidence: data.confidence });
        }
      } catch {
        results.push({ issue: "UNAVAILABLE" });
      }
    }
    process.stdout.write(JSON.stringify(results));
  } finally {
    await worker.terminate();
  }
}
run().catch(() => { process.exitCode = 1; });
