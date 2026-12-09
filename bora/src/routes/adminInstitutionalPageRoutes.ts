import { Router } from "express";
import {
  createInstitutionalPage,
  deleteInstitutionalPage,
  updateInstitutionalPage,
} from "../controllers/institutionalPageController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const adminInstitutionalPageRoutes = Router();
adminInstitutionalPageRoutes.use(requireAuth, requireRole("ADMIN"));
adminInstitutionalPageRoutes.post("/", createInstitutionalPage);
adminInstitutionalPageRoutes.patch("/:id", updateInstitutionalPage);
adminInstitutionalPageRoutes.delete("/:id", deleteInstitutionalPage);

export default adminInstitutionalPageRoutes;
