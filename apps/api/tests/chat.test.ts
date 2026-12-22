import { describe, expect, it } from "vitest";
import { SlidingWindowRateLimiter } from "../src/chat/rateLimiter.js";
import { sanitizeChatText } from "../src/chat/service.js";
import { clearModerationCache, moderateChatMessage } from "../src/ai/moderation.js";

describe("Fan Chat Rate Limiting, Sanitization & Moderation", () => {
  it("allows 5 messages per 10 seconds per user and rejects the 6th", () => {
    const limiter = new SlidingWindowRateLimiter(5, 10_000);
    const t0 = 1_000_000;
    for (let i = 0; i < 5; i++) expect(limiter.check("user-1", t0 + i * 500).allowed).toBe(true);
    const sixth = limiter.check("user-1", t0 + 3000);
    expect(sixth.allowed).toBe(false);
    expect(sixth.retryAfterMs).toBeGreaterThan(0);
    expect(limiter.check("user-2", t0 + 3000).allowed).toBe(true);
    expect(limiter.check("user-1", t0 + 10_500).allowed).toBe(true);
  });

  it("sanitizes angle brackets and control characters", () => {
    expect(sanitizeChatText("  <script>alert(1)</script> Six!\u0007 ")).toBe("&lt;script&gt;alert(1)&lt;/script&gt; Six!");
  });

  it("blocks abusive and threatening chat messages deterministically", async () => {
    clearModerationCache();
    const abusive = await moderateChatMessage("You are a fucking idiot, go kill yourself");
    expect(abusive.allowed).toBe(false);
    expect(abusive.decision).toBe("blocked");
    const clean = await moderateChatMessage("What a magnificent cover drive by Kohli!");
    expect(clean.allowed).toBe(true);
  });
});
