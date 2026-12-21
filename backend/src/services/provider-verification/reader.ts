import { execFile } from "node:child_process";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type ImageInput = { storageKey: string; sha256: string; photo: boolean };
export type Reading = { issue: "UNAVAILABLE" | "UNCLEAR" } | { photo: true } | { text: string; confidence: number };

const require = createRequire(import.meta.url);
const script = fileURLToPath(new URL("../../../scripts/provider-ocr.cjs", import.meta.url));

export async function readImages(files: ImageInput[]): Promise<Reading[]> {
  if (!files.length) return [];
  const models = await mkdtemp(path.join(tmpdir(), "motexa-ocr-"));
  try {
    for (const lang of ["eng", "ara"]) {
      const filename = lang + ".traineddata.gz";
      await copyFile(require.resolve(`@tesseract.js-data/${lang}/4.0.0_best_int/${filename}`), path.join(models, filename));
    }
    const body = await new Promise<string>((resolve, reject) => {
      const child = execFile(process.execPath, [script], {
        windowsHide: true, timeout: 45000, killSignal: "SIGKILL", maxBuffer: 512 * 1024,
        env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, OMP_THREAD_LIMIT: "1" },
      }, (error, stdout) => error ? reject(new Error("Reader unavailable")) : resolve(stdout));
      child.stdin?.on("error", () => {});
      child.stdin?.end(JSON.stringify({ files, models }));
    });
    const readings = JSON.parse(body);
    if (!Array.isArray(readings) || readings.length !== files.length) throw new Error("Incomplete OCR");
    return readings;
  } finally {
    await rm(models, { recursive: true, force: true });
  }
}
