import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/provider/documentPicker.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

test("Android company document uploads read the selected content URI directly", async () => {
  const uri = "content://documents/owner-id";
  const document = { uri, name: "owner-id.jpg", mimeType: "image/jpeg", size: 14 };
  const calls = [];
  const modules = {
    "react-native": { Platform: { OS: "android" } },
    "expo-document-picker": {
      async getDocumentAsync(options) {
        calls.push(options);
        return { canceled: false, assets: [document] };
      },
    },
    "expo-file-system": {
      File: class {
        constructor(path) {
          assert.equal(path, uri);
        }
        async base64() {
          return "c2VsZWN0ZWQtZmlsZQ==";
        }
      },
    },
  };
  const exports = {};
  new Function("exports", "require", outputText)(exports, (name) => modules[name] ?? {});

  assert.deepEqual(await exports.pickProviderDocument("OWNER_ID"), {
    kind: "OWNER_ID",
    fileName: document.name,
    mimeType: document.mimeType,
    base64: "c2VsZWN0ZWQtZmlsZQ==",
  });
  assert.equal(calls[0].copyToCacheDirectory, false);
});
