import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  classifyMatchCategory,
  selectFeaturedMatch,
  type CategorizableMatch,
  type WsServerEvent,
} from "@krikbuzz/shared";
import { CricApiClient, CricApiError } from "../src/providers/cricapi/client.js";
import {
  formatLabelForMatchType,
  isInternationalCricScore,
  isInternationalFixture,
  maxOversForMatchType,
} from "../src/providers/cricapi/filter.js";
import {
  buildMatchFingerprint,
  buildProviderScoreboard,
  normalizeCricApiMatch,
  normalizeCricScoreMatch,
} from "../src/providers/cricapi/normalizer.js";
import { getNextUtcMidnight, getUtcDateKey } from "../src/providers/cricapi/quota.js";
import type { CricApiMatch } from "../src/providers/cricapi/schemas.js";
import { InMemoryEventBus } from "../src/websocket/eventBus.js";

const SECRET_TEST_KEY = "test_secret_cricapi_key_123456";

function makeMatch(overrides: Partial<CricApiMatch> = {}): CricApiMatch {
  return {
    id: "intl-match-001",
    name: "India vs England, 2nd ODI",
    matchType: "odi",
    status: "India opt to bat",
    venue: "Lord's, London",
    date: "2026-12-22",
    dateTimeGMT: "2026-12-22T10:00:00",
    teams: ["India", "England"],
    teamInfo: [
      { name: "India", shortname: "IND", img: "" },
      { name: "England", shortname: "ENG", img: "" },
    ],
    score: [{ r: 142, w: 3, o: 24.4, inning: "India Inning 1" }],
    matchStarted: true,
    matchEnded: false,
    ...overrides,
  };
}

