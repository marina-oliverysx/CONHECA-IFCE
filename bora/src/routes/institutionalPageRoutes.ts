import { Router } from "express";
import { getInstitutionalPageBySlug, listInstitutionalPages } from "../controllers/institutionalPageController.js";

const institutionalPageRoutes = Router();

institutionalPageRoutes.get("/", listInstitutionalPages);
institutionalPageRoutes.get("/:slug", getInstitutionalPageBySlug);

export default institutionalPageRoutes;
