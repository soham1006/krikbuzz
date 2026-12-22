import { Prisma } from "@prisma/client";
import type { CricketProviderStatus, MatchDTO } from "@krikbuzz/shared";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { prisma } from "../../db/prisma.js";
import type { WebSocketHub } from "../../websocket/hub.js";
import { CricApiClient, CricApiError } from "./client.js";
import { isInternationalCricScore } from "./filter.js";
import {
  buildMatchFingerprint,
  buildProviderScoreboard,
  normalizeCricScoreMatch,
} from "./normalizer.js";
import { ProviderQuotaManager } from "./quota.js";

// Dedicated PostgreSQL advisory lock ID so only ONE poller runs across multiple API instances.
const POLLER_ADVISORY_LOCK_KEY = 948271001;

export interface SyncResult {
  synced: boolean;
  skippedReason?: string;
  fetchedTotal: number;
  internationalCount: number;
  upsertedCount: number;
  broadcastCount: number;
  requestsUsed: number;
  dailyLimit: number;
}

export class CricketPoller {
  private client: CricApiClient;
  private quota: ProviderQuotaManager;
  private wsHub: WebSocketHub;
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private syncing = false;
  private hasLeaderLock = false;
  private lastFingerprints = new Map<string, string>();
  private lastCachedAt = 0;

  constructor(options: {
    client?: CricApiClient;
    quota?: ProviderQuotaManager;
    wsHub: WebSocketHub;
  }) {
    this.client = options.client ?? new CricApiClient();
    this.quota = options.quota ?? new ProviderQuotaManager();
    this.wsHub = options.wsHub;
  }

  isConfigured(): boolean {
    return this.client.isConfigured();
  }

