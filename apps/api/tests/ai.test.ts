import { describe, expect, it } from "vitest";
import { DEFAULT_ROSTERS, reconstructScoreboard, type BallDTO } from "@krikbuzz/shared";
import { buildDeterministicCommentary } from "../src/matches/scoringEngine.js";
import { buildFactsForIntent, classifyAskIntent } from "../src/ai/askMatch.js";

const roster = {
  teamAShort: "IND", teamBShort: "AUS",
  teamAPlayers: DEFAULT_ROSTERS.IND.players.map((p) => p.name),
  teamBPlayers: DEFAULT_ROSTERS.AUS.players.map((p) => p.name),
  maxOvers: 20,
};

const sampleBalls: BallDTO[] = [
  { matchId: "demo", seq: 1, innings: 1, over: 1, ball: 1, legalBallInOver: 1, battingTeam: "IND", bowlingTeam: "AUS", batter: "R. Sharma", nonStriker: "V. Kohli", bowler: "P. Cummins", runs: 4, extras: 0, extrasType: "none", totalRuns: 4, isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, timestamp: new Date().toISOString() },
  { matchId: "demo", seq: 2, innings: 1, over: 1, ball: 2, legalBallInOver: 2, battingTeam: "IND", bowlingTeam: "AUS", batter: "R. Sharma", nonStriker: "V. Kohli", bowler: "P. Cummins", runs: 6, extras: 0, extrasType: "none", totalRuns: 6, isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, timestamp: new Date().toISOString() },
  { matchId: "demo", seq: 3, innings: 1, over: 1, ball: 3, legalBallInOver: 3, battingTeam: "IND", bowlingTeam: "AUS", batter: "R. Sharma", nonStriker: "V. Kohli", bowler: "P. Cummins", runs: 0, extras: 0, extrasType: "none", totalRuns: 0, isLegal: true, isWicket: true, wicketType: "bowled", dismissedBatter: "R. Sharma", timestamp: new Date().toISOString() },
];

describe("AI Grounding & Commentary Fallback", () => {
  it("generates factual deterministic commentary using only real delivery fields", () => {
    const four = buildDeterministicCommentary(sampleBalls[0]);
    expect(four).toContain("FOUR");
    expect(four).toContain("R. Sharma");
    expect(four).toContain("P. Cummins");
    const wicket = buildDeterministicCommentary(sampleBalls[2]);
    expect(wicket).toContain("BOWLED");
    expect(wicket).toContain("R. Sharma");
    expect(wicket).toContain("P. Cummins");
  });

  it("classifies match questions and refuses out-of-scope questions", () => {
    expect(classifyAskIntent("Who is the top scorer?")).toBe("top_scorer");
    expect(classifyAskIntent("How many wickets have fallen?")).toBe("wickets");
    expect(classifyAskIntent("What is the current run rate?")).toBe("run_rate");
    expect(classifyAskIntent("How many sixes have been hit?")).toBe("sixes");
    expect(classifyAskIntent("What happened in the last over?")).toBe("last_over");
    expect(classifyAskIntent("Who is bowling currently?")).toBe("current_bowler");
    expect(classifyAskIntent("What is the weather forecast tomorrow?")).toBe("unknown");
    expect(classifyAskIntent("Who won the 1983 World Cup?")).toBe("unknown");
  });

  it("computes exact grounded numbers from match scoreboard without hallucination", () => {
    const sb = reconstructScoreboard("demo", sampleBalls, roster, 0);
    const topScorer = buildFactsForIntent("top_scorer", sb);
    expect(topScorer?.facts.topScorer).toBe("R. Sharma");
    expect(topScorer?.facts.runs).toBe(10);
    expect(topScorer?.deterministicAnswer).toContain("10 runs");
    expect(buildFactsForIntent("sixes", sb)?.facts.currentInningsSixes).toBe(1);
    const wickets = buildFactsForIntent("wickets", sb);
    expect(wickets?.facts.inningsWickets).toBe(1);
    expect(wickets?.facts.score).toBe("10/1");
  });
});
