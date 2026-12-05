import { config as loadDotEnv } from "dotenv";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadDotEnv({ path: path.join(projectRoot, ".env") });
loadDotEnv({ path: path.join(projectRoot, ".env.test"), override: true });

function fail(message) {
  console.error(`Test setup: ${message}`);
  process.exit(1);
}

const testDatabaseUrl = process.env.DATABASE_URL_TEST?.trim();
if (!testDatabaseUrl) {
  fail("Configure DATABASE_URL_TEST in .env.test first. It must point to a separate local database whose name ends in -test or _test.");
}

let testUrl;
try { testUrl = new URL(testDatabaseUrl); }
catch { fail("DATABASE_URL_TEST must be a valid PostgreSQL URL."); }
if (!["postgres:", "postgresql:"].includes(testUrl.protocol)) {
  fail("DATABASE_URL_TEST must use PostgreSQL.");
}

const testDatabaseName = decodeURIComponent(testUrl.pathname.replace(/^\//, ""));
if (!/(?:^|[-_])test$/i.test(testDatabaseName)) {
  fail("Refusing to run against a database not ending in -test or _test.");
}

if (process.env.DATABASE_URL) {
  try {
    const mainUrl = new URL(process.env.DATABASE_URL);
    const mainName = decodeURIComponent(mainUrl.pathname.replace(/^\//, ""));
    if (mainUrl.host === testUrl.host && mainName === testDatabaseName) {
      fail("DATABASE_URL_TEST points to the same database as DATABASE_URL.");
    }
  } catch (error) {
    if (error instanceof TypeError) fail("DATABASE_URL must be a valid PostgreSQL URL before running tests.");
    throw error;
  }
}

const env = {
  ...process.env,
  NODE_ENV: "test",
  DATABASE_URL: testDatabaseUrl,
  DIRECT_URL: testDatabaseUrl,
  STORAGE_PROVIDER: "local",
  RATE_LIMIT_SECRET: "test-only-rate-limit-secret-not-for-production",
  PORT: "3001",
};

function run(args) {
  const result = spawnSync(process.execPath, args, {
    cwd: projectRoot,
    env,
    stdio: "inherit",
    windowsHide: true,
  });
  if (result.error) fail(`Could not start ${path.basename(args[0])}: ${result.error.message}`);
  if (result.status !== 0) process.exit(result.status ?? 1);
}

console.log(`Using isolated test database: ${testDatabaseName}`);
run(["node_modules/prisma/build/index.js", "migrate", "deploy"]);
run(["--import", "tsx", "--test", "tests/integration.test.mjs"]);
