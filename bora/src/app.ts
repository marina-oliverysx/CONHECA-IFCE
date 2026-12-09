import "./config/env.js";
import express, { Request, Response } from "express";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "./lib/prisma.js";
import { sendLoginEmail } from "./lib/email.js";
import { requireAuth, requireRole, AuthenticatedRequest } from "./middleware/auth.js";
import publicationRoutes from "./routes/publicationRoutes.js";
import adminPublicationRoutes from "./routes/adminPublicationRoutes.js";
import courseRoutes from "./routes/courseRoutes.js";
import adminCourseRoutes from "./routes/adminCourseRoutes.js";
import institutionalPageRoutes from "./routes/institutionalPageRoutes.js";
import adminInstitutionalPageRoutes from "./routes/adminInstitutionalPageRoutes.js";
import galleryRoutes from "./routes/galleryRoutes.js";
import adminGalleryRoutes from "./routes/adminGalleryRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import adminSessionRoutes from "./routes/adminSessionRoutes.js";
import searchRoutes from "./routes/searchRoutes.js";
import { corsPolicy } from "./middleware/cors.js";

const app = express();
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);
app.use(corsPolicy);
app.use(express.json());
if ((process.env.STORAGE_PROVIDER ?? "local") === "local") {
  app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads"), { index: false }));
}
app.use("/search", searchRoutes);

app.get("/health", async (_request: Request, response: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return response.status(200).json({ status: "ok", api: "ok", database: "ok" });
  } catch (error) {
    console.error("Health check database query failed", error);
    return response.status(503).json({ status: "unhealthy", api: "ok", database: "unavailable" });
  }
});

const TOKEN_MINUTES = 10,
      SESSION_DAYS = 7,
      GENERIC_ACCESS_MESSAGE = "Se o e-mail estiver cadastrado, você receberá as instruções para acessar.",
      accessAttempts = new Map<string, { count: number; resetAt: number }>(),
      hashToken = (token: string) => createHash("sha256").update(token).digest("hex"),
      normalizeEmail = (email: string) => email.trim().toLowerCase(),
      validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

function limitAccessRequests(request: Request, response: Response, next: () => void) {
  const key = request.ip ?? "unknown",
        now = Date.now(),
        current = accessAttempts.get(key);

  for (const [ip, attempt] of accessAttempts) {
    if (attempt.resetAt <= now) accessAttempts.delete(ip);
  }

  if (!current || current.resetAt <= now) {
    if (accessAttempts.size >= 10_000) {
      const oldest = [...accessAttempts.entries()].sort((a, b) => a[1].resetAt - b[1].resetAt)[0];
      if (oldest) accessAttempts.delete(oldest[0]);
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

async function issueLoginToken(userId: number, email: string) {
  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + TOKEN_MINUTES * 60_000);

  await prisma.emailLoginToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
  await prisma.emailLoginToken.create({ data: { userId, tokenHash, expiresAt } });
  try {
    await sendLoginEmail(email, rawToken);
  } catch (error) {
    await prisma.emailLoginToken.updateMany({ where: { tokenHash, usedAt: null }, data: { usedAt: new Date() } });
    throw error;
  }
}

app.post("/auth/register", limitAccessRequests, async (request: Request, response: Response) => {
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
    let user = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (!user) user = await prisma.user.create({ data: { name: cleanName, email: cleanEmail, role: "VISITOR" } });
    await issueLoginToken(user.id, user.email);
    return response.status(202).json({ message: GENERIC_ACCESS_MESSAGE });
  } catch (error) {
    console.error("Could not register/request access", error);
    return response.status(202).json({ message: GENERIC_ACCESS_MESSAGE });
  }
});

app.post("/auth/request-access", limitAccessRequests, async (request: Request, response: Response) => {
  const body = request.body;
  if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.email !== "string") {
    return response.status(400).json({ error: "Envie um e-mail válido." });
  }
  const email = normalizeEmail(body.email);
  if (!validEmail(email)) return response.status(400).json({ error: "Informe um e-mail válido." });
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) await issueLoginToken(user.id, user.email);
    return response.status(202).json({ message: GENERIC_ACCESS_MESSAGE });
  } catch (error) {
    console.error("Could not request access", error);
    return response.status(202).json({ message: GENERIC_ACCESS_MESSAGE });
  }
});

