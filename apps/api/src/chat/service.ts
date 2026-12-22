import type { ChatMessageDTO, UserRole } from "@krikbuzz/shared";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";
import { moderateChatMessage } from "../ai/moderation.js";
import type { WebSocketHub } from "../websocket/hub.js";
import { chatRateLimiter, type SlidingWindowRateLimiter } from "./rateLimiter.js";

export function sanitizeChatText(raw: string): string {
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/</g, "&lt;").replace(/>/g, "&gt;").trim();
}

export async function getMatchChatHistory(matchId: string, limit: number = 60, before?: string): Promise<ChatMessageDTO[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 200);
  const rows = await prisma.chatMessage.findMany({
    where: { matchId, ...(before ? { createdAt: { lt: new Date(before) } } : {}) },
    orderBy: { createdAt: "desc" },
    take: safeLimit,
  });
  return rows.reverse().map((r) => ({
    id: r.id, matchId: r.matchId, userId: r.userId, userName: r.userName,
    userRole: r.userRole, text: r.text, createdAt: r.createdAt.toISOString(),
  }));
}

export async function postChatMessage(input: {
  matchId: string; user: { id: string; name: string; role: UserRole }; text: string;
  wsHub?: WebSocketHub; limiter?: SlidingWindowRateLimiter;
}): Promise<ChatMessageDTO> {
  const match = await prisma.match.findUnique({ where: { id: input.matchId } });
  if (!match) throw new HttpError(404, `Match '${input.matchId}' not found`, "MATCH_NOT_FOUND");

  const limitCheck = (input.limiter ?? chatRateLimiter).check(input.user.id);
  if (!limitCheck.allowed) {
    throw new HttpError(429, `Rate limit exceeded. Maximum 5 messages per 10 seconds. Try again in ${Math.ceil(limitCheck.retryAfterMs / 1000)}s.`, "RATE_LIMITED", { retryAfterMs: limitCheck.retryAfterMs });
  }

  const sanitized = sanitizeChatText(input.text);
  if (!sanitized) throw new HttpError(400, "Message text cannot be empty", "VALIDATION_ERROR");

  const moderation = await moderateChatMessage(input.text);
  await prisma.moderationLog.create({
    data: {
      matchId: input.matchId, userId: input.user.id, userName: input.user.name,
      text: sanitized.slice(0, 500), decision: moderation.decision, reason: moderation.reason, provider: moderation.provider,
    },
  }).catch(() => {});

  if (!moderation.allowed) {
    throw new HttpError(422, `Message blocked by moderation: ${moderation.reason}`, "MODERATION_REJECTED", { moderated: true, reason: moderation.reason });
  }

  const created = await prisma.chatMessage.create({
    data: { matchId: input.matchId, userId: input.user.id, userName: input.user.name, userRole: input.user.role, text: sanitized },
  });
  const dto: ChatMessageDTO = {
    id: created.id, matchId: created.matchId, userId: created.userId, userName: created.userName,
    userRole: created.userRole, text: created.text, createdAt: created.createdAt.toISOString(),
  };
  if (input.wsHub) await input.wsHub.broadcast(input.matchId, { type: "chat", message: dto });
  return dto;
}
