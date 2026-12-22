"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, Radio, Sparkles } from "lucide-react";
import { formatDeliveryLabel, type BallDTO } from "@krikbuzz/shared";
import { BallChip } from "@/components/match/BallChip";
import { EmptyState } from "@/components/ui/primitives";
import { cn, formatTimeWithSec } from "@/lib/utils";

export function BallFeed({ balls }: { balls: BallDTO[] }) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [isAtTop, setIsAtTop] = useState(true);
  const [newWhileAway, setNewWhileAway] = useState(0);
  const prevCountRef = useRef(balls.length);
  const ordered = [...balls].sort((a, b) => b.seq - a.seq);

  useEffect(() => {
    if (balls.length > prevCountRef.current) {
      if (isAtTop) scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      else setNewWhileAway((c) => c + (balls.length - prevCountRef.current));
    }
    prevCountRef.current = balls.length;
  }, [balls.length, isAtTop]);

  const handleScroll = () => {
    const atTop = (scrollRef.current?.scrollTop ?? 0) < 48;
    setIsAtTop(atTop);
    if (atTop) setNewWhileAway(0);
  };

  if (ordered.length === 0) {
    return (
      <EmptyState
        icon={<Radio className="h-5 w-5" />}
        title="Waiting for the opening delivery"
        description="As soon as the simulator bowls the next ball, live ball-by-ball commentary will stream here instantly."
      />
    );
  }

  return (
    <div className="relative">
      <AnimatePresence>
        {!isAtTop && newWhileAway > 0 ? (
          <motion.button
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            onClick={() => { scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" }); setNewWhileAway(0); setIsAtTop(true); }}
            className="absolute left-1/2 top-3 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-accent-lime/50 bg-bg-card/95 px-3.5 py-1.5 text-xs font-semibold text-accent-lime shadow-card backdrop-blur-md hover:bg-bg-elevated"
          >
            <ArrowDown className="h-3.5 w-3.5 rotate-180" />
            <span>{newWhileAway} new {newWhileAway === 1 ? "ball" : "balls"} • Jump to latest</span>
          </motion.button>
        ) : null}
      </AnimatePresence>

      <div ref={scrollRef} onScroll={handleScroll} className="max-h-[580px] space-y-2 overflow-y-auto pr-1">
        <AnimatePresence initial={false}>
          {ordered.map((ball) => {
            const showOverDivider = ball.isLegal && ball.legalBallInOver === 6;
            return (
              <motion.div
                key={ball.seq} layout initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}
                className={cn(
                  "rounded-md border px-3.5 py-3 transition-colors",
                  ball.isWicket ? "border-accent-wicket/45 bg-accent-wicket/[0.07]"
                    : ball.runs === 6 ? "border-accent-lime/40 bg-accent-lime/[0.06]"
                    : ball.runs === 4 ? "border-accent-cyan/35 bg-accent-cyan/[0.05]"
                    : "border-line bg-bg-secondary/75 hover:border-line-strong"
                )}
              >
                <div className="flex items-start gap-3">
                  <div className="flex shrink-0 flex-col items-center gap-1.5 pt-0.5">
                    <span className="num text-xs font-bold text-ink-secondary">{formatDeliveryLabel(ball.over, ball.ball)}</span>
                    <BallChip ball={ball} size="sm" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-ink-primary">
                        {ball.bowler} <span className="font-normal text-ink-muted">to</span> {ball.batter}
                        {ball.extrasType !== "none" ? (
                          <span className="ml-2 rounded bg-accent-amber/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-accent-amber">{ball.extrasType}</span>
                        ) : null}
                      </p>
                      <div className="flex items-center gap-2 text-[10px] text-ink-muted">
                        {ball.commentarySource === "ai" ? <span className="inline-flex items-center gap-1 text-accent-cyan"><Sparkles className="h-3 w-3" /> AI</span> : null}
                        <span className="num">{formatTimeWithSec(ball.timestamp)}</span>
                      </div>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-ink-primary/90">
                      {ball.commentary || `${ball.batter} scores ${ball.totalRuns} run${ball.totalRuns === 1 ? "" : "s"} off ${ball.bowler}.`}
                    </p>
                    {showOverDivider ? (
                      <div className="mt-2 flex items-center gap-2 border-t border-line pt-2 text-[11px] font-semibold uppercase tracking-wider text-accent-lime">
                        <span>End of Over {ball.over}</span><span className="text-line-strong">•</span><span className="text-ink-secondary">{ball.battingTeam}</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
