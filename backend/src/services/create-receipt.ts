import { createHash } from "node:crypto";
import type { Prisma } from "../generated/prisma/client.js";

export class CreateReceiptError extends Error {
  constructor(public status: 400 | 409, message: string) {
    super(message);
  }
}

export function readCreateKey(value: string | undefined) {
  if (value !== undefined && !/^[A-Za-z0-9._~-]{1,128}$/.test(value)) {
    throw new CreateReceiptError(400, "Invalid Idempotency-Key.");
  }
  return value;
}

type Operation = "parts-order" | "tow-request" | "mechanic-request" | "part-inquiry" | "garage-car";

export async function createOnce(
  tx: Prisma.TransactionClient,
  actorId: string,
  operation: Operation,
  key: string | undefined,
  input: unknown,
  create: () => Promise<string>,
) {
  if (key === undefined) return create();
  const canonical = JSON.stringify(input ?? null, (_key, value) => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(name => [name, value[name]]));
  });
  const fingerprint = createHash("sha256").update(canonical).digest("hex");
  const receipt = { actorId, operation, key };

  // A concurrent insert waits for the creator's transaction. The next statement sees the committed receipt.
  const claimed = await tx.$executeRaw`
    INSERT INTO "CreateReceipt" ("actorId", "operation", "key", "fingerprint")
    VALUES (${actorId}, ${operation}, ${key}, ${fingerprint})
    ON CONFLICT ("actorId", "operation", "key") DO NOTHING`;
  const where = { actorId_operation_key: receipt };
  if (!claimed) {
    const saved = await tx.createReceipt.findUniqueOrThrow({ where });
    if (saved.fingerprint !== fingerprint) {
      throw new CreateReceiptError(409, "This Idempotency-Key was already used with a different request.");
    }
    if (!saved.resourceId) throw new Error("The create receipt is incomplete.");
    return saved.resourceId;
  }

  const resourceId = await create();
  await tx.createReceipt.update({ where, data: { resourceId } });
  return resourceId;
}
