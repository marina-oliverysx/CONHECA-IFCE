"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listCourses = listCourses;
exports.getCourseById = getCourseById;
exports.createCourse = createCourse;
exports.updateCourse = updateCourse;
exports.deleteCourse = deleteCourse;
const prisma_js_1 = require("../lib/prisma.js");
function parseCourseId(value) {
    if (typeof value !== "string")
        return null;
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}
function isObjectBody(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
const courseFields = { id: true, name: true, type: true, modality: true, duration: true, createdAt: true };
async function listCourses(_request, response) {
    try {
        const courses = await prisma_js_1.prisma.curso.findMany({
            orderBy: { name: "asc" },
            select: courseFields,
        });
        return response.status(200).json({ courses });
    }
    catch (error) {
        console.error("Could not list courses", error);
        return response.status(500).json({ error: "Não foi possível listar os cursos." });
    }
}
async function getCourseById(request, response) {
    const id = parseCourseId(request.params.id);
    if (id === null)
        return response.status(400).json({ error: "Informe um ID de curso válido." });
    try {
        const course = await prisma_js_1.prisma.curso.findUnique({ where: { id }, select: courseFields });
        if (!course)
            return response.status(404).json({ error: "Curso não encontrado." });
        return response.status(200).json({ course });
    }
    catch (error) {
        console.error("Could not get course", error);
        return response.status(500).json({ error: "Não foi possível consultar o curso." });
    }
}
async function createCourse(request, response) {
    const body = request.body;
    if (!isObjectBody(body)) {
        return response.status(400).json({ error: "Envie os dados do curso em um objeto JSON." });
    }
    const allowedFields = ["name", "type", "modality", "duration"];
    if (Object.keys(body).some((field) => !allowedFields.includes(field))) {
        return response.status(400).json({ error: "Campos permitidos: name, type, modality e duration." });
    }
    const { name, type, modality, duration } = body;
    if (typeof name !== "string" || typeof type !== "string" || typeof modality !== "string") {
        return response.status(400).json({ error: "name, type e modality são obrigatórios e devem ser textos." });
    }
    if (typeof duration !== "number" || !Number.isSafeInteger(duration) || duration <= 0) {
        return response.status(400).json({ error: "duration deve ser um número inteiro positivo." });
    }
    const cleanName = name.trim();
    const cleanType = type.trim();
    const cleanModality = modality.trim();
    if (!cleanName || cleanName.length > 120 || !cleanType || cleanType.length > 80 || !cleanModality || cleanModality.length > 80) {
        return response.status(400).json({ error: "name (1–120), type (1–80) e modality (1–80) são obrigatórios." });
    }
    try {
        const course = await prisma_js_1.prisma.curso.create({
            data: { name: cleanName, type: cleanType, modality: cleanModality, duration },
            select: courseFields,
        });
        return response.status(201).json({ course });
    }
    catch (error) {
        console.error("Could not create course", error);
        return response.status(500).json({ error: "Não foi possível cadastrar o curso." });
    }
}
async function updateCourse(request, response) {
    const id = parseCourseId(request.params.id);
    if (id === null)
        return response.status(400).json({ error: "Informe um ID de curso válido." });
    const body = request.body;
    if (!isObjectBody(body)) {
        return response.status(400).json({ error: "Envie os dados do curso em um objeto JSON." });
    }
    const allowedFields = ["name", "type", "modality", "duration"];
    const fields = Object.keys(body);
    if (fields.length === 0) {
        return response.status(400).json({ error: "Informe pelo menos um campo para atualizar." });
    }
    if (fields.some((field) => !allowedFields.includes(field))) {
        return response.status(400).json({ error: "Campos permitidos: name, type, modality e duration." });
    }
    const data = {};
    for (const field of ["name", "type", "modality"]) {
        if (field in body) {
            const value = body[field];
            const maxLength = field === "name" ? 120 : 80;
            if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
                return response.status(400).json({
                    error: `${field} deve ser um texto não vazio de até ${maxLength} caracteres.`,
                });
            }
            data[field] = value.trim();
        }
    }
    if ("duration" in body) {
        const duration = body.duration;
        if (typeof duration !== "number" || !Number.isSafeInteger(duration) || duration <= 0) {
            return response.status(400).json({ error: "duration deve ser um número inteiro positivo." });
        }
        data.duration = duration;
    }
    try {
        const result = await prisma_js_1.prisma.curso.updateMany({ where: { id }, data });
        if (result.count === 0)
            return response.status(404).json({ error: "Curso não encontrado." });
        const course = await prisma_js_1.prisma.curso.findUnique({ where: { id }, select: courseFields });
        return response.status(200).json({ course });
    }
    catch (error) {
        console.error("Could not update course", error);
        return response.status(500).json({ error: "Não foi possível atualizar o curso." });
    }
}
async function deleteCourse(request, response) {
    const id = parseCourseId(request.params.id);
    if (id === null)
        return response.status(400).json({ error: "Informe um ID de curso válido." });
    try {
        const result = await prisma_js_1.prisma.curso.deleteMany({ where: { id } });
        if (result.count === 0)
            return response.status(404).json({ error: "Curso não encontrado." });
        return response.status(204).send();
    }
    catch (error) {
        console.error("Could not delete course", error);
        return response.status(500).json({ error: "Não foi possível remover o curso." });
    }
}
