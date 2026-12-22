import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import type { BallDTO, WsServerEvent } from "@krikbuzz/shared";
import { WebSocketHub } from "../src/websocket/hub.js";

function sampleBall(seq: number): BallDTO {
  return {
    matchId: "demo",
    seq,
    innings: 1,
    over: Math.floor((seq - 1) / 6) + 1,
    ball: ((seq - 1) % 6) + 1,
    legalBallInOver: ((seq - 1) % 6) + 1,
    batter: "V. Kohli",
    nonStriker: "R. Sharma",
    bowler: "P. Cummins",
    battingTeam: "IND",
    bowlingTeam: "AUS",
    runs: seq % 4 === 0 ? 4 : 1,
    extras: 0,
    extrasType: "none",
    totalRuns: seq % 4 === 0 ? 4 : 1,
    isLegal: true,
    isWicket: false,
    wicketType: null,
    dismissedBatter: null,
    commentary: `Ball ${seq}`,
    commentarySource: "fallback",
    timestamp: new Date().toISOString(),
  };
}

function connectWs(url: string): Promise<{ ws: WebSocket; events: WsServerEvent[] }> {
  return new Promise((resolve, reject) => {
    const events: WsServerEvent[] = [];
    const ws = new WebSocket(url);
    ws.on("message", (raw) => {
      events.push(JSON.parse(raw.toString()) as WsServerEvent);
    });
    ws.once("open", () => resolve({ ws, events }));
    ws.once("error", reject);
  });
}

async function waitFor(predicate: () => boolean, timeoutMs = 3000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error("Timed out waiting for condition");
    }
    await new Promise((r) => setTimeout(r, 15));
  }
}

describe("WebSocketHub Realtime & Replay", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function startServer(loadBallsSince: (matchId: string, sinceSeq: number) => Promise<BallDTO[]>) {
    const hub = new WebSocketHub({ loadBallsSince });
    const server = http.createServer();
    hub.attach(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as { port: number };
    const wsBase = `ws://127.0.0.1:${addr.port}/ws`;
    cleanups.push(async () => {
      await hub.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });
    return { hub, wsBase };
  }

  it("delivers consistent ordered balls to multiple concurrent clients", async () => {
    const { hub, wsBase } = await startServer(async () => []);
    const clients = await Promise.all(
      Array.from({ length: 10 }, () => connectWs(`${wsBase}?matchId=demo`))
    );
    cleanups.push(async () => {
      for (const c of clients) c.ws.close();
    });

    await hub.broadcast("demo", { type: "ball", seq: 20, ball: sampleBall(20) });
    await hub.broadcast("demo", { type: "ball", seq: 21, ball: sampleBall(21) });
    await hub.broadcast("demo", { type: "ball", seq: 22, ball: sampleBall(22) });

    await waitFor(() =>
      clients.every((c) => c.events.filter((e) => e.type === "ball").length === 3)
    );

    for (const c of clients) {
      const seqs = c.events
        .filter((e): e is Extract<WsServerEvent, { type: "ball" }> => e.type === "ball")
        .map((e) => e.seq);
      expect(seqs).toEqual([20, 21, 22]);
    }
  });

  it("replays missed balls (since=105 -> 106..112) and handles race-free live handoff without gaps or duplicates", async () => {
    const store: BallDTO[] = Array.from({ length: 112 }, (_, idx) => sampleBall(idx + 1));

    let resolveReplayDelay!: () => void;
    const replayDelayGate = new Promise<void>((r) => {
      resolveReplayDelay = r;
    });

    const { hub, wsBase } = await startServer(async (_matchId, sinceSeq) => {
      // Simulate async DB query latency during which live balls arrive
      await replayDelayGate;
      return store.filter((b) => b.seq > sinceSeq);
    });

    const client = await connectWs(`${wsBase}?matchId=demo&since=105`);
    cleanups.push(async () => client.ws.close());

    // Give the server a tick to enter loadBallsSince
    await new Promise((r) => setTimeout(r, 40));

    // Broadcast ball 112 (already in DB replay) AND ball 113 (arriving live mid-replay)
    const ball113 = sampleBall(113);
    store.push(ball113);
    await hub.broadcast("demo", { type: "ball", seq: 112, ball: store[111] });
    await hub.broadcast("demo", { type: "ball", seq: 113, ball: ball113 });

    // Now finish the DB replay query
    resolveReplayDelay();

    await waitFor(() => client.events.filter((e) => e.type === "ball").length === 8);

    // Send a duplicate 113 and a new 114 to verify deduplication & continued live delivery
    await hub.broadcast("demo", { type: "ball", seq: 113, ball: ball113 });
    const ball114 = sampleBall(114);
    await hub.broadcast("demo", { type: "ball", seq: 114, ball: ball114 });

    await waitFor(() => client.events.filter((e) => e.type === "ball").length === 9);

    const ballSeqs = client.events
      .filter((e): e is Extract<WsServerEvent, { type: "ball" }> => e.type === "ball")
      .map((e) => e.seq);

    // Exact sequence 106..114 with ZERO gaps and ZERO duplicates
    expect(ballSeqs).toEqual([106, 107, 108, 109, 110, 111, 112, 113, 114]);
  });
});
