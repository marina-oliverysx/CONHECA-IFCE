"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listChatMessages = listChatMessages;
exports.sendChatMessage = sendChatMessage;
exports.removeChatMessage = removeChatMessage;
const prisma_js_1 = require("../lib/prisma.js");
const MAX_MESSAGE_LENGTH = 2000;
const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;
async function listChatMessages(request, response) {
    const rawLimit = request.query.limit;
    const limit = rawLimit === undefined ? DEFAULT_PAGE_SIZE : Number(rawLimit);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
        return response.status(400).json({ error: "limit deve ser um numero inteiro entre 1 e 100." });
    }
    try {
        const records = await prisma_js_1.prisma.chatMensagen.findMany({
            take: limit,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            select: {
                id: true,
                content: true,
                status: true,
                createdAt: true,
                autor: { select: { id: true, name: true, role: true } },
            },
        });
        const messages = records.map((message) => message.status === "REMOVED"
            ? { ...message, content: "[Mensagem removida]" }
            : message);
        return response.status(200).json({ messages });
    }
    catch (error) {
        console.error("Could not list chat messages", error);
        return response.status(500).json({ error: "Nao foi possivel listar as mensagens." });
    }
}
async function sendChatMessage(request, response) {
    const body = request.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return response.status(400).json({ error: "Envie content em um objeto JSON." });
    }
    const content = body.content;
    if (typeof content !== "string" || !content.trim() || content.trim().length > MAX_MESSAGE_LENGTH) {
        return response.status(400).json({ error: "content deve ter entre 1 e 2000 caracteres." });
    }
    try {
        const message = await prisma_js_1.prisma.chatMensagen.create({
            data: { content: content.trim(), autorID: request.user.id },
            select: {
                id: true,
                content: true,
                status: true,
                createdAt: true,
                autor: { select: { id: true, name: true, role: true } },
            },
        });
        return response.status(201).json({ message });
    }
    catch (error) {
        console.error("Could not send chat message", error);
        return response.status(500).json({ error: "Nao foi possivel enviar a mensagem." });
    }
}
async function removeChatMessage(request, response) {
    const id = Number(request.params.id);
    if (!Number.isSafeInteger(id) || id < 1)
        return response.status(400).json({ error: "Informe um ID de mensagem valido." });
    const user = request.user;
    try {
        const result = await prisma_js_1.prisma.chatMensagen.updateMany({
            where: {
                id,
                status: "ACTIVE",
                ...(user.role === "ADMIN" ? {} : { autorID: user.id }),
            },
            data: { status: "REMOVED", content: "" },
        });
        if (result.count === 0)
            return response.status(404).json({ error: "Mensagem nao encontrada ou voce nao pode remove-la." });
        return response.status(200).json({ message: "Mensagem removida." });
    }
    catch (error) {
        console.error("Could not remove chat message", error);
        return response.status(500).json({ error: "Nao foi possivel remover a mensagem." });
    }
}
