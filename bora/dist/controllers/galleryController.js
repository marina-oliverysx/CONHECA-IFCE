"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GALLERY_CATEGORIES = void 0;
exports.listGalleryImages = listGalleryImages;
exports.getGalleryImageById = getGalleryImageById;
exports.createGalleryImage = createGalleryImage;
exports.updateGalleryImage = updateGalleryImage;
exports.deleteGalleryImage = deleteGalleryImage;
const prisma_js_1 = require("../lib/prisma.js");
const galleryUpload_js_1 = require("../middleware/galleryUpload.js");
const storage_js_1 = require("../lib/storage.js");
exports.GALLERY_CATEGORIES = ["CAMPUS", "EVENT", "COURSE", "STUDENT", "OTHER"];
const imageSelect = { id: true, file: true, caption: true, category: true, createdAt: true };
function isValidImage(buffer, mimeType) {
    if (mimeType === "image/png")
        return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (mimeType === "image/jpeg")
        return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (mimeType === "image/webp")
        return buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
    return false;
}
function validCaption(value) {
    return typeof value === "string" && value.trim().length > 0 && value.trim().length <= 200;
}
function validCategory(value) {
    return typeof value === "string" && exports.GALLERY_CATEGORIES.includes(value);
}
function parseId(value) {
    if (typeof value !== "string")
        return null;
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}
async function saveImage(file) {
    if (file.size > galleryUpload_js_1.MAX_IMAGE_SIZE || !isValidImage(file.buffer, file.mimetype)) {
        throw new Error("INVALID_IMAGE");
    }
    const extension = file.mimetype === "image/jpeg" ? ".jpg" : file.mimetype === "image/png" ? ".png" : ".webp";
    const url = await (0, storage_js_1.storeGalleryImage)(file.buffer, file.mimetype, extension);
    return { url };
}
async function removeStoredFile(url) {
    await (0, storage_js_1.deleteStoredImage)(url).catch((error) => console.error("Could not delete stored gallery file", error));
}
async function listGalleryImages(request, response) {
    const category = request.query.category;
    if (category !== undefined && !validCategory(category)) {
        return response.status(400).json({ error: `category deve ser uma destas opcoes: ${exports.GALLERY_CATEGORIES.join(", ")}.` });
    }
    try {
        const images = await prisma_js_1.prisma.imagemGaleria.findMany({
            where: category ? { category } : undefined,
            orderBy: { createdAt: "desc" },
            select: imageSelect,
        });
        return response.status(200).json({ images });
    }
    catch (error) {
        console.error("Could not list gallery images", error);
        return response.status(500).json({ error: "Nao foi possivel listar as imagens." });
    }
}
async function getGalleryImageById(request, response) {
    const id = parseId(request.params.id);
    if (id === null)
        return response.status(400).json({ error: "Informe um ID de imagem valido." });
    try {
        const image = await prisma_js_1.prisma.imagemGaleria.findUnique({ where: { id }, select: imageSelect });
        if (!image)
            return response.status(404).json({ error: "Imagem nao encontrada." });
        return response.status(200).json({ image });
    }
    catch (error) {
        console.error("Could not get gallery image", error);
        return response.status(500).json({ error: "Nao foi possivel consultar a imagem." });
    }
}
async function createGalleryImage(request, response) {
    const { caption, category } = request.body ?? {};
    if (!request.file)
        return response.status(400).json({ error: "Envie o arquivo no campo image." });
    if (!validCaption(caption))
        return response.status(400).json({ error: "caption deve ter de 1 a 200 caracteres." });
    if (!validCategory(category))
        return response.status(400).json({ error: `category deve ser uma destas opcoes: ${exports.GALLERY_CATEGORIES.join(", ")}.` });
    let stored;
    try {
        stored = await saveImage(request.file);
        const image = await prisma_js_1.prisma.imagemGaleria.create({ data: { file: stored.url, caption: caption.trim(), category }, select: imageSelect });
        return response.status(201).json({ image });
    }
    catch (error) {
        if (stored)
            await removeStoredFile(stored.url);
        if (error instanceof Error && error.message === "INVALID_IMAGE")
            return response.status(400).json({ error: "O conteudo do arquivo nao corresponde a JPEG, PNG ou WebP." });
        console.error("Could not create gallery image", error);
        return response.status(500).json({ error: "Nao foi possivel cadastrar a imagem." });
    }
}
async function updateGalleryImage(request, response) {
    const id = parseId(request.params.id);
    if (id === null)
        return response.status(400).json({ error: "Informe um ID de imagem valido." });
    const fields = Object.keys(request.body ?? {});
    if (fields.some((field) => !["caption", "category"].includes(field)) || (!request.file && fields.length === 0)) {
        return response.status(400).json({ error: "Envie image, caption ou category para atualizar." });
    }
    const data = {};
    if (Object.hasOwn(request.body ?? {}, "caption")) {
        if (!validCaption(request.body.caption))
            return response.status(400).json({ error: "caption deve ter de 1 a 200 caracteres." });
        data.caption = request.body.caption.trim();
    }
    if (Object.hasOwn(request.body ?? {}, "category")) {
        if (!validCategory(request.body.category))
            return response.status(400).json({ error: `category deve ser uma destas opcoes: ${exports.GALLERY_CATEGORIES.join(", ")}.` });
        data.category = request.body.category;
    }
    let stored;
    let previousFile;
    try {
        if (request.file) {
            const existing = await prisma_js_1.prisma.imagemGaleria.findUnique({ where: { id }, select: { file: true } });
            if (!existing)
                return response.status(404).json({ error: "Imagem nao encontrada." });
            previousFile = existing.file;
        }
        if (request.file) {
            stored = await saveImage(request.file);
            data.file = stored.url;
        }
        const result = await prisma_js_1.prisma.imagemGaleria.updateMany({ where: { id }, data });
        if (!result.count) {
            if (stored)
                await removeStoredFile(stored.url);
            return response.status(404).json({ error: "Imagem nao encontrada." });
        }
        const image = await prisma_js_1.prisma.imagemGaleria.findUnique({ where: { id }, select: imageSelect });
        if (stored && previousFile)
            await removeStoredFile(previousFile);
        return response.status(200).json({ image });
    }
    catch (error) {
        if (stored)
            await removeStoredFile(stored.url);
        if (error instanceof Error && error.message === "INVALID_IMAGE")
            return response.status(400).json({ error: "O conteudo do arquivo nao corresponde a JPEG, PNG ou WebP." });
        console.error("Could not update gallery image", error);
        return response.status(500).json({ error: "Nao foi possivel atualizar a imagem." });
    }
}
async function deleteGalleryImage(request, response) {
    const id = parseId(request.params.id);
    if (id === null)
        return response.status(400).json({ error: "Informe um ID de imagem valido." });
    try {
        const existing = await prisma_js_1.prisma.imagemGaleria.findUnique({ where: { id }, select: { file: true } });
        if (!existing)
            return response.status(404).json({ error: "Imagem nao encontrada." });
        await prisma_js_1.prisma.imagemGaleria.delete({ where: { id } });
        await removeStoredFile(existing.file);
        return response.status(204).send();
    }
    catch (error) {
        if (typeof error === "object" && error !== null && "code" in error && error.code === "P2003") {
            return response.status(409).json({ error: "A imagem esta vinculada a uma publicacao e nao pode ser removida." });
        }
        console.error("Could not delete gallery image", error);
        return response.status(500).json({ error: "Nao foi possivel remover a imagem." });
    }
}
