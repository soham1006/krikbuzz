import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { getBallsSince, getMatchDetails, listMatches } from "./service.js";
import { predictionsRouter } from "../predictions/routes.js";
import { createChatRouter } from "../chat/routes.js";
import { answerMatchQuestion } from "../ai/askMatch.js";
import type { WebSocketHub } from "../websocket/hub.js";
import type { BallSimulator } from "../simulator/simulator.js";
import type { CricketPoller } from "../providers/cricapi/poller.js";

const askSchema = z.object({ question: z.string().trim().min(2, "Question is too short").max(300, "Question is too long") });

export function createMatchesRouter(deps: { wsHub: WebSocketHub; simulator: BallSimulator; cricketPoller?: CricketPoller }) {
  const router = Router();
  router.get("/", asyncHandler(async (_req, res) => { res.json({ matches: await listMatches() }); }));
  router.get("/provider-status", asyncHandler(async (_req, res) => {
    if (!deps.cricketPoller) {
      return res.json({ configured: false, provider: "cricapi", pollingActive: false, quotaExhausted: false, requestsUsed: 0, dailyLimit: 80, realMatchCount: 0 });
    }
    res.json(await deps.cricketPoller.getStatus());
  }));
  router.post("/sync", requireAuth, requireAdmin, asyncHandler(async (_req, res) => {
    if (!deps.cricketPoller) {
      return res.status(503).json({ error: "Cricket provider is not initialized" });
    }
    res.json(await deps.cricketPoller.syncNow({ force: false }));
  }));
  router.get("/:id", asyncHandler(async (req, res) => { res.json({ match: await getMatchDetails(req.params.id) }); }));
  router.get("/:id/balls", asyncHandler(async (req, res) => {
    const sinceRaw = req.query.since !== undefined ? Number.parseInt(String(req.query.since), 10) : 0;
    const limitRaw = req.query.limit !== undefined ? Number.parseInt(String(req.query.limit), 10) : undefined;
    const since = Number.isFinite(sinceRaw) && sinceRaw >= 0 ? sinceRaw : 0;
    res.json({ balls: await getBallsSince(req.params.id, since, limitRaw && Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 500) : undefined) });
  }));
  router.post("/:id/ask", asyncHandler(async (req, res) => {
    const parsed = askSchema.parse(req.body);
    res.json(await answerMatchQuestion(req.params.id, parsed.question));
  }));
  router.post("/:id/simulate", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
    res.status(201).json(await deps.simulator.generateBall(req.params.id));
  }));
  router.use("/:id", predictionsRouter);
  router.use("/:id", createChatRouter(deps.wsHub));
  return router;
}
