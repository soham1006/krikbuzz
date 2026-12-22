"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, Lock, Target } from "lucide-react";
import { PREDICTION_BUCKETS, type MatchScoreboard, type PredictionBucket, type PredictionDTO } from "@krikbuzz/shared";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { Badge, Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const BUCKET_META: Record<PredictionBucket, { label: string; sub: string; accent: string }> = {
  "0-5": { label: "0–5", sub: "Tight over", accent: "hover:border-accent-cyan/70" },
  "6-10": { label: "6–10", sub: "Balanced", accent: "hover:border-accent-lime/70" },
  "11+": { label: "11+", sub: "Big over", accent: "hover:border-accent-amber/70" },
};

export function PredictionPanel({
  matchId, scoreboard, predictions, onSubmitted, compact = false,
}: {
  matchId: string; scoreboard: MatchScoreboard; predictions: PredictionDTO[]; onSubmitted: (prediction: PredictionDTO) => void; compact?: boolean;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const targetInnings = scoreboard.nextPredictableOver.innings;
  const targetOver = scoreboard.nextPredictableOver.over;
  const exceedsMax = targetOver > scoreboard.maxOvers;
  const existingForNext = predictions.find((p) => p.innings === targetInnings && p.over === targetOver);

  const handleSubmit = async () => {
    if (!user) {
      toast({ kind: "info", title: "Sign in to predict", description: "Create a free account to compete on the live leaderboard." });
      return;
    }
    if (!selectedBucket) return;
    setSubmitting(true);
    try {
      const res = await api.submitPrediction(matchId, { innings: targetInnings, over: targetOver, bucket: selectedBucket });
      onSubmitted(res.prediction);
      setSelectedBucket(null);
      toast({ kind: "success", title: `Prediction locked: ${res.prediction.bucket}`, description: `Innings ${scoreboard.displayInnings} • Over ${targetOver}. Scored automatically when over completes!` });
    } catch (err) {
      toast({ kind: "error", title: "Prediction rejected", description: err instanceof ApiError ? err.message : "Could not submit prediction" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-line bg-bg-secondary/80 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-accent-lime" />
              <h3 className="text-sm font-semibold text-ink-primary">Predict Over {exceedsMax ? "—" : targetOver}</h3>
            </div>
            <p className="mt-1 text-xs text-ink-secondary">
              Exact = <span className="font-semibold text-accent-lime">10 pts</span> • Adjacent = <span className="font-semibold text-accent-cyan">3 pts</span> • Miss = 0 pts
            </p>
          </div>
          <Badge variant={existingForNext ? "cyan" : "live"}>
            {existingForNext ? <><Lock className="h-3 w-3" /> Locked</> : <><Clock className="h-3 w-3" /> Open</>}
          </Badge>
        </div>

        {exceedsMax ? (
          <p className="mt-4 text-xs text-ink-secondary">Innings complete — predictions reopen as soon as the next innings begins.</p>
        ) : existingForNext ? (
          <div className="mt-4 flex items-center justify-between rounded-md border border-accent-cyan/30 bg-accent-cyan/10 px-3.5 py-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-accent-cyan" />
              <div>
                <p className="text-xs font-semibold text-ink-primary">Your pick is locked in</p>
                <p className="text-[11px] text-ink-secondary">Waiting for Over {targetOver} to complete</p>
              </div>
            </div>
            <span className="num font-display text-2xl font-extrabold text-accent-cyan">{existingForNext.bucket}</span>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {PREDICTION_BUCKETS.map((bucket) => {
                const active = selectedBucket === bucket;
                const meta = BUCKET_META[bucket];
                return (
                  <motion.button
                    key={bucket} type="button" whileTap={{ scale: 0.96 }} onClick={() => setSelectedBucket(bucket)}
                    className={cn("rounded-md border px-2 py-3 text-center transition-all", active ? "border-accent-lime bg-accent-lime/15 text-accent-lime shadow-[0_0_0_1px_rgba(199,244,100,0.4)]" : `border-line-strong bg-bg-card text-ink-primary ${meta.accent}`)}
                  >
                    <p className="num font-display text-2xl font-extrabold leading-none">{meta.label}</p>
                    <p className="mt-1 text-[10px] font-medium text-ink-secondary">{meta.sub}</p>
                  </motion.button>
                );
              })}
            </div>
            {user ? (
              <Button className="w-full" disabled={!selectedBucket || submitting} onClick={handleSubmit}>
                {submitting ? "Locking prediction..." : selectedBucket ? `Lock in ${selectedBucket} runs for Over ${targetOver}` : "Select a runs bucket"}
              </Button>
            ) : (
              <Link href="/login" className="flex h-10 w-full items-center justify-center rounded-md border border-accent-lime/50 bg-accent-lime/10 text-xs font-semibold text-accent-lime transition hover:bg-accent-lime/20">
                Log in to lock your prediction
              </Link>
            )}
          </div>
        )}
      </div>

      {!compact && predictions.length > 0 ? (
        <div className="space-y-2">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Your Prediction History</h4>
          <div className="space-y-1.5">
            {predictions.slice(0, 10).map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-md border border-line bg-bg-secondary/60 px-3 py-2 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="num font-semibold text-ink-primary">Over {p.over}</span>
                  <span className="rounded bg-bg-elevated px-1.5 py-0.5 text-[11px] font-semibold text-accent-cyan">Pick: {p.bucket}</span>
                  {p.scored ? <span className="num text-ink-secondary">Actual: {p.actualRuns} ({p.actualBucket})</span> : <span className="text-ink-muted">Pending</span>}
                </div>
                {p.scored ? (
                  <span className={cn("num rounded px-2 py-0.5 text-[11px] font-bold", p.points === 10 ? "bg-accent-lime/20 text-accent-lime" : p.points === 3 ? "bg-accent-cyan/20 text-accent-cyan" : "bg-bg-elevated text-ink-muted")}>+{p.points} pts</span>
                ) : <Lock className="h-3.5 w-3.5 text-ink-muted" />}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
