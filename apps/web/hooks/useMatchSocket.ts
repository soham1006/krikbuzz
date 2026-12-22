"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BallDTO, ChatMessageDTO, MatchDTO, MatchScoreboard, WsServerEvent } from "@krikbuzz/shared";
import { api, WS_URL } from "@/lib/api";

export type ConnectionStatus = "connecting" | "live" | "reconnecting" | "disconnected";

interface UseMatchSocketOptions {
  matchId: string;
  initialLastSeq?: number;
  enabled?: boolean;
  onBall?: (ball: BallDTO) => void;
  onCommentary?: (seq: number, text: string, source: "ai" | "fallback") => void;
  onChat?: (msg: ChatMessageDTO) => void;
  onScoreboard?: (scoreboard: MatchScoreboard) => void;
  onMatchUpdate?: (match: MatchDTO) => void;
  onPredictionsScored?: (event: { innings: number; over: number; totalRuns: number; actualBucket: string; scoredCount: number }) => void;
}

export function useMatchSocket(options: UseMatchSocketOptions) {
  const { matchId, initialLastSeq = 0, enabled = true, onBall, onCommentary, onChat, onScoreboard, onMatchUpdate, onPredictionsScored } = options;
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [lastSeq, setLastSeq] = useState<number>(initialLastSeq);
  const [replayedCount, setReplayedCount] = useState<number>(0);

  const lastSeqRef = useRef<number>(initialLastSeq);
  const gapFillingRef = useRef<boolean>(false);
  const callbacksRef = useRef({ onBall, onCommentary, onChat, onScoreboard, onMatchUpdate, onPredictionsScored });

  useEffect(() => {
    callbacksRef.current = { onBall, onCommentary, onChat, onScoreboard, onMatchUpdate, onPredictionsScored };
  }, [onBall, onCommentary, onChat, onScoreboard, onMatchUpdate, onPredictionsScored]);

  useEffect(() => {
    if (initialLastSeq > lastSeqRef.current) {
      lastSeqRef.current = initialLastSeq;
      setLastSeq(initialLastSeq);
    }
  }, [initialLastSeq]);

  const fillSequenceGap = useCallback(async (fromSeq: number) => {
    if (gapFillingRef.current) return;
    gapFillingRef.current = true;
    try {
      const res = await api.getBalls(matchId, fromSeq);
      for (const ball of [...res.balls].sort((a, b) => a.seq - b.seq)) {
        if (ball.seq > lastSeqRef.current) {
          lastSeqRef.current = ball.seq;
          setLastSeq(ball.seq);
          callbacksRef.current.onBall?.(ball);
        }
      }
    } catch { /* retry on next event/reconnect */ } finally {
      gapFillingRef.current = false;
    }
  }, [matchId]);

  useEffect(() => {
    if (!enabled || !matchId) return;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let attempt = 0;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      setStatus(attempt === 0 ? "connecting" : "reconnecting");
      const since = Math.max(0, lastSeqRef.current);
      ws = new WebSocket(`${WS_URL}?matchId=${encodeURIComponent(matchId)}&since=${since}`);

      ws.onopen = () => {
        if (disposed) return;
        attempt = 0;
        setStatus("live");
        pingTimer = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "ping" }));
        }, 25_000);
      };

      ws.onmessage = (evt) => {
        if (disposed) return;
        try {
          const event = JSON.parse(String(evt.data)) as WsServerEvent;
          if (event.type === "connected") {
            if (event.replayedCount && event.replayedCount > 0) setReplayedCount((c) => c + (event.replayedCount ?? 0));
            return;
          }
          if (event.type === "ball") {
            if (event.seq <= lastSeqRef.current) return;
            if (lastSeqRef.current > 0 && event.seq > lastSeqRef.current + 1) {
              void fillSequenceGap(lastSeqRef.current).then(() => {
                if (event.seq > lastSeqRef.current) {
                  lastSeqRef.current = event.seq;
                  setLastSeq(event.seq);
                  callbacksRef.current.onBall?.(event.ball);
                }
              });
              return;
            }
            lastSeqRef.current = event.seq;
            setLastSeq(event.seq);
            callbacksRef.current.onBall?.(event.ball);
            return;
          }
          if (event.type === "commentary") callbacksRef.current.onCommentary?.(event.seq, event.commentary, event.source);
          else if (event.type === "chat") callbacksRef.current.onChat?.(event.message);
          else if (event.type === "scoreboard") callbacksRef.current.onScoreboard?.(event.scoreboard);
          else if (event.type === "match_update") callbacksRef.current.onMatchUpdate?.(event.match);
          else if (event.type === "predictions_scored") {
            callbacksRef.current.onPredictionsScored?.({
              innings: event.innings, over: event.over, totalRuns: event.totalRuns, actualBucket: event.actualBucket, scoredCount: event.scoredCount,
            });
          }
        } catch { /* ignore */ }
      };

      ws.onclose = () => {
        if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
        if (disposed) return;
        setStatus("reconnecting");
        const delay = Math.min(1000 * 2 ** Math.min(attempt, 4), 10_000);
        attempt += 1;
        reconnectTimer = setTimeout(connect, delay);
      };
      ws.onerror = () => {};
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) ws.close();
      setStatus("disconnected");
    };
  }, [enabled, matchId, fillSequenceGap]);

  return { status, lastSeq, replayedCount };
}
