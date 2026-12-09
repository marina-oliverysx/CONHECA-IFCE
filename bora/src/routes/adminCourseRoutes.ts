import { Router } from "express";
import { createCourse, deleteCourse, updateCourse } from "../controllers/courseController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const adminCourseRoutes = Router();
adminCourseRoutes.use(requireAuth, requireRole("ADMIN"));
adminCourseRoutes.post("/", createCourse);
adminCourseRoutes.patch("/:id", updateCourse);
adminCourseRoutes.delete("/:id", deleteCourse);

export default adminCourseRoutes;
