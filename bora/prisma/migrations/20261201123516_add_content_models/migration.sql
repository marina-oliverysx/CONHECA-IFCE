-- CreateEnum
CREATE TYPE "StatusPublication" AS ENUM ('NEWS', 'EVENT');

-- CreateEnum
CREATE TYPE "PublicationType" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "ChatMensagenStatus" AS ENUM ('ACTIVE', 'REMOVED');

-- CreateEnum
CREATE TYPE "StatusContato" AS ENUM ('NO_READ', 'READ');

-- CreateTable
CREATE TABLE "Curso" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "modality" TEXT NOT NULL,
    "duration" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Curso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaginaInstitucional" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedat" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaginaInstitucional_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImagemGaleria" (
    "id" SERIAL NOT NULL,
    "file" TEXT NOT NULL,
    "caption" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mensagem" "StatusPublication"[],

    CONSTRAINT "ImagemGaleria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Publication" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" "StatusPublication" NOT NULL DEFAULT 'NEWS',
    "type" "PublicationType" NOT NULL DEFAULT 'DRAFT',
    "timepublished" TIMESTAMP(3),
    "imagemId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedat" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Publication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mensagemContact" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" "ChatMensagenStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mensagemContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMensagen" (
    "id" SERIAL NOT NULL,
    "content" TEXT NOT NULL,
    "autorID" INTEGER NOT NULL,
    "status" "ChatMensagenStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMensagen_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PaginaInstitucional_slug_key" ON "PaginaInstitucional"("slug");

-- CreateIndex
CREATE INDEX "ChatMensagen_autorID_idx" ON "ChatMensagen"("autorID");

-- AddForeignKey
ALTER TABLE "Publication" ADD CONSTRAINT "Publication_imagemId_fkey" FOREIGN KEY ("imagemId") REFERENCES "ImagemGaleria"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMensagen" ADD CONSTRAINT "ChatMensagen_autorID_fkey" FOREIGN KEY ("autorID") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
