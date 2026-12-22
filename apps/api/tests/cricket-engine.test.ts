import { describe, expect, it } from "vitest";
import {
  DEFAULT_ROSTERS,
  applyBallToInnings,
  createInningsState,
  reconstructScoreboard,
  scorePredictionBucket,
  type BallDTO,
  type RosterConfig,
} from "@krikbuzz/shared";
import { buildDeterministicCommentary, computeNextDelivery } from "../src/matches/scoringEngine.js";

const TEST_ROSTER: RosterConfig = {
  teamAShort: "IND",
  teamBShort: "AUS",
  teamAPlayers: DEFAULT_ROSTERS.IND.players.map((p) => p.name),
  teamBPlayers: DEFAULT_ROSTERS.AUS.players.map((p) => p.name),
  maxOvers: 20,
};

function makeBall(overrides: Partial<BallDTO> = {}): BallDTO {
  return {
    matchId: "test-match",
    seq: 1,
    innings: 1,
    over: 1,
    ball: 1,
    legalBallInOver: 1,
    batter: "R. Sharma",
    nonStriker: "V. Kohli",
    bowler: "T. David",
    battingTeam: "IND",
    bowlingTeam: "AUS",
    runs: 0,
    extras: 0,
    extrasType: "none",
    totalRuns: 0,
    isLegal: true,
    isWicket: false,
    wicketType: null,
    dismissedBatter: null,
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}

describe("Cricket Scoring Engine", () => {
  it("tracks legal balls separately from wides and no-balls", () => {
    const state = createInningsState(1, TEST_ROSTER);

    // Wide: 0 legal balls, +1 extra, batter balls faced stays 0
    applyBallToInnings(
      state,
      makeBall({ seq: 1, over: 1, ball: 1, legalBallInOver: 0, extras: 1, extrasType: "wide", totalRuns: 1, isLegal: false })
    );
    expect(state.runs).toBe(1);
    expect(state.legalBalls).toBe(0);
    expect(state.extras).toBe(1);
    expect(state.batterMap.get("R. Sharma")?.balls).toBe(0);
    expect(state.bowlerMap.get("T. David")?.wides).toBe(1);

    // No-ball with 4 off the bat: 0 legal balls, +5 runs (4 bat + 1 NB), batter gets 4 runs & 1 ball faced
    applyBallToInnings(
      state,
      makeBall({ seq: 2, over: 1, ball: 1, legalBallInOver: 0, runs: 4, extras: 1, extrasType: "noball", totalRuns: 5, isLegal: false })
    );
    expect(state.runs).toBe(6);
    expect(state.legalBalls).toBe(0);
    expect(state.batterMap.get("R. Sharma")?.runs).toBe(4);
    expect(state.batterMap.get("R. Sharma")?.balls).toBe(1);
    expect(state.batterMap.get("R. Sharma")?.fours).toBe(1);
    expect(state.bowlerMap.get("T. David")?.noBalls).toBe(1);
  });

  it("handles wickets, strike rotation, and over completion accurately", () => {
    const state = createInningsState(1, TEST_ROSTER);

    // Ball 1: single -> strike swaps to V. Kohli
    applyBallToInnings(state, makeBall({ seq: 1, ball: 1, legalBallInOver: 1, runs: 1, totalRuns: 1 }));
    expect(state.striker).toBe("V. Kohli");
    expect(state.nonStriker).toBe("R. Sharma");

    // Ball 2: V. Kohli bowled -> S. Yadav replaces Kohli
    applyBallToInnings(
      state,
      makeBall({
        seq: 2,
        ball: 2,
        legalBallInOver: 2,
        batter: "V. Kohli",
        nonStriker: "R. Sharma",
        isWicket: true,
        wicketType: "bowled",
        dismissedBatter: "V. Kohli",
      })
    );
    expect(state.wickets).toBe(1);
    expect(state.batterMap.get("V. Kohli")?.isOut).toBe(true);
    expect(state.striker).toBe("S. Yadav");
    expect(state.bowlerMap.get("T. David")?.wickets).toBe(1);

    // Balls 3..6: 4 dot balls to finish over 1 -> strike swaps at end of over, bowler rotates
    for (let b = 3; b <= 6; b++) {
      applyBallToInnings(
        state,
        makeBall({
          seq: b,
          ball: b,
          legalBallInOver: b,
          batter: state.striker,
          nonStriker: state.nonStriker,
          runs: 0,
          totalRuns: 0,
        })
      );
    }

    expect(state.legalBalls).toBe(6);
    expect(state.overMap.get(1)?.completed).toBe(true);
    // After over completion, strike swapped from S. Yadav to R. Sharma and bowler rotated
    expect(state.striker).toBe("R. Sharma");
    expect(state.bowler).not.toBe("T. David");
  });

  it("generates increasing deliveries and transitions cleanly across innings and cycles", () => {
    const shortRoster: RosterConfig = { ...TEST_ROSTER, maxOvers: 1 };
    const balls: BallDTO[] = [];

    // 6 legal deliveries in innings 1 (all 1 run -> total 6)
    for (let i = 1; i <= 6; i++) {
      const next = computeNextDelivery(balls, shortRoster, 0, Math.random, {
        runs: 1,
        extras: 0,
        extrasType: "none",
        isLegal: true,
        isWicket: false,
        wicketType: null,
      });
      expect(next.innings).toBe(1);
      balls.push(
        makeBall({
          seq: i,
          innings: next.innings,
          over: next.over,
          ball: next.ball,
          legalBallInOver: next.legalBallInOver,
          batter: next.batter,
          nonStriker: next.nonStriker,
          bowler: next.bowler,
          battingTeam: next.battingTeam,
          bowlingTeam: next.bowlingTeam,
          runs: next.runs,
          extras: next.extras,
          extrasType: next.extrasType,
          totalRuns: next.totalRuns,
          isLegal: next.isLegal,
          isWicket: next.isWicket,
          wicketType: next.wicketType,
          dismissedBatter: next.dismissedBatter,
        })
      );
    }

    const breakSb = reconstructScoreboard("test-match", balls, shortRoster, 0);
    expect(breakSb.status).toBe("innings_break");
    expect(breakSb.target).toBe(7);

    // Next delivery starts innings 2, AUS chasing 7 -> hit a 6 + 1 = chase complete!
    const chase1 = computeNextDelivery(balls, shortRoster, 0, Math.random, {
      runs: 6,
      extras: 0,
      extrasType: "none",
      isLegal: true,
      isWicket: false,
      wicketType: null,
    });
    expect(chase1.innings).toBe(2);
    expect(chase1.battingTeam).toBe("AUS");
    balls.push(
      makeBall({
        seq: 7,
        innings: chase1.innings,
        over: chase1.over,
        ball: chase1.ball,
        legalBallInOver: chase1.legalBallInOver,
        batter: chase1.batter,
        nonStriker: chase1.nonStriker,
        bowler: chase1.bowler,
        battingTeam: chase1.battingTeam,
        bowlingTeam: chase1.bowlingTeam,
        runs: chase1.runs,
        totalRuns: chase1.totalRuns,
      })
    );

    const chase2 = computeNextDelivery(balls, shortRoster, 0, Math.random, {
      runs: 1,
      extras: 0,
      extrasType: "none",
      isLegal: true,
      isWicket: false,
      wicketType: null,
    });
    expect(chase2.inningsCompleted).toBe(true);
    expect(chase2.matchCompleted).toBe(true);
    balls.push(
      makeBall({
        seq: 8,
        innings: chase2.innings,
        over: chase2.over,
        ball: chase2.ball,
        legalBallInOver: chase2.legalBallInOver,
        batter: chase2.batter,
        nonStriker: chase2.nonStriker,
        bowler: chase2.bowler,
        battingTeam: chase2.battingTeam,
        bowlingTeam: chase2.bowlingTeam,
        runs: chase2.runs,
        totalRuns: chase2.totalRuns,
      })
    );

    // Next delivery triggers new cycle (cycle 1, innings 3)
    const cycleNext = computeNextDelivery(balls, shortRoster, 0, Math.random, {
      runs: 4,
      extras: 0,
      extrasType: "none",
      isLegal: true,
      isWicket: false,
      wicketType: null,
    });
    expect(cycleNext.nextCycleTriggered).toBe(true);
    expect(cycleNext.newCycle).toBe(1);
    expect(cycleNext.innings).toBe(3);
  });

  it("scores prediction buckets correctly (exact=10, adjacent=3, miss=0)", () => {
    expect(scorePredictionBucket("0-5", 4)).toEqual({ points: 10, actualBucket: "0-5", outcome: "exact" });
    expect(scorePredictionBucket("6-10", 8)).toEqual({ points: 10, actualBucket: "6-10", outcome: "exact" });
    expect(scorePredictionBucket("11+", 14)).toEqual({ points: 10, actualBucket: "11+", outcome: "exact" });

    expect(scorePredictionBucket("0-5", 7)).toEqual({ points: 3, actualBucket: "6-10", outcome: "adjacent" });
    expect(scorePredictionBucket("6-10", 12)).toEqual({ points: 3, actualBucket: "11+", outcome: "adjacent" });
    expect(scorePredictionBucket("11+", 9)).toEqual({ points: 3, actualBucket: "6-10", outcome: "adjacent" });

    expect(scorePredictionBucket("0-5", 15)).toEqual({ points: 0, actualBucket: "11+", outcome: "miss" });
    expect(scorePredictionBucket("11+", 2)).toEqual({ points: 0, actualBucket: "0-5", outcome: "miss" });
  });

  it("builds accurate deterministic fallback commentary without inventing facts", () => {
    const six = buildDeterministicCommentary(makeBall({ batter: "V. Kohli", bowler: "P. Cummins", runs: 6 }));
    expect(six).toContain("V. Kohli");
    expect(six).toContain("P. Cummins");
    expect(six).toContain("SIX");

    const wicket = buildDeterministicCommentary(
      makeBall({ batter: "R. Sharma", bowler: "M. Starc", isWicket: true, wicketType: "bowled" })
    );
    expect(wicket).toContain("BOWLED");
    expect(wicket).toContain("R. Sharma");
    expect(wicket).toContain("M. Starc");
  });
});
