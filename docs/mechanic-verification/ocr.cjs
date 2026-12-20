// Offline OCR for the fixed synthetic MOTEXA template.
const { resolve } = require("node:path");
const { createInterface } = require("node:readline");

async function main() {
  const dependencyDir = resolve(process.argv[2]);
  const { createWorker, PSM } = require(resolve(dependencyDir, "node_modules/tesseract.js"));
  const workers = new Map();
  try {
    for (const lang of ["eng", "ara"]) {
      const worker = await createWorker(lang, 1, {
        langPath: dependencyDir,
        gzip: false,
        cacheMethod: "none",
      });
      workers.set(lang, worker);
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
    }

    const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
    for await (const line of input) {
      const { file, regions, licenseScan } = JSON.parse(line);
      const entries = [];
      for (const [field, [left, top, right, bottom]] of Object.entries(regions)) {
        const lang = field.endsWith("_ar") ? "ara" : "eng";
        const { data } = await workers.get(lang).recognize(file, {
          rectangle: { left, top, width: right - left, height: bottom - top },
        });
        entries.push([field, { text: data.text.trim(), confidence: data.confidence }]);
      }
      const title = entries.find(([field]) => field === "license_title")?.[1];
      if (licenseScan && !/vocational qualification card|professional licen[cs]e/i.test(title?.text ?? "")) {
        const worker = await createWorker(["eng", "ara"], 1, {langPath: dependencyDir, gzip: false, cacheMethod: "none"});
        try {
          const {data} = await worker.recognize(file);
          entries.push(["page", {text: data.text.trim(), confidence: data.confidence}]);
        } finally {
          await worker.terminate();
        }
      }
      process.stdout.write(JSON.stringify(Object.fromEntries(entries)) + "\n");
    }
  } finally {
    await Promise.all([...workers.values()].map((worker) => worker.terminate()));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
