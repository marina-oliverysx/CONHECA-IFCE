import { Request, Response } from "express";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";

function isObjectBody(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePageId(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function isValidSlug(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

const pageSelect = {
  id: true,
  title: true,
  content: true,
  slug: true,
  createdAt: true,
  updatedat: true,
} as const;

export async function listInstitutionalPages(_request: Request, response: Response) {
  try {
    const pages = await prisma.paginaInstitucional.findMany({
      orderBy: { title: "asc" },
      select: pageSelect,
    });
    return response.status(200).json({ pages });
  } catch (error) {
    console.error("Could not list institutional pages", error);
    return response.status(500).json({ error: "Nao foi possivel listar as paginas." });
  }
}

export async function getInstitutionalPageBySlug(request: Request, response: Response) {
  const slug = request.params.slug;
  if (typeof slug !== "string" || !isValidSlug(slug)) {
    return response.status(400).json({ error: "Informe um slug valido." });
  }

  try {
    const page = await prisma.paginaInstitucional.findUnique({ where: { slug }, select: pageSelect });
    if (!page) return response.status(404).json({ error: "Pagina nao encontrada." });
    return response.status(200).json({ page });
  } catch (error) {
    console.error("Could not get institutional page", error);
    return response.status(500).json({ error: "Nao foi possivel consultar a pagina." });
  }
}

export async function createInstitutionalPage(request: Request, response: Response) {
  const body: unknown = request.body;
  if (!isObjectBody(body)) return response.status(400).json({ error: "Envie title, content e slug em um objeto JSON." });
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
    const page = await prisma.paginaInstitucional.create({
      data: { title: title.trim(), content: content.trim(), slug },
      select: pageSelect,
    });
    return response.status(201).json({ page });
  } catch (error) {
    if (isUniqueConstraintError(error)) return response.status(409).json({ error: "Esse slug ja esta em uso." });
    console.error("Could not create institutional page", error);
    return response.status(500).json({ error: "Nao foi possivel cadastrar a pagina." });
  }
}

export async function updateInstitutionalPage(request: Request, response: Response) {
  const id = parsePageId(request.params.id);
  if (id === null) return response.status(400).json({ error: "Informe um ID de pagina valido." });
  const body: unknown = request.body;
  if (!isObjectBody(body)) return response.status(400).json({ error: "Envie os campos da pagina em um objeto JSON." });

  const fields = Object.keys(body);
  if (fields.length === 0 || fields.some((field) => !["title", "content", "slug"].includes(field))) {
    return response.status(400).json({ error: "Envie ao menos um campo permitido: title, content ou slug." });
  }

  const data: { title?: string; content?: string; slug?: string } = {};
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
    const result = await prisma.paginaInstitucional.updateMany({ where: { id }, data });
    if (result.count === 0) return response.status(404).json({ error: "Pagina nao encontrada." });
    const page = await prisma.paginaInstitucional.findUnique({ where: { id }, select: pageSelect });
    return response.status(200).json({ page });
  } catch (error) {
    if (isUniqueConstraintError(error)) return response.status(409).json({ error: "Esse slug ja esta em uso." });
    console.error("Could not update institutional page", error);
    return response.status(500).json({ error: "Nao foi possivel atualizar a pagina." });
  }
}

export async function deleteInstitutionalPage(request: Request, response: Response) {
  const id = parsePageId(request.params.id);
  if (id === null) return response.status(400).json({ error: "Informe um ID de pagina valido." });
  try {
    const result = await prisma.paginaInstitucional.deleteMany({ where: { id } });
    if (result.count === 0) return response.status(404).json({ error: "Pagina nao encontrada." });
    return response.status(204).send();
  } catch (error) {
    console.error("Could not delete institutional page", error);
    return response.status(500).json({ error: "Nao foi possivel remover a pagina." });
  }
}
