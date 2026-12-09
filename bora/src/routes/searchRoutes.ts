import { Router } from "express";
import { searchPublicContent } from "../controllers/searchController.js";

const searchRoutes = Router();
searchRoutes.get("/", searchPublicContent);

export default searchRoutes;
