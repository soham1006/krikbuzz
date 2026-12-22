import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import type { BallDTO, WsServerEvent } from "@krikbuzz/shared";
import { WebSocketHub } from "../src/websocket/hub.js";

function fakeBall(seq: number): BallDTO {
  return {
    matchId: "demo", seq, innings: 1, over: Math.floor((seq - 1) / 6) + 1, ball: ((seq - 1) % 6) + 1,
    legalBallInOver: ((seq - 1) % 6) + 1, battingTeam: "IND", bowlingTeam: "AUS", batter: "V. Kohli",
    nonStriker: "R. Sharma", bowler: "P. Cummins", runs: 1, extras: 0, extrasType: "none", totalRuns: 1,
    isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, timestamp: new Date().toISOString(),
  };
}

function connectClient(url: string): Promise<{ ws: WebSocket; events: WsServerEvent[] }> {
  return new Promise((resolve, reject) => {
    const events: WsServerEvent[] = [];
    const ws = new WebSocket(url);
    ws.on("message", (data) => events.push(JSON.parse(data.toString()) as WsServerEvent));
    ws.on("open", () => resolve({ ws, events }));
    ws.on("error", reject);
  });
}

function waitFor(predicate: () => boolean, timeoutMs = 3000): Promise<void> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      if (predicate()) { clearInterval(timer); resolve(); }
      else if (Date.now() - start > timeoutMs) { clearInterval(timer); reject(new Error("Timed out")); }
    }, 15);
  });
}

describe("WebSocket Hub & Race-Free Replay", () => {
  let server: http.Server | null = null;
  let hub: WebSocketHub | null = null;

  afterEach(async () => {
    if (hub) { await hub.close(); hub = null; }
    if (server) { await new Promise<void>((resolve) => server!.close(() => resolve())); server = null; }
  });

  it("broadcasts the exact same ordered ball sequence to multiple concurrent clients", async () => {
    hub = new WebSocketHub({ loadBallsSince: async () => [] });
    server = http.createServer();
    hub.attach(server);
    await new Promise<void>((r) => server!.listen(0, r));
    const port = (server.address() as { port: number }).port;

    const clients = await Promise.all(Array.from({ length: 10 }, () => connectClient(`ws://127.0.0.1:${port}/ws?matchId=demo`)));
    await waitFor(() => clients.every((c) => c.events.some((e) => e.type === "connected")));

    for (const seq of [101, 102, 103]) await hub.broadcast("demo", { type: "ball", seq, ball: fakeBall(seq) });
    await waitFor(() => clients.every((c) => c.events.filter((e) => e.type === "ball").length === 3));

    for (const c of clients) {
      const seqs = c.events.filter((e): e is Extract<WsServerEvent, { type: "ball" }> => e.type === "ball").map((e) => e.seq);
      expect(seqs).toEqual([101, 102, 103]);
      c.ws.close();
    }
  });

  it("replays missed balls on reconnect with since=N and prevents gaps or duplicates during live handoff", async () => {
    const dbBalls = [106, 107, 108, 109, 110].map(fakeBall);
    let resolveReplay!: () => void;
    const replayStarted = new Promise<void>((resolve) => { resolveReplay = resolve; });
    let releaseReplay!: () => void;
    const replayGate = new Promise<void>((resolve) => { releaseReplay = resolve; });

    hub = new WebSocketHub({
      loadBallsSince: async (_matchId, since) => {
        resolveReplay();
        await replayGate;
        return dbBalls.filter((b) => b.seq > since);
      },
    });
    server = http.createServer();
    hub.attach(server);
    await new Promise<void>((r) => server!.listen(0, r));
    const port = (server.address() as { port: number }).port;

    const client = await connectClient(`ws://127.0.0.1:${port}/ws?matchId=demo&since=105`);
    await replayStarted;
    await hub.broadcast("demo", { type: "ball", seq: 110, ball: fakeBall(110) });
    await hub.broadcast("demo", { type: "ball", seq: 111, ball: fakeBall(111) });
    await hub.broadcast("demo", { type: "ball", seq: 112, ball: fakeBall(112) });
    releaseReplay();

    await waitFor(() => client.events.filter((e) => e.type === "ball").length === 7);
    await hub.broadcast("demo", { type: "ball", seq: 112, ball: fakeBall(112) });
    await hub.broadcast("demo", { type: "ball", seq: 113, ball: fakeBall(113) });
    await waitFor(() => client.events.filter((e) => e.type === "ball").length === 8);

    const seqs = client.events.filter((e): e is Extract<WsServerEvent, { type: "ball" }> => e.type === "ball").map((e) => e.seq);
    expect(seqs).toEqual([106, 107, 108, 109, 110, 111, 112, 113]);
    client.ws.close();
  });
});
