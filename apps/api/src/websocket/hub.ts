import type { IncomingMessage, Server as HttpServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import type { BallDTO, WsServerEvent } from "@krikbuzz/shared";
import { logger } from "../config/logger.js";
import type { EventBus } from "./eventBus.js";
import { InMemoryEventBus } from "./eventBus.js";

export type ReplayLoader = (matchId: string, sinceSeq: number) => Promise<BallDTO[]>;

interface ClientConnection {
  id: string;
  ws: WebSocket;
  matchId: string;
  state: "replaying" | "live";
  lastSentSeq: number;
  pendingLive: WsServerEvent[];
  connectedAt: string;
  isAlive: boolean;
}

export interface WebSocketHubOptions {
  eventBus?: EventBus;
  loadBallsSince: ReplayLoader;
  path?: string;
}

export class WebSocketHub {
  private wss: WebSocketServer | null = null;
  private rooms = new Map<string, Set<ClientConnection>>();
  private eventBus: EventBus;
  private unsubscribeBus: (() => void) | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private loadBallsSince: ReplayLoader;
  private path: string;
  private clientCounter = 0;

  constructor(options: WebSocketHubOptions) {
    this.eventBus = options.eventBus ?? new InMemoryEventBus();
    this.loadBallsSince = options.loadBallsSince;
    this.path = options.path ?? "/ws";

    this.unsubscribeBus = this.eventBus.subscribe((matchId, event) => {
      this.deliverToRoom(matchId, event);
    });
  }

  attach(server: HttpServer): void {
    if (this.wss) return;
    this.wss = new WebSocketServer({ server, path: this.path });
    this.wss.on("connection", (ws, req) => {
      void this.handleConnection(ws, req);
    });
    this.wss.on("error", (err) => {
      logger.error("WebSocketServer error", { error: err.message });
    });

    this.heartbeatTimer = setInterval(() => {
      if (!this.wss) return;
      for (const room of this.rooms.values()) {
        for (const client of room) {
          if (!client.isAlive) {
            try { client.ws.terminate(); } catch { /* ignore */ }
            room.delete(client);
            continue;
          }
          client.isAlive = false;
          try { client.ws.ping(); } catch { /* ignore */ }
        }
      }
    }, 30_000);
    this.heartbeatTimer.unref?.();
    logger.info("WebSocket hub attached", { path: this.path, busMode: this.eventBus.mode });
  }

  async broadcast(matchId: string, event: WsServerEvent): Promise<void> {
    await this.eventBus.publish(matchId, event);
  }

  private deliverToRoom(matchId: string, event: WsServerEvent): void {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;
    for (const client of room) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (client.state === "replaying") {
        client.pendingLive.push(event);
      } else {
        this.sendEventToClient(client, event);
      }
    }
  }

  private sendEventToClient(client: ClientConnection, event: WsServerEvent): void {
    if (client.ws.readyState !== WebSocket.OPEN) return;
    if (event.type === "ball") {
      if (event.seq <= client.lastSentSeq) return;
      client.lastSentSeq = event.seq;
    }
    try {
      client.ws.send(JSON.stringify(event));
    } catch (err) {
      logger.warn("Failed sending WS frame", {
        clientId: client.id,
        matchId: client.matchId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  private async handleConnection(ws: WebSocket, req: IncomingMessage): Promise<void> {
    const url = new URL(req.url ?? "/ws", "http://localhost");
    const matchId = (url.searchParams.get("matchId") ?? "").trim();
    const sinceParam = url.searchParams.get("since");

    if (!matchId) {
      ws.send(JSON.stringify({ type: "error", message: "matchId query parameter is required" }));
      ws.close(1008, "matchId required");
      return;
    }

    let sinceSeq = -1;
    let shouldReplay = false;
    if (sinceParam !== null && sinceParam.trim() !== "") {
      const parsed = Number.parseInt(sinceParam, 10);
      if (Number.isNaN(parsed) || parsed < 0) {
        ws.send(JSON.stringify({ type: "error", message: "Invalid since parameter" }));
        ws.close(1008, "Invalid since parameter");
        return;
      }
      sinceSeq = parsed;
      shouldReplay = true;
    }

    const client: ClientConnection = {
      id: `ws-${++this.clientCounter}`,
      ws,
      matchId,
      state: shouldReplay ? "replaying" : "live",
      lastSentSeq: shouldReplay ? sinceSeq : -1,
      pendingLive: [],
      connectedAt: new Date().toISOString(),
      isAlive: true,
    };

    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(matchId, room);
    }
    room.add(client);

    ws.on("pong", () => { client.isAlive = true; });
    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string };
        if (msg.type === "ping") ws.send(JSON.stringify({ type: "pong", ts: Date.now() }));
      } catch { /* ignore */ }
    });
    ws.on("close", () => this.removeClient(client));
    ws.on("error", () => this.removeClient(client));

    if (!shouldReplay) {
      this.sendEventToClient(client, { type: "connected", matchId, since: -1, serverSeq: 0, replayedCount: 0 });
      return;
    }

    try {
      const missedBalls = await this.loadBallsSince(matchId, sinceSeq);
      if (ws.readyState !== WebSocket.OPEN) {
        this.removeClient(client);
        return;
      }

      const sorted = [...missedBalls].sort((a, b) => a.seq - b.seq);
      const serverSeq = sorted.length > 0 ? sorted[sorted.length - 1].seq : sinceSeq;

      this.sendEventToClient(client, { type: "connected", matchId, since: sinceSeq, serverSeq, replayedCount: sorted.length });
      for (const ball of sorted) {
        this.sendEventToClient(client, { type: "ball", seq: ball.seq, ball });
      }

      const buffered = client.pendingLive;
      client.pendingLive = [];
      client.state = "live";

      const bufferedBalls = buffered
        .filter((e): e is Extract<WsServerEvent, { type: "ball" }> => e.type === "ball")
        .sort((a, b) => a.seq - b.seq);
      const bufferedOthers = buffered.filter((e) => e.type !== "ball");

      for (const ev of bufferedBalls) this.sendEventToClient(client, ev);
      for (const ev of bufferedOthers) this.sendEventToClient(client, ev);
    } catch (err) {
      logger.error("WebSocket replay failed", {
        clientId: client.id,
        matchId,
        sinceSeq,
        error: err instanceof Error ? err.message : String(err),
      });
      client.state = "live";
      client.pendingLive = [];
      this.sendEventToClient(client, { type: "error", message: "Failed to replay missed deliveries" });
    }
  }

  private removeClient(client: ClientConnection): void {
    const room = this.rooms.get(client.matchId);
    if (!room) return;
    room.delete(client);
    if (room.size === 0) this.rooms.delete(client.matchId);
  }

  getStats() {
    const rooms: Array<{ matchId: string; clients: number }> = [];
    let totalClients = 0;
    for (const [matchId, set] of this.rooms.entries()) {
      rooms.push({ matchId, clients: set.size });
      totalClients += set.size;
    }
    return {
      totalClients,
      busMode: this.eventBus.mode,
      busStatus: this.eventBus.getStatus(),
      rooms,
    };
  }

  getClientCount(matchId: string): number {
    return this.rooms.get(matchId)?.size ?? 0;
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) { clearInterval(this.heartbeatTimer); this.heartbeatTimer = null; }
    if (this.unsubscribeBus) { this.unsubscribeBus(); this.unsubscribeBus = null; }
    for (const room of this.rooms.values()) {
      for (const client of room) {
        try { client.ws.close(1001, "Server shutting down"); } catch { /* ignore */ }
      }
    }
    this.rooms.clear();
    if (this.wss) {
      await new Promise<void>((resolve) => this.wss!.close(() => resolve()));
      this.wss = null;
    }
    await this.eventBus.close();
  }
}
