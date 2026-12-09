import multer from "multer";
import { NextFunction, Request, Response } from "express";

export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_SIZE, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype as (typeof ALLOWED_IMAGE_TYPES)[number])) {
      return callback(new Error("Formato nao permitido. Use JPEG, PNG ou WebP."));
    }
    callback(null, true);
  },
});

export function receiveGalleryImage(request: Request, response: Response, next: NextFunction) {
  upload.single("image")(request, response, (error: unknown) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      return response.status(413).json({ error: "A imagem deve ter no maximo 5 MiB." });
    }
    return response.status(400).json({ error: error instanceof Error ? error.message : "Upload invalido." });
  });
}
