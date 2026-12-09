import { Router } from "express";
import { getGalleryImageById, listGalleryImages } from "../controllers/galleryController.js";

const galleryRoutes = Router();
galleryRoutes.get("/", listGalleryImages);
galleryRoutes.get("/:id", getGalleryImageById);

export default galleryRoutes;