app.post("/auth/confirm", async (request: Request, response: Response) => {
  const token = request.body?.token;
  if (typeof token !== "string" || token.length < 20 || token.length > 200) {
    return response.status(400).json({ error: "Token inválido ou expirado." });
  }

  const now = new Date(),
        tokenHash = hashToken(token),
        sessionToken = randomBytes(32).toString("base64url"),
        sessionHash = hashToken(sessionToken),
        sessionExpiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60_000);

  try {
    const session = await prisma.$transaction(async (tx) => {
      const loginToken = await tx.emailLoginToken.findUnique({ where: { tokenHash } });
      if (!loginToken || loginToken.usedAt || loginToken.expiresAt <= now) return null;
      const claimed = await tx.emailLoginToken.updateMany({
        where: { id: loginToken.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) return null;
      return tx.userSession.create({ data: { tokenHash: sessionHash, userId: loginToken.userId, expiresAt: sessionExpiresAt } });
    });
    if (!session) return response.status(401).json({ error: "Token inválido, expirado ou já utilizado." });
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    response.setHeader("Set-Cookie", `session=${sessionToken}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`);
    return response.status(200).json({ message: "Acesso confirmado." });
  } catch (error) {
    console.error("Could not confirm access", error);
    return response.status(500).json({ error: "Não foi possível confirmar o acesso." });
  }
});

app.post("/auth/logout", requireAuth, async (request: AuthenticatedRequest, response: Response) => {
  await prisma.userSession.updateMany({ where: { id: request.authSession!.id, revokedAt: null }, data: { revokedAt: new Date() } });
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader("Set-Cookie", `session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
  return response.status(200).json({ message: "Sessão encerrada." });
});

app.post("/auth/logout-all", requireAuth, async (request: AuthenticatedRequest, response: Response) => {
  await prisma.userSession.updateMany({ where: { userId: request.user!.id, revokedAt: null }, data: { revokedAt: new Date() } });
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader("Set-Cookie", `session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
  return response.status(200).json({ message: "Todas as sessoes foram encerradas." });
});

app.get("/auth/me", requireAuth, (request: AuthenticatedRequest, response: Response) => {
  return response.json({ user: request.user });
});

app.get("/auth/session", requireAuth, (request: AuthenticatedRequest, response: Response) => {
  return response.status(200).json({ user: request.user, session: request.authSession });
});

app.patch("/admin/users/:id/role", requireAuth, requireRole("ADMIN"), async (request: AuthenticatedRequest, response: Response) => {
  const userId = Number(request.params.id);
  if (!Number.isSafeInteger(userId) || userId < 1 || request.body?.role !== "MEMBER") {
    return response.status(400).json({ error: "Informe um usuário válido e role MEMBER." });
  }
  try {
    const updated = await prisma.user.updateMany({ where: { id: userId, role: "VISITOR" }, data: { role: "MEMBER" } });
    if (updated.count !== 1) return response.status(404).json({ error: "Visitante não encontrado." });
    return response.json({ message: "Usuário promovido a MEMBER." });
  } catch (error) {
    console.error("Could not promote user", error);
    return response.status(500).json({ error: "Não foi possível promover o usuário." });
  }
});

app.use("/publications", publicationRoutes);
app.use("/admin/publications", adminPublicationRoutes);
app.use("/courses", courseRoutes);
app.use("/admin/courses", adminCourseRoutes);
app.use("/institutional-pages", institutionalPageRoutes);
app.use("/admin/institutional-pages", adminInstitutionalPageRoutes);
app.use("/gallery", galleryRoutes);
app.use("/admin/gallery", adminGalleryRoutes);
app.use("/chat", chatRoutes);
app.use("/admin", adminSessionRoutes);

app.get("/task", requireAuth, (request: AuthenticatedRequest, response: Response) => {
  return response.status(200).json({ tasks: [{ id: 1, name: "fazer algo", done: false }], user: request.user });
});

app.get("/visitor/area", requireAuth, requireRole("VISITOR"), (_request: AuthenticatedRequest, response: Response) => {
  return response.json({ message: "Área de visitante." });
});

app.get("/member/area", requireAuth, requireRole("MEMBER", "ADMIN"), (_request: AuthenticatedRequest, response: Response) => {
  return response.json({ message: "Área de membro." });
});

app.get("/admin/area", requireAuth, requireRole("ADMIN"), (_request: AuthenticatedRequest, response: Response) => {
  return response.json({ message: "Área administrativa." });
});

export default app;
