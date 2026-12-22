import { prisma } from "../../db/prisma.js";
import { env } from "../../config/env.js";

const PROVIDER_NAME = "cricapi";

export function getUtcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
}

export function getNextUtcMidnight(date: Date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1, 0, 0, 5));
}

export interface QuotaCheckResult {
  allowed: boolean;
  reason?: string;
  dateKey: string;
  requestsUsed: number;
  dailyLimit: number;
  providerHitsToday: number | null;
  blockedUntil: Date | null;
}

/**
 * Persistent daily quota manager backed by PostgreSQL so restarts and
 * multiple API instances never exceed the free-plan ~100 hits/day ceiling.
 */
export class ProviderQuotaManager {
  private dailyLimit: number;

  constructor(dailyLimit: number = env.CRICKET_API_DAILY_LIMIT) {
    this.dailyLimit = dailyLimit;
  }

  private idForDate(dateKey: string): string {
    return `${PROVIDER_NAME}:${dateKey}`;
  }

  async ensureTodayRecord(now: Date = new Date()) {
    const dateKey = getUtcDateKey(now);
    const id = this.idForDate(dateKey);
    return prisma.providerQuota.upsert({
      where: { id },
      update: { dailyLimit: this.dailyLimit },
      create: { id, provider: PROVIDER_NAME, dateKey, requestsUsed: 0, dailyLimit: this.dailyLimit },
    });
  }

  async canMakeRequest(now: Date = new Date()): Promise<QuotaCheckResult> {
    const row = await this.ensureTodayRecord(now);
    if (row.blockedUntil && row.blockedUntil > now) {
      return {
        allowed: false,
        reason: `Provider paused until ${row.blockedUntil.toISOString()} (${row.lastError || "rate limit/quota"})`,
        dateKey: row.dateKey,
        requestsUsed: row.requestsUsed,
        dailyLimit: row.dailyLimit,
        providerHitsToday: row.providerHitsToday,
        blockedUntil: row.blockedUntil,
      };
    }

    const effectiveUsed = Math.max(row.requestsUsed, row.providerHitsToday ?? 0);
    if (effectiveUsed >= row.dailyLimit) {
      return {
        allowed: false,
        reason: `Daily safe quota reached (${effectiveUsed}/${row.dailyLimit} requests used today)`,
        dateKey: row.dateKey,
        requestsUsed: row.requestsUsed,
        dailyLimit: row.dailyLimit,
        providerHitsToday: row.providerHitsToday,
        blockedUntil: row.blockedUntil,
      };
    }

    return {
      allowed: true,
      dateKey: row.dateKey,
      requestsUsed: row.requestsUsed,
      dailyLimit: row.dailyLimit,
      providerHitsToday: row.providerHitsToday,
      blockedUntil: row.blockedUntil,
    };
  }

  async recordRequestOutcome(outcome: {
    success: boolean;
    statusCode?: number;
    providerHitsToday?: number | null;
    errorMessage?: string | null;
    rateLimited?: boolean;
    quotaExhausted?: boolean;
    retryAfterSec?: number;
    now?: Date;
  }) {
    const now = outcome.now ?? new Date();
    const dateKey = getUtcDateKey(now);
    const id = this.idForDate(dateKey);

    let blockedUntil: Date | null = null;
    if (outcome.quotaExhausted) {
      blockedUntil = getNextUtcMidnight(now);
    } else if (outcome.rateLimited) {
      const waitMs = Math.max(outcome.retryAfterSec ?? 900, 60) * 1000; // default 15 min cooldown on 429
      blockedUntil = new Date(now.getTime() + waitMs);
    }

    const current = await this.ensureTodayRecord(now);
    const nextProviderHits =
      typeof outcome.providerHitsToday === "number"
        ? Math.max(current.providerHitsToday ?? 0, outcome.providerHitsToday)
        : current.providerHitsToday;

    return prisma.providerQuota.update({
      where: { id },
      data: {
        requestsUsed: { increment: 1 },
        providerHitsToday: nextProviderHits,
        lastRequestAt: now,
        ...(outcome.success ? { lastSuccessAt: now, lastError: null, blockedUntil: null } : {}),
        ...(typeof outcome.statusCode === "number" ? { lastStatusCode: outcome.statusCode } : {}),
        ...(outcome.errorMessage ? { lastError: outcome.errorMessage.slice(0, 240) } : {}),
        ...(blockedUntil ? { blockedUntil } : {}),
      },
    });
  }
}
