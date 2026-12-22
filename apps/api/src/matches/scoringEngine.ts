import {
  WICKET_TYPES,
  type BallDTO,
  type ExtrasType,
  type MatchScoreboard,
  type RosterConfig,
  type WicketType,
  createInningsState,
  applyBallToInnings,
  MAX_OVERS_T20,
} from "@krikbuzz/shared";

export interface GeneratedDelivery {
  innings: number;
  over: number;
  ball: number;
  legalBallInOver: number;
  battingTeam: string;
  bowlingTeam: string;
  batter: string;
  nonStriker: string;
  bowler: string;
  runs: number;
  extras: number;
  extrasType: ExtrasType;
  totalRuns: number;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType | null;
  dismissedBatter: string | null;
  overCompleted: boolean;
  completedOverNumber: number | null;
  inningsCompleted: boolean;
  matchCompleted: boolean;
  nextCycleTriggered: boolean;
  newCycle: number;
}

export interface OutcomeRoll {
  runs: number;
  extras: number;
  extrasType: ExtrasType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType | null;
}

export function sampleDeliveryOutcome(
  over: number,
  maxOvers: number = MAX_OVERS_T20,
  rng: () => number = Math.random
): OutcomeRoll {
  const isPowerplay = over <= 6;
  const isDeath = over > maxOvers - 5;
  const r = rng();

  if (r < 0.035) return { runs: 0, extras: 1, extrasType: "wide", isLegal: false, isWicket: false, wicketType: null };
  if (r < 0.047) {
    const offBat = rng() < 0.35 ? (rng() < 0.5 ? 4 : 1) : 0;
    return { runs: offBat, extras: 1, extrasType: "noball", isLegal: false, isWicket: false, wicketType: null };
  }
  if (r < 0.053) return { runs: 0, extras: 1, extrasType: "legbye", isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.055) return { runs: 0, extras: 1, extrasType: "bye", isLegal: true, isWicket: false, wicketType: null };

  const wicketThreshold = 0.055 + (isDeath ? 0.068 : 0.046);
  if (r < wicketThreshold) {
    const wt = WICKET_TYPES[Math.floor(rng() * WICKET_TYPES.length)];
    return { runs: 0, extras: 0, extrasType: "none", isLegal: true, isWicket: true, wicketType: wt };
  }

  const sr = rng();
  if (isDeath) {
    if (sr < 0.20) return { runs: 0, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
    if (sr < 0.50) return { runs: 1, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
    if (sr < 0.64) return { runs: 2, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
    if (sr < 0.66) return { runs: 3, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
    if (sr < 0.83) return { runs: 4, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
    return { runs: 6, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
  }
  if (isPowerplay) {
    if (sr < 0.29) return { runs: 0, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
    if (sr < 0.59) return { runs: 1, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
    if (sr < 0.72) return { runs: 2, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
    if (sr < 0.74) return { runs: 3, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
    if (sr < 0.90) return { runs: 4, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
    return { runs: 6, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
  }
  if (sr < 0.27) return { runs: 0, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
  if (sr < 0.66) return { runs: 1, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
  if (sr < 0.78) return { runs: 2, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
  if (sr < 0.80) return { runs: 3, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
  if (sr < 0.92) return { runs: 4, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
  return { runs: 6, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null };
}

export function computeNextDelivery(
  currentCycleBalls: BallDTO[],
  roster: RosterConfig,
  currentCycle: number = 0,
  rng: () => number = Math.random,
  forcedOutcome?: OutcomeRoll
): GeneratedDelivery {
  const maxOvers = roster.maxOvers ?? MAX_OVERS_T20;
  let cycle = currentCycle;
  let nextCycleTriggered = false;

  let firstInningsNum = cycle * 2 + 1;
  let secondInningsNum = cycle * 2 + 2;

  let firstState = createInningsState(firstInningsNum, roster);
  let secondState: ReturnType<typeof createInningsState> | null = null;

  const sorted = [...currentCycleBalls].sort((a, b) => a.seq - b.seq);
  for (const b of sorted) {
    if (b.innings === firstInningsNum) {
      applyBallToInnings(firstState, b, maxOvers, null);
    } else if (b.innings === secondInningsNum) {
      if (!secondState) secondState = createInningsState(secondInningsNum, roster);
      applyBallToInnings(secondState, b, maxOvers, firstState.runs + 1);
    }
  }

  if (secondState && secondState.completed) {
    cycle += 1;
    nextCycleTriggered = true;
    firstInningsNum = cycle * 2 + 1;
    secondInningsNum = cycle * 2 + 2;
    firstState = createInningsState(firstInningsNum, roster);
    secondState = null;
  }

  let activeState = firstState;
  let target: number | null = null;
  if (firstState.completed) {
    if (!secondState) secondState = createInningsState(secondInningsNum, roster);
    activeState = secondState;
    target = firstState.runs + 1;
  }

  const completedLegalInOver = activeState.legalBalls % 6;
  const over = Math.floor(activeState.legalBalls / 6) + 1;
  const outcome = forcedOutcome ?? sampleDeliveryOutcome(over, maxOvers, rng);
  const legalBallInOver = outcome.isLegal ? completedLegalInOver + 1 : completedLegalInOver;
  const ballSlot = outcome.isLegal ? completedLegalInOver + 1 : Math.min(6, completedLegalInOver + 1);
  const dismissedBatter = outcome.isWicket ? activeState.striker : null;
  const totalRuns = outcome.runs + outcome.extras;

  const syntheticBall: BallDTO = {
    matchId: "sim",
    seq: (sorted[sorted.length - 1]?.seq ?? 0) + 1,
    innings: activeState.innings,
    over,
    ball: ballSlot,
    legalBallInOver,
    battingTeam: activeState.battingTeam,
    bowlingTeam: activeState.bowlingTeam,
    batter: activeState.striker,
    nonStriker: activeState.nonStriker,
    bowler: activeState.bowler,
    runs: outcome.runs,
    extras: outcome.extras,
    extrasType: outcome.extrasType,
    totalRuns,
    isLegal: outcome.isLegal,
    isWicket: outcome.isWicket,
    wicketType: outcome.wicketType,
    dismissedBatter,
    timestamp: new Date().toISOString(),
  };

  applyBallToInnings(activeState, syntheticBall, maxOvers, target);
  const overObj = activeState.overMap.get(over);
  const overCompleted = Boolean(overObj?.completed);
  const inningsCompleted = activeState.completed;
  const matchCompleted = secondState !== null && secondState.completed;

  return {
    innings: syntheticBall.innings,
    over: syntheticBall.over,
    ball: syntheticBall.ball,
    legalBallInOver: syntheticBall.legalBallInOver,
    battingTeam: syntheticBall.battingTeam,
    bowlingTeam: syntheticBall.bowlingTeam,
    batter: syntheticBall.batter,
    nonStriker: syntheticBall.nonStriker,
    bowler: syntheticBall.bowler,
    runs: syntheticBall.runs,
    extras: syntheticBall.extras,
    extrasType: syntheticBall.extrasType,
    totalRuns: syntheticBall.totalRuns,
    isLegal: syntheticBall.isLegal,
    isWicket: syntheticBall.isWicket,
    wicketType: outcome.wicketType,
    dismissedBatter: syntheticBall.dismissedBatter,
    overCompleted,
    completedOverNumber: overCompleted ? over : null,
    inningsCompleted,
    matchCompleted,
    nextCycleTriggered,
    newCycle: cycle,
  };
}

export function buildDeterministicCommentary(ball: Pick<
  BallDTO,
  "over" | "ball" | "batter" | "bowler" | "runs" | "extras" | "extrasType" | "isWicket" | "wicketType" | "totalRuns"
>): string {
  const { batter, bowler, runs, extras, extrasType, isWicket, wicketType } = ball;
  if (isWicket) {
    if (wicketType === "bowled") return `BOWLED! ${bowler} crashes through the gate and dismisses ${batter}.`;
    if (wicketType === "lbw") return `OUT! LBW! ${bowler} traps ${batter} right in front of the stumps.`;
    if (wicketType === "run out") return `RUN OUT! Mix-up in the middle and ${batter} has to walk back.`;
    if (wicketType === "stumped") return `STUMPED! Sharp work behind the stumps off ${bowler} sends ${batter} back.`;
    return `WICKET! ${bowler} strikes — ${batter} is caught out!`;
  }
  if (extrasType === "wide") return `Wide ball from ${bowler}, ${extras} extra run${extras === 1 ? "" : "s"} added to the total.`;
  if (extrasType === "noball") {
    return runs > 0
      ? `No-ball by ${bowler} and ${batter} takes ${runs} run${runs === 1 ? "" : "s"} off the bat plus the extra!`
      : `No-ball called against ${bowler}, free hit coming up for ${batter}.`;
  }
  if (extrasType === "bye") return `${extras} bye${extras === 1 ? "" : "s"} sneaked past the keeper off ${bowler}.`;
  if (extrasType === "legbye") return `Struck on the pad — ${extras} leg bye${extras === 1 ? "" : "s"} taken off ${bowler}.`;
  if (runs === 6) return `SIX! ${batter} launches ${bowler} way over the boundary rope!`;
  if (runs === 4) return `FOUR! Cracked to the fence by ${batter} off ${bowler}.`;
  if (runs === 3) return `Well placed by ${batter}, they push hard for three runs off ${bowler}.`;
  if (runs === 2) return `Good running! ${batter} works ${bowler} into the gap for two runs.`;
  if (runs === 1) return `Tucked away neatly by ${batter} for a single off ${bowler}.`;
  return `Dot ball — disciplined delivery from ${bowler}, defended by ${batter}.`;
}

export function isValidMatchScoreboard(sb: MatchScoreboard): boolean {
  return sb.legalBalls >= 0 && sb.wickets >= 0 && sb.runs >= 0;
}
