"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAuth = requireAuth;
exports.requireRole = requireRole;
const node_crypto_1 = require("node:crypto");
const prisma_js_1 = require("../lib/prisma.js");
const hashToken = (token) => (0, node_crypto_1.createHash)("sha256").update(token).digest("hex");
async function requireAuth(request, response, next) {
    const cookie = request.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith("session=")), token = cookie?.slice("session=".length);
    if (!token)
        return response.status(401).json({ error: "Autenticação necessária." });
    try {
        const session = await prisma_js_1.prisma.userSession.findFirst({
            where: { tokenHash: hashToken(token), revokedAt: null, expiresAt: { gt: new Date() } },
            select: { id: true, expiresAt: true, user: { select: { id: true, name: true, email: true, role: true } } },
        });
        if (!session)
            return response.status(401).json({ error: "Sessão inválida ou expirada." });
        request.user = session.user;
        request.authSession = { id: session.id, expiresAt: session.expiresAt };
        return next();
    }
    catch (error) {
        console.error("Could not authenticate request", error);
        return response.status(500).json({ error: "Não foi possível verificar a sessão." });
    }
}
function requireRole(...roles) {
    return (request, response, next) => {
        if (!request.user || !roles.includes(request.user.role)) {
            return response.status(403).json({ error: "Você não tem permissão para esta operação." });
        }
        return next();
    };
}
