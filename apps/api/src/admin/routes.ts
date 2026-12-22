import { Router } from "express";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { prisma } from "../db/prisma.js";
import { getAiStatus } from "../ai/client.js";
import { getMatchDetails } from "../matches/service.js";
import { env } from "../config/env.js";
import type { WebSocketHub } from "../websocket/hub.js";
import type { BallSimulator } from "../simulator/simulator.js";
import type { CommentaryQueue } from "../ai/commentary.js";
import type { CricketPoller } from "../providers/cricapi/poller.js";

export function createAdminRouter(deps: { wsHub: WebSocketHub; simulator: BallSimulator; commentaryQueue: CommentaryQueue; cricketPoller?: CricketPoller }) {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  router.get("/overview", asyncHandler(async (_req, res) => {
    const [userCount, ballCount, predictionCount, chatCount, blockedCount, recentBalls, moderationLogs] =
      await Promise.all([
        prisma.user.count(),
        prisma.ball.count(),
        prisma.prediction.count(),
        prisma.chatMessage.count(),
        prisma.moderationLog.count({ where: { decision: { in: ["blocked", "fallback_blocked"] } } }),
        prisma.ball.findMany({ where: { matchId: env.DEMO_MATCH_ID }, include: { commentary: true }, orderBy: { seq: "desc" }, take: 12 }),
        prisma.moderationLog.findMany({ orderBy: { createdAt: "desc" }, take: 25 }),
      ]);
    let demoMatch = null;
    try { demoMatch = await getMatchDetails(env.DEMO_MATCH_ID); } catch { demoMatch = null; }
    const cricketProvider = deps.cricketPoller ? await deps.cricketPoller.getStatus() : null;
    res.json({
      system: { status: "healthy", uptimeSeconds: Math.round(process.uptime()), memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)), nodeVersion: process.version, timestamp: new Date().toISOString() },
      simulator: deps.simulator.getStatus(),
      cricketProvider,
      websocket: deps.wsHub.getStats(),
      ai: { ...getAiStatus(), commentaryQueueDepth: deps.commentaryQueue.getQueueDepth() },
      analytics: { totalUsers: userCount, totalBalls: ballCount, totalPredictions: predictionCount, totalChatMessages: chatCount, blockedMessages: blockedCount },
      demoMatch,
      recentBalls: recentBalls.map((b) => ({ seq: b.seq, innings: b.innings, over: b.over, ball: b.ball, batter: b.batter, bowler: b.bowler, runs: b.runs, extras: b.extras, extrasType: b.extrasType, isWicket: b.isWicket, commentary: b.commentary?.text ?? null, commentarySource: b.commentary?.source ?? null, timestamp: b.timestamp.toISOString() })),
      moderationLogs: moderationLogs.map((m) => ({ id: m.id, matchId: m.matchId, userName: m.userName, text: m.text, decision: m.decision, reason: m.reason, provider: m.provider, createdAt: m.createdAt.toISOString() })),
    });
  }));

  router.post("/simulator/start", asyncHandler(async (_req, res) => { deps.simulator.start(); res.json({ simulator: deps.simulator.getStatus() }); }));
  router.post("/simulator/stop", asyncHandler(async (_req, res) => { deps.simulator.stop(); res.json({ simulator: deps.simulator.getStatus() }); }));
  router.get("/clients", asyncHandler(async (_req, res) => { res.json(deps.wsHub.getStats()); }));
  router.get("/moderation", asyncHandler(async (_req, res) => { res.json({ logs: await prisma.moderationLog.findMany({ orderBy: { createdAt: "desc" }, take: 100 }) }); }));
  return router;
}
