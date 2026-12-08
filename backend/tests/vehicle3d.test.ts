import { test, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, readdirSync, unlinkSync, mkdirSync } from "node:fs";
import path from "node:path";
import { prisma } from "../src/prisma.js";
import { createVehicle3DRouter } from "../src/routes/vehicle3d.routes.js";
import { createSubmissionService, storePrivate, privatePath, PRIVATE_3D_DIR, recoverCatalogJournal } from "../src/services/vehicle3d-submissions.js";
import { normalizeVehicle, verifyViewer } from "../src/services/vehicle3d-validation.js";
import { mockVehicleGLB, downloadMeshyGLB, processNextVehicle3DJob } from "../src/services/vehicle3d-generation.js";
import { REPO_ROOT, catalogFiles, readManifest, atomicWrite, activeModels } from "../src/services/vehicle3d-catalog.js";

after(() => prisma.$disconnect());
test("cleanup metadata agrees with production, configurations, attribution and current DB pointers", async () => {
  const manifest = readManifest(), active = activeModels();
  const publicFiles = readdirSync(path.join(REPO_ROOT,"backend/public/3d")).filter(f => f.endsWith(".glb"));
  // The retained baseline has 21 models; reviewed imports can legitimately expand the catalog.
  assert.ok(active.length>=21); assert.equal(publicFiles.length,active.length);
  for (const e of Object.values(manifest)) {
    assert.equal(existsSync(path.join(REPO_ROOT,"backend/public/3d",`${e.file}.glb`)),e.inApp !== false);
    if (e.inApp !== false) { assert.ok(e.viewerConfig);assert.ok(e.license);assert.ok(e.author); }
  }
  const generated = catalogFiles(manifest);
  for (const [file,text] of generated) assert.equal(readFileSync(file,"utf8"),text);
  const stale = await prisma.vehicleGeneration.count({where:{model3dKey:{not:null,notIn:active.map(m=>m.key)}}});
  assert.equal(stale,0);
});
test("submission migration is additive", () => {
  const sql=readFileSync("prisma/migrations/20261104190000_vehicle_3d_submissions/migration.sql","utf8");
  assert.doesNotMatch(sql,/\b(DROP|RENAME)\b/i);assert.match(sql,/one_open_per_car/);
});
test("an interrupted uncommitted promotion restores catalog snapshots and removes only its new GLB", async () => {
  const file=path.join(REPO_ROOT,"backend/public/3d",`customer-recovery-${randomUUID()}.glb`);
  const files=catalogFiles(readManifest()),before=[...files.keys()].map(p=>[p,readFileSync(p,"utf8")]);
  const journal=path.join(PRIVATE_3D_DIR,"promotion-journal.json");
  mkdirSync(PRIVATE_3D_DIR,{recursive:true});
  assert.equal(existsSync(journal),false);
  atomicWrite(file,Buffer.from("incomplete publication"));
  atomicWrite(journal,JSON.stringify({submissionId:randomUUID(),shared:file,key:"recovery-fixture",before}));
  try {
    await prisma.$transaction(async tx=>{await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(762493031)`;await recoverCatalogJournal(tx);});
    assert.equal(existsSync(journal),false);assert.equal(existsSync(file),false);
    for(const [p,text] of before)assert.equal(readFileSync(p!,"utf8"),text);
  } finally {if(existsSync(journal))unlinkSync(journal);if(existsSync(file))unlinkSync(file);}
});
test("technical validation rejects malformed containers and unsafe resources; normalizes a renderable GLB", async () => {
  await assert.rejects(normalizeVehicle(Buffer.from("not a GLB"),4.5),/Invalid GLB/);
  const normalized=await normalizeVehicle(await mockVehicleGLB(),4.7);
  assert.ok(Math.abs(normalized.report.dimensions[2]!-4.7)<.001);
  const key=storePrivate(normalized.bytes,"glb");
  try { assert.equal((await verifyViewer(privatePath(key),4.7)).views,6); } finally { unlinkSync(privatePath(key)); }
  await assert.rejects(downloadMeshyGLB("http://127.0.0.1:1/private"),/PROVIDER_ASSET_HOST_REJECTED/);
  await assert.rejects(downloadMeshyGLB("https://example.org/model.glb"),/PROVIDER_ASSET_HOST_REJECTED/);
});

test("durable mock job reaches a private READY preview, cannot submit, and deletes cleanly", async () => {
  const uid=randomUUID(),vid=randomUUID(),cid=randomUUID();
  const previousMode=process.env.VEHICLE3D_MODE;
  const service=createSubmissionService();let submissionId="";
  process.env.VEHICLE3D_MODE="mock";
  try {
    await prisma.user.create({data:{id:uid,email:`${uid}@vehicle3d-test.invalid`,fullName:"Mock worker fixture",passwordHash:"no-login",role:"CUSTOMER",status:"ACTIVE"}});
    await prisma.vehicle.create({data:{id:vid,make:vid,model:"Worker",makeAr:"Test",modelAr:"Test",makeNormalized:vid,modelNormalized:"worker",yearFrom:2000,yearTo:2030}});
    await prisma.customerGarageCar.create({data:{id:cid,userId:uid,make:vid,model:"Worker",year:2010}});
    const submission=await service.create(uid,cid);submissionId=submission.id;
    const jpg=await sharp({create:{width:40,height:40,channels:3,background:"blue"}}).jpeg().toBuffer();
    for(const view of ["front","rear","left","right"])await service.photo(uid,submissionId,view,jpg.toString("base64"));
    await prisma.user.update({where:{id:uid},data:{role:"ADMIN"}});
    await prisma.adminPermission.create({data:{adminId:uid,permission:"MANAGE_SPARE_PARTS"}});
    await prisma.vehicle3DSubmission.update({where:{id:submissionId},data:{initialApprovedAt:new Date(),initialApprovedByUserId:uid}});
    await service.generate(uid,submissionId,true,uid);
    await processNextVehicle3DJob(submissionId);
    const result=await service.get(uid,submissionId);
    assert.equal(result.status,"READY",result.failureReason??"");assert.equal(result.generationMode,"mock");assert.equal(result.hasModel,true);
    assert.ok((await service.asset(uid,submissionId,"model")).bytes.length>0);
    await assert.rejects(service.submit(uid,submissionId,true),(e:any)=>e.code==="MOCK_NOT_PUBLISHABLE");
    await service.delete(uid,submissionId);submissionId="";
    assert.equal(await prisma.vehicle3DSubmission.count({where:{garageCarId:cid}}),0);
  } finally {
    if(previousMode===undefined)delete process.env.VEHICLE3D_MODE;else process.env.VEHICLE3D_MODE=previousMode;
    if(submissionId)await service.delete(uid,submissionId);
    await prisma.customerGarageCar.deleteMany({where:{id:cid}});await prisma.vehicle.deleteMany({where:{id:vid}});
    await prisma.auditLog.deleteMany({where:{actorId:uid}});await prisma.user.deleteMany({where:{id:uid}});
  }
});

test("retired car submission routes require the appropriate role and return 410 without modifying data", async () => {
  const customer = await prisma.user.findUniqueOrThrow({ where: { email: "customer@motexa.test" } });
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin.parts@motexa.test" } });
  const old = await prisma.vehicle3DSubmission.findFirst({ where: { userId: customer.id } });
  const id = old?.id ?? randomUUID();
  const count = await prisma.vehicle3DSubmission.count();
  const app = express();
  app.use("/api", createVehicle3DRouter());
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
  const customerPath = "/catalog/vehicle-3d-submissions";
  const adminPath = "/admin/parts/vehicle-3d-submissions";
  const call = (method: string, path: string, user?: typeof customer) => fetch(base + path, {
    method,
    headers: user ? { Authorization: `Bearer ${jwt.sign({ sessionVersion: user.sessionVersion }, process.env.JWT_SECRET!, { subject: user.id, expiresIn: "2m" })}` } : {},
  });
  try {
    assert.equal((await call("GET", customerPath)).status, 401);
    assert.equal((await call("GET", adminPath, customer)).status, 403);
    for (const [method, suffix] of [["GET", ""], ["POST", ""], ["GET", `/${id}/assets/model`],
      ["PUT", `/${id}/photos/front`], ["POST", `/${id}/generate`], ["POST", `/${id}/submit`],
      ["POST", `/${id}/regenerate`], ["DELETE", `/${id}`]]) {
      const response = await call(method!, customerPath + suffix, customer);
      assert.equal(response.status, 410);
      assert.equal((await response.json()).message, "This feature was removed");
    }
    for (const [method, suffix] of [["GET", ""], ["GET", `/${id}/assets/model`],
      ...["approve", "reject", "validate", "request-regeneration"].map(action => ["POST", `/${id}/${action}`])]) {
      const response = await call(method!, adminPath + suffix, admin);
      assert.equal(response.status, 410);
      assert.equal((await response.json()).message, "This feature was removed");
    }
    assert.equal(await prisma.vehicle3DSubmission.count(), count);
    if (old) assert.deepEqual(await prisma.vehicle3DSubmission.findUnique({ where: { id } }), old);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
