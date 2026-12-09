"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchPublicContent = searchPublicContent;
const prisma_js_1 = require("../lib/prisma.js");
const KINDS = ["COURSE", "EVENT", "NEWS", "PAGE"];
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
function isKind(value) {
    return typeof value === "string" && KINDS.includes(value);
}
function isStringParam(value) {
    return value === undefined || typeof value === "string";
}
async function searchPublicContent(request, response) {
    const allowedParameters = ["q", "kind", "category", "page", "limit"];
    if (Object.keys(request.query).some((parameter) => !allowedParameters.includes(parameter))) {
        return response.status(400).json({ error: "Parametros permitidos: q, kind, category, page e limit." });
    }
    const { q, kind, category, page: rawPage, limit: rawLimit } = request.query;
    if (!isStringParam(q) || !q?.trim() || q.trim().length < 2 || q.trim().length > 100) {
        return response.status(400).json({ error: "q deve conter entre 2 e 100 caracteres." });
    }
    if (!isStringParam(kind) || (kind !== undefined && !isKind(kind))) {
        return response.status(400).json({ error: "kind deve ser COURSE, EVENT, NEWS ou PAGE." });
    }
    if (!isStringParam(category) || (category !== undefined && (!category.trim() || category.trim().length > 80))) {
        return response.status(400).json({ error: "category deve conter entre 1 e 80 caracteres." });
    }
    if (!isStringParam(rawPage) || !isStringParam(rawLimit)) {
        return response.status(400).json({ error: "page e limit devem aparecer uma unica vez e conter um valor." });
    }
    if (category !== undefined && kind !== undefined && kind !== "EVENT" && kind !== "NEWS") {
        return response.status(400).json({ error: "category so pode ser usado com kind NEWS ou EVENT." });
    }
    const page = rawPage === undefined ? 1 : Number(rawPage);
    const limit = rawLimit === undefined ? DEFAULT_LIMIT : Number(rawLimit);
    if (!Number.isSafeInteger(page) || page < 1 || page > 10_000) {
        return response.status(400).json({ error: "page deve ser um inteiro entre 1 e 10000." });
    }
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
        return response.status(400).json({ error: "limit deve ser um inteiro entre 1 e 50." });
    }
    const query = q.trim();
    const categoryFilter = category?.trim();
    const selectedKinds = kind ? [kind] : [...KINDS];
    const courseWhere = { OR: [
            { name: { contains: query, mode: "insensitive" } },
            { type: { contains: query, mode: "insensitive" } },
            { modality: { contains: query, mode: "insensitive" } },
        ] };
    const pageWhere = { OR: [
            { title: { contains: query, mode: "insensitive" } },
            { content: { contains: query, mode: "insensitive" } },
            { slug: { contains: query, mode: "insensitive" } },
        ] };
    const publicationWhere = (status) => ({
        type: "PUBLISHED",
        status,
        ...(categoryFilter ? { category: { equals: categoryFilter, mode: "insensitive" } } : {}),
        OR: [
            { title: { contains: query, mode: "insensitive" } },
            { summary: { contains: query, mode: "insensitive" } },
            { category: { contains: query, mode: "insensitive" } },
        ],
    });
    try {
        const counts = { COURSE: 0, EVENT: 0, NEWS: 0, PAGE: 0 };
        const countJobs = selectedKinds.map(async (selected) => {
            if (selected === "COURSE")
                counts.COURSE = await prisma_js_1.prisma.curso.count({ where: courseWhere });
            if (selected === "PAGE")
                counts.PAGE = await prisma_js_1.prisma.paginaInstitucional.count({ where: pageWhere });
            if (selected === "NEWS" || selected === "EVENT")
                counts[selected] = await prisma_js_1.prisma.publication.count({ where: publicationWhere(selected) });
        });
        await Promise.all(countJobs);
        const total = selectedKinds.reduce((sum, selected) => sum + counts[selected], 0);
        const offset = (page - 1) * limit;
        let preceding = 0;
        let remaining = limit;
        const results = [];
        for (const selected of selectedKinds) {
            const count = counts[selected];
            const skip = Math.max(0, offset - preceding);
            const take = Math.min(Math.max(0, count - skip), remaining);
            preceding += count;
            if (take <= 0)
                continue;
            if (selected === "COURSE") {
                const rows = await prisma_js_1.prisma.curso.findMany({ where: courseWhere, orderBy: [{ name: "asc" }, { id: "asc" }], skip, take });
                results.push(...rows.map((row) => ({ id: row.id, kind: selected, title: row.name, description: `${row.type} - ${row.modality}; ${row.duration} horas`, path: `/courses/${row.id}`, category: null, updatedAt: row.createdAt, image: null })));
            }
            else if (selected === "PAGE") {
                const rows = await prisma_js_1.prisma.paginaInstitucional.findMany({ where: pageWhere, orderBy: [{ title: "asc" }, { id: "asc" }], skip, take });
                results.push(...rows.map((row) => ({ id: row.id, kind: selected, title: row.title, description: row.content.slice(0, 300), path: `/institutional-pages/${row.slug}`, category: null, updatedAt: row.updatedat, image: null })));
            }
            else {
                const rows = await prisma_js_1.prisma.publication.findMany({
                    where: publicationWhere(selected),
                    orderBy: [{ title: "asc" }, { id: "asc" }],
                    skip,
                    take,
                    select: { id: true, title: true, summary: true, category: true, updatedat: true, imagem: { select: { id: true, file: true, caption: true, category: true } } },
                });
                results.push(...rows.map((row) => ({ id: row.id, kind: selected, title: row.title, description: row.summary, path: `/publications/${row.id}`, category: row.category, updatedAt: row.updatedat, image: row.imagem })));
            }
            remaining -= take;
        }
        return response.status(200).json({ query, page, limit, total, totalPages: Math.ceil(total / limit), results });
    }
    catch (error) {
        console.error("Could not search public content", error);
        return response.status(500).json({ error: "Nao foi possivel pesquisar o conteudo publico." });
    }
}
