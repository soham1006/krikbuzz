import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import type { UserRole } from "@krikbuzz/shared";
import { env } from "../config/env.js";
import { HttpError } from "./errorHandler.js";

export interface AuthTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedRequest extends Request {
  user?: { id: string; email: string; name: string; role: UserRole };
}

export function signAuthToken(user: {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}): string {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name, role: user.role },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"] }
  );
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  return jwt.verify(token, env.JWT_SECRET) as AuthTokenPayload;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const parts = header.split(" ");
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") return null;
  return parts[1].trim() || null;
}

export function requireAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) return next(new HttpError(401, "Authentication required", "UNAUTHORIZED"));
  try {
    const payload = verifyAuthToken(token);
    req.user = { id: payload.sub, email: payload.email, name: payload.name, role: payload.role };
    return next();
  } catch {
    return next(new HttpError(401, "Invalid or expired token", "INVALID_TOKEN"));
  }
}

export function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) return next();
  try {
    const payload = verifyAuthToken(token);
    req.user = { id: payload.sub, email: payload.email, name: payload.name, role: payload.role };
  } catch {
    // ignore
  }
  return next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new HttpError(401, "Authentication required", "UNAUTHORIZED"));
    if (!roles.includes(req.user.role)) {
      return next(new HttpError(403, "Insufficient permissions", "FORBIDDEN"));
    }
    return next();
  };
}

export const requireAdmin = requireRole("admin");
