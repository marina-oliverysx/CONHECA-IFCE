"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("./config/env.js");
const express_1 = __importDefault(require("express"));
const node_path_1 = __importDefault(require("node:path"));
const node_crypto_1 = require("node:crypto");
const prisma_js_1 = require("./lib/prisma.js");
const email_js_1 = require("./lib/email.js");
const auth_js_1 = require("./middleware/auth.js");
const publicationRoutes_js_1 = __importDefault(require("./routes/publicationRoutes.js"));
const adminPublicationRoutes_js_1 = __importDefault(require("./routes/adminPublicationRoutes.js"));
const courseRoutes_js_1 = __importDefault(require("./routes/courseRoutes.js"));
const adminCourseRoutes_js_1 = __importDefault(require("./routes/adminCourseRoutes.js"));
const institutionalPageRoutes_js_1 = __importDefault(require("./routes/institutionalPageRoutes.js"));
const adminInstitutionalPageRoutes_js_1 = __importDefault(require("./routes/adminInstitutionalPageRoutes.js"));
const galleryRoutes_js_1 = __importDefault(require("./routes/galleryRoutes.js"));
const adminGalleryRoutes_js_1 = __importDefault(require("./routes/adminGalleryRoutes.js"));
const chatRoutes_js_1 = __importDefault(require("./routes/chatRoutes.js"));
const adminSessionRoutes_js_1 = __importDefault(require("./routes/adminSessionRoutes.js"));
const searchRoutes_js_1 = __importDefault(require("./routes/searchRoutes.js"));
const cors_js_1 = require("./middleware/cors.js");
const app = (0, express_1.default)();
if (process.env.NODE_ENV === "production")
    app.set("trust proxy", 1);
