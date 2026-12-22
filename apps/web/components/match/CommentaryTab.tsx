"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Bot, MessageSquareText, Radio } from "lucide-react";
import { formatDeliveryLabel, type BallDTO } from "@krikbuzz/shared";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import { BallChip } from "@/components/match/BallChip";
import { SimulationBadge, SimulationNotice } from "@/components/match/SimulationBadge";
import { cn, formatTimeWithSec } from "@/lib/utils";

export function CommentaryTab({
  balls,
  isSimulated = false,
  hasBallByBall = true,
  lastSyncedAt,
  isDataDelayed = false,
}: {
  balls: BallDTO[];
  isSimulated?: boolean;
  hasBallByBall?: boolean;
  lastSyncedAt?: string | null;
  isDataDelayed?: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [pinnedToLatest, setPinnedToLatest] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const prevLengthRef = useRef(balls.length);

  // Balls displayed newest-first for broadcast clarity; scroll top = newest
  const orderedBalls = React.useMemo(
    () => [...balls].sort((a, b) => b.seq - a.seq),
    [balls]
  );

  useEffect(() => {
    const newCount = balls.length - prevLengthRef.current;
    prevLengthRef.current = balls.length;
    if (newCount > 0) {
      if (pinnedToLatest && scrollRef.current) {
        scrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
      } else if (!pinnedToLatest) {
        setUnreadCount((c) => c + newCount);
      }
    }
  }, [balls.length, pinnedToLatest]);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const atTop = scrollRef.current.scrollTop < 48;
    setPinnedToLatest(atTop);
    if (atTop) setUnreadCount(0);
  };

  const jumpToLatest = () => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    setPinnedToLatest(true);
    setUnreadCount(0);
  };

  if (orderedBalls.length === 0) {
    if (!hasBallByBall && !isSimulated) {
      return (
        <EmptyState
          icon={<MessageSquareText className="h-5 w-5 text-accent-cyan" aria-hidden="true" />}
          title="Ball-by-ball commentary unavailable on free plan"
          description={
            "Cricket Data API's free plan provides scoreboard-level updates only (approx. 100 requests/day). " +
            "We never fabricate deliveries, wickets, or commentary." +
            (lastSyncedAt
              ? ` Last provider sync: ${formatTimeWithSec(lastSyncedAt)}${isDataDelayed ? " (may be delayed)" : ""}.`
              : "")
          }
        />
      );
    }
    return (
      <EmptyState
        icon={<MessageSquareText className="h-5 w-5" aria-hidden="true" />}
        title="Waiting for first delivery"
        description={
          isSimulated
            ? "Simulated ball-by-ball commentary will stream here automatically."
            : "Ball-by-ball commentary will stream here automatically."
        }
      />
    );
  }

  return (
    <Card className="relative overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Radio className="h-4 w-4 text-accent-lime" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink-primary">Ball-by-Ball Commentary</h2>
            {isSimulated ? <SimulationBadge label="SIMULATED" /> : null}
          </div>
          {isSimulated ? <SimulationNotice /> : null}
        </div>
        <span className="num text-xs text-ink-muted">{orderedBalls.length} deliveries</span>
      </div>

      {!pinnedToLatest && unreadCount > 0 ? (
        <div className="pointer-events-none sticky top-2 z-20 flex justify-center pt-2">
          <Button
            type="button"
            size="sm"
            variant="primary"
            onClick={jumpToLatest}
            className="pointer-events-auto shadow-lime"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            {unreadCount} new {unreadCount === 1 ? "ball" : "balls"} • Jump to latest
          </Button>
        </div>
      ) : null}

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="max-h-[560px] divide-y divide-line overflow-y-auto scroll-smooth"
      >
        <AnimatePresence initial={false}>
          {orderedBalls.map((b) => {
            const isBoundary = b.runs === 4 || b.runs === 6;
            const isEndOfOver = b.isLegal && b.legalBallInOver === 6;
            return (
              <motion.article
                key={b.seq}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className={cn(
                  "px-4 py-3.5 transition-colors",
                  b.isWicket
                    ? "bg-accent-wicket/10"
                    : b.runs === 6
                      ? "bg-accent-lime/6"
                      : b.runs === 4
                        ? "bg-accent-cyan/6"
                        : "hover:bg-bg-secondary/50"
                )}
              >
                <div className="flex items-start gap-3">
                  <div className="flex w-14 shrink-0 flex-col items-center gap-1.5 pt-0.5">
                    <span className="num font-mono text-xs font-bold text-ink-primary">
                      {formatDeliveryLabel(b.over, b.ball)}
                    </span>
                    <BallChip ball={b} size="sm" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-ink-primary">
                        {b.bowler} to {b.batter}
                        <span className="ml-2 font-normal text-ink-secondary">
                          •{" "}
                          {b.isWicket
                            ? `OUT (${b.wicketType ?? "wicket"})`
                            : b.extrasType !== "none"
                              ? `${b.extras} ${b.extrasType}${b.runs > 0 ? ` + ${b.runs} run${b.runs === 1 ? "" : "s"}` : ""}`
                              : b.runs === 0
                                ? "no run"
                                : `${b.runs} run${b.runs === 1 ? "" : "s"}`}
                        </span>
                      </p>
                      <div className="flex items-center gap-1.5">
                        {b.commentarySource === "ai" ? (
                          <Badge variant="cyan" className="text-[10px]">
                            <Bot className="h-2.5 w-2.5" aria-hidden="true" />
                            Gemini AI
                          </Badge>
                        ) : null}
                        <span className="num text-[11px] text-ink-muted">
                          {formatTimeWithSec(b.timestamp)}
                        </span>
                      </div>
                    </div>

                    <p
                      className={cn(
                        "mt-1 text-sm leading-relaxed",
                        b.isWicket
                          ? "font-medium text-accent-wicket"
                          : isBoundary
                            ? "font-medium text-ink-primary"
                            : "text-ink-secondary"
                      )}
                    >
                      {b.commentary || "Delivery recorded."}
                    </p>

                    {isEndOfOver ? (
                      <div className="mt-2 inline-flex items-center gap-2 rounded border border-line-strong bg-bg-secondary px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                        <span>End of Over {b.over}</span>
                        <span className="text-ink-muted">•</span>
                        <span>Innings {((b.innings - 1) % 2) + 1}</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </AnimatePresence>
      </div>
    </Card>
  );
}
