import { describe, expect, it } from "vitest";
import { DEFAULT_ROSTERS, reconstructScoreboard, type BallDTO, type RosterConfig } from "@krikbuzz/shared";
import { buildFactsForIntent, classifyAskIntent } from "../src/ai/askMatch.js";
import { generateGroundedCommentary } from "../src/ai/commentary.js";
import { clearModerationCache, moderateChatMessage } from "../src/ai/moderation.js";
import { SlidingWindowRateLimiter } from "../src/chat/rateLimiter.js";

const ROSTER: RosterConfig = {
  teamAShort: "IND",
  teamBShort: "AUS",
  teamAPlayers: DEFAULT_ROSTERS.IND.players.map((p) => p.name),
  teamBPlayers: DEFAULT_ROSTERS.AUS.players.map((p) => p.name),
  maxOvers: 20,
};

const SAMPLE_BALLS: BallDTO[] = [
  {
    matchId: "demo",
    seq: 1,
    innings: 1,
    over: 1,
    ball: 1,
    legalBallInOver: 1,
    battingTeam: "IND",
    bowlingTeam: "AUS",
    batter: "R. Sharma",
    nonStriker: "V. Kohli",
    bowler: "T. David",
    runs: 4,
    extras: 0,
    extrasType: "none",
    totalRuns: 4,
    isLegal: true,
    isWicket: false,
    wicketType: null,
    dismissedBatter: null,
    timestamp: new Date().toISOString(),
  },
  {
    matchId: "demo",
    seq: 2,
    innings: 1,
    over: 1,
    ball: 2,
    legalBallInOver: 2,
    batter: "R. Sharma",
    nonStriker: "V. Kohli",
    bowler: "T. David",
    runs: 6,
    extras: 0,
    extrasType: "none",
    totalRuns: 6,
    isLegal: true,
    isWicket: false,
    wicketType: null,
    dismissedBatter: null,
    timestamp: new Date().toISOString(),
  },
  {
    matchId: "demo",
    seq: 3,
    innings: 1,
    over: 1,
    ball: 3,
    legalBallInOver: 3,
    batter: "R. Sharma",
    nonStriker: "V. Kohli",
    bowler: "T. David",
    runs: 0,
    extras: 0,
    extrasType: "none",
    totalRuns: 0,
    isLegal: true,
    isWicket: true,
    wicketType: "caught",
    dismissedBatter: "R. Sharma",
    timestamp: new Date().toISOString(),
  },
];

describe("AI Grounding, Moderation & Chat Rate Limiting", () => {
  it("produces deterministic grounded commentary fallback without Gemini key", async () => {
    const res = await generateGroundedCommentary(SAMPLE_BALLS[1], {
      battingTeam: "IND",
      bowlingTeam: "AUS",
      score: "10/0",
      overs: "0.2",
      target: null,
    });
    expect(res.source).toBe("fallback");
    expect(res.text).toContain("R. Sharma");
    expect(res.text).toContain("SIX");
  });

  it("answers grounded match questions from scoreboard facts and refuses unsupported questions", () => {
    const sb = reconstructScoreboard("demo", SAMPLE_BALLS, ROSTER, 0);

    expect(classifyAskIntent("Who is the top scorer?")).toBe("top_scorer");
    const topScorer = buildFactsForIntent("top_scorer", sb);
    expect(topScorer?.deterministicAnswer).toContain("R. Sharma");
    expect(topScorer?.deterministicAnswer).toContain("10 runs");

    expect(classifyAskIntent("How many wickets have fallen?")).toBe("wickets");
    const wickets = buildFactsForIntent("wickets", sb);
    expect(wickets?.deterministicAnswer).toContain("1 wicket");

    expect(classifyAskIntent("How many sixes have been hit?")).toBe("sixes");
    const sixes = buildFactsForIntent("sixes", sb);
    expect(sixes?.deterministicAnswer).toContain("1 six");

    expect(classifyAskIntent("What is the weather forecast at the stadium?")).toBe("unknown");
    expect(classifyAskIntent("Who will win the match?")).toBe("unknown");
  });

  it("rejects abusive chat messages and allows clean fan messages", async () => {
    clearModerationCache();
    const blocked = await moderateChatMessage("You are an idiot, fuck off!");
    expect(blocked.allowed).toBe(false);
    expect(blocked.decision).toBe("blocked");

    const allowed = await moderateChatMessage("What a brilliant cover drive by Kohli!");
    expect(allowed.allowed).toBe(true);
  });

  it("enforces sliding-window rate limit of 5 messages per 10 seconds", () => {
    const limiter = new SlidingWindowRateLimiter(5, 10_000);
    const t0 = 1_000_000;

    for (let i = 0; i < 5; i++) {
      expect(limiter.check("user-1", t0 + i * 100).allowed).toBe(true);
    }
    const sixth = limiter.check("user-1", t0 + 2000);
    expect(sixth.allowed).toBe(false);
    expect(sixth.retryAfterMs).toBeGreaterThan(0);

    // After 10 seconds window passes, user can send again
    expect(limiter.check("user-1", t0 + 10_001).allowed).toBe(true);
  });
});
