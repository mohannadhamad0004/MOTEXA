
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { PrismaClient } from "./generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing from .env");
}

const effectiveName = new pg.Client({ connectionString }).database;
if (effectiveName === "motexa_dev") {
  throw new Error("This merge-prep backend requires motexa_prep. Use the pre-removal backend with motexa_dev.");
}

const testEntry = process.argv.slice(1).some(arg => /(?:^|[\\/])[^\\/]+\.test\.[cm]?[jt]s$/i.test(arg));
if (testEntry || process.env.NODE_TEST_CONTEXT || process.env.NODE_ENV === "test" || process.env.MOTEXA_TEST_RUN) {
  const name = decodeURIComponent(new URL(connectionString).pathname.slice(1));
  if (process.env.NODE_ENV !== "test" || process.env.MOTEXA_TEST_RUN !== "1" ||
      !/^[a-z0-9_]+_test$/.test(name) || effectiveName !== name) {
    throw new Error("Backend tests require an isolated *_test database. Run with npm test.");
  }
}
const adapter = new PrismaPg({ connectionString });

export const prisma = new PrismaClient({
  adapter,
});
