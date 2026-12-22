import type { BallDTO } from "@krikbuzz/shared";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { prisma } from "../db/prisma.js";
import { buildDeterministicCommentary } from "../matches/scoringEngine.js";
import type { WebSocketHub } from "../websocket/hub.js";
import { isGeminiConfigured, runGeminiText } from "./client.js";

export interface CommentaryJob {
  matchId: string;
  ballId: string;
  ball: BallDTO;
  matchContext: { battingTeam: string; bowlingTeam: string; score: string; overs: string; target: number | null };
}

export async function generateGroundedCommentary(
  ball: BallDTO,
  matchContext: CommentaryJob["matchContext"]
): Promise<{ text: string; source: "ai" | "fallback"; model: string }> {
  const fallback = buildDeterministicCommentary(ball);
  if (!isGeminiConfigured()) return { text: fallback, source: "fallback", model: "deterministic" };

  const facts = {
    over: `${Math.max(0, ball.over - 1)}.${ball.ball}`,
    battingTeam: matchContext.battingTeam,
    bowlingTeam: matchContext.bowlingTeam,
    batter: ball.batter,
    bowler: ball.bowler,
    runsOffBat: ball.runs,
    extras: ball.extras,
    extrasType: ball.extrasType,
    totalRunsOnBall: ball.totalRuns,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    dismissedBatter: ball.dismissedBatter,
    matchScoreAfterBall: matchContext.score,
    oversAfterBall: matchContext.overs,
    target: matchContext.target,
  };

  try {
    const generated = await runGeminiText({
      model: env.GEMINI_COMMENTARY_MODEL,
      systemInstruction:
        "You are a concise, energetic live cricket broadcaster for Krikbuzz Live. " +
        "Write EXACTLY ONE punchy commentary sentence (max 22 words) describing this delivery. " +
        "Use ONLY the names, runs, extras, and wicket facts provided in the JSON. NEVER invent players or events.",
      input: `DELIVERY FACTS:\n${JSON.stringify(facts)}`,
      timeoutMs: 5500,
    });
    if (generated && generated.length > 5 && generated.length <= 240) {
      return { text: generated.replace(/^["']|["']$/g, "").replace(/\s+/g, " ").trim(), source: "ai", model: env.GEMINI_COMMENTARY_MODEL };
    }
  } catch (err) {
    logger.warn("Gemini commentary failed, using fallback", { seq: ball.seq, error: err instanceof Error ? err.message : String(err) });
  }
  return { text: fallback, source: "fallback", model: "deterministic" };
}

export class CommentaryQueue {
  private queue: CommentaryJob[] = [];
  private active = 0;
  private maxConcurrency: number;
  private wsHub: WebSocketHub;

  constructor(wsHub: WebSocketHub, maxConcurrency: number = 2) {
    this.wsHub = wsHub;
    this.maxConcurrency = maxConcurrency;
  }

  enqueue(job: CommentaryJob): void {
    if (this.queue.length >= 40) this.queue.shift();
    this.queue.push(job);
    this.drain();
  }

  getQueueDepth(): number {
    return this.queue.length + this.active;
  }

  private drain(): void {
    while (this.active < this.maxConcurrency && this.queue.length > 0) {
      const job = this.queue.shift()!;
      this.active += 1;
      void this.process(job).finally(() => {
        this.active -= 1;
        this.drain();
      });
    }
  }

  private async process(job: CommentaryJob): Promise<void> {
    if (!isGeminiConfigured()) return;
    const result = await generateGroundedCommentary(job.ball, job.matchContext);
    if (result.source !== "ai") return;
    try {
      await prisma.commentary.upsert({
        where: { ballId: job.ballId },
        update: { text: result.text, source: result.source, model: result.model },
        create: { matchId: job.matchId, ballId: job.ballId, seq: job.ball.seq, text: result.text, source: result.source, model: result.model },
      });
      await this.wsHub.broadcast(job.matchId, { type: "commentary", seq: job.ball.seq, commentary: result.text, source: "ai" });
    } catch (err) {
      logger.warn("Failed to persist/broadcast AI commentary", { seq: job.ball.seq, error: err instanceof Error ? err.message : String(err) });
    }
  }
}
