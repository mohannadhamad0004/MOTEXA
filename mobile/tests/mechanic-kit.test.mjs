// AGENTS.md rule 7 (merge exception): Diala's mechanic UI kit lives in src/mechanic/ and may be imported ONLY by screens under
// app/mechanic/**, app/customer/mechanics/** and app/dept/mechanics/**. Walks the import graph from every other route and fails when
// a reachable file resolves into src/mechanic/ or names the kit in an import (relative or "@/mechanic/..."). Passes while the kit is absent.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";

const ALLOWED = /^app\/(mechanic|customer\/mechanics|dept\/mechanics)\//;
const KIT_FILE = /^mechanic\//;
const KIT_SPEC = /(^|\/)mechanic\/|MechanicUI/;

const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : []; });

export function leaks(src = resolve("src")) {
  const rel = p => relative(src, p).replaceAll("\\", "/");
  const resolveImport = (from, spec) => {
    const base = spec.startsWith("@/") ? join(src, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(from), spec) : null;
    if (!base) return null;
    for (const c of [base, `${base}.tsx`, `${base}.ts`, join(base, "index.tsx"), join(base, "index.ts")]) if (existsSync(c) && statSync(c).isFile()) return c;
    return null;
  };
  const queue = walk(join(src, "app")).filter(p => !ALLOWED.test(rel(p)));
  const seen = new Set(), bad = [];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']|require\(\s*["']([^"']+)["']\s*\)/g)) {
      const spec = m[1] ?? m[2], next = resolveImport(file, spec);
      if (KIT_SPEC.test(spec) || (next && KIT_FILE.test(rel(next)))) { bad.push(`${rel(file)} -> ${spec}`); continue; }
      if (next) queue.push(next);
    }
  }
  return bad;
}

test("the mechanic kit is imported only inside the three mechanic screen folders", () => {
  assert.deepEqual(leaks(), []);
});

test("the walker flags leaks and allows the three mechanic folders (fixture)", () => {
  const src = mkdtempSync(join(tmpdir(), "mechanic-kit-"));
  const put = (p, body) => { mkdirSync(dirname(join(src, p)), { recursive: true }); writeFileSync(join(src, p), body); };
  try {
    put("mechanic/MechanicUI.tsx", "export const MechanicPage = 1;\n");
    put("app/mechanic/index.tsx", 'import { MechanicPage } from "../../mechanic/MechanicUI";\n');
    put("app/customer/mechanics/assistant.tsx", 'import { MechanicPage } from "@/mechanic/MechanicUI";\n');
    put("app/dept/mechanics/review.tsx", 'import { MechanicPage } from "../../../mechanic/MechanicUI";\n');
    put("app/customer/home.tsx", 'import { Tile } from "../../features/tile";\n');
    put("features/tile.tsx", 'export { MechanicPage as Tile } from "../mechanic/MechanicUI";\n');
    put("app/dept/index.tsx", 'import x from "@/mechanic/MechanicUI";\n');
    assert.deepEqual(leaks(src).sort(), ["app/dept/index.tsx -> @/mechanic/MechanicUI", "features/tile.tsx -> ../mechanic/MechanicUI"]);
  } finally {
    rmSync(src, { recursive: true, force: true });
  }
});
