import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import type { WebSocketHub } from "../websocket/hub.js";
import { getMatchChatHistory, postChatMessage } from "./service.js";

const chatBodySchema = z.object({
  text: z.string().trim().min(1, "Message cannot be empty").max(400, "Message too long (max 400 characters)"),
});

export function createChatRouter(wsHub: WebSocketHub) {
  const router = Router({ mergeParams: true });
  router.get("/chat", asyncHandler(async (req, res) => {
    const limit = req.query.limit ? Number.parseInt(String(req.query.limit), 10) : 60;
    const before = req.query.before ? String(req.query.before) : undefined;
    res.json({ messages: await getMatchChatHistory(req.params.id, Number.isFinite(limit) ? limit : 60, before) });
  }));
  router.post("/chat", requireAuth, asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = chatBodySchema.parse(req.body);
    res.status(201).json({ message: await postChatMessage({ matchId: req.params.id, user: req.user!, text: parsed.text, wsHub }) });
  }));
  return router;
}
