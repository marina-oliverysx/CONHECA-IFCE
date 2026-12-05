import { config as loadDotEnv } from "dotenv";
import { randomBytes, createCipheriv } from "node:crypto";
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, open, readdir, rename, rm, stat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadDotEnv({ path: path.join(root, ".env") });

const connectionString = process.env.BACKUP_DATABASE_URL?.trim();
const encryptionKeyText = process.env.BACKUP_ENCRYPTION_KEY;
const retentionDays = 30;
const magic = Buffer.from("BQBDBK1");

function fail(message) {
  console.error(`Database backup: ${message}`);
  process.exitCode = 1;
}

function getConnectionSettings(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("DATABASE_URL is invalid."); }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) throw new Error("A PostgreSQL URL is required.");
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!database) throw new Error("The database name is missing from the PostgreSQL URL.");
  return {
    database,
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

async function removeExpiredBackups(directory, now) {
  const names = await readdir(directory);
  for (const name of names) {
    if (!/^portal-db-backup-\d{8}T\d{6}Z-[a-f0-9]{8}\.dump\.enc$/.test(name)) continue;
    const file = path.join(directory, name);
    const info = await stat(file);
    if (now - info.mtimeMs > retentionDays * 24 * 60 * 60 * 1000) await rm(file, { force: true });
  }
}

async function main() {
  if (!connectionString) throw new Error("Set BACKUP_DATABASE_URL explicitly in the local .env file; the script will not guess which database to back up.");
  if (!/^[a-fA-F0-9]{64}$/.test(encryptionKeyText ?? "")) {
    throw new Error("Set BACKUP_ENCRYPTION_KEY to 64 hexadecimal characters in the local .env file.");
  }

  const settings = getConnectionSettings(connectionString);
  const container = process.env.BACKUP_DOCKER_CONTAINER?.trim();
  let dumpCommand = "pg_dump";
  let dumpArgs = ["--no-password", "--format=custom", "--no-owner", "--no-privileges"];
  if (container) {
    if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(container) || !["localhost", "127.0.0.1"].includes(settings.env.PGHOST) || !/(?:^|[-_])test$/i.test(settings.database)) {
      throw new Error("Docker dump mode is restricted to a local database whose name ends in -test or _test.");
    }
    dumpCommand = "docker";
    dumpArgs = ["exec", container, "pg_dump", "--no-password", "--format=custom", "--no-owner", "--no-privileges", "-U", settings.env.PGUSER, "-d", settings.database];
  }
  const key = Buffer.from(encryptionKeyText, "hex");
  const directory = path.resolve(process.env.BACKUP_DIRECTORY?.trim() || path.join(homedir(), "BoraQueBoraBackups"));
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const suffix = randomBytes(4).toString("hex");
  const fileName = `portal-db-backup-${stamp}-${suffix}.dump.enc`;
  const finalPath = path.join(directory, fileName);
  const temporaryPath = path.join(directory, `.${fileName}.partial`);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  let child;
  let handle;

  await mkdir(directory, { recursive: true, mode: 0o700 });
  try {
    handle = await open(temporaryPath, "wx", 0o600);
    await handle.write(Buffer.concat([magic, iv]));
    await handle.close();
    handle = undefined;
    const output = createWriteStream(temporaryPath, { flags: "a", mode: 0o600 });
    child = spawn(dumpCommand, dumpArgs, {
      env: settings.env,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
    const closed = new Promise((resolve) => {
      child.once("error", (error) => resolve({ error }));
      child.once("close", (exitCode) => resolve({ exitCode }));
    });
    await pipeline(child.stdout, cipher, output);
    const result = await closed;
    if (result.error) {
      if (result.error.code === "ENOENT") throw new Error(`${dumpCommand} was not found. Install PostgreSQL command-line tools and add pg_dump to PATH.`);
      throw new Error("Could not start the PostgreSQL backup command.");
    }
    if (result.exitCode !== 0) throw new Error("pg_dump could not complete; check the connection and PostgreSQL client tools.");
    const appendHandle = await open(temporaryPath, "a");
    await appendHandle.write(cipher.getAuthTag());
    await appendHandle.sync();
    await appendHandle.close();
    await rename(temporaryPath, finalPath);
    await removeExpiredBackups(directory, Date.now());
    const info = await stat(finalPath);
    console.log(`Encrypted database backup created (${(info.size / 1024 / 1024).toFixed(2)} MiB).`);
  } catch (error) {
    child?.kill();
    await handle?.close().catch(() => {});
    await rm(temporaryPath, { force: true }).catch(() => {});
    throw error;
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : "Unexpected backup failure."));
