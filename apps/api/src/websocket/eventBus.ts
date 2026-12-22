import crypto from "node:crypto";
import { Redis } from "ioredis";
import type { WsServerEvent } from "@krikbuzz/shared";
import { logger } from "../config/logger.js";

export type EventBusHandler = (matchId: string, event: WsServerEvent) => void;

export interface EventBusStatus {
  mode: "memory" | "redis";
  connected: boolean;
  tls: boolean;
  channelPrefix: string;
  publishedCount: number;
  receivedCount: number;
  fallbackCount: number;
  lastError: string | null;
}

export interface EventBus {
  publish(matchId: string, event: WsServerEvent): Promise<void>;
  subscribe(handler: EventBusHandler): () => void;
  readonly mode: "memory" | "redis";
  getStatus(): EventBusStatus;
  close(): Promise<void>;
}

/** Minimal Redis client contract used by RedisEventBus (allows deterministic unit testing). */
export interface RedisPubSubClient {
  readonly status: string;
  connect(): Promise<unknown>;
  publish(channel: string, message: string): Promise<number>;
  psubscribe(pattern: string): Promise<unknown>;
  punsubscribe(pattern: string): Promise<unknown>;
  on(event: string, listener: (...args: any[]) => void): unknown;
  quit(): Promise<unknown>;
  disconnect(): void;
}

interface RedisEnvelope {
  originId: string;
  matchId: string;
  event: WsServerEvent;
}

const DEFAULT_CHANNEL_PREFIX = "krikbuzz:match:";

export class InMemoryEventBus implements EventBus {
  readonly mode = "memory" as const;
  private handlers = new Set<EventBusHandler>();
  private publishedCount = 0;

