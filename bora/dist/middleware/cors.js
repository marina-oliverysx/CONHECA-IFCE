"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.corsPolicy = corsPolicy;
const allowedOrigins = (process.env.CORS_ORIGINS ?? "http://localhost:5173,http://localhost:3000")
    .split(",").map((origin) => origin.trim()).filter(Boolean);
function corsPolicy(request, response, next) {
    const origin = request.headers.origin;
    if (origin && !allowedOrigins.includes(origin)) {
        return response.status(403).json({ error: "Origem nao permitida." });
    }
    if (origin) {
        response.setHeader("Access-Control-Allow-Origin", origin);
        response.setHeader("Vary", "Origin");
        response.setHeader("Access-Control-Allow-Credentials", "true");
        response.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
        response.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
    }
    if (request.method === "OPTIONS")
        return response.status(204).end();
    return next();
}