describe("Cricket Data API (CricAPI) integration — mocked provider", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("1. sends apikey server-side, parses valid currentMatches response, and reports info.hitsToday", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: "success",
          info: { hitsToday: 12, hitsLimit: 100 },
          data: [makeMatch()],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const client = new CricApiClient({ apiKey: SECRET_TEST_KEY, fetchImpl: fetchMock });
    expect(client.isConfigured()).toBe(true);

    const result = await client.fetchCurrentMatches(0);
    expect(result.matches).toHaveLength(1);
    expect(result.info?.hitsToday).toBe(12);
    expect(result.statusCode).toBe(200);
    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain("/currentMatches");
    expect(calledUrl).toContain(`apikey=${SECRET_TEST_KEY}`);
  });

  it("2. redacts API key on network/provider errors and does not retry 401/403/429/quota errors", async () => {
    // 401 auth failure — single attempt only
    const authFailFetch = vi.fn().mockResolvedValue(new Response("Unauthorized", { status: 401 }));
    const authClient = new CricApiClient({ apiKey: SECRET_TEST_KEY, fetchImpl: authFailFetch });
    await expect(authClient.fetchCurrentMatches()).rejects.toMatchObject({
      name: "CricApiError",
      statusCode: 401,
    });
    expect(authFailFetch).toHaveBeenCalledTimes(1);

    // 429 rate limit — single attempt only with retryAfterSec parsed
    const rateLimitFetch = vi.fn().mockResolvedValue(
      new Response("Too many requests", { status: 429, headers: { "retry-after": "600" } })
    );
    const rlClient = new CricApiClient({ apiKey: SECRET_TEST_KEY, fetchImpl: rateLimitFetch });
    await expect(rlClient.fetchCurrentMatches()).rejects.toMatchObject({
      statusCode: 429,
      rateLimited: true,
      retryAfterSec: 600,
    });
    expect(rateLimitFetch).toHaveBeenCalledTimes(1);

    // Quota exhaustion in JSON body
    const quotaFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: "failure",
          reason: `Blocked key ${SECRET_TEST_KEY}: daily hits limit exceeded`,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    const quotaClient = new CricApiClient({ apiKey: SECRET_TEST_KEY, fetchImpl: quotaFetch });
    try {
      await quotaClient.fetchCurrentMatches();
      expect.fail("Expected CricApiError");
    } catch (err) {
      expect(err).toBeInstanceOf(CricApiError);
      expect((err as CricApiError).quotaExhausted).toBe(true);
      expect((err as Error).message).not.toContain(SECRET_TEST_KEY);
      expect((err as Error).message).toContain("[REDACTED]");
    }
    expect(quotaFetch).toHaveBeenCalledTimes(1);
  });

  it("3. strictly filters senior international Test/ODI/T20I and excludes domestic/franchise/youth matches", () => {
    expect(isInternationalFixture(makeMatch({ matchType: "odi" }))).toBe(true);
    expect(isInternationalFixture(makeMatch({ matchType: "test", name: "Australia vs South Africa, 1st Test", teams: ["Australia", "South Africa"] }))).toBe(true);
    expect(isInternationalFixture(makeMatch({ matchType: "t20", name: "Pakistan vs New Zealand, 3rd T20I", teams: ["Pakistan", "New Zealand"] }))).toBe(true);
    expect(isInternationalFixture(makeMatch({ matchType: "t20", name: "India Women vs England Women, 1st T20I", teams: ["India Women", "England Women"] }))).toBe(true);

    // Must exclude franchise, domestic, U19, A-team, legends, warm-ups
    expect(isInternationalFixture(makeMatch({ name: "Mumbai Indians vs CSK, IPL 2026", teams: ["Mumbai Indians", "Chennai Super Kings"] }))).toBe(false);
    expect(isInternationalFixture(makeMatch({ name: "India A vs Australia A, 1st Match", teams: ["India A", "Australia A"] }))).toBe(false);
    expect(isInternationalFixture(makeMatch({ name: "India U19 vs England U19", teams: ["India U19", "England U19"] }))).toBe(false);
    expect(isInternationalFixture(makeMatch({ name: "India vs Australia, Warm-up Match" }))).toBe(false);
    expect(isInternationalFixture(makeMatch({ name: "India Legends vs England Legends" }))).toBe(false);
    expect(isInternationalFixture(makeMatch({ name: "Ranji Trophy Final", teams: ["Mumbai", "Vidarbha"] }))).toBe(false);
    expect(isInternationalFixture(makeMatch({ matchType: "t10" }))).toBe(false);

    expect(formatLabelForMatchType("test")).toBe("Test");
    expect(formatLabelForMatchType("odi")).toBe("ODI");
    expect(formatLabelForMatchType("t20")).toBe("T20I");
    expect(maxOversForMatchType("test")).toBe(90);
    expect(maxOversForMatchType("odi")).toBe(50);
    expect(maxOversForMatchType("t20")).toBe(20);
  });

  it("4. normalizes live, upcoming, innings_break, and completed matches without fabricating balls/players", () => {
    const liveNorm = normalizeCricApiMatch(makeMatch());
    expect(liveNorm.id).toBe("cricapi-intl-match-001");
    expect(liveNorm.providerMatchId).toBe("intl-match-001");
    expect(liveNorm.status).toBe("live");
    expect(liveNorm.hasBallByBall).toBe(false);
    expect(liveNorm.providerScores).toEqual([
      { inning: "India Inning 1", runs: 142, wickets: 3, overs: 24.4 },
    ]);

    const upcomingNorm = normalizeCricApiMatch(
      makeMatch({
        date: "2026-12-24",
        dateTimeGMT: "2026-12-24T14:00:00",
        matchStarted: false,
        matchEnded: false,
        score: [],
        status: "Match starts at 14:00 GMT",
      })
    );
    expect(upcomingNorm.status).toBe("upcoming");

    const breakNorm = normalizeCricApiMatch(makeMatch({ status: "Innings Break — India finished on 285/7" }));
    expect(breakNorm.status).toBe("innings_break");

    const doneNorm = normalizeCricApiMatch(
      makeMatch({ matchStarted: true, matchEnded: true, status: "India won by 4 wickets" })
    );
    expect(doneNorm.status).toBe("completed");

    const sb = buildProviderScoreboard({
      id: liveNorm.id,
      maxOvers: liveNorm.maxOvers,
      teamA: liveNorm.teamA,
      teamAShort: liveNorm.teamAShort,
      teamB: liveNorm.teamB,
      teamBShort: liveNorm.teamBShort,
      status: liveNorm.status,
      providerStatusText: liveNorm.statusText,
      providerScores: liveNorm.providerScores,
    });
    expect(sb.runs).toBe(142);
    expect(sb.wickets).toBe(3);
    expect(sb.overs).toBe("24.4");
    expect(sb.runRate).toBeCloseTo(5.76, 1);
    // No fabricated batters, bowlers, or ball chips
    expect(sb.currentStriker).toBeNull();
    expect(sb.currentNonStriker).toBeNull();
    expect(sb.currentBowler).toBeNull();
    expect(sb.currentOverBalls).toEqual([]);
    expect(sb.activeInnings.batters).toEqual([]);
    expect(sb.activeInnings.bowlers).toEqual([]);
  });

  it("5. detects scoreboard changes deterministically via fingerprint and prevents duplicate broadcasts", async () => {
    const base = normalizeCricApiMatch(makeMatch());
    const fp1 = buildMatchFingerprint({
      status: base.status,
      statusText: base.statusText,
      providerScores: base.providerScores,
      venue: base.venue,
    });
    const fpSame = buildMatchFingerprint({
      status: base.status,
      statusText: base.statusText,
      providerScores: [...base.providerScores],
      venue: base.venue,
    });
    const fpChanged = buildMatchFingerprint({
      status: base.status,
      statusText: base.statusText,
      providerScores: [{ inning: "India Inning 1", runs: 148, wickets: 3, overs: 25 }],
      venue: base.venue,
    });

    expect(fp1).toBe(fpSame);
    expect(fp1).not.toBe(fpChanged);

    // Verify match_update flows cleanly over EventBus to subscribed WS rooms
    const bus = new InMemoryEventBus();
    const received: WsServerEvent[] = [];
    bus.subscribe((matchId, event) => {
      if (matchId === base.id) received.push(event);
    });

    await bus.publish(base.id, {
      type: "match_update",
      match: {
        id: base.id,
        title: base.title,
        series: base.series,
        venue: base.venue,
        format: base.format,
        maxOvers: base.maxOvers,
        teamA: base.teamA,
        teamAShort: base.teamAShort,
        teamAColor: base.teamAColor,
        teamB: base.teamB,
        teamBShort: base.teamBShort,
        teamBColor: base.teamBColor,
        status: base.status,
        statusText: base.statusText,
        source: "cricapi",
        hasBallByBall: false,
        isSimulated: false,
        lastSeq: 0,
        cycle: 0,
        cycleStartSeq: 0,
        scoreboard: buildProviderScoreboard({
          id: base.id,
          maxOvers: base.maxOvers,
          teamA: base.teamA,
          teamAShort: base.teamAShort,
          teamB: base.teamB,
          teamBShort: base.teamBShort,
          status: base.status,
          providerStatusText: base.statusText,
          providerScores: base.providerScores,
        }),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });
    expect(received).toHaveLength(1);
    expect(received[0].type).toBe("match_update");
    await bus.close();
  });

  it("6. computes UTC daily quota windows accurately for free-plan reset enforcement", () => {
    const now = new Date("2026-12-22T15:30:00Z");
    expect(getUtcDateKey(now)).toBe("2026-12-22");
    const reset = getNextUtcMidnight(now);
    expect(reset.toISOString()).toBe("2026-12-23T00:00:05.000Z");
    expect(reset.getTime()).toBeGreaterThan(now.getTime());
  });

  it("7. retries transient 5xx server error once and rejects invalid schema cleanly", async () => {
    const flakyFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("Service unavailable", { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "success", data: [makeMatch()] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
    const client = new CricApiClient({ apiKey: SECRET_TEST_KEY, fetchImpl: flakyFetch });
    const res = await client.fetchCurrentMatches();
    expect(flakyFetch).toHaveBeenCalledTimes(2);
    expect(res.matches).toHaveLength(1);

    const badSchemaFetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ unexpected: true }), { status: 200 }));
    const badClient = new CricApiClient({ apiKey: SECRET_TEST_KEY, fetchImpl: badSchemaFetch });
    await expect(badClient.fetchCurrentMatches()).rejects.toThrow("Invalid response format");
  });

  it("8. handles unconfigured CRICKET_API_KEY gracefully without throwing network calls", async () => {
    const fetchMock = vi.fn();
    const client = new CricApiClient({ apiKey: "", fetchImpl: fetchMock });
    expect(client.isConfigured()).toBe(false);
    await expect(client.fetchCurrentMatches()).rejects.toThrow("CRICKET_API_KEY is not configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("9. parses /v1/cricScore live, upcoming, and result fixtures and filters out softball/TBC/domestic", () => {
    const nowMs = Date.parse("2026-12-22T16:25:00Z");

    const liveT20 = {
      id: "live-ind-sl",
      dateTimeGMT: "2026-12-22T13:30:00",
      matchType: "t20",
      status: "India need 28 runs in 42 balls",
      ms: "live",
      t1: "India [IND]",
      t2: "Sri Lanka [SL]",
      t1s: "141/4 (13)",
      t2s: "168/8 (20)",
      t1img: "",
      t2img: "",
      series: "Sri Lanka tour of India, 2026",
    };

    const liveOdiEmptyType = {
      id: "live-indw-rsaw",
      dateTimeGMT: "2026-12-22T12:00:00",
      matchType: "",
      status: "South Africa Women need 339 runs",
      ms: "live",
      t1: "India Women [INDW]",
      t2: "South Africa Women [RSAW]",
      t1s: "378/5 (50)",
      t2s: "40/1 (6.1)",
      t1img: "",
      t2img: "",
      series: "India Women tour of South Africa, 2026",
    };

    const softballNoise = {
      ...liveT20,
      id: "softball-1",
      t1: "Maharashtra Super Strikers",
      t2: "Real Challengers Bengaluru",
      series: "Indian Softball Cricket League 2026",
    };

    const tbcNoise = {
      ...liveT20,
      id: "tbc-1",
      t1: "Tbc",
      t2: "Tbc",
      series: "Quadrangular T20I Series",
    };

    expect(isInternationalCricScore(liveT20)).toBe(true);
    expect(isInternationalCricScore(liveOdiEmptyType)).toBe(true);
    expect(isInternationalCricScore(softballNoise)).toBe(false);
    expect(isInternationalCricScore(tbcNoise)).toBe(false);

    const normLive = normalizeCricScoreMatch(liveT20, nowMs);
    expect(normLive.status).toBe("live");
    expect(normLive.teamAShort).toBe("IND");
    expect(normLive.teamBShort).toBe("SL");
    expect(normLive.format).toBe("T20I");
    expect(normLive.providerScores[normLive.providerScores.length - 1]).toEqual({
      inning: "India",
      runs: 141,
      wickets: 4,
      overs: 13,
    });

    const normOdi = normalizeCricScoreMatch(liveOdiEmptyType, nowMs);
    expect(normOdi.status).toBe("live");
    expect(normOdi.format).toBe("ODI"); // inferred cleanly from 50-over innings!
  });

  it("10. categorizes LIVE, UPCOMING (nearest first), 48h RECENT, and >48h ARCHIVE correctly", () => {
    const nowMs = Date.parse("2026-12-22T16:25:00Z");

    const staleCompleted4DaysAgo: CategorizableMatch = {
      id: "cricapi-slw-ausw",
      source: "cricapi",
      status: "completed",
      statusText: "No result due to rain",
      format: "ODI",
      matchType: "odi",
      startTimeUtc: "2026-12-18T04:30:00Z", // ~4.5 days ago
      matchEnded: true,
    };

    const recentCompleted34hAgo: CategorizableMatch = {
      id: "cricapi-tha-phi",
      source: "cricapi",
      status: "completed",
      statusText: "Thailand won by 20 runs",
      format: "T20I",
      matchType: "t20",
      startTimeUtc: "2026-12-21T06:30:00Z", // ~34h ago (<= 48h)
      matchEnded: true,
    };

    const upcomingLater: CategorizableMatch = {
      id: "cricapi-ind-sl-2nd",
      source: "cricapi",
      status: "upcoming",
      statusText: "Match starts at Dec 24, 13:30 GMT",
      format: "T20I",
      matchType: "t20",
      startTimeUtc: "2026-12-24T13:30:00Z",
      matchEnded: false,
    };

    const upcomingSoonest: CategorizableMatch = {
      id: "cricapi-banw-nzw",
      source: "cricapi",
      status: "upcoming",
      statusText: "Match starts at Dec 22, 22:00 GMT",
      format: "INTL",
      matchType: "intl",
      startTimeUtc: "2026-12-23T02:00:00Z",
      matchEnded: false,
    };

    const genuineLive: CategorizableMatch = {
      id: "cricapi-ind-sl-live",
      source: "cricapi",
      status: "live",
      statusText: "India need 28 runs in 42 balls",
      format: "T20I",
      matchType: "t20",
      startTimeUtc: "2026-12-22T13:30:00Z",
      matchEnded: false,
    };

    const staleLivePreMatchText: CategorizableMatch = {
      id: "cricapi-stale-tbc",
      source: "cricapi",
      status: "live",
      statusText: "Match starts at Dec 21, 02:30 GMT",
      format: "T20I",
      matchType: "t20",
      startTimeUtc: "2026-12-21T02:30:00Z",
      matchEnded: false,
    };

    const demoMatch: CategorizableMatch = {
      id: "demo",
      source: "simulator",
      status: "live",
      statusText: "Simulated",
      format: "T20",
      matchType: null,
      startTimeUtc: null,
      matchEnded: false,
    };

    // Scenario A: Genuine live fixture wins featured slot
    const withLive = selectFeaturedMatch(
      [staleCompleted4DaysAgo, upcomingLater, recentCompleted34hAgo, staleLivePreMatchText, upcomingSoonest, genuineLive, demoMatch],
      nowMs
    );
    expect(withLive.category).toBe("live");
    expect(withLive.match?.id).toBe("cricapi-ind-sl-live");
    expect(withLive.grouped.upcoming.map((m) => m.id)).toEqual(["cricapi-banw-nzw", "cricapi-ind-sl-2nd"]);
    expect(withLive.grouped.recentResults.map((m) => m.id)).toEqual(["cricapi-tha-phi"]);
    expect(withLive.grouped.archiveResults.map((m) => m.id)).toEqual([
      "cricapi-stale-tbc",
      "cricapi-slw-ausw",
    ]);
    expect(withLive.grouped.demo.map((m) => m.id)).toEqual(["demo"]);

    // Scenario B: No live match -> nearest upcoming fixture wins
    const noLive = selectFeaturedMatch([staleCompleted4DaysAgo, upcomingLater, upcomingSoonest, recentCompleted34hAgo, demoMatch], nowMs);
    expect(noLive.category).toBe("upcoming");
    expect(noLive.match?.id).toBe("cricapi-banw-nzw");

    // Scenario C: No live or upcoming -> 48h recent result wins
    const onlyRecent = selectFeaturedMatch([staleCompleted4DaysAgo, recentCompleted34hAgo, demoMatch], nowMs);
    expect(onlyRecent.category).toBe("recent_result");
    expect(onlyRecent.match?.id).toBe("cricapi-tha-phi");

    // Scenario D: Only 4-5 day old completed match + demo -> featured is NULL (NEVER promote stale match or demo!)
    const onlyStale = selectFeaturedMatch([staleCompleted4DaysAgo, demoMatch], nowMs);
    expect(onlyStale.category).toBe("none");
    expect(onlyStale.match).toBeNull();
    expect(classifyMatchCategory(staleCompleted4DaysAgo, nowMs)).toBe("archive");
  });
});
