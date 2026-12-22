import {
  MAX_OVERS_T20,
  MAX_WICKETS,
  PREDICTION_BUCKETS,
  PREDICTION_POINTS,
  type PredictionBucket,
} from "./constants.js";
import type {
  BallDTO,
  BatterStats,
  BowlerStats,
  InningsSummary,
  MatchScoreboard,
  OverSummary,
} from "./types.js";

export function formatOvers(legalBalls: number): string {
  const safe = Math.max(0, Math.floor(legalBalls));
  const overs = Math.floor(safe / 6);
  const balls = safe % 6;
  return `${overs}.${balls}`;
}

export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

export function scorePredictionBucket(
  predicted: PredictionBucket,
  actualRuns: number
): { points: number; actualBucket: PredictionBucket; outcome: "exact" | "adjacent" | "miss" } {
  const actualBucket = getBucketForRuns(actualRuns);
  const pIdx = PREDICTION_BUCKETS.indexOf(predicted);
  const aIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  const diff = Math.abs(pIdx - aIdx);

  if (diff === 0) {
    return { points: PREDICTION_POINTS.EXACT, actualBucket, outcome: "exact" };
  }
  if (diff === 1) {
    return { points: PREDICTION_POINTS.ADJACENT, actualBucket, outcome: "adjacent" };
  }
  return { points: PREDICTION_POINTS.MISS, actualBucket, outcome: "miss" };
}

export function formatBallChip(ball: Pick<BallDTO, "runs" | "extras" | "extrasType" | "isWicket">): string {
  if (ball.isWicket) return "W";
  if (ball.extrasType === "wide") return ball.extras > 1 ? `${ball.extras}Wd` : "Wd";
  if (ball.extrasType === "noball") {
    const total = ball.runs + ball.extras;
    return total > 1 ? `${ball.runs}NB` : "NB";
  }
  if (ball.extrasType === "bye") return `${ball.extras}B`;
  if (ball.extrasType === "legbye") return `${ball.extras}LB`;
  return String(ball.runs);
}

export function formatDeliveryLabel(over: number, ball: number): string {
  const completedOvers = Math.max(0, over - 1);
  return `${completedOvers}.${ball}`;
}

export interface RosterConfig {
  teamAShort: string;
  teamBShort: string;
  teamAPlayers: string[];
  teamBPlayers: string[];
  maxOvers?: number;
}

export interface InternalInningsState {
  innings: number;
  displayInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  battingOrder: string[];
  bowlingPool: string[];
  nextBatterIndex: number;
  striker: string;
  nonStriker: string;
  bowler: string;
  lastBowler: string | null;
  runs: number;
  wickets: number;
  legalBalls: number;
  fours: number;
  sixes: number;
  extras: number;
  partnershipRuns: number;
  partnershipBalls: number;
  batterMap: Map<string, BatterStats>;
  bowlerMap: Map<string, BowlerStats>;
  overMap: Map<number, OverSummary>;
  completed: boolean;
}

function createEmptyBatter(name: string, team: string): BatterStats {
  return {
    name,
    team,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    strikeRate: 0,
    isOut: false,
    dismissal: null,
  };
}

function createEmptyBowler(name: string, team: string): BowlerStats {
  return {
    name,
    team,
    legalBalls: 0,
    overs: "0.0",
    maidens: 0,
    runs: 0,
    wickets: 0,
    economy: 0,
    wides: 0,
    noBalls: 0,
  };
}

