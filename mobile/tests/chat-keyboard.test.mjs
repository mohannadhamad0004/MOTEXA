import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the driver chat composer avoids the on-screen keyboard on both mobile platforms", () => {
  const driverChat = readFileSync(new URL("../src/app/driver/job/chat.tsx", import.meta.url), "utf8");
  const thread = readFileSync(new URL("../src/components/manage/Thread.tsx", import.meta.url), "utf8");

  assert.match(driverChat, /<ThreadPage\b/);
  assert.match(thread, /<KeyboardAvoidingView behavior="padding" style=\{\{ flex: 1 \}\}>\s*<Page[\s\S]*?<TextInput[\s\S]*?accessibilityLabel=\{t\("Send",[\s\S]*?<\/Page>\s*<\/KeyboardAvoidingView>/);
});
