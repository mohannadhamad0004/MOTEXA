import { test, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { prisma } from "../src/prisma.js";
import { signAccessToken } from "../src/services/auth-session.service.js";
import onboarding from "../src/routes/provider-onboarding.routes.js";
import { partsReviewRouter } from "../src/routes/provider-review.routes.js";
import { loadApp } from "../src/services/provider-onboarding.js";
import { assess, compareText, recommendation } from "../src/services/provider-verification/policy.js";
import { pinnedDemo } from "../src/services/provider-verification/demo.js";
import { queueCheck, runNextVerification, verificationFor } from "../src/services/provider-verification/queue.js";
import { specimen } from "./fixtures/provider-verify.js";

after(() => prisma.$disconnect());

test("Verify considers date, type, legibility and Arabic names independently", () => {
  const check = (text: string, confidence = 98, expiry: string | null = null) =>
    compareText("OWNER_ID", { text, confidence }, ["Samir Salem","سمير سالم"], expiry, "2026-12-20");
  assert.equal(check("بطاقة هوية سمير سالم انتهاء ٢٠٣٠-٠٢-٢٨"), "MATCH");
  assert.equal(check("بطاقة هوية سمير سالم انتهاء ٣١-١٢-٢٠٣٥"), "MATCH");
  assert.equal(check("National ID Samir Salem Expires 01/02/2030"), "DATE");
  assert.equal(check("National ID Samir Salem Expires 2025-01-01"), "EXPIRED");
  assert.equal(check("National ID Samir Salem Expires 2030-01-01", 95, "2031-01-01"), "DATE");
  assert.equal(check("National ID Samir Salem Expires 2030-02-31"), "DATE");
  assert.equal(check("National ID Samir Salemi Expires 2030-01-01"), "NAME");
  assert.equal(check("Trade Licence Samir Salem Expires 2030-01-01"), "TYPE");
  assert.equal(check("National ID Samir Salem Expires 2030-01-01", 26), "UNCLEAR");
  assert.equal(recommendation([{ field: "OWNER_ID", code: "UNAVAILABLE" }]), "REVIEW");
  assert.equal(recommendation([{ field: "OWNER_ID", code: "PDF" }]), "REVIEW");
  assert.equal(recommendation([{ field: "OWNER_ID", code: "DUPLICATE" }]), "CORRECTION");
});

test("Verify runs on submit, gates promotion, keeps evidence private and ignores stale results", async t => {
  const app = express();
  app.use("/provider",onboarding);
  app.use("/parts",partsReviewRouter);
  const server = app.listen(0,"127.0.0.1");
  t.after(() => { server.close(); });
  await once(server,"listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = "http://127.0.0.1:" + address.port;
  const admin = await prisma.user.create({data:{fullName:"Verify Reviewer", role:"ADMIN", passwordHash:"invalid",
    status:"ACTIVE", email:randomUUID()+"@motexa-demo.invalid"}});
  t.after(async () => {
    await prisma.user.delete({where:{id:admin.id}});
    await prisma.auditLog.create({data:{action:"TEST_DATA_REMOVED", details:{by:"Codex",fixture:"Verify reviewer"}}});
  });
  await prisma.adminPermission.create({data:{adminId:admin.id,permission:"MANAGE_SPARE_PARTS"}});
  for (const [kind,pin] of [["PARTS",true],["TOW",true],["PARTS",false],["TOW",false]] as const) {
    const fixture = await specimen(kind,pin);
    try {
      const {user,app: original} = fixture;
      const id = original.row.id;
      const headers = {Authorization:"Bearer "+signAccessToken(user)};
      const submit = () => fetch(base+"/provider/onboarding/submit",{method:"POST",headers});
      assert.equal((await submit()).status,200);
      const pending = (await loadApp(kind,{id}))!;
      assert.equal(pinnedDemo(pending),pin);
      if (pin) {
        const before = process.env["MOTEXA_VERIFY_DEMO_"+kind];
        try {
          process.env["MOTEXA_VERIFY_DEMO_"+kind] = "wrong";
          assert.equal(pinnedDemo(pending),false);
        } finally { process.env["MOTEXA_VERIFY_DEMO_"+kind] = before; }
      }
      const find = () => prisma.providerVerification.findFirst({where:{applicationId:id}});
      let job = await find();
      for (let i=0; i<350 && !job?.completedAt; i++) { await delay(150); job = await find(); }
      assert.equal(job?.outcome,pin ? "DEMO_APPROVED" : "CONSISTENT",JSON.stringify(job?.findings));
      assert.doesNotMatch(JSON.stringify(job?.findings),/Salem|Nablus|7263584/);
      const fresh = (await loadApp(kind,{id}))!;
      assert.equal(fresh.row.verificationStatus,pin ? "APPROVED" : "PENDING");
      assert.ok(fresh.row.files.every(f=>f.reviewStatus === (pin ? "ACCEPTED" : "PENDING")));
      if (fresh.kind === "TOW") assert.equal(fresh.row.trucks[0].verificationStatus,pin ? "APPROVED" : "PENDING");
      const owner = await prisma.user.findUniqueOrThrow({where:{id:user.id}});
      assert.equal(owner.role,pin ? kind+"_PROVIDER" : "CUSTOMER");
      assert.equal(owner.sessionVersion,user.sessionVersion + (pin ? 1 : 0));
      if (!pin) {
        assert.equal((await submit()).status,409);
        const detail = await (await fetch(base+"/provider/onboarding",{headers})).json();
        assert.deepEqual(detail.application.verification,{outcome:"WITH_ADMIN"});
        const path = base+"/parts/applications/"+id;
        assert.equal((await fetch(path+"/verify",{method:"POST",headers})).status,403);
        const manager = {Authorization:"Bearer "+signAccessToken(admin)};
        const result = await fetch(path,{headers:manager});
        assert.equal(result.status,kind==="TOW" ? 404 : 200);
        if (kind==="PARTS") {
          assert.equal((await result.json()).application.verification.findings.length,4);
          assert.equal((await fetch(path+"/approve",{method:"POST",headers:manager})).status,409);
          await prisma.partsShopProfile.update({where:{id},data:{shopName:"New demo name"}});
          const changed = (await loadApp(kind,{id}))!;
          assert.equal((await verificationFor(changed,true))?.outcome,"STALE");
        }
      }
    } finally { await fixture.cleanup(); }
  }
});

test("Verify sends broken files and PDFs for review, and never applies an old submission", async () => {
  const fixture = await specimen("PARTS", true);
  const { user, app } = fixture;
  const id = app.row.id;
  try {
    const docs = app.row.files;
    docs.find(f => f.docKind === "TRADE_LICENCE")!.mimeType = "application/pdf";
    docs.find(f => f.docKind === "OWNER_ID")!.storageKey = "absent.png";
    docs.find(f => f.docKind === "STOREFRONT_PHOTO")!.sha256 = docs.find(f => f.docKind === "COMMERCIAL_REGISTRATION")!.sha256;
    const result = await assess(app);
    assert.ok(result.some(f => f.code === "PDF"));
    assert.ok(result.some(f => f.code === "UNAVAILABLE"));
    assert.ok(result.some(f => f.code === "DUPLICATE"));
    assert.notEqual(recommendation(result), "CONSISTENT");

    await prisma.partsShopProfile.update({where:{id},data:{verificationStatus:"PENDING",submissionVersion:1}});
    const first = (await loadApp("PARTS",{id}))!;
    await prisma.$transaction(tx => queueCheck(tx, first, user.id));
    await prisma.$transaction(tx => queueCheck(tx, first, user.id));
    assert.equal(await prisma.providerVerification.count({where:{applicationId:id}}),1);
    await prisma.partsShopProfile.update({where:{id},data:{submissionVersion:2}});
    const second = (await loadApp("PARTS",{id}))!;
    assert.equal(pinnedDemo(second),false);
    assert.equal(await verificationFor(second,true),null);
    await runNextVerification();
    const old = await prisma.providerVerification.findFirstOrThrow({where:{applicationId:id,version:1}});
    assert.equal(old.outcome,"STALE");
    assert.equal((await prisma.user.findUniqueOrThrow({where:{id:user.id}})).role,"CUSTOMER");
    assert.equal((await loadApp("PARTS",{id}))!.row.verificationStatus,"PENDING");
  } finally { await fixture.cleanup(); }
});
