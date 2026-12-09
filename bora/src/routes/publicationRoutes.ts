import { Router } from "express";
import { getPublishedPublicationById, listPublishedPublications } from "../controllers/publicationController.js";

const publicationRoutes = Router();

publicationRoutes.get("/", listPublishedPublications);
publicationRoutes.get("/:id", getPublishedPublicationById);

export default publicationRoutes;
