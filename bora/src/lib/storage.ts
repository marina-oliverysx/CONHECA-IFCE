import { randomUUID } from "node:crypto";
import { mkdir, access, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const localDirectory = path.resolve(process.cwd(), "uploads", "gallery");
let s3Client: S3Client | undefined;
function provider() { return process.env.STORAGE_PROVIDER ?? (process.env.NODE_ENV === "production" ? "s3" : "local"); }
function s3() {
  if (!s3Client) {
    s3Client = new S3Client({
      region: process.env.S3_REGION!,
      ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT } : {}),
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! },
    });
  }
  return s3Client;
}
function publicBaseUrl() { return process.env.S3_PUBLIC_BASE_URL!.replace(/\/$/, ""); }

export async function storeGalleryImage(buffer: Buffer, contentType: string, extension: string): Promise<string> {
  const filename = `${randomUUID()}${extension}`;
  if (provider() === "local") {
    await mkdir(localDirectory, { recursive: true });
    await writeFile(path.join(localDirectory, filename), buffer, { flag: "wx" });
    return `/uploads/gallery/${filename}`;
  }
  const key = `gallery/${filename}`;
  await s3().send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET!, Key: key, Body: buffer, ContentType: contentType }));
  return `${publicBaseUrl()}/${key}`;
}

export async function deleteStoredImage(url: string): Promise<void> {
  if (provider() === "local") {
    const filename = path.basename(url);
    if (url.startsWith("/uploads/gallery/") && filename) await unlink(path.join(localDirectory, filename)).catch(() => undefined);
    return;
  }
  const prefix = `${publicBaseUrl()}/gallery/`;
  if (!url.startsWith(prefix)) return;
  await s3().send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET!, Key: `gallery/${path.basename(url)}` }));
}

export async function isStoredImageAvailable(url: string): Promise<boolean> {
  if (provider() === "local") {
    const filename = path.basename(url);
    if (!url.startsWith("/uploads/gallery/") || !filename) return false;
    try { await access(path.join(localDirectory, filename)); return true; } catch { return false; }
  }
  const prefix = `${publicBaseUrl()}/gallery/`;
  if (!url.startsWith(prefix)) return false;
  try {
    await s3().send(new HeadObjectCommand({ Bucket: process.env.S3_BUCKET!, Key: `gallery/${path.basename(url)}` }));
    return true;
  } catch { return false; }
}
