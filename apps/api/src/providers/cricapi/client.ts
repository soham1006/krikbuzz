import { env } from "../../config/env.js";
import {
  cricApiCurrentMatchesResponseSchema,
  cricApiMatchInfoResponseSchema,
  cricScoreResponseSchema,
  type CricApiInfo,
  type CricApiMatch,
  type CricScoreItem,
} from "./schemas.js";

export class CricApiError extends Error {
  statusCode?: number;
  rateLimited: boolean;
  quotaExhausted: boolean;
  retryAfterSec?: number;

  constructor(
    message: string,
    opts?: { statusCode?: number; rateLimited?: boolean; quotaExhausted?: boolean; retryAfterSec?: number }
  ) {
    super(message);
    this.name = "CricApiError";
    this.statusCode = opts?.statusCode;
    this.rateLimited = Boolean(opts?.rateLimited);
    this.quotaExhausted = Boolean(opts?.quotaExhausted);
    this.retryAfterSec = opts?.retryAfterSec;
  }
}

export interface CricApiClientOptions {
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

function isQuotaExhaustionReason(reason?: string): boolean {
  if (!reason) return false;
  return /\b(hits|quota|limit exceeded|blocked|credits)\b/i.test(reason);
}

/**
 * Official Cricket Data API (CricAPI v1) server-side HTTP client.
 * - Reads key strictly from server env (never logs or leaks it in errors).
 * - Uses AbortController timeout.
 * - Retries at most ONCE on transient network/5xx errors; NEVER retries 401/403/429/quota failures.
 */
export class CricApiClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options?: CricApiClientOptions) {
    this.apiKey = (options?.apiKey ?? env.CRICKET_API_KEY ?? "").trim();
    this.baseUrl = (options?.baseUrl ?? env.CRICKET_API_BASE_URL).replace(/\/$/, "");
    this.timeoutMs = options?.timeoutMs ?? 8000;
    this.fetchImpl = options?.fetchImpl ?? fetch;
  }

  isConfigured(): boolean {
    return this.apiKey.length >= 8;
  }

  private redact(text: string): string {
    if (!this.apiKey) return text;
    return text.split(this.apiKey).join("[REDACTED]");
  }

  private async getJson(path: string, params: Record<string, string | number>): Promise<{ json: unknown; status: number }> {
    if (!this.isConfigured()) {
      throw new CricApiError("CRICKET_API_KEY is not configured", { statusCode: 0 });
    }

    const url = new URL(`${this.baseUrl}${path}`);
    url.searchParams.set("apikey", this.apiKey);
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, String(v));
    }

    let lastErr: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const res = await this.fetchImpl(url.toString(), {
          method: "GET",
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });

        if (res.status === 429) {
          const retryRaw = res.headers.get("retry-after");
          const retryAfterSec = retryRaw ? Number.parseInt(retryRaw, 10) : 900;
          throw new CricApiError("CricAPI rate limit exceeded (HTTP 429)", {
            statusCode: 429,
            rateLimited: true,
            retryAfterSec: Number.isFinite(retryAfterSec) ? retryAfterSec : 900,
          });
        }

        if (res.status === 401 || res.status === 403) {
          throw new CricApiError(`CricAPI authentication failed (HTTP ${res.status})`, {
            statusCode: res.status,
          });
        }

        if (res.status >= 500) {
          lastErr = new CricApiError(`CricAPI server error (HTTP ${res.status})`, {
            statusCode: res.status,
          });
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 800));
            continue;
          }
          throw lastErr;
        }

        if (!res.ok) {
          throw new CricApiError(`CricAPI request failed (HTTP ${res.status})`, {
            statusCode: res.status,
          });
        }

        const json = await res.json();
        return { json, status: res.status };
      } catch (err) {
        if (err instanceof CricApiError && err.statusCode && err.statusCode < 500) {
          throw err;
        }
        const safeMsg =
          err instanceof Error
            ? this.redact(err.name === "AbortError" ? `CricAPI request timed out after ${this.timeoutMs}ms` : err.message)
            : "Unknown CricAPI network error";
        lastErr = err instanceof CricApiError ? err : new CricApiError(safeMsg);
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
      } finally {
        clearTimeout(timer);
      }
    }

    throw lastErr instanceof CricApiError ? lastErr : new CricApiError("CricAPI request failed");
  }

  /**
   * Fetch current live/upcoming/recent matches (1 API hit).
   */
  async fetchCurrentMatches(offset: number = 0): Promise<{ matches: CricApiMatch[]; info?: CricApiInfo; statusCode: number }> {
    const { json, status } = await this.getJson("/currentMatches", { offset });
    const parsed = cricApiCurrentMatchesResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new CricApiError("Invalid response format from CricAPI currentMatches", { statusCode: status });
    }
    if (parsed.data.status !== "success") {
      const reason = parsed.data.reason || "Provider returned failure status";
      throw new CricApiError(this.redact(reason), {
        statusCode: status,
        quotaExhausted: isQuotaExhaustionReason(reason),
      });
    }
    return { matches: parsed.data.data, info: parsed.data.info, statusCode: status };
  }

  /**
   * Fetch lightweight live + upcoming + recent scoreboard feed (1 API hit total!).
   */
  async fetchCricScore(): Promise<{ items: CricScoreItem[]; info?: CricApiInfo; statusCode: number }> {
    const { json, status } = await this.getJson("/cricScore", {});
    const parsed = cricScoreResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new CricApiError("Invalid response format from CricAPI cricScore", { statusCode: status });
    }
    if (parsed.data.status !== "success") {
      const reason = parsed.data.reason || "Provider returned failure status";
      throw new CricApiError(this.redact(reason), {
        statusCode: status,
        quotaExhausted: isQuotaExhaustionReason(reason),
      });
    }
    return { items: parsed.data.data, info: parsed.data.info, statusCode: status };
  }

  /**
   * Fetch details for a single match by provider ID (1 API hit).
   */
  async fetchMatchInfo(providerMatchId: string): Promise<{ match: CricApiMatch; info?: CricApiInfo; statusCode: number }> {
    const { json, status } = await this.getJson("/match_info", { id: providerMatchId });
    const parsed = cricApiMatchInfoResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new CricApiError("Invalid response format from CricAPI match_info", { statusCode: status });
    }
    if (parsed.data.status !== "success" || !parsed.data.data) {
      const reason = parsed.data.reason || "Match info unavailable";
      throw new CricApiError(this.redact(reason), {
        statusCode: status,
        quotaExhausted: isQuotaExhaustionReason(reason),
      });
    }
    return { match: parsed.data.data, info: parsed.data.info, statusCode: status };
  }
}
