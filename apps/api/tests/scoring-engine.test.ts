import { describe, expect, it } from "vitest";
import { DEFAULT_ROSTERS, formatOvers, reconstructScoreboard, type BallDTO, type RosterConfig } from "@krikbuzz/shared";
import { computeNextDelivery, type OutcomeRoll } from "../src/matches/scoringEngine.js";

const roster: RosterConfig = {
  teamAShort: "IND", teamBShort: "AUS",
  teamAPlayers: DEFAULT_ROSTERS.IND.players.map((p) => p.name),
  teamBPlayers: DEFAULT_ROSTERS.AUS.players.map((p) => p.name),
  maxOvers: 2,
};

function makeBall(seq: number, balls: BallDTO[], outcome: OutcomeRoll, cycle = 0): BallDTO {
  const gen = computeNextDelivery(balls, roster, cycle, Math.random, outcome);
  return {
    matchId: "test", seq, innings: gen.innings, over: gen.over, ball: gen.ball, legalBallInOver: gen.legalBallInOver,
    battingTeam: gen.battingTeam, bowlingTeam: gen.bowlingTeam, batter: gen.batter, nonStriker: gen.nonStriker, bowler: gen.bowler,
    runs: gen.runs, extras: gen.extras, extrasType: gen.extrasType, totalRuns: gen.totalRuns, isLegal: gen.isLegal,
    isWicket: gen.isWicket, wicketType: gen.wicketType, dismissedBatter: gen.dismissedBatter, timestamp: new Date().toISOString(),
  };
}

describe("Cricket Scoring Engine", () => {
  it("tracks legal deliveries separately from wides and no-balls", () => {
    const balls: BallDTO[] = [];
    balls.push(makeBall(1, balls, { runs: 0, extras: 1, extrasType: "wide", isLegal: false, isWicket: false, wicketType: null }));
    balls.push(makeBall(2, balls, { runs: 4, extras: 1, extrasType: "noball", isLegal: false, isWicket: false, wicketType: null }));
    balls.push(makeBall(3, balls, { runs: 0, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null }));
    const sb = reconstructScoreboard("test", balls, roster, 0);
    expect(sb.runs).toBe(6);
    expect(sb.legalBalls).toBe(1);
    expect(sb.overs).toBe("0.1");
    expect(sb.activeInnings.extras).toBe(2);
    expect(sb.activeInnings.fours).toBe(1);
  });

  it("rotates strike on odd runs and at over completion", () => {
    const balls: BallDTO[] = [];
    const openingStriker = roster.teamAPlayers[0];
    const openingNonStriker = roster.teamAPlayers[1];
    balls.push(makeBall(1, balls, { runs: 1, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null }));
    let sb = reconstructScoreboard("test", balls, roster, 0);
    expect(sb.currentStriker?.name).toBe(openingNonStriker);
    expect(sb.currentNonStriker?.name).toBe(openingStriker);
    for (let seq = 2; seq <= 6; seq++) {
      balls.push(makeBall(seq, balls, { runs: 0, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null }));
    }
    sb = reconstructScoreboard("test", balls, roster, 0);
    expect(sb.overs).toBe("1.0");
    expect(sb.currentOver).toBe(2);
    expect(sb.currentStriker?.name).toBe(openingStriker);
    expect(sb.activeInnings.overSummaries[0].completed).toBe(true);
  });

  it("handles wickets and brings in the next batter in order", () => {
    const balls: BallDTO[] = [];
    balls.push(makeBall(1, balls, { runs: 0, extras: 0, extrasType: "none", isLegal: true, isWicket: true, wicketType: "bowled" }));
    const sb = reconstructScoreboard("test", balls, roster, 0);
    expect(sb.wickets).toBe(1);
    expect(sb.currentStriker?.name).toBe(roster.teamAPlayers[2]);
    expect(sb.currentBowler?.wickets).toBe(1);
    expect(sb.activeInnings.batters.find((b) => b.name === roster.teamAPlayers[0])?.isOut).toBe(true);
  });

  it("rolls over to 2nd innings and detects chase completion accurately", () => {
    const balls: BallDTO[] = [];
    let seq = 1;
    for (let i = 0; i < 12; i++) balls.push(makeBall(seq++, balls, { runs: 1, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null }));
    let sb = reconstructScoreboard("test", balls, roster, 0);
    expect(sb.status).toBe("innings_break");
    expect(sb.target).toBe(13);
    balls.push(makeBall(seq++, balls, { runs: 6, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null }));
    balls.push(makeBall(seq++, balls, { runs: 6, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null }));
    balls.push(makeBall(seq++, balls, { runs: 1, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null }));
    sb = reconstructScoreboard("test", balls, roster, 0);
    expect(sb.displayInnings).toBe(2);
    expect(sb.battingTeam).toBe("AUS");
    expect(sb.runs).toBe(13);
    expect(sb.status).toBe("completed");
    expect(sb.statusText).toContain("AUS won by 10 wickets");
    expect(formatOvers(sb.legalBalls)).toBe("0.3");
  });

  it("increments cycle safely while maintaining monotonic sequence numbers", () => {
    const balls: BallDTO[] = [];
    let seq = 1;
    for (let i = 0; i < 12; i++) balls.push(makeBall(seq++, balls, { runs: 0, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null }));
    balls.push(makeBall(seq++, balls, { runs: 1, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null }));
    const next = computeNextDelivery(balls, roster, 0);
    expect(next.nextCycleTriggered).toBe(true);
    expect(next.newCycle).toBe(1);
    expect(next.innings).toBe(3);
  });
});
