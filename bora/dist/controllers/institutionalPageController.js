"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listInstitutionalPages = listInstitutionalPages;
exports.getInstitutionalPageBySlug = getInstitutionalPageBySlug;
exports.createInstitutionalPage = createInstitutionalPage;
exports.updateInstitutionalPage = updateInstitutionalPage;
exports.deleteInstitutionalPage = deleteInstitutionalPage;
const client_js_1 = require("../generated/prisma/client.js");
const prisma_js_1 = require("../lib/prisma.js");
function isObjectBody(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function parsePageId(value) {
    if (typeof value !== "string")
        return null;
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}
function isValidSlug(value) {
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}
function isUniqueConstraintError(error) {
    return error instanceof client_js_1.Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
const pageSelect = {
    id: true,
    title: true,
    content: true,
    slug: true,
    createdAt: true,
    updatedat: true,
};
async function listInstitutionalPages(_request, response) {
    try {
        const pages = await prisma_js_1.prisma.paginaInstitucional.findMany({
            orderBy: { title: "asc" },
            select: pageSelect,
        });
        return response.status(200).json({ pages });
    }
    catch (error) {
        console.error("Could not list institutional pages", error);
        return response.status(500).json({ error: "Nao foi possivel listar as paginas." });
    }
}
async function getInstitutionalPageBySlug(request, response) {
    const slug = request.params.slug;
    if (typeof slug !== "string" || !isValidSlug(slug)) {
        return response.status(400).json({ error: "Informe um slug valido." });
    }
    try {
        const page = await prisma_js_1.prisma.paginaInstitucional.findUnique({ where: { slug }, select: pageSelect });
        if (!page)
            return response.status(404).json({ error: "Pagina nao encontrada." });
        return response.status(200).json({ page });
    }
    catch (error) {
        console.error("Could not get institutional page", error);
        return response.status(500).json({ error: "Nao foi possivel consultar a pagina." });
    }
}
async function createInstitutionalPage(request, response) {
    const body = request.body;
    if (!isObjectBody(body))
        return response.status(400).json({ error: "Envie title, content e slug em um objeto JSON." });
    const allowedFields = ["title", "content", "slug"];
    if (Object.keys(body).some((field) => !allowedFields.includes(field))) {
        return response.status(400).json({ error: "Campos permitidos: title, content e slug." });
    }
    const { title, content, slug } = body;
    if (typeof title !== "string" || !title.trim() || title.trim().length > 150) {
        return response.status(400).json({ error: "title deve ter entre 1 e 150 caracteres." });
    }
    if (typeof content !== "string" || !content.trim() || content.trim().length > 20000) {
        return response.status(400).json({ error: "content deve ter entre 1 e 20000 caracteres." });
    }
    if (typeof slug !== "string" || !isValidSlug(slug)) {
        return response.status(400).json({ error: "slug deve conter letras minusculas, numeros e hifens, sem hifen no inicio ou no fim." });
    }
    try {
        const page = await prisma_js_1.prisma.paginaInstitucional.create({
            data: { title: title.trim(), content: content.trim(), slug },
            select: pageSelect,
        });
        return response.status(201).json({ page });
    }
    catch (error) {
        if (isUniqueConstraintError(error))
            return response.status(409).json({ error: "Esse slug ja esta em uso." });
        console.error("Could not create institutional page", error);
        return response.status(500).json({ error: "Nao foi possivel cadastrar a pagina." });
    }
}
async function updateInstitutionalPage(request, response) {
    const id = parsePageId(request.params.id);
    if (id === null)
        return response.status(400).json({ error: "Informe um ID de pagina valido." });
    const body = request.body;
    if (!isObjectBody(body))
        return response.status(400).json({ error: "Envie os campos da pagina em um objeto JSON." });
    const fields = Object.keys(body);
    if (fields.length === 0 || fields.some((field) => !["title", "content", "slug"].includes(field))) {
        return response.status(400).json({ error: "Envie ao menos um campo permitido: title, content ou slug." });
    }
    const data = {};
    if (Object.hasOwn(body, "title")) {
        if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 150) {
            return response.status(400).json({ error: "title deve ter entre 1 e 150 caracteres." });
        }
        data.title = body.title.trim();
    }
    if (Object.hasOwn(body, "content")) {
        if (typeof body.content !== "string" || !body.content.trim() || body.content.trim().length > 20000) {
            return response.status(400).json({ error: "content deve ter entre 1 e 20000 caracteres." });
        }
        data.content = body.content.trim();
    }
    if (Object.hasOwn(body, "slug")) {
        if (typeof body.slug !== "string" || !isValidSlug(body.slug)) {
            return response.status(400).json({ error: "slug deve conter letras minusculas, numeros e hifens, sem hifen no inicio ou no fim." });
        }
        data.slug = body.slug;
    }
    try {
        const result = await prisma_js_1.prisma.paginaInstitucional.updateMany({ where: { id }, data });
        if (result.count === 0)
            return response.status(404).json({ error: "Pagina nao encontrada." });
        const page = await prisma_js_1.prisma.paginaInstitucional.findUnique({ where: { id }, select: pageSelect });
        return response.status(200).json({ page });
    }
    catch (error) {
        if (isUniqueConstraintError(error))
            return response.status(409).json({ error: "Esse slug ja esta em uso." });
        console.error("Could not update institutional page", error);
        return response.status(500).json({ error: "Nao foi possivel atualizar a pagina." });
    }
}
async function deleteInstitutionalPage(request, response) {
    const id = parsePageId(request.params.id);
    if (id === null)
        return response.status(400).json({ error: "Informe um ID de pagina valido." });
    try {
        const result = await prisma_js_1.prisma.paginaInstitucional.deleteMany({ where: { id } });
        if (result.count === 0)
            return response.status(404).json({ error: "Pagina nao encontrada." });
        return response.status(204).send();
    }
    catch (error) {
        console.error("Could not delete institutional page", error);
        return response.status(500).json({ error: "Nao foi possivel remover a pagina." });
    }
}
