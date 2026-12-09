import { Router } from "express";
import { createGalleryImage, deleteGalleryImage, updateGalleryImage } from "../controllers/galleryController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { receiveGalleryImage } from "../middleware/galleryUpload.js";

const adminGalleryRoutes = Router();
adminGalleryRoutes.use(requireAuth, requireRole("ADMIN"));
adminGalleryRoutes.post("/", receiveGalleryImage, createGalleryImage);
adminGalleryRoutes.patch("/:id", receiveGalleryImage, updateGalleryImage);
adminGalleryRoutes.delete("/:id", deleteGalleryImage);

export default adminGalleryRoutes;
