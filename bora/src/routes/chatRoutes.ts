import { Router } from "express";
import { listChatMessages, removeChatMessage, sendChatMessage } from "../controllers/chatController.js";
import { requireAuth } from "../middleware/auth.js";

const chatRoutes = Router();
chatRoutes.use(requireAuth);
chatRoutes.get("/messages", listChatMessages);
chatRoutes.post("/messages", sendChatMessage);
chatRoutes.delete("/messages/:id", removeChatMessage);

export default chatRoutes;
