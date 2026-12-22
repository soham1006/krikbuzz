import http from "node:http";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { connectDatabase, disconnectDatabase } from "./db/prisma.js";
import { bootstrapAdminFromEnv } from "./auth/service.js";
import { ensureDemoMatchExists } from "./matches/service.js";
import { createApp } from "./app.js";

async function initializeDatabaseAndSimulator(
  simulator: { start: () => void },
  cricketPoller: { start: () => void }
) {
  const dbConnected = await connectDatabase();
  if (!dbConnected) return false;
  await ensureDemoMatchExists(env.DEMO_MATCH_ID);
  await bootstrapAdminFromEnv();
  if (env.SIMULATOR_AUTO_START) {
    simulator.start();
  }
  cricketPoller.start();
  return true;
}

async function main() {
  const { app, wsHub, simulator, cricketPoller } = createApp();
  const server = http.createServer(app);
  wsHub.attach(server);

  let dbRetryTimer: NodeJS.Timeout | null = null;
  let dbInitializing = false;
  let shuttingDown = false;

  const startDbAndSim = async () => {
    const ok = await initializeDatabaseAndSimulator(simulator, cricketPoller);
    if (!ok && !shuttingDown) {
      logger.warn("PostgreSQL not reachable yet; retrying simulator startup every 3s until connected.");
      dbRetryTimer = setInterval(() => {
        if (shuttingDown || dbInitializing) return;
        dbInitializing = true;
        void initializeDatabaseAndSimulator(simulator, cricketPoller)
          .then((connected) => {
            if (connected && dbRetryTimer) {
              clearInterval(dbRetryTimer);
              dbRetryTimer = null;
              logger.info("PostgreSQL recovered; simulator started automatically.");
            }
          })
          .finally(() => {
            dbInitializing = false;
          });
      }, 3000);
      dbRetryTimer.unref?.();
    }
  };

  server.listen(env.PORT, () => {
    logger.info("Krikbuzz Live API listening", {
      port: env.PORT,
      httpUrl: `http://localhost:${env.PORT}`,
      wsUrl: `ws://localhost:${env.PORT}/ws`,
      demoMatchId: env.DEMO_MATCH_ID,
      env: env.NODE_ENV,
    });
    void startDbAndSim();
  });

  const shutdown = async (signal: string) => {
    shuttingDown = true;
    if (dbRetryTimer) {
      clearInterval(dbRetryTimer);
      dbRetryTimer = null;
    }
    logger.info(`Received ${signal}, shutting down gracefully...`);
    simulator.stop();
    await cricketPoller.stop();
    await wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDatabase();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  logger.error("Fatal startup error", { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
