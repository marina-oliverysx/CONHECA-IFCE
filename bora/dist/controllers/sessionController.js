"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listUserSessions = listUserSessions;
exports.revokeUserSession = revokeUserSession;
const prisma_js_1 = require("../lib/prisma.js");
function parsePositiveId(value) {
    if (typeof value !== "string")
        return null;
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}
async function listUserSessions(request, response) {
    const userId = parsePositiveId(request.params.userId);
    if (userId === null)
        return response.status(400).json({ error: "Informe um ID de usuario valido." });
    try {
        const user = await prisma_js_1.prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true } });
        if (!user)
            return response.status(404).json({ error: "Usuario nao encontrado." });
        const now = new Date();
        const records = await prisma_js_1.prisma.userSession.findMany({
            where: { userId },
            orderBy: { createdAt: "desc" },
            select: { id: true, createdAt: true, expiresAt: true, revokedAt: true },
        });
        const sessions = records.map((session) => ({
            ...session,
            status: session.revokedAt ? "REVOKED" : session.expiresAt <= now ? "EXPIRED" : "ACTIVE",
        }));
        return response.status(200).json({ user, sessions });
    }
    catch (error) {
        console.error("Could not list user sessions", error);
        return response.status(500).json({ error: "Nao foi possivel listar as sessoes." });
    }
}
async function revokeUserSession(request, response) {
    const sessionId = parsePositiveId(request.params.sessionId);
    if (sessionId === null)
        return response.status(400).json({ error: "Informe um ID de sessao valido." });
    try {
        const result = await prisma_js_1.prisma.userSession.updateMany({
            where: { id: sessionId, revokedAt: null, expiresAt: { gt: new Date() } },
            data: { revokedAt: new Date() },
        });
        if (result.count === 0)
            return response.status(404).json({ error: "Sessao ativa nao encontrada." });
        return response.status(200).json({ message: "Sessao revogada." });
    }
    catch (error) {
        console.error("Could not revoke user session", error);
        return response.status(500).json({ error: "Nao foi possivel revogar a sessao." });
    }
}
