import { CHAT_RATE_LIMIT } from "@krikbuzz/shared";

export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();
  private maxEvents: number;
  private windowMs: number;

  constructor(maxEvents: number = CHAT_RATE_LIMIT.MAX_MESSAGES, windowMs: number = CHAT_RATE_LIMIT.WINDOW_MS) {
    this.maxEvents = maxEvents;
    this.windowMs = windowMs;
  }

  check(key: string, now: number = Date.now()) {
    const cutoff = now - this.windowMs;
    const timestamps = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (timestamps.length >= this.maxEvents) {
      const retryAfterMs = Math.max(0, timestamps[0] + this.windowMs - now);
      this.hits.set(key, timestamps);
      return { allowed: false, remaining: 0, retryAfterMs };
    }
    timestamps.push(now);
    this.hits.set(key, timestamps);
    if (this.hits.size > 5000) {
      for (const [k, list] of this.hits.entries()) {
        if (list.every((ts) => ts <= cutoff)) this.hits.delete(k);
      }
    }
    return { allowed: true, remaining: Math.max(0, this.maxEvents - timestamps.length), retryAfterMs: 0 };
  }

  reset(key?: string) {
    if (key) this.hits.delete(key);
    else this.hits.clear();
  }
}

export const chatRateLimiter = new SlidingWindowRateLimiter();
