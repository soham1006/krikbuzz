import http from "node:http";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { connectDatabase, disconnectDatabase } from "./db/prisma.js";
import { bootstrapAdminFromEnv } from "./auth/service.js";
import { ensureDemoMatchExists } from "./matches/service.js";
import { createApp } from "./app.js";

async function main() {
  const dbConnected = await connectDatabase();
  if (dbConnected) {
    await ensureDemoMatchExists(env.DEMO_MATCH_ID);
    await bootstrapAdminFromEnv();
  } else {
    logger.warn("Starting API without active DB connection; ensure DATABASE_URL is running.");
  }

  const { app, wsHub, simulator } = createApp();
  const server = http.createServer(app);
  wsHub.attach(server);

  server.listen(env.PORT, () => {
    logger.info("Krikbuzz Live API listening", {
      port: env.PORT,
      httpUrl: `http://localhost:${env.PORT}`,
      wsUrl: `ws://localhost:${env.PORT}/ws`,
      demoMatchId: env.DEMO_MATCH_ID,
      env: env.NODE_ENV,
    });
    if (dbConnected && env.SIMULATOR_AUTO_START) simulator.start();
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    simulator.stop();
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