  async publish(matchId: string, event: WsServerEvent): Promise<void> {
    this.publishedCount += 1;
    for (const handler of this.handlers) {
      try {
        handler(matchId, event);
      } catch (err) {
        logger.error("EventBus handler error", {
          matchId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  subscribe(handler: EventBusHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  getStatus(): EventBusStatus {
    return {
      mode: "memory",
      connected: true,
      tls: false,
      channelPrefix: DEFAULT_CHANNEL_PREFIX,
      publishedCount: this.publishedCount,
      receivedCount: this.publishedCount,
      fallbackCount: 0,
      lastError: null,
    };
  }

  async close(): Promise<void> {
    this.handlers.clear();
  }
}

export class RedisEventBus implements EventBus {
  readonly mode = "redis" as const;
  private handlers = new Set<EventBusHandler>();
  private publisher: RedisPubSubClient;
  private subscriber: RedisPubSubClient;
  private readonly channelPrefix: string;
  private readonly pattern: string;
  private readonly originId: string;
  private readonly usesTls: boolean;
  private pubReady = false;
  private subReady = false;
  private closed = false;
  private publishedCount = 0;
  private receivedCount = 0;
  private fallbackCount = 0;
  private lastError: string | null = null;

  constructor(options: {
    publisher: RedisPubSubClient;
    subscriber: RedisPubSubClient;
    channelPrefix?: string;
    originId?: string;
    usesTls?: boolean;
  }) {
    this.publisher = options.publisher;
    this.subscriber = options.subscriber;
    this.channelPrefix = options.channelPrefix ?? DEFAULT_CHANNEL_PREFIX;
    this.pattern = `${this.channelPrefix}*`;
    this.originId = options.originId ?? crypto.randomUUID();
    this.usesTls = Boolean(options.usesTls);

    this.attachListeners();
    void this.initConnections();
  }

  private attachListeners(): void {
    this.publisher.on("ready", () => {
      this.pubReady = true;
      this.lastError = null;
      logger.info("Redis EventBus publisher ready");
    });
    this.publisher.on("close", () => {
      this.pubReady = false;
    });
    this.publisher.on("error", (err: unknown) => {
      this.pubReady = false;
      this.lastError = err instanceof Error ? err.message : String(err);
      logger.warn("Redis EventBus publisher error", { error: this.lastError });
    });

    this.subscriber.on("ready", () => {
      this.subReady = true;
      void this.subscriber.psubscribe(this.pattern).catch((err: unknown) => {
        this.lastError = err instanceof Error ? err.message : String(err);
        logger.warn("Redis EventBus psubscribe failed", { error: this.lastError });
      });
      logger.info("Redis EventBus subscriber ready", { pattern: this.pattern });
    });
    this.subscriber.on("close", () => {
      this.subReady = false;
    });
    this.subscriber.on("error", (err: unknown) => {
      this.subReady = false;
      this.lastError = err instanceof Error ? err.message : String(err);
      logger.warn("Redis EventBus subscriber error", { error: this.lastError });
    });

    this.subscriber.on("pmessage", (_pattern: string, _channel: string, raw: string) => {
      if (this.closed) return;
      try {
        const envelope = JSON.parse(raw) as RedisEnvelope;
        // Local subscribers already received this immediately on publish; skip our own echo
        if (!envelope || envelope.originId === this.originId) return;
        this.receivedCount += 1;
        this.dispatchLocal(envelope.matchId, envelope.event);
      } catch (err) {
        logger.warn("Redis EventBus failed to parse pmessage", {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    });
  }

  private async initConnections(): Promise<void> {
    if (this.closed) return;
    try {
      const wasPubWait = this.publisher.status === "wait";
      const wasSubWait = this.subscriber.status === "wait";
      await Promise.all([
        wasPubWait ? this.publisher.connect() : Promise.resolve(),
        wasSubWait ? this.subscriber.connect() : Promise.resolve(),
      ]);
      // Only manually subscribe if client was already ready before listeners attached
      if (!wasPubWait && this.publisher.status === "ready") this.pubReady = true;
      if (!wasSubWait && this.subscriber.status === "ready") {
        this.subReady = true;
        await this.subscriber.psubscribe(this.pattern);
      }
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      logger.warn("Redis EventBus initial connection failed; local delivery remains active", {
        error: this.lastError,
      });
    }
  }

  private dispatchLocal(matchId: string, event: WsServerEvent): void {
    for (const handler of this.handlers) {
      try {
        handler(matchId, event);
      } catch (err) {
        logger.error("EventBus handler error", {
          matchId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  async publish(matchId: string, event: WsServerEvent): Promise<void> {
    this.publishedCount += 1;

    // 1. Dispatch immediately to local WebSocket room (sub-millisecond latency)
    this.dispatchLocal(matchId, event);

    // 2. Fan out to peer instances via Redis Pub/Sub when connected
    if (this.closed || (!this.pubReady && this.publisher.status !== "ready")) {
      this.fallbackCount += 1;
      return;
    }

    const envelope: RedisEnvelope = {
      originId: this.originId,
      matchId,
      event,
    };

    try {
      await this.publisher.publish(`${this.channelPrefix}${matchId}`, JSON.stringify(envelope));
    } catch (err) {
      this.fallbackCount += 1;
      this.lastError = err instanceof Error ? err.message : String(err);
      logger.warn("Redis publish failed; event already delivered locally", {
        matchId,
        error: this.lastError,
      });
    }
  }

  subscribe(handler: EventBusHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  getStatus(): EventBusStatus {
    const connected =
      !this.closed &&
      (this.pubReady || this.publisher.status === "ready") &&
      (this.subReady || this.subscriber.status === "ready");
    return {
      mode: "redis",
      connected,
      tls: this.usesTls,
      channelPrefix: this.channelPrefix,
      publishedCount: this.publishedCount,
      receivedCount: this.receivedCount,
      fallbackCount: this.fallbackCount,
      lastError: this.lastError,
    };
  }

  async close(): Promise<void> {
    this.closed = true;
    this.handlers.clear();
    try {
      if (this.subReady || this.subscriber.status === "ready") {
        await this.subscriber.punsubscribe(this.pattern);
      }
    } catch {
      // ignore during shutdown
    }
    await Promise.allSettled([this.publisher.quit(), this.subscriber.quit()]);
    this.publisher.disconnect();
    this.subscriber.disconnect();
    this.pubReady = false;
    this.subReady = false;
  }
}

export function createEventBus(redisUrl?: string): EventBus {
  const trimmed = redisUrl?.trim() ?? "";
  if (!trimmed) {
    return new InMemoryEventBus();
  }

  const usesTls = trimmed.startsWith("rediss://");
  const clientOptions = {
    lazyConnect: true,
    enableReadyCheck: true,
    maxRetriesPerRequest: 1,
    connectTimeout: 5000,
    retryStrategy(times: number) {
      return Math.min(times * 500, 10_000);
    },
    ...(usesTls ? { tls: {} } : {}),
  };

  logger.info("Initializing Redis Pub/Sub EventBus", { tls: usesTls });
  const publisher = new Redis(trimmed, clientOptions);
  const subscriber = new Redis(trimmed, clientOptions);

  return new RedisEventBus({ publisher, subscriber, usesTls });
}
