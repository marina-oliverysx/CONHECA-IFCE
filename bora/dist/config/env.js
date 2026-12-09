"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateEnvironment = validateEnvironment;
require("dotenv/config");
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function required(name) {
    const value = process.env[name]?.trim();
    if (!value)
        throw new Error(`Missing required environment variable: ${name}`);
    return value;
}
function requireHttpsUrl(name) {
    const value = required(name);
    let parsed;
    try {
        parsed = new URL(value);
    }
    catch {
        throw new Error(`${name} must be a valid HTTPS URL.`);
    }
    if (parsed.protocol !== "https:")
        throw new Error(`${name} must use HTTPS in production.`);
    return value;
}
function validateEnvironment() {
    const nodeEnv = process.env.NODE_ENV ?? "development";
    if (!["development", "test", "production"].includes(nodeEnv)) {
        throw new Error("NODE_ENV must be development, test, or production.");
    }
    process.env.NODE_ENV = nodeEnv;
    const databaseUrl = required("DATABASE_URL");
    if (!/^postgres(?:ql)?:\/\//i.test(databaseUrl))
        throw new Error("DATABASE_URL must be a PostgreSQL URL.");
    const port = Number(process.env.PORT ?? "3000");
    if (!Number.isInteger(port) || port < 1 || port > 65535)
        throw new Error("PORT must be an integer from 1 to 65535.");
    const storageProvider = process.env.STORAGE_PROVIDER ?? (nodeEnv === "production" ? "" : "local");
    if (storageProvider !== "local" && storageProvider !== "s3")
        throw new Error("STORAGE_PROVIDER must be local or s3.");
    if (nodeEnv === "production" && storageProvider !== "s3")
        throw new Error("Production requires STORAGE_PROVIDER=s3 for persistent image storage.");
    if (storageProvider === "s3") {
        required("S3_BUCKET");
        required("S3_REGION");
        required("S3_ACCESS_KEY_ID");
        required("S3_SECRET_ACCESS_KEY");
        requireHttpsUrl("S3_PUBLIC_BASE_URL");
        if (process.env.S3_ENDPOINT)
            requireHttpsUrl("S3_ENDPOINT");
        if (process.env.S3_FORCE_PATH_STYLE && !["true", "false"].includes(process.env.S3_FORCE_PATH_STYLE)) {
            throw new Error("S3_FORCE_PATH_STYLE must be true or false.");
        }
    }
    if (nodeEnv === "production") {
        const directUrl = required("DIRECT_URL");
        if (!/^postgres(?:ql)?:\/\//i.test(directUrl))
            throw new Error("DIRECT_URL must be a PostgreSQL URL for Prisma migrations.");
        const origins = required("CORS_ORIGINS").split(",").map((origin) => origin.trim()).filter(Boolean);
        if (origins.length === 0)
            throw new Error("CORS_ORIGINS must contain at least one HTTPS origin.");
        for (const origin of origins) {
            let parsed;
            try {
                parsed = new URL(origin);
            }
            catch {
                throw new Error("Each CORS_ORIGINS entry must be an origin URL.");
            }
            if (parsed.protocol !== "https:" || parsed.origin !== origin)
                throw new Error("Production CORS_ORIGINS entries must be HTTPS origins without paths.");
        }
        requireHttpsUrl("PUBLIC_BASE_URL");
        required("SENDGRID_API_KEY");
        const adminEmail = required("ADMIN_EMAIL");
        const from = required("AUTH_EMAIL_FROM");
        const replyTo = required("AUTH_EMAIL_REPLY_TO");
        if (!EMAIL_PATTERN.test(adminEmail) || !EMAIL_PATTERN.test(from) || !EMAIL_PATTERN.test(replyTo)) {
            throw new Error("ADMIN_EMAIL, AUTH_EMAIL_FROM, and AUTH_EMAIL_REPLY_TO must be valid email addresses.");
        }
    }
    return { nodeEnv, port, storageProvider };
}