export function createInningsState(
  innings: number,
  roster: RosterConfig
): InternalInningsState {
  const displayInnings = ((innings - 1) % 2) + 1;
  const isFirst = displayInnings === 1;
  const battingTeam = isFirst ? roster.teamAShort : roster.teamBShort;
  const bowlingTeam = isFirst ? roster.teamBShort : roster.teamAShort;
  const battingOrder = isFirst ? [...roster.teamAPlayers] : [...roster.teamBPlayers];
  const fullBowlingOrder = isFirst ? [...roster.teamBPlayers] : [...roster.teamAPlayers];
  const bowlingPool = fullBowlingOrder.slice(Math.max(0, fullBowlingOrder.length - 5));

  const striker = battingOrder[0] ?? `${battingTeam} Batter 1`;
  const nonStriker = battingOrder[1] ?? `${battingTeam} Batter 2`;
  const bowler = bowlingPool[0] ?? `${bowlingTeam} Bowler 1`;

  const batterMap = new Map<string, BatterStats>();
  for (const name of battingOrder) {
    batterMap.set(name, createEmptyBatter(name, battingTeam));
  }
  const bowlerMap = new Map<string, BowlerStats>();
  for (const name of bowlingPool) {
    bowlerMap.set(name, createEmptyBowler(name, bowlingTeam));
  }

  return {
    innings,
    displayInnings,
    battingTeam,
    bowlingTeam,
    battingOrder,
    bowlingPool,
    nextBatterIndex: 2,
    striker,
    nonStriker,
    bowler,
    lastBowler: null,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    fours: 0,
    sixes: 0,
    extras: 0,
    partnershipRuns: 0,
    partnershipBalls: 0,
    batterMap,
    bowlerMap,
    overMap: new Map(),
    completed: false,
  };
}

export function applyBallToInnings(
  state: InternalInningsState,
  ball: BallDTO,
  maxOvers: number = MAX_OVERS_T20,
  target: number | null = null
): void {
  if (!state.batterMap.has(ball.batter)) {
    state.batterMap.set(ball.batter, createEmptyBatter(ball.batter, state.battingTeam));
  }
  if (ball.nonStriker && !state.batterMap.has(ball.nonStriker)) {
    state.batterMap.set(ball.nonStriker, createEmptyBatter(ball.nonStriker, state.battingTeam));
  }
  if (!state.bowlerMap.has(ball.bowler)) {
    state.bowlerMap.set(ball.bowler, createEmptyBowler(ball.bowler, state.bowlingTeam));
  }

  state.striker = ball.batter;
  if (ball.nonStriker) state.nonStriker = ball.nonStriker;
  state.bowler = ball.bowler;

  const batter = state.batterMap.get(ball.batter)!;
  const bowler = state.bowlerMap.get(ball.bowler)!;

  const deliveryTotal = ball.runs + ball.extras;
  state.runs += deliveryTotal;
  state.extras += ball.extras;
  state.partnershipRuns += deliveryTotal;

  if (ball.extrasType !== "wide") {
    batter.balls += 1;
  }
  batter.runs += ball.runs;
  if (ball.runs === 4) {
    batter.fours += 1;
    state.fours += 1;
  } else if (ball.runs === 6) {
    batter.sixes += 1;
    state.sixes += 1;
  }
  batter.strikeRate = batter.balls > 0 ? Number(((batter.runs / batter.balls) * 100).toFixed(1)) : 0;

  if (ball.extrasType === "wide") bowler.wides += 1;
  if (ball.extrasType === "noball") bowler.noBalls += 1;
  const bowlerRunsConceded =
    ball.extrasType === "bye" || ball.extrasType === "legbye" ? 0 : deliveryTotal;
  bowler.runs += bowlerRunsConceded;
  if (ball.isLegal) {
    bowler.legalBalls += 1;
    state.legalBalls += 1;
    state.partnershipBalls += 1;
  }
  bowler.overs = formatOvers(bowler.legalBalls);
  bowler.economy = calculateRunRate(bowler.runs, bowler.legalBalls);

  let overSummary = state.overMap.get(ball.over);
  if (!overSummary) {
    overSummary = {
      innings: ball.innings,
      over: ball.over,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      completed: false,
      bowler: ball.bowler,
      balls: [],
    };
    state.overMap.set(ball.over, overSummary);
  }
  overSummary.runs += deliveryTotal;
  overSummary.balls.push(ball);
  if (ball.isLegal) {
    overSummary.legalBalls += 1;
  }
  if (ball.isWicket) {
    overSummary.wickets += 1;
    state.wickets += 1;
    const outName = ball.dismissedBatter || ball.batter;
    const outBatter = state.batterMap.get(outName);
    if (outBatter) {
      outBatter.isOut = true;
      outBatter.dismissal =
        ball.wicketType === "run out"
          ? "run out"
          : `${ball.wicketType || "out"} b ${ball.bowler}`;
    }
    if (ball.wicketType !== "run out") {
      bowler.wickets += 1;
    }

    state.partnershipRuns = 0;
    state.partnershipBalls = 0;
    if (state.wickets < MAX_WICKETS) {
      let nextBatter: string | undefined;
      while (state.nextBatterIndex < state.battingOrder.length) {
        const candidate = state.battingOrder[state.nextBatterIndex++];
        const stats = state.batterMap.get(candidate);
        if (candidate !== state.striker && candidate !== state.nonStriker && (!stats || !stats.isOut)) {
          nextBatter = candidate;
          break;
        }
      }
      if (!nextBatter) {
        nextBatter = `${state.battingTeam} Batter ${state.wickets + 2}`;
        state.batterMap.set(nextBatter, createEmptyBatter(nextBatter, state.battingTeam));
      }
      if (outName === state.nonStriker) {
        state.nonStriker = nextBatter;
      } else {
        state.striker = nextBatter;
      }
    }
  }

  const runningRuns =
    ball.extrasType === "bye" || ball.extrasType === "legbye" ? ball.extras : ball.runs;
  if (runningRuns % 2 === 1 && !ball.isWicket) {
    const tmp = state.striker;
    state.striker = state.nonStriker;
    state.nonStriker = tmp;
  }

  const overCompleted = overSummary.legalBalls >= 6;
  if (overCompleted) {
    overSummary.completed = true;
    const bowlerOverRuns = overSummary.balls.reduce(
      (sum, b) => sum + (b.extrasType === "bye" || b.extrasType === "legbye" ? 0 : b.runs + b.extras),
      0
    );
    if (bowlerOverRuns === 0) {
      bowler.maidens += 1;
    }
    const tmp = state.striker;
    state.striker = state.nonStriker;
    state.nonStriker = tmp;

    state.lastBowler = state.bowler;
    if (state.bowlingPool.length > 1) {
      const idx = state.bowlingPool.indexOf(state.bowler);
      state.bowler = state.bowlingPool[(idx + 1) % state.bowlingPool.length];
    }
  }

  const maxLegalBalls = maxOvers * 6;
  const chasedTarget = target !== null && state.runs >= target;
  if (state.wickets >= MAX_WICKETS || state.legalBalls >= maxLegalBalls || chasedTarget) {
    state.completed = true;
    overSummary.completed = true;
  }
}

