import { Prisma } from "@prisma/client";
import type { BallDTO, MatchScoreboard, RosterConfig } from "@krikbuzz/shared";
import { reconstructScoreboard, scorePredictionBucket, type PredictionBucket } from "@krikbuzz/shared";
import { prisma } from "../db/prisma.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { HttpError } from "../middleware/errorHandler.js";
import { buildDeterministicCommentary, computeNextDelivery } from "../matches/scoringEngine.js";
import { ensureDemoMatchExists, mapBallRecordToDTO } from "../matches/service.js";
import type { WebSocketHub } from "../websocket/hub.js";
import type { CommentaryQueue } from "../ai/commentary.js";

export interface SimulateResult {
  ball: BallDTO;
  scoreboard: MatchScoreboard;
  scoredPredictions: number;
}

export class BallSimulator {
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;
  private isTicking = false;
  private lastTickAt: string | null = null;
  private generatedCount = 0;
  private matchId: string;
  private intervalMs: number;
  private wsHub: WebSocketHub;
  private commentaryQueue?: CommentaryQueue;

  constructor(options: { matchId?: string; intervalMs?: number; wsHub: WebSocketHub; commentaryQueue?: CommentaryQueue }) {
    this.matchId = options.matchId ?? env.DEMO_MATCH_ID;
    this.intervalMs = options.intervalMs ?? env.SIMULATOR_INTERVAL_MS;
    this.wsHub = options.wsHub;
    this.commentaryQueue = options.commentaryQueue;
  }

