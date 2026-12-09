import { Router } from "express";
import {
  createPublicationDraft,
  deletePublication,
  listAdminPublications,
  setPublicationVisibility,
  updatePublication,
} from "../controllers/publicationController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const adminPublicationRoutes = Router();
adminPublicationRoutes.use(requireAuth, requireRole("ADMIN"));

adminPublicationRoutes.get("/", listAdminPublications);
adminPublicationRoutes.post("/", createPublicationDraft);
adminPublicationRoutes.patch("/:id/publish", setPublicationVisibility);
adminPublicationRoutes.patch("/:id", updatePublication);
adminPublicationRoutes.delete("/:id", deletePublication);

export default adminPublicationRoutes;
