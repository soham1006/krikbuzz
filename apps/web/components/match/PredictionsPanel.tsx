"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, Lock, Sparkles, Target } from "lucide-react";
import {
  PREDICTION_BUCKETS,
  type MatchScoreboard,
  type PredictionBucket,
  type PredictionDTO,
} from "@krikbuzz/shared";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { SimulationBadge, SimulationNotice } from "@/components/match/SimulationBadge";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

const BUCKET_DESCRIPTIONS: Record<PredictionBucket, { label: string; hint: string }> = {
  "0-5": { label: "0 – 5 Runs", hint: "Tight bowling or wicket over" },
  "6-10": { label: "6 – 10 Runs", hint: "Balanced rotation & a boundary" },
  "11+": { label: "11+ Runs", hint: "Big-hitting momentum over" },
};

export function PredictionsPanel({
  matchId,
  scoreboard,
  predictions,
  onSubmitted,
  compact = false,
  isSimulated = false,
  hasBallByBall = true,
}: {
  matchId: string;
  scoreboard: MatchScoreboard;
  predictions: PredictionDTO[];
  onSubmitted: (prediction: PredictionDTO) => void;
  compact?: boolean;
  isSimulated?: boolean;
  hasBallByBall?: boolean;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>("6-10");
  const [submitting, setSubmitting] = useState(false);

  const targetOver = scoreboard.nextPredictableOver;

  if (!hasBallByBall && !isSimulated) {
    return (
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-accent-cyan" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink-primary">Over Predictions</h2>
          </div>
          <Badge variant="default">Unavailable</Badge>
        </div>
        <div className="space-y-3 p-4">
          <p className="text-xs leading-relaxed text-ink-secondary">
            Over-by-over run predictions require verified ball-by-ball delivery data, which is unavailable on the free Cricket Data API plan. Predictions are never scored from fabricated overs.
          </p>
          <Link
            href="/matches/demo"
            className="inline-flex h-8 items-center rounded-md border border-accent-amber/40 bg-accent-amber/10 px-3 text-xs font-semibold text-accent-amber transition hover:bg-accent-amber/20"
          >
            Try Predictions on Demo Simulation
          </Link>
        </div>
      </Card>
    );
  }

  const existingForTarget = useMemo(
    () =>
      predictions.find(
        (p) => p.innings === targetOver.innings && p.over === targetOver.over
      ),
    [predictions, targetOver.innings, targetOver.over]
  );

  const isTargetLocked = useMemo(() => {
    if (
      scoreboard.innings === targetOver.innings &&
      scoreboard.currentOver === targetOver.over &&
      scoreboard.currentOverBalls.length > 0
    ) {
      return true;
    }
    return false;
  }, [scoreboard.innings, scoreboard.currentOver, scoreboard.currentOverBalls.length, targetOver.innings, targetOver.over]);

  const handleSubmit = async (bucket: PredictionBucket) => {
    if (!user) return;
    setSubmitting(true);
    try {
      const res = await api.submitPrediction(matchId, {
        innings: targetOver.innings,
        over: targetOver.over,
        bucket,
      });
      onSubmitted(res.prediction);
      toast({
        kind: "success",
        title: `Prediction locked: ${bucket} runs`,
        description: `Innings ${targetOver.innings}, Over ${targetOver.over}. Results score on over completion.`,
      });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Could not submit prediction";
      toast({ kind: "error", title: "Prediction rejected", description: message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-accent-lime" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink-primary">Predict Next Over</h2>
          {isSimulated && !compact ? <SimulationBadge label="SIMULATED" /> : null}
        </div>
        <Badge variant={existingForTarget ? "cyan" : isTargetLocked ? "amber" : "default"}>
          {existingForTarget ? (
            <>
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              <span>Submitted</span>
            </>
          ) : isTargetLocked ? (
            <>
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>Locked</span>
            </>
          ) : (
            <>
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>Inn {((targetOver.innings - 1) % 2) + 1} • Ov {targetOver.over}</span>
            </>
          )}
        </Badge>
      </div>

      <div className="space-y-4 p-4">
        {isSimulated ? <SimulationNotice /> : null}
        <div className="flex items-center justify-between text-xs text-ink-secondary">
          <span>
            Target: <strong className="text-ink-primary">Over {targetOver.over}</strong> (Innings {((targetOver.innings - 1) % 2) + 1})
          </span>
          <span className="num text-accent-cyan">Exact = 10 pts • Adjacent = 3 pts</span>
        </div>

        {!user ? (
          <div className="rounded-md border border-line-strong bg-bg-secondary p-4 text-center">
            <p className="text-xs text-ink-secondary">
              Sign in to lock your prediction before Over {targetOver.over} begins.
            </p>
            <div className="mt-3 flex justify-center gap-2">
              <Link
                href="/login"
                className="inline-flex h-8 items-center rounded-md bg-accent-lime px-3 text-xs font-semibold text-bg transition hover:bg-[#d5ff78]"
              >
                Sign in to Predict
              </Link>
              <Link
                href="/signup"
                className="inline-flex h-8 items-center rounded-md border border-line-strong bg-bg-card px-3 text-xs font-semibold text-ink-primary transition hover:bg-bg-elevated"
              >
                Create Account
              </Link>
            </div>
          </div>
        ) : existingForTarget ? (
          <div className="rounded-md border border-accent-cyan/40 bg-accent-cyan/10 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-accent-cyan">
                Locked for Over {targetOver.over}
              </span>
              <Badge variant="lime">{existingForTarget.bucket} RUNS</Badge>
            </div>
            <p className="mt-1.5 text-xs text-ink-secondary">
              Points are automatically calculated on the server when the 6th legal delivery of Over {targetOver.over} is bowled.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={`Predict runs in Over ${targetOver.over}`}>
              {PREDICTION_BUCKETS.map((bucket) => {
                const selected = selectedBucket === bucket;
                return (
                  <motion.button
                    key={bucket}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setSelectedBucket(bucket)}
                    role="radio"
                    aria-checked={selected}
                    disabled={submitting || isTargetLocked}
                    className={cn(
                      "flex flex-col items-start rounded-md border p-2.5 text-left transition",
                      selected
                        ? "border-accent-lime bg-accent-lime/12 text-ink-primary"
                        : "border-line-strong bg-bg-secondary text-ink-secondary hover:border-ink-muted hover:text-ink-primary",
                      (submitting || isTargetLocked) && "cursor-not-allowed opacity-60"
                    )}
                  >
                    <span className="num font-display text-lg font-bold leading-none text-ink-primary">
                      {bucket}
                    </span>
                    <span className="mt-1 text-[11px] font-medium text-ink-secondary">
                      {BUCKET_DESCRIPTIONS[bucket].label}
                    </span>
                    {!compact ? (
                      <span className="mt-1 text-[10px] leading-tight text-ink-muted">
                        {BUCKET_DESCRIPTIONS[bucket].hint}
                      </span>
                    ) : null}
                  </motion.button>
                );
              })}
            </div>

            <Button
              type="button"
              variant="primary"
              className="w-full"
              disabled={submitting || isTargetLocked}
              onClick={() => void handleSubmit(selectedBucket)}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {submitting
                ? "Locking Prediction..."
                : isTargetLocked
                  ? "Over Already Underway"
                  : `Lock "${selectedBucket}" for Over ${targetOver.over}`}
            </Button>
          </div>
        )}

        {predictions.length > 0 ? (
          <div className="border-t border-line pt-3">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Your Recent Calls
            </h3>
            <div className="space-y-1.5">
              {predictions.slice(0, compact ? 4 : 10).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded border border-line bg-bg-secondary/70 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="num font-mono text-ink-secondary">
                      Inn {((p.innings - 1) % 2) + 1} • Ov {p.over}
                    </span>
                    <Badge variant="default">{p.bucket}</Badge>
                  </div>
                  {p.scored ? (
                    <div className="num flex items-center gap-2">
                      <span className="text-ink-muted">Actual: {p.actualRuns}</span>
                      <Badge variant={p.points === 10 ? "lime" : p.points === 3 ? "cyan" : "default"}>
                        +{p.points} pts
                      </Badge>
                    </div>
                  ) : (
                    <span className="text-[11px] text-accent-amber">Pending</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
