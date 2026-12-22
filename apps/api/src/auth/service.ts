import bcrypt from "bcryptjs";
import type { PublicUser } from "@krikbuzz/shared";
import { prisma } from "../db/prisma.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { HttpError } from "../middleware/errorHandler.js";
import { signAuthToken } from "../middleware/auth.js";

const BCRYPT_ROUNDS = 10;

export async function signupUser(input: {
  email: string;
  password: string;
  name: string;
}): Promise<{ token: string; user: PublicUser }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanName = input.name.trim();

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new HttpError(409, "An account with this email already exists", "EMAIL_TAKEN");
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: { email: normalizedEmail, passwordHash, name: cleanName, role: "fan" },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  });

  const publicUser: PublicUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
  return { token: signAuthToken(publicUser), user: publicUser };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ token: string; user: PublicUser }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) throw new HttpError(401, "Invalid email or password", "INVALID_CREDENTIALS");

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) throw new HttpError(401, "Invalid email or password", "INVALID_CREDENTIALS");

  const publicUser: PublicUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
  return { token: signAuthToken(publicUser), user: publicUser };
}

export async function getUserById(userId: string): Promise<PublicUser | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  });
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function bootstrapAdminFromEnv(): Promise<void> {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) return;
  const email = env.ADMIN_EMAIL.trim().toLowerCase();
  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      if (existing.role !== "admin") {
        await prisma.user.update({ where: { id: existing.id }, data: { role: "admin" } });
      }
      return;
    }
    const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, BCRYPT_ROUNDS);
    await prisma.user.create({
      data: { email, passwordHash, name: env.ADMIN_NAME || "Krikbuzz Admin", role: "admin" },
    });
    logger.info("Bootstrapped admin account from environment", { email });
  } catch (err) {
    logger.warn("Admin bootstrap skipped", {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