app.use(cors_js_1.corsPolicy);
app.use(express_1.default.json());
if ((process.env.STORAGE_PROVIDER ?? "local") === "local") {
    app.use("/uploads", express_1.default.static(node_path_1.default.resolve(process.cwd(), "uploads"), { index: false }));
}
app.use("/search", searchRoutes_js_1.default);
app.get("/health", async (_request, response) => {
    try {
        await prisma_js_1.prisma.$queryRaw `SELECT 1`;
        return response.status(200).json({ status: "ok", api: "ok", database: "ok" });
    }
    catch (error) {
        console.error("Health check database query failed", error);
        return response.status(503).json({ status: "unhealthy", api: "ok", database: "unavailable" });
    }
});
const TOKEN_MINUTES = 10, SESSION_DAYS = 7, GENERIC_ACCESS_MESSAGE = "Se o e-mail estiver cadastrado, você receberá as instruções para acessar.", accessAttempts = new Map(), hashToken = (token) => (0, node_crypto_1.createHash)("sha256").update(token).digest("hex"), normalizeEmail = (email) => email.trim().toLowerCase(), validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
function limitAccessRequests(request, response, next) {
    const key = request.ip ?? "unknown", now = Date.now(), current = accessAttempts.get(key);
    for (const [ip, attempt] of accessAttempts) {
        if (attempt.resetAt <= now)
            accessAttempts.delete(ip);
    }
    if (!current || current.resetAt <= now) {
        if (accessAttempts.size >= 10_000) {
            const oldest = [...accessAttempts.entries()].sort((a, b) => a[1].resetAt - b[1].resetAt)[0];
            if (oldest)
                accessAttempts.delete(oldest[0]);
        }
        accessAttempts.set(key, { count: 1, resetAt: now + 15 * 60_000 });
        return next();
    }
    if (current.count >= 5) {
        return response.status(429).json({ error: "Muitas tentativas. Aguarde alguns minutos." });
    }
    current.count += 1;
    return next();
}
async function issueLoginToken(userId, email) {
    const rawToken = (0, node_crypto_1.randomBytes)(32).toString("base64url");
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + TOKEN_MINUTES * 60_000);
    await prisma_js_1.prisma.emailLoginToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
    await prisma_js_1.prisma.emailLoginToken.create({ data: { userId, tokenHash, expiresAt } });
    try {
        await (0, email_js_1.sendLoginEmail)(email, rawToken);
    }
    catch (error) {
        await prisma_js_1.prisma.emailLoginToken.updateMany({ where: { tokenHash, usedAt: null }, data: { usedAt: new Date() } });
        throw error;
    }
}
app.post("/auth/register", limitAccessRequests, async (request, response) => {
    const body = request.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return response.status(400).json({ error: "Envie um objeto JSON com nome e e-mail." });
    }
    const { name, email } = body;
    if (typeof name !== "string" || typeof email !== "string") {
        return response.status(400).json({ error: "Nome e e-mail devem ser textos." });
    }
    const cleanName = name.trim();
    const cleanEmail = normalizeEmail(email);
    if (!cleanName || !validEmail(cleanEmail)) {
        return response.status(400).json({ error: "Informe um nome e um e-mail válido." });
    }
    try {
        let user = await prisma_js_1.prisma.user.findUnique({ where: { email: cleanEmail } });
        if (!user)
            user = await prisma_js_1.prisma.user.create({ data: { name: cleanName, email: cleanEmail, role: "VISITOR" } });
        await issueLoginToken(user.id, user.email);
        return response.status(202).json({ message: GENERIC_ACCESS_MESSAGE });
    }
    catch (error) {
        console.error("Could not register/request access", error);
        return response.status(202).json({ message: GENERIC_ACCESS_MESSAGE });
    }
});
app.post("/auth/request-access", limitAccessRequests, async (request, response) => {
    const body = request.body;
    if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.email !== "string") {
        return response.status(400).json({ error: "Envie um e-mail válido." });
    }
    const email = normalizeEmail(body.email);
    if (!validEmail(email))
        return response.status(400).json({ error: "Informe um e-mail válido." });
    try {
        const user = await prisma_js_1.prisma.user.findUnique({ where: { email } });
        if (user)
            await issueLoginToken(user.id, user.email);
        return response.status(202).json({ message: GENERIC_ACCESS_MESSAGE });
    }
    catch (error) {
        console.error("Could not request access", error);
        return response.status(202).json({ message: GENERIC_ACCESS_MESSAGE });
    }
});
app.post("/auth/confirm", async (request, response) => {
    const token = request.body?.token;
    if (typeof token !== "string" || token.length < 20 || token.length > 200) {
        return response.status(400).json({ error: "Token inválido ou expirado." });
    }
    const now = new Date(), tokenHash = hashToken(token), sessionToken = (0, node_crypto_1.randomBytes)(32).toString("base64url"), sessionHash = hashToken(sessionToken), sessionExpiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60_000);
    try {
        const session = await prisma_js_1.prisma.$transaction(async (tx) => {
            const loginToken = await tx.emailLoginToken.findUnique({ where: { tokenHash } });
            if (!loginToken || loginToken.usedAt || loginToken.expiresAt <= now)
                return null;
            const claimed = await tx.emailLoginToken.updateMany({
                where: { id: loginToken.id, usedAt: null, expiresAt: { gt: now } },
                data: { usedAt: now },
            });
            if (claimed.count !== 1)
                return null;
            return tx.userSession.create({ data: { tokenHash: sessionHash, userId: loginToken.userId, expiresAt: sessionExpiresAt } });
        });
        if (!session)
            return response.status(401).json({ error: "Token inválido, expirado ou já utilizado." });
        const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
        response.setHeader("Set-Cookie", `session=${sessionToken}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`);
        return response.status(200).json({ message: "Acesso confirmado." });
    }
    catch (error) {
        console.error("Could not confirm access", error);
        return response.status(500).json({ error: "Não foi possível confirmar o acesso." });
    }
});
app.post("/auth/logout", auth_js_1.requireAuth, async (request, response) => {
    await prisma_js_1.prisma.userSession.updateMany({ where: { id: request.authSession.id, revokedAt: null }, data: { revokedAt: new Date() } });
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    response.setHeader("Set-Cookie", `session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
    return response.status(200).json({ message: "Sessão encerrada." });
});
app.post("/auth/logout-all", auth_js_1.requireAuth, async (request, response) => {
    await prisma_js_1.prisma.userSession.updateMany({ where: { userId: request.user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    response.setHeader("Set-Cookie", `session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
    return response.status(200).json({ message: "Todas as sessoes foram encerradas." });
});
app.get("/auth/me", auth_js_1.requireAuth, (request, response) => {
    return response.json({ user: request.user });
});
app.get("/auth/session", auth_js_1.requireAuth, (request, response) => {
    return response.status(200).json({ user: request.user, session: request.authSession });
});
app.patch("/admin/users/:id/role", auth_js_1.requireAuth, (0, auth_js_1.requireRole)("ADMIN"), async (request, response) => {
    const userId = Number(request.params.id);
    if (!Number.isSafeInteger(userId) || userId < 1 || request.body?.role !== "MEMBER") {
        return response.status(400).json({ error: "Informe um usuário válido e role MEMBER." });
    }
    try {
        const updated = await prisma_js_1.prisma.user.updateMany({ where: { id: userId, role: "VISITOR" }, data: { role: "MEMBER" } });
        if (updated.count !== 1)
            return response.status(404).json({ error: "Visitante não encontrado." });
        return response.json({ message: "Usuário promovido a MEMBER." });
    }
    catch (error) {
        console.error("Could not promote user", error);
        return response.status(500).json({ error: "Não foi possível promover o usuário." });
    }
});
app.use("/publications", publicationRoutes_js_1.default);
app.use("/admin/publications", adminPublicationRoutes_js_1.default);
app.use("/courses", courseRoutes_js_1.default);
app.use("/admin/courses", adminCourseRoutes_js_1.default);
app.use("/institutional-pages", institutionalPageRoutes_js_1.default);
app.use("/admin/institutional-pages", adminInstitutionalPageRoutes_js_1.default);
app.use("/gallery", galleryRoutes_js_1.default);
app.use("/admin/gallery", adminGalleryRoutes_js_1.default);
app.use("/chat", chatRoutes_js_1.default);
app.use("/admin", adminSessionRoutes_js_1.default);
app.get("/task", auth_js_1.requireAuth, (request, response) => {
    return response.status(200).json({ tasks: [{ id: 1, name: "fazer algo", done: false }], user: request.user });
});
app.get("/visitor/area", auth_js_1.requireAuth, (0, auth_js_1.requireRole)("VISITOR"), (_request, response) => {
    return response.json({ message: "Área de visitante." });
});
app.get("/member/area", auth_js_1.requireAuth, (0, auth_js_1.requireRole)("MEMBER", "ADMIN"), (_request, response) => {
    return response.json({ message: "Área de membro." });
});
app.get("/admin/area", auth_js_1.requireAuth, (0, auth_js_1.requireRole)("ADMIN"), (_request, response) => {
    return response.json({ message: "Área administrativa." });
});
exports.default = app;