function toInningsSummary(state: InternalInningsState): InningsSummary {
  const batters = Array.from(state.batterMap.values()).map((b) => ({
    ...b,
    isStriker: b.name === state.striker && !state.completed && !b.isOut,
    isNonStriker: b.name === state.nonStriker && !state.completed && !b.isOut,
  }));
  const bowlers = Array.from(state.bowlerMap.values()).filter(
    (bw) => bw.legalBalls > 0 || bw.wides > 0 || bw.noBalls > 0 || bw.name === state.bowler
  );
  const overSummaries = Array.from(state.overMap.values()).sort((a, b) => a.over - b.over);

  return {
    innings: state.innings,
    displayInnings: state.displayInnings,
    battingTeam: state.battingTeam,
    bowlingTeam: state.bowlingTeam,
    runs: state.runs,
    wickets: state.wickets,
    legalBalls: state.legalBalls,
    overs: formatOvers(state.legalBalls),
    runRate: calculateRunRate(state.runs, state.legalBalls),
    fours: state.fours,
    sixes: state.sixes,
    extras: state.extras,
    batters,
    bowlers,
    overSummaries,
    completed: state.completed,
  };
}

export function reconstructScoreboard(
  matchId: string,
  balls: BallDTO[],
  roster: RosterConfig,
  cycle: number = 0
): MatchScoreboard {
  const maxOvers = roster.maxOvers ?? MAX_OVERS_T20;
  const firstInningsNum = cycle * 2 + 1;
  const secondInningsNum = cycle * 2 + 2;

  const firstState = createInningsState(firstInningsNum, roster);
  let secondState: InternalInningsState | null = null;

  const sortedBalls = [...balls].sort((a, b) => a.seq - b.seq);
  let lastBall: BallDTO | null = null;
  let lastSeq = 0;

  for (const ball of sortedBalls) {
    lastBall = ball;
    if (ball.seq > lastSeq) lastSeq = ball.seq;
    if (ball.innings === firstInningsNum) {
      applyBallToInnings(firstState, ball, maxOvers, null);
    } else if (ball.innings === secondInningsNum) {
      if (!secondState) {
        secondState = createInningsState(secondInningsNum, roster);
      }
      const target = firstState.runs + 1;
      applyBallToInnings(secondState, ball, maxOvers, target);
    }
  }

  const target = firstState.completed ? firstState.runs + 1 : null;
  const activeState = secondState ?? firstState;
  const activeSummary = toInningsSummary(activeState);
  const firstSummary = toInningsSummary(firstState);
  const secondSummary = secondState ? toInningsSummary(secondState) : null;

  const currentOverCompletedBalls = activeState.legalBalls % 6;
  const currentOver = Math.floor(activeState.legalBalls / 6) + 1;
  const nextPredictableOverNum =
    currentOverCompletedBalls === 0 && !activeState.overMap.has(currentOver)
      ? currentOver
      : currentOver + 1;

  let nextPredictableOver = { innings: activeState.innings, over: nextPredictableOverNum };
  if (firstState.completed && !secondState) {
    nextPredictableOver = { innings: secondInningsNum, over: 1 };
  } else if (secondState && secondState.completed) {
    nextPredictableOver = { innings: secondInningsNum + 1, over: 1 };
  } else if (nextPredictableOverNum > maxOvers) {
    nextPredictableOver = {
      innings: activeState.innings === firstInningsNum ? secondInningsNum : secondInningsNum + 1,
      over: 1,
    };
  }

  const activeOverObj =
    activeState.overMap.get(currentOver) ??
    (currentOverCompletedBalls === 0 ? activeState.overMap.get(currentOver - 1) : undefined);

  const requiredRuns =
    secondState && target !== null ? Math.max(0, target - secondState.runs) : null;
  const remainingBalls = secondState
    ? Math.max(0, maxOvers * 6 - secondState.legalBalls)
    : null;
  const requiredRunRate =
    requiredRuns !== null && remainingBalls !== null && remainingBalls > 0
      ? Number(((requiredRuns * 6) / remainingBalls).toFixed(2))
      : null;

  let status: MatchScoreboard["status"] = "live";
  let statusText = `${activeState.battingTeam} batting • Over ${activeSummary.overs}`;

  if (secondState && secondState.completed && target !== null) {
    status = "completed";
    if (secondState.runs >= target) {
      const wicketsLeft = MAX_WICKETS - secondState.wickets;
      statusText = `${secondState.battingTeam} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? "" : "s"}`;
    } else if (secondState.runs === firstState.runs) {
      statusText = "Match Tied";
    } else {
      const margin = firstState.runs - secondState.runs;
      statusText = `${firstState.battingTeam} won by ${margin} run${margin === 1 ? "" : "s"}`;
    }
  } else if (firstState.completed && !secondState) {
    status = "innings_break";
    statusText = `Innings Break • ${roster.teamBShort} need ${target} to win`;
  } else if (secondState && target !== null) {
    status = "live";
    statusText = `${secondState.battingTeam} need ${requiredRuns} runs in ${remainingBalls} balls`;
  }

  const currentStriker =
    activeSummary.batters.find((b) => b.name === activeState.striker) ?? null;
  const currentNonStriker =
    activeSummary.batters.find((b) => b.name === activeState.nonStriker) ?? null;
  const currentBowler =
    activeSummary.bowlers.find((bw) => bw.name === activeState.bowler) ?? null;

  return {
    matchId,
    cycle,
    innings: activeState.innings,
    displayInnings: activeState.displayInnings,
    maxOvers,
    battingTeam: activeState.battingTeam,
    bowlingTeam: activeState.bowlingTeam,
    runs: activeState.runs,
    wickets: activeState.wickets,
    legalBalls: activeState.legalBalls,
    overs: activeSummary.overs,
    runRate: activeSummary.runRate,
    target,
    requiredRuns,
    remainingBalls,
    requiredRunRate,
    currentStriker,
    currentNonStriker,
    currentBowler,
    currentOver: Math.min(currentOver, maxOvers),
    nextPredictableOver,
    currentOverBalls: activeOverObj?.balls ?? [],
    lastBall,
    lastSeq,
    status,
    statusText,
    firstInnings: firstSummary,
    secondInnings: secondSummary,
    activeInnings: activeSummary,
    partnership: {
      runs: activeState.partnershipRuns,
      balls: activeState.partnershipBalls,
    },
    recentOvers: activeSummary.overSummaries.slice(-6).reverse(),
  };
}
