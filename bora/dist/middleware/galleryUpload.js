"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ALLOWED_IMAGE_TYPES = exports.MAX_IMAGE_SIZE = void 0;
exports.receiveGalleryImage = receiveGalleryImage;
const multer_1 = __importDefault(require("multer"));
exports.MAX_IMAGE_SIZE = 5 * 1024 * 1024;
exports.ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const upload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: exports.MAX_IMAGE_SIZE, files: 1 },
    fileFilter: (_request, file, callback) => {
        if (!exports.ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
            return callback(new Error("Formato nao permitido. Use JPEG, PNG ou WebP."));
        }
        callback(null, true);
    },
});
function receiveGalleryImage(request, response, next) {
    upload.single("image")(request, response, (error) => {
        if (!error)
            return next();
        if (error instanceof multer_1.default.MulterError && error.code === "LIMIT_FILE_SIZE") {
            return response.status(413).json({ error: "A imagem deve ter no maximo 5 MiB." });
        }
        return response.status(400).json({ error: error instanceof Error ? error.message : "Upload invalido." });
    });
}
