import { Router } from "express";
import { getCourseById, listCourses } from "../controllers/courseController.js";

const courseRoutes = Router();

courseRoutes.get("/", listCourses);
courseRoutes.get("/:id", getCourseById);

export default courseRoutes;
