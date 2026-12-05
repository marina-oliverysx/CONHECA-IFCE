import { config as loadDotEnv } from "dotenv";
import { createDecipheriv } from "node:crypto";
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, open, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadDotEnv({ path: path.join(root, ".env") });

const magic = Buffer.from("BQBDBK1");
const headerLength = magic.length + 12;
const tagLength = 16;

function fail(message) {
  console.error(`Database restore: ${message}`);
  process.exitCode = 1;
}

function parseDatabaseUrl(value, variableName) {
  let url;
  try { url = new URL(value); } catch { throw new Error(`${variableName} is invalid.`); }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) throw new Error(`${variableName} must be a PostgreSQL URL.`);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!database) throw new Error(`${variableName} has no database name.`);
  return {
    identity: `${url.hostname}:${url.port || "5432"}/${database}`,
    database,
    username: decodeURIComponent(url.username),
    env: {
      ...process.env,
      PGHOST: url.hostname,
      PGPORT: url.port || "5432",
      PGUSER: decodeURIComponent(url.username),
      PGPASSWORD: decodeURIComponent(url.password),
      PGDATABASE: database,
      PGSSLMODE: url.searchParams.get("sslmode") ?? (url.hostname === "localhost" ? "prefer" : "require"),
      PGCONNECT_TIMEOUT: "15",
    },
  };
}

function runTool(command, args, env, capture = false) {
  return new Promise((resolve, reject) => {
    const container = process.env.BACKUP_DOCKER_CONTAINER?.trim();
    const executable = container ? "docker" : command;
    const effectiveArgs = container
      ? ["exec", container, command, "-U", env.PGUSER, "-d", env.PGDATABASE, ...args]
      : args;
    const child = spawn(executable, effectiveArgs, { env, windowsHide: true, stdio: ["ignore", capture ? "pipe" : "ignore", "ignore"] });
    let output = "";
    if (capture) child.stdout.setEncoding("utf8").on("data", (chunk) => { output += chunk; });
    child.once("error", (error) => reject(error.code === "ENOENT" ? new Error("Install PostgreSQL command-line tools and add psql/pg_restore to PATH.") : new Error("A PostgreSQL restore command could not start.")));
    child.once("close", (code) => code === 0 ? resolve(output.trim()) : reject(new Error("A PostgreSQL restore command failed; the target may be partially restored and should be discarded.")));
  });
}

async function main() {
  const backupPath = process.argv[2];
  const encryptionKeyText = process.env.BACKUP_ENCRYPTION_KEY;
  if (!backupPath) throw new Error("Provide the encrypted backup file path as the first argument.");
  if (!/^[a-fA-F0-9]{64}$/.test(encryptionKeyText ?? "")) throw new Error("BACKUP_ENCRYPTION_KEY must be 64 hexadecimal characters.");
  if (!process.env.BACKUP_RESTORE_DATABASE_URL) throw new Error("Set BACKUP_RESTORE_DATABASE_URL to a new, empty recovery database.");

  const restore = parseDatabaseUrl(process.env.BACKUP_RESTORE_DATABASE_URL, "BACKUP_RESTORE_DATABASE_URL");
  const container = process.env.BACKUP_DOCKER_CONTAINER?.trim();
  if (container && (!/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(container) || !["localhost", "127.0.0.1"].includes(new URL(process.env.BACKUP_RESTORE_DATABASE_URL).hostname) || !/(?:^|[-_])restore-test$/i.test(restore.database))) {
    throw new Error("Docker restore mode is restricted to a local empty database whose name ends in -restore-test or _restore_test.");
  }
  const sourceText = process.env.BACKUP_DATABASE_URL?.trim();
  if (!sourceText) throw new Error("Set BACKUP_DATABASE_URL to the original database so the restore target can be checked against it.");
  const source = parseDatabaseUrl(sourceText, "BACKUP_DATABASE_URL");
  if (source.identity === restore.identity) throw new Error("Refusing to restore over the source database. Choose a separate recovery database.");
  if (container && !/(?:^|[-_])test$/i.test(source.database)) throw new Error("Docker restore mode requires a local source database ending in -test or _test.");

  const backupStats = await stat(backupPath);
  if (backupStats.size <= headerLength + tagLength) throw new Error("The encrypted backup file is incomplete.");
  const file = await open(backupPath, "r");
  const header = Buffer.alloc(headerLength);
  const tag = Buffer.alloc(tagLength);
  await file.read(header, 0, header.length, 0);
  await file.read(tag, 0, tag.length, backupStats.size - tagLength);
  await file.close();
  if (!header.subarray(0, magic.length).equals(magic)) throw new Error("The file is not a supported encrypted backup.");

  const tableCount = Number(await runTool("psql", ["--no-password", "--tuples-only", "--no-align", "--command", "SELECT COUNT(*) FROM pg_tables WHERE schemaname = current_schema()"], restore.env, true));
  if (!Number.isSafeInteger(tableCount) || tableCount !== 0) throw new Error("The recovery database must be empty; no changes were made.");

  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), "bqb-restore-"));
  const temporaryDump = path.join(temporaryDirectory, "restore.dump");
  try {
    const decipher = createDecipheriv("aes-256-gcm", Buffer.from(encryptionKeyText, "hex"), header.subarray(magic.length));
    decipher.setAuthTag(tag);
    await pipeline(
      createReadStream(backupPath, { start: headerLength, end: backupStats.size - tagLength - 1 }),
      decipher,
      createWriteStream(temporaryDump, { flags: "wx", mode: 0o600 }),
    );
    await runTool("pg_restore", ["--list", temporaryDump], restore.env);
    await runTool("pg_restore", ["--exit-on-error", "--no-owner", "--no-privileges", "--no-password", `--dbname=${restore.database}`, temporaryDump], restore.env);
    console.log("Encrypted backup restored into the separate empty recovery database.");
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : "Unexpected restore failure."));
