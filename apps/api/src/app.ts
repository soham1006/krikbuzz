import express from "express";
import cors from "cors";
import helmet from "helmet";
import { corsOrigins, env } from "./config/env.js";
import { authRouter } from "./auth/routes.js";
import { createMatchesRouter } from "./matches/routes.js";
import { createAdminRouter } from "./admin/routes.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { WebSocketHub } from "./websocket/hub.js";
import { createEventBus } from "./websocket/eventBus.js";
import { getBallsSince } from "./matches/service.js";
import { BallSimulator } from "./simulator/simulator.js";
import { CommentaryQueue } from "./ai/commentary.js";
import { getAiStatus } from "./ai/client.js";

export function createApp(overrides?: { wsHub?: WebSocketHub; simulator?: BallSimulator; commentaryQueue?: CommentaryQueue }) {
  const app = express();
  const eventBus = createEventBus(env.REDIS_URL);
  const wsHub = overrides?.wsHub ?? new WebSocketHub({ eventBus, loadBallsSince: (matchId, sinceSeq) => getBallsSince(matchId, sinceSeq) });
  const commentaryQueue = overrides?.commentaryQueue ?? new CommentaryQueue(wsHub, 2);
  const simulator = overrides?.simulator ?? new BallSimulator({ matchId: env.DEMO_MATCH_ID, intervalMs: env.SIMULATOR_INTERVAL_MS, wsHub, commentaryQueue });

  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (corsOrigins.includes("*") || corsOrigins.includes(origin)) return cb(null, true);
      return cb(null, env.NODE_ENV !== "production");
    },
    credentials: true,
  }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    const wsStats = wsHub.getStats();
    res.json({
      status: "ok",
      service: "krikbuzz-live-api",
      ai: getAiStatus().mode,
      redis:
        wsStats.busStatus.mode === "redis"
          ? wsStats.busStatus.connected
            ? "connected"
            : "disconnected"
          : "in-memory",
      websocketClients: wsStats.totalClients,
      simulatorRunning: simulator.getStatus().running,
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/matches", createMatchesRouter({ wsHub, simulator }));
  app.use("/api/admin", createAdminRouter({ wsHub, simulator, commentaryQueue }));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return { app, wsHub, simulator, commentaryQueue };
}
