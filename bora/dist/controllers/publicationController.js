"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listAdminPublications = listAdminPublications;
exports.listPublishedPublications = listPublishedPublications;
exports.getPublishedPublicationById = getPublishedPublicationById;
exports.createPublicationDraft = createPublicationDraft;
exports.updatePublication = updatePublication;
exports.setPublicationVisibility = setPublicationVisibility;
exports.deletePublication = deletePublication;
const prisma_js_1 = require("../lib/prisma.js");
const storage_js_1 = require("../lib/storage.js");
const PUBLICATION_STATUSES = ["NEWS", "EVENT"];
function isPublicationStatus(value) {
    return typeof value === "string" && PUBLICATION_STATUSES.includes(value);
}
function isObjectBody(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function parsePublicationId(value) {
    if (typeof value !== "string")
        return null;
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}
function isValidImageId(value) {
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
async function imageFileExists(file) {
    return (0, storage_js_1.isStoredImageAvailable)(file);
}
const imageSelect = { id: true, file: true, caption: true, category: true };
const publicPublicationSelect = {
    id: true,
    title: true,
    summary: true,
    category: true,
    status: true,
    timepublished: true,
    imagemId: true,
    createdAt: true,
    updatedat: true,
    imagem: { select: imageSelect },
};
async function listAdminPublications(_request, response) {
    try {
        const publications = await prisma_js_1.prisma.publication.findMany({
            orderBy: [{ updatedat: "desc" }, { createdAt: "desc" }],
            select: { ...publicPublicationSelect, type: true },
        });
        return response.status(200).json({ publications });
    }
    catch (error) {
        console.error("Could not list admin publications", error);
        return response.status(500).json({ error: "Nao foi possivel listar as publicacoes administrativas." });
    }
}
async function listPublishedPublications(request, response) {
    const requestedStatus = request.query.status;
    const requestedCategory = request.query.category;
    if (requestedStatus !== undefined && !isPublicationStatus(requestedStatus)) {
        return response.status(400).json({ error: "O filtro status deve ser NEWS ou EVENT." });
    }
    if (requestedCategory !== undefined && typeof requestedCategory !== "string") {
        return response.status(400).json({ error: "O filtro category deve ser um texto." });
    }
    const category = typeof requestedCategory === "string" ? requestedCategory.trim() : undefined;
    if (category !== undefined && (!category || category.length > 80)) {
        return response.status(400).json({ error: "A categoria deve ter entre 1 e 80 caracteres." });
    }
    try {
        const publications = await prisma_js_1.prisma.publication.findMany({
            where: {
                type: "PUBLISHED",
                ...(requestedStatus ? { status: requestedStatus } : {}),
                ...(category ? { category: { equals: category, mode: "insensitive" } } : {}),
            },
            orderBy: [{ timepublished: "desc" }, { createdAt: "desc" }],
            select: publicPublicationSelect,
        });
        return response.status(200).json({ publications });
    }
    catch (error) {
        console.error("Could not list publications", error);
        return response.status(500).json({ error: "Não foi possível listar as publicações." });
    }
}
async function getPublishedPublicationById(request, response) {
    const id = parsePublicationId(request.params.id);
    if (id === null)
        return response.status(400).json({ error: "Informe um ID de publicação válido." });
    try {
        const publication = await prisma_js_1.prisma.publication.findFirst({
            where: { id, type: "PUBLISHED" },
            select: publicPublicationSelect,
        });
        if (!publication)
            return response.status(404).json({ error: "Publicação não encontrada." });
        return response.status(200).json({ publication });
    }
    catch (error) {
        console.error("Could not get publication", error);
        return response.status(500).json({ error: "Não foi possível consultar a publicação." });
    }
}
async function createPublicationDraft(request, response) {
    const body = request.body;
    if (!isObjectBody(body)) {
        return response.status(400).json({ error: "Envie os dados da publicação em um objeto JSON." });
    }
    const allowedFields = ["title", "summary", "category", "status", "imagemId"];
    if (Object.keys(body).some((field) => !allowedFields.includes(field))) {
        return response.status(400).json({ error: "Campos permitidos: title, summary, category e status." });
    }
    const { title, summary, category, status } = body;
    if (typeof title !== "string" || typeof summary !== "string" || typeof category !== "string") {
        return response.status(400).json({ error: "Título, resumo e categoria são obrigatórios e devem ser textos." });
    }
    const cleanTitle = title.trim();
    const cleanSummary = summary.trim();
    const cleanCategory = category.trim();
    if (!cleanTitle || cleanTitle.length > 150 || !cleanSummary || cleanSummary.length > 2000 || !cleanCategory || cleanCategory.length > 80) {
        return response.status(400).json({ error: "Título (1–150), resumo (1–2000) e categoria (1–80) são obrigatórios." });
    }
    if (!isPublicationStatus(status)) {
        return response.status(400).json({ error: "Informe status NEWS ou EVENT." });
    }
    let imagemId;
    if (Object.hasOwn(body, "imagemId")) {
        if (!isValidImageId(body.imagemId))
            return response.status(400).json({ error: "imagemId deve ser um ID inteiro positivo." });
        const image = await prisma_js_1.prisma.imagemGaleria.findUnique({ where: { id: body.imagemId }, select: { file: true } });
        if (!image || !(await imageFileExists(image.file)))
            return response.status(400).json({ error: "A imagem informada nao existe ou o arquivo nao esta disponivel." });
        imagemId = body.imagemId;
    }
    try {
        const publication = await prisma_js_1.prisma.publication.create({
            data: {
                title: cleanTitle,
                summary: cleanSummary,
                category: cleanCategory,
                status,
                type: "DRAFT",
                timepublished: null,
                ...(imagemId === undefined ? {} : { imagemId }),
            },
            select: {
                id: true,
                title: true,
                summary: true,
                category: true,
                status: true,
                type: true,
                timepublished: true,
                createdAt: true,
                imagem: { select: imageSelect },
            },
        });
        return response.status(201).json({ publication });
    }
    catch (error) {
        console.error("Could not create publication", error);
        return response.status(500).json({ error: "Não foi possível criar a publicação." });
    }
}
async function updatePublication(request, response) {
    const id = parsePublicationId(request.params.id);
    if (id === null)
        return response.status(400).json({ error: "Informe um ID de publicação válido." });
    const body = request.body;
    if (!isObjectBody(body)) {
        return response.status(400).json({ error: "Envie os campos que deseja alterar em um objeto JSON." });
    }
    const allowedFields = ["title", "summary", "category", "status", "imagemId"];
    const fields = Object.keys(body);
    if (fields.length === 0 || fields.some((field) => !allowedFields.includes(field))) {
        return response.status(400).json({ error: "Envie ao menos um campo permitido: title, summary, category ou status." });
    }
    const data = {};
    if (Object.hasOwn(body, "title")) {
        if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 150) {
            return response.status(400).json({ error: "title deve ter entre 1 e 150 caracteres." });
        }
        data.title = body.title.trim();
    }
    if (Object.hasOwn(body, "summary")) {
        if (typeof body.summary !== "string" || !body.summary.trim() || body.summary.trim().length > 2000) {
            return response.status(400).json({ error: "summary deve ter entre 1 e 2000 caracteres." });
        }
        data.summary = body.summary.trim();
    }
    if (Object.hasOwn(body, "category")) {
        if (typeof body.category !== "string" || !body.category.trim() || body.category.trim().length > 80) {
            return response.status(400).json({ error: "category deve ter entre 1 e 80 caracteres." });
        }
        data.category = body.category.trim();
    }
    if (Object.hasOwn(body, "status")) {
        if (!isPublicationStatus(body.status)) {
            return response.status(400).json({ error: "status deve ser NEWS ou EVENT." });
        }
        data.status = body.status;
    }
    if (Object.hasOwn(body, "imagemId")) {
        if (body.imagemId === null) {
            data.imagemId = null;
        }
        else {
            if (!isValidImageId(body.imagemId))
                return response.status(400).json({ error: "imagemId deve ser null ou um ID inteiro positivo." });
            const image = await prisma_js_1.prisma.imagemGaleria.findUnique({ where: { id: body.imagemId }, select: { file: true } });
            if (!image || !(await imageFileExists(image.file)))
                return response.status(400).json({ error: "A imagem informada nao existe ou o arquivo nao esta disponivel." });
            data.imagemId = body.imagemId;
        }
    }
    try {
        const updated = await prisma_js_1.prisma.publication.updateMany({ where: { id }, data });
        if (updated.count !== 1)
            return response.status(404).json({ error: "Publicação não encontrada." });
        const publication = await prisma_js_1.prisma.publication.findUnique({ where: { id }, select: { ...publicPublicationSelect, type: true } });
        return response.status(200).json({ publication });
    }
    catch (error) {
        console.error("Could not update publication", error);
        return response.status(500).json({ error: "Não foi possível atualizar a publicação." });
    }
}
async function setPublicationVisibility(request, response) {
    const id = parsePublicationId(request.params.id);
    if (id === null)
        return response.status(400).json({ error: "Informe um ID de publicação válido." });
    const body = request.body;
    if (!isObjectBody(body) || typeof body.published !== "boolean" || Object.keys(body).length !== 1) {
        return response.status(400).json({ error: "Envie somente published como true ou false." });
    }
    try {
        const existing = await prisma_js_1.prisma.publication.findUnique({
            where: { id },
            select: { title: true, summary: true, category: true, status: true, imagem: { select: imageSelect } },
        });
        if (!existing)
            return response.status(404).json({ error: "Publicacao nao encontrada." });
        if (body.published) {
            if (!existing.title.trim() || existing.title.length > 150 || !existing.summary.trim() || existing.summary.length > 2000 || !existing.category.trim() || existing.category.length > 80 || !isPublicationStatus(existing.status)) {
                return response.status(400).json({ error: "Os dados da publicacao estao incompletos ou invalidos." });
            }
            if (existing.imagem && !(await imageFileExists(existing.imagem.file))) {
                return response.status(400).json({ error: "A imagem vinculada nao esta disponivel; substitua ou remova o vinculo antes de publicar." });
            }
        }
        const updated = await prisma_js_1.prisma.publication.updateMany({
            where: { id },
            data: body.published
                ? { type: "PUBLISHED", timepublished: new Date() }
                : { type: "DRAFT", timepublished: null },
        });
        if (updated.count !== 1)
            return response.status(404).json({ error: "Publicação não encontrada." });
        const publication = await prisma_js_1.prisma.publication.findUnique({
            where: { id },
            select: { id: true, title: true, status: true, type: true, timepublished: true, imagem: { select: imageSelect } },
        });
        return response.status(200).json({ publication });
    }
    catch (error) {
        console.error("Could not change publication visibility", error);
        return response.status(500).json({ error: "Não foi possível alterar a publicação." });
    }
}
async function deletePublication(request, response) {
    const id = parsePublicationId(request.params.id);
    if (id === null)
        return response.status(400).json({ error: "Informe um ID de publicação válido." });
    try {
        const deleted = await prisma_js_1.prisma.publication.deleteMany({ where: { id } });
        if (deleted.count !== 1)
            return response.status(404).json({ error: "Publicação não encontrada." });
        return response.status(204).send();
    }
    catch (error) {
        console.error("Could not delete publication", error);
        return response.status(500).json({ error: "Não foi possível remover a publicação." });
    }
}
