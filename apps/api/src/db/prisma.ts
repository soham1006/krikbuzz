import { PrismaClient } from "@prisma/client";
import { logger } from "../config/logger.js";

declare global {
  // eslint-disable-next-line no-var
  var __krikbuzzPrisma: PrismaClient | undefined;
}

export const prisma =
  globalThis.__krikbuzzPrisma ??
  new PrismaClient({ log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"] });

if (process.env.NODE_ENV !== "production") {
  globalThis.__krikbuzzPrisma = prisma;
}

export async function connectDatabase(): Promise<boolean> {
  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
    logger.info("Connected to PostgreSQL database");
    return true;
  } catch (err) {
    logger.error("Failed to connect to PostgreSQL", {
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