  start(): void {
    if (this.isRunning) return;
    if (this.matchId.startsWith("cricapi-")) {
      logger.error("Refusing to start ball simulator on a real provider match ID", { matchId: this.matchId });
      return;
    }
    this.isRunning = true;
    logger.info("Ball simulator started", { matchId: this.matchId, intervalMs: this.intervalMs });
    this.timer = setInterval(() => void this.tick(), this.intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (!this.isRunning) return;
    this.isRunning = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    logger.info("Ball simulator stopped", { matchId: this.matchId });
  }

  getStatus() {
    return {
      running: this.isRunning,
      matchId: this.matchId,
      intervalMs: this.intervalMs,
      lastTickAt: this.lastTickAt,
      generatedInSession: this.generatedCount,
    };
  }

  private async tick(): Promise<void> {
    if (this.isTicking) return;
    this.isTicking = true;
    try {
      await this.generateBall(this.matchId);
    } catch (err) {
      logger.error("Simulator tick failed", {
        matchId: this.matchId,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      this.isTicking = false;
    }
  }

  async generateBall(matchId: string = this.matchId): Promise<SimulateResult> {
    if (matchId === env.DEMO_MATCH_ID) await ensureDemoMatchExists(matchId);

    const txResult = await prisma.$transaction(
      async (tx) => {
        const lockedRows = await tx.$queryRaw<
          Array<{ id: string; source: string; maxOvers: number; teamAShort: string; teamBShort: string; lastSeq: number; cycle: number; cycleStartSeq: number }>
        >(
          Prisma.sql`SELECT "id", "source", "maxOvers", "teamAShort", "teamBShort", "lastSeq", "cycle", "cycleStartSeq" FROM "Match" WHERE "id" = ${matchId} FOR UPDATE`
        );
        if (lockedRows.length === 0) throw new HttpError(404, `Match '${matchId}' not found`, "MATCH_NOT_FOUND");
        const matchRow = lockedRows[0];
        if (matchRow.source === "cricapi") {
          throw new HttpError(
            400,
            "Simulation is strictly disabled for real international fixtures.",
            "SIMULATION_FORBIDDEN"
          );
        }

        const players = await tx.player.findMany({ where: { matchId }, orderBy: { order: "asc" } });
        const roster: RosterConfig = {
          teamAShort: matchRow.teamAShort,
          teamBShort: matchRow.teamBShort,
          teamAPlayers: players.filter((p) => p.teamShort === matchRow.teamAShort).map((p) => p.name),
          teamBPlayers: players.filter((p) => p.teamShort === matchRow.teamBShort).map((p) => p.name),
          maxOvers: matchRow.maxOvers,
        };

        const agg = await tx.ball.aggregate({ where: { matchId }, _max: { seq: true } });
        const authoritativeLastSeq = Math.max(matchRow.lastSeq, agg._max.seq ?? 0);
        const nextSeq = authoritativeLastSeq + 1;

        const cycleBallRows = await tx.ball.findMany({
          where: { matchId, seq: { gt: matchRow.cycleStartSeq } },
          orderBy: { seq: "asc" },
        });
        const cycleBallDTOs = cycleBallRows.map(mapBallRecordToDTO);
        const generated = computeNextDelivery(cycleBallDTOs, roster, matchRow.cycle);
        const newCycleStartSeq = generated.nextCycleTriggered ? authoritativeLastSeq : matchRow.cycleStartSeq;

        const createdBall = await tx.ball.create({
          data: {
            matchId,
            seq: nextSeq,
            innings: generated.innings,
            over: generated.over,
            ball: generated.ball,
            legalBallInOver: generated.legalBallInOver,
            battingTeam: generated.battingTeam,
            bowlingTeam: generated.bowlingTeam,
            batter: generated.batter,
            nonStriker: generated.nonStriker,
            bowler: generated.bowler,
            runs: generated.runs,
            extras: generated.extras,
            extrasType: generated.extrasType,
            totalRuns: generated.totalRuns,
            isLegal: generated.isLegal,
            isWicket: generated.isWicket,
            wicketType: generated.wicketType,
            dismissedBatter: generated.dismissedBatter,
          },
        });

        const fallbackText = buildDeterministicCommentary(mapBallRecordToDTO(createdBall));
        await tx.commentary.create({
          data: { matchId, ballId: createdBall.id, seq: nextSeq, text: fallbackText, source: "fallback", model: "deterministic" },
        });

        const updatedBallsForScoreboard = generated.nextCycleTriggered
          ? [mapBallRecordToDTO({ ...createdBall, commentary: { text: fallbackText, source: "fallback" } })]
          : [...cycleBallDTOs, mapBallRecordToDTO({ ...createdBall, commentary: { text: fallbackText, source: "fallback" } })];

        const scoreboard = reconstructScoreboard(matchId, updatedBallsForScoreboard, roster, generated.newCycle);

        await tx.match.update({
          where: { id: matchId },
          data: {
            lastSeq: nextSeq,
            cycle: generated.newCycle,
            cycleStartSeq: newCycleStartSeq,
            status: scoreboard.status === "scheduled" ? "live" : scoreboard.status,
          },
        });

        let scoredEvent: { innings: number; over: number; totalRuns: number; actualBucket: PredictionBucket; scoredCount: number } | null = null;
        if (generated.overCompleted && generated.completedOverNumber !== null) {
          const overBalls = await tx.ball.findMany({ where: { matchId, innings: generated.innings, over: generated.completedOverNumber } });
          const actualRuns = overBalls.reduce((sum, b) => sum + b.totalRuns, 0);
          const pendingPredictions = await tx.prediction.findMany({
            where: { matchId, innings: generated.innings, over: generated.completedOverNumber, scored: false },
          });
          if (pendingPredictions.length > 0) {
            let actualBucket: PredictionBucket = "0-5";
            for (const pred of pendingPredictions) {
              const scored = scorePredictionBucket(pred.bucket as PredictionBucket, actualRuns);
              actualBucket = scored.actualBucket;
              await tx.prediction.update({
                where: { id: pred.id },
                data: { actualRuns, actualBucket: scored.actualBucket, points: scored.points, scored: true },
              });
            }
            scoredEvent = {
              innings: generated.innings,
              over: generated.completedOverNumber,
              totalRuns: actualRuns,
              actualBucket,
              scoredCount: pendingPredictions.length,
            };
          }
        }

        const ballDTO = mapBallRecordToDTO({ ...createdBall, commentary: { text: fallbackText, source: "fallback" } });
        return { ballDTO, ballId: createdBall.id, scoreboard, scoredEvent };
      },
      { maxWait: 5000, timeout: 10000 }
    );

    this.lastTickAt = new Date().toISOString();
    this.generatedCount += 1;

    await this.wsHub.broadcast(matchId, { type: "ball", seq: txResult.ballDTO.seq, ball: txResult.ballDTO });
    await this.wsHub.broadcast(matchId, { type: "scoreboard", scoreboard: txResult.scoreboard });
    if (txResult.scoredEvent) {
      await this.wsHub.broadcast(matchId, { type: "predictions_scored", matchId, ...txResult.scoredEvent });
    }

    if (this.commentaryQueue) {
      this.commentaryQueue.enqueue({
        matchId,
        ballId: txResult.ballId,
        ball: txResult.ballDTO,
        matchContext: {
          battingTeam: txResult.scoreboard.battingTeam,
          bowlingTeam: txResult.scoreboard.bowlingTeam,
          score: `${txResult.scoreboard.runs}/${txResult.scoreboard.wickets}`,
          overs: txResult.scoreboard.overs,
          target: txResult.scoreboard.target,
        },
      });
    }

    return { ball: txResult.ballDTO, scoreboard: txResult.scoreboard, scoredPredictions: txResult.scoredEvent?.scoredCount ?? 0 };
  }
}
