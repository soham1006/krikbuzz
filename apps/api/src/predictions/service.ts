import { type LeaderboardEntry, type PredictionBucket, type PredictionDTO } from "@krikbuzz/shared";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";
import { getMatchScoreboard } from "../matches/service.js";

function toDTO(row: {
  id: string; userId: string; matchId: string; innings: number; over: number; bucket: string;
  actualRuns: number | null; actualBucket: string | null; points: number | null; scored: boolean; createdAt: Date;
}): PredictionDTO {
  return {
    id: row.id, userId: row.userId, matchId: row.matchId, innings: row.innings, over: row.over,
    bucket: row.bucket as PredictionBucket, actualRuns: row.actualRuns,
    actualBucket: (row.actualBucket as PredictionBucket | null) ?? null,
    points: row.points, scored: row.scored, createdAt: row.createdAt.toISOString(),
  };
}

export async function isOverLocked(matchId: string, innings: number, over: number): Promise<{ locked: boolean; reason?: string }> {
  const scoreboard = await getMatchScoreboard(matchId);
  if (innings < scoreboard.innings) return { locked: true, reason: `Innings ${innings} has already finished` };
  if (innings > scoreboard.innings + 1) return { locked: true, reason: `Innings ${innings} is not open for predictions yet` };
  if (innings === scoreboard.innings && scoreboard.activeInnings.completed) {
    return { locked: true, reason: `Innings ${innings} is already completed` };
  }
  if (over > scoreboard.maxOvers) return { locked: true, reason: `Over ${over} exceeds max overs (${scoreboard.maxOvers})` };
  const existingBallInOver = await prisma.ball.findFirst({ where: { matchId, innings, over }, select: { seq: true } });
  if (existingBallInOver) return { locked: true, reason: `Over ${over} (innings ${innings}) has already started and predictions are locked` };
  if (innings === scoreboard.innings && over <= Math.floor(scoreboard.legalBalls / 6)) {
    return { locked: true, reason: `Over ${over} (innings ${innings}) is already completed` };
  }
  return { locked: false };
}

export async function submitPrediction(input: {
  userId: string; matchId: string; innings: number; over: number; bucket: PredictionBucket;
}): Promise<PredictionDTO> {
  const match = await prisma.match.findUnique({ where: { id: input.matchId } });
  if (!match) throw new HttpError(404, `Match '${input.matchId}' not found`, "MATCH_NOT_FOUND");
  if (match.source === "cricapi" && !match.hasBallByBall) {
    throw new HttpError(
      400,
      "Over-by-over predictions require ball-by-ball data, which is unavailable for this fixture on the current data plan.",
      "PREDICTIONS_UNAVAILABLE"
    );
  }
  const lockCheck = await isOverLocked(input.matchId, input.innings, input.over);
  if (lockCheck.locked) throw new HttpError(409, lockCheck.reason || "Predictions are locked for this over", "OVER_LOCKED");
  const existing = await prisma.prediction.findUnique({
    where: { userId_matchId_innings_over: { userId: input.userId, matchId: input.matchId, innings: input.innings, over: input.over } },
  });
  if (existing) throw new HttpError(409, `You already predicted over ${input.over} (innings ${input.innings})`, "DUPLICATE_PREDICTION");
  return toDTO(await prisma.prediction.create({ data: input }));
}

export async function getUserPredictions(matchId: string, userId: string): Promise<PredictionDTO[]> {
  const rows = await prisma.prediction.findMany({ where: { matchId, userId }, orderBy: [{ innings: "desc" }, { over: "desc" }], take: 50 });
  return rows.map(toDTO);
}

export function buildLeaderboardEntries(
  rows: Array<{ userId: string; userName: string; scored: boolean; points: number | null }>
): LeaderboardEntry[] {
  const byUser = new Map<string, { userId: string; name: string; totalPoints: number; correctPredictions: number; adjacentPredictions: number; scoredCount: number; totalPredictions: number }>();
  for (const r of rows) {
    let agg = byUser.get(r.userId);
    if (!agg) {
      agg = { userId: r.userId, name: r.userName, totalPoints: 0, correctPredictions: 0, adjacentPredictions: 0, scoredCount: 0, totalPredictions: 0 };
      byUser.set(r.userId, agg);
    }
    agg.totalPredictions += 1;
    if (r.scored) {
      agg.scoredCount += 1;
      const pts = r.points ?? 0;
      agg.totalPoints += pts;
      if (pts === 10) agg.correctPredictions += 1;
      else if (pts === 3) agg.adjacentPredictions += 1;
    }
  }
  const sorted = Array.from(byUser.values()).sort(
    (a, b) => b.totalPoints - a.totalPoints || b.correctPredictions - a.correctPredictions || b.adjacentPredictions - a.adjacentPredictions || a.name.localeCompare(b.name)
  );
  return sorted.map((item, idx) => ({
    rank: idx + 1,
    userId: item.userId,
    name: item.name,
    totalPoints: item.totalPoints,
    correctPredictions: item.correctPredictions,
    adjacentPredictions: item.adjacentPredictions,
    totalPredictions: item.totalPredictions,
    accuracy: item.scoredCount > 0 ? Math.round((item.correctPredictions / item.scoredCount) * 100) : 0,
  }));
}

export async function getMatchLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  const predictions = await prisma.prediction.findMany({ where: { matchId }, include: { user: { select: { name: true } } } });
  return buildLeaderboardEntries(predictions.map((p) => ({ userId: p.userId, userName: p.user.name, scored: p.scored, points: p.points })));
}
