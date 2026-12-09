import { Router } from "express";
import { listUserSessions, revokeUserSession } from "../controllers/sessionController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const adminSessionRoutes = Router();
adminSessionRoutes.use(requireAuth, requireRole("ADMIN"));
adminSessionRoutes.get("/users/:userId/sessions", listUserSessions);
adminSessionRoutes.delete("/sessions/:sessionId", revokeUserSession);

export default adminSessionRoutes;
