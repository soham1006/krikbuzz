import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { logger } from "../config/logger.js";

export class HttpError extends Error {
  statusCode: number;
  code?: string;
  details?: unknown;

  constructor(statusCode: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.name = "HttpError";
  }
}

export function asyncHandler<T extends Request = Request>(
  fn: (req: T, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: T, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
    code: "NOT_FOUND",
  });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code ?? "HTTP_ERROR",
      ...(err.details ? { details: err.details } : {}),
    });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: "Validation failed",
      code: "VALIDATION_ERROR",
      details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  if (typeof err === "object" && err !== null && "code" in err) {
    const prismaCode = (err as { code?: string }).code;
    if (prismaCode === "P2002") {
      return res.status(409).json({ error: "Resource already exists", code: "CONFLICT" });
    }
    if (prismaCode === "P2025") {
      return res.status(404).json({ error: "Resource not found", code: "NOT_FOUND" });
    }
  }
  logger.error("Unhandled API error", {
    method: req.method,
    url: req.originalUrl,
    error: err instanceof Error ? err.message : String(err),
  });
  return res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
}