  private async tryAcquireLeaderLock(): Promise<boolean> {
    if (this.hasLeaderLock) return true;
    try {
      const rows = await prisma.$queryRaw<Array<{ locked: boolean }>>(
        Prisma.sql`SELECT pg_try_advisory_lock(${POLLER_ADVISORY_LOCK_KEY}) AS locked`
      );
      this.hasLeaderLock = Boolean(rows[0]?.locked);
      return this.hasLeaderLock;
    } catch (err) {
      logger.warn("Failed to acquire CricketPoller advisory lock", {
        error: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  }

  private async releaseLeaderLock(): Promise<void> {
    if (!this.hasLeaderLock) return;
    try {
      await prisma.$queryRaw(Prisma.sql`SELECT pg_advisory_unlock(${POLLER_ADVISORY_LOCK_KEY})`);
    } catch {
      // ignore on shutdown
    } finally {
      this.hasLeaderLock = false;
    }
  }

  start(): void {
    if (this.running) return;
    if (!env.CRICKET_SYNC_ENABLED || !this.client.isConfigured()) {
      logger.info("Cricket Data API poller disabled (CRICKET_API_KEY not configured)");
      return;
    }
    this.running = true;
    logger.info("Cricket Data API poller starting", {
      activeIntervalMs: env.CRICKET_POLL_INTERVAL_ACTIVE_MS,
      idleIntervalMs: env.CRICKET_POLL_INTERVAL_IDLE_MS,
      dailyLimit: env.CRICKET_API_DAILY_LIMIT,
    });
    void this.runScheduledTick();
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    await this.releaseLeaderLock();
  }

  private scheduleNext(delayMs: number): void {
    if (!this.running) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.runScheduledTick();
    }, delayMs);
    this.timer.unref?.();
  }

  private async runScheduledTick(): Promise<void> {
    if (!this.running) return;
    const locked = await this.tryAcquireLeaderLock();
    if (!locked) {
      logger.debug("Another API instance holds the CricketPoller leader lock; skipping tick");
      this.scheduleNext(env.CRICKET_POLL_INTERVAL_ACTIVE_MS);
      return;
    }

    await this.syncNow({ force: false });

    // Adaptive interval: faster (e.g. 15 min) when active international match exists, slower (30 min) when idle
    const activeCount = await prisma.match
      .count({ where: { source: "cricapi", status: { in: ["live", "innings_break"] } } })
      .catch(() => 0);

    const nextDelay =
      activeCount > 0 ? env.CRICKET_POLL_INTERVAL_ACTIVE_MS : env.CRICKET_POLL_INTERVAL_IDLE_MS;
    this.scheduleNext(nextDelay);
  }

  /**
   * Perform a single quota-safe sync of current international fixtures from CricAPI.
   * Respects caching, daily limit, and 429 cooldowns. Never invents data.
   */
  async syncNow(options: { force?: boolean } = {}): Promise<SyncResult> {
    const quotaCheck = await this.quota.canMakeRequest();
    if (!this.client.isConfigured()) {
      return {
        synced: false,
        skippedReason: "CRICKET_API_KEY is not configured",
        fetchedTotal: 0,
        internationalCount: 0,
        upsertedCount: 0,
        broadcastCount: 0,
        requestsUsed: quotaCheck.requestsUsed,
        dailyLimit: quotaCheck.dailyLimit,
      };
    }

    if (this.syncing) {
      return {
        synced: false,
        skippedReason: "Sync already in progress",
        fetchedTotal: 0,
        internationalCount: 0,
        upsertedCount: 0,
        broadcastCount: 0,
        requestsUsed: quotaCheck.requestsUsed,
        dailyLimit: quotaCheck.dailyLimit,
      };
    }

    // Prevent rapid repeated fetches (minimum 60s cache window even for manual admin triggers)
    if (!options.force && Date.now() - this.lastCachedAt < 60_000) {
      return {
        synced: false,
        skippedReason: "Using recently cached provider response (< 60s old)",
        fetchedTotal: 0,
        internationalCount: 0,
        upsertedCount: 0,
        broadcastCount: 0,
        requestsUsed: quotaCheck.requestsUsed,
        dailyLimit: quotaCheck.dailyLimit,
      };
    }

    if (!quotaCheck.allowed) {
      logger.warn("Cricket Data API sync skipped due to quota guard", { reason: quotaCheck.reason });
      return {
        synced: false,
        skippedReason: quotaCheck.reason,
        fetchedTotal: 0,
        internationalCount: 0,
        upsertedCount: 0,
        broadcastCount: 0,
        requestsUsed: quotaCheck.requestsUsed,
        dailyLimit: quotaCheck.dailyLimit,
      };
    }

    this.syncing = true;
    try {
      // Single API hit returns ALL live, upcoming, and recent matches (~230 rows)
      const { items, info, statusCode } = await this.client.fetchCricScore();
      const now = new Date();
      this.lastCachedAt = now.getTime();

      const updatedQuota = await this.quota.recordRequestOutcome({
        success: true,
        statusCode,
        providerHitsToday: info?.hitsToday ?? null,
        now,
      });

      const international = items.filter(isInternationalCricScore);
      let upsertedCount = 0;
      let broadcastCount = 0;

      for (const raw of international) {
        const normalized = normalizeCricScoreMatch(raw, now.getTime());

        // Preserve any existing specific venue (e.g. from currentMatches / match_info)
        const existing = await prisma.match.findUnique({
          where: { providerMatchId: normalized.providerMatchId },
          select: { venue: true },
        });
        const resolvedVenue =
          normalized.venue && normalized.venue !== "TBD"
            ? normalized.venue
            : existing?.venue && existing.venue !== "TBD"
              ? existing.venue
              : "TBD";

        const saved = await prisma.match.upsert({
          where: { providerMatchId: normalized.providerMatchId },
          update: {
            title: normalized.title,
            series: normalized.series,
            venue: resolvedVenue,
            format: normalized.format,
            matchType: normalized.matchType,
            maxOvers: normalized.maxOvers,
            teamA: normalized.teamA,
            teamAShort: normalized.teamAShort,
            teamAColor: normalized.teamAColor,
            teamB: normalized.teamB,
            teamBShort: normalized.teamBShort,
            teamBColor: normalized.teamBColor,
            status: normalized.status,
            isInternational: true,
            startTimeUtc: normalized.startTimeUtc,
            providerStatusText: normalized.statusText,
            providerScoreJson: normalized.providerScores as unknown as Prisma.InputJsonValue,
            providerTeamInfoJson: normalized.providerTeamInfo as unknown as Prisma.InputJsonValue,
            matchStarted: normalized.matchStarted,
            matchEnded: normalized.matchEnded,
            hasBallByBall: false,
            lastSyncedAt: now,
          },
          create: {
            id: normalized.id,
            providerMatchId: normalized.providerMatchId,
            source: "cricapi",
            title: normalized.title,
            series: normalized.series,
            venue: resolvedVenue,
            format: normalized.format,
            matchType: normalized.matchType,
            maxOvers: normalized.maxOvers,
            teamA: normalized.teamA,
            teamAShort: normalized.teamAShort,
            teamAColor: normalized.teamAColor,
            teamB: normalized.teamB,
            teamBShort: normalized.teamBShort,
            teamBColor: normalized.teamBColor,
            status: normalized.status,
            isInternational: true,
            startTimeUtc: normalized.startTimeUtc,
            providerStatusText: normalized.statusText,
            providerScoreJson: normalized.providerScores as unknown as Prisma.InputJsonValue,
            providerTeamInfoJson: normalized.providerTeamInfo as unknown as Prisma.InputJsonValue,
            matchStarted: normalized.matchStarted,
            matchEnded: normalized.matchEnded,
            hasBallByBall: false,
            lastSyncedAt: now,
          },
        });
        upsertedCount += 1;

        const dto: MatchDTO = {
          id: saved.id,
          title: saved.title,
          series: saved.series,
          venue: saved.venue,
          format: saved.format,
          maxOvers: saved.maxOvers,
          teamA: saved.teamA,
          teamAShort: saved.teamAShort,
          teamAColor: saved.teamAColor,
          teamB: saved.teamB,
          teamBShort: saved.teamBShort,
          teamBColor: saved.teamBColor,
          status: normalized.status,
          statusText: normalized.statusText,
          source: "cricapi",
          providerMatchId: saved.providerMatchId,
          matchType: saved.matchType,
          isInternational: true,
          startTimeUtc: saved.startTimeUtc?.toISOString() ?? null,
          providerScores: normalized.providerScores,
          providerTeamInfo: normalized.providerTeamInfo,
          matchStarted: saved.matchStarted,
          matchEnded: saved.matchEnded,
          hasBallByBall: false,
          lastSyncedAt: now.toISOString(),
          isDataDelayed: false,
          isSimulated: false,
          simulationNotice: null,
          lastSeq: 0,
          cycle: 0,
          cycleStartSeq: 0,
          scoreboard: buildProviderScoreboard({
            id: saved.id,
            maxOvers: saved.maxOvers,
            teamA: saved.teamA,
            teamAShort: saved.teamAShort,
            teamB: saved.teamB,
            teamBShort: saved.teamBShort,
            status: normalized.status,
            providerStatusText: normalized.statusText,
            providerScores: normalized.providerScores,
          }),
          createdAt: saved.createdAt.toISOString(),
          updatedAt: saved.updatedAt.toISOString(),
        };

        // Broadcast via Redis Pub/Sub -> WebSocket ONLY if actual match data changed
        const fingerprint = buildMatchFingerprint(dto);
        if (this.lastFingerprints.get(dto.id) !== fingerprint) {
          this.lastFingerprints.set(dto.id, fingerprint);
          await this.wsHub.broadcast(dto.id, { type: "match_update", match: dto });
          broadcastCount += 1;
        }
      }

      logger.info("Cricket Data API cricScore sync completed", {
        fetchedTotal: items.length,
        internationalCount: international.length,
        upsertedCount,
        broadcastCount,
        requestsUsed: updatedQuota.requestsUsed,
        providerHitsToday: updatedQuota.providerHitsToday,
        dailyLimit: updatedQuota.dailyLimit,
      });

      return {
        synced: true,
        fetchedTotal: items.length,
        internationalCount: international.length,
        upsertedCount,
        broadcastCount,
        requestsUsed: updatedQuota.requestsUsed,
        dailyLimit: updatedQuota.dailyLimit,
      };
    } catch (err) {
      const apiErr = err instanceof CricApiError ? err : null;
      const safeMessage = err instanceof Error ? err.message : "Provider sync error";
      const updatedQuota = await this.quota
        .recordRequestOutcome({
          success: false,
          statusCode: apiErr?.statusCode,
          errorMessage: safeMessage,
          rateLimited: apiErr?.rateLimited,
          quotaExhausted: apiErr?.quotaExhausted,
          retryAfterSec: apiErr?.retryAfterSec,
        })
        .catch(() => null);

      logger.warn("Cricket Data API sync failed", {
        error: safeMessage,
        statusCode: apiErr?.statusCode,
        rateLimited: apiErr?.rateLimited,
        quotaExhausted: apiErr?.quotaExhausted,
      });

      return {
        synced: false,
        skippedReason: safeMessage,
        fetchedTotal: 0,
        internationalCount: 0,
        upsertedCount: 0,
        broadcastCount: 0,
        requestsUsed: updatedQuota?.requestsUsed ?? quotaCheck.requestsUsed,
        dailyLimit: updatedQuota?.dailyLimit ?? quotaCheck.dailyLimit,
      };
    } finally {
      this.syncing = false;
    }
  }

  async getStatus(): Promise<CricketProviderStatus> {
    const [quotaRow, realMatchCount] = await Promise.all([
      this.quota.ensureTodayRecord().catch(() => null),
      prisma.match.count({ where: { source: "cricapi" } }).catch(() => 0),
    ]);

    const effectiveUsed = Math.max(quotaRow?.requestsUsed ?? 0, quotaRow?.providerHitsToday ?? 0);
    const limit = quotaRow?.dailyLimit ?? env.CRICKET_API_DAILY_LIMIT;
    const blocked = Boolean(quotaRow?.blockedUntil && quotaRow.blockedUntil > new Date());

    return {
      configured: this.client.isConfigured(),
      provider: "cricapi",
      pollingActive: this.running,
      hasLeaderLock: this.hasLeaderLock,
      dateKey: quotaRow?.dateKey ?? new Date().toISOString().slice(0, 10),
      requestsUsed: quotaRow?.requestsUsed ?? 0,
      dailyLimit: limit,
      providerHitsToday: quotaRow?.providerHitsToday ?? null,
      quotaExhausted: blocked || effectiveUsed >= limit,
      lastRequestAt: quotaRow?.lastRequestAt?.toISOString() ?? null,
      lastSuccessAt: quotaRow?.lastSuccessAt?.toISOString() ?? null,
      lastStatusCode: quotaRow?.lastStatusCode ?? null,
      lastError: quotaRow?.lastError ?? null,
      blockedUntil: quotaRow?.blockedUntil?.toISOString() ?? null,
      activePollIntervalMs: env.CRICKET_POLL_INTERVAL_ACTIVE_MS,
      idlePollIntervalMs: env.CRICKET_POLL_INTERVAL_IDLE_MS,
      staleAfterMs: env.CRICKET_STALE_AFTER_MS,
      realMatchCount,
    };
  }
}
