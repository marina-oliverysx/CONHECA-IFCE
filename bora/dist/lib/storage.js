"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.storeGalleryImage = storeGalleryImage;
exports.deleteStoredImage = deleteStoredImage;
exports.isStoredImageAvailable = isStoredImageAvailable;
const node_crypto_1 = require("node:crypto");
const promises_1 = require("node:fs/promises");
const node_path_1 = __importDefault(require("node:path"));
const client_s3_1 = require("@aws-sdk/client-s3");
const localDirectory = node_path_1.default.resolve(process.cwd(), "uploads", "gallery");
let s3Client;
function provider() { return process.env.STORAGE_PROVIDER ?? (process.env.NODE_ENV === "production" ? "s3" : "local"); }
function s3() {
    if (!s3Client) {
        s3Client = new client_s3_1.S3Client({
            region: process.env.S3_REGION,
            ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT } : {}),
            forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
            credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY },
        });
    }
    return s3Client;
}
function publicBaseUrl() { return process.env.S3_PUBLIC_BASE_URL.replace(/\/$/, ""); }
async function storeGalleryImage(buffer, contentType, extension) {
    const filename = `${(0, node_crypto_1.randomUUID)()}${extension}`;
    if (provider() === "local") {
        await (0, promises_1.mkdir)(localDirectory, { recursive: true });
        await (0, promises_1.writeFile)(node_path_1.default.join(localDirectory, filename), buffer, { flag: "wx" });
        return `/uploads/gallery/${filename}`;
    }
    const key = `gallery/${filename}`;
    await s3().send(new client_s3_1.PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: buffer, ContentType: contentType }));
    return `${publicBaseUrl()}/${key}`;
}
async function deleteStoredImage(url) {
    if (provider() === "local") {
        const filename = node_path_1.default.basename(url);
        if (url.startsWith("/uploads/gallery/") && filename)
            await (0, promises_1.unlink)(node_path_1.default.join(localDirectory, filename)).catch(() => undefined);
        return;
    }
    const prefix = `${publicBaseUrl()}/gallery/`;
    if (!url.startsWith(prefix))
        return;
    await s3().send(new client_s3_1.DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: `gallery/${node_path_1.default.basename(url)}` }));
}
async function isStoredImageAvailable(url) {
    if (provider() === "local") {
        const filename = node_path_1.default.basename(url);
        if (!url.startsWith("/uploads/gallery/") || !filename)
            return false;
        try {
            await (0, promises_1.access)(node_path_1.default.join(localDirectory, filename));
            return true;
        }
        catch {
            return false;
        }
    }
    const prefix = `${publicBaseUrl()}/gallery/`;
    if (!url.startsWith(prefix))
        return false;
    try {
        await s3().send(new client_s3_1.HeadObjectCommand({ Bucket: process.env.S3_BUCKET, Key: `gallery/${node_path_1.default.basename(url)}` }));
        return true;
    }
    catch {
        return false;
    }
}
