import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import type { WsServerEvent } from "@krikbuzz/shared";
import {
  InMemoryEventBus,
  RedisEventBus,
  type RedisPubSubClient,
} from "../src/websocket/eventBus.js";

/** In-process mock Redis Pub/Sub pair for deterministic cross-instance tests. */
class MockRedisBroker {
  private subscribers = new Set<{ pattern: string; client: MockRedisClient }>();

  register(pattern: string, client: MockRedisClient) {
    this.subscribers.add({ pattern, client });
  }

  unregister(client: MockRedisClient) {
    for (const entry of this.subscribers) {
      if (entry.client === client) this.subscribers.delete(entry);
    }
  }

  publish(channel: string, message: string) {
    let delivered = 0;
    for (const { pattern, client } of this.subscribers) {
      const prefix = pattern.replace(/\*$/, "");
      if (channel.startsWith(prefix)) {
        client.emit("pmessage", pattern, channel, message);
        delivered += 1;
      }
    }
    return delivered;
  }
}

class MockRedisClient extends EventEmitter implements RedisPubSubClient {
  status = "wait";
  private broker: MockRedisBroker;
  shouldFailPublish = false;

  constructor(broker: MockRedisBroker) {
    super();
    this.broker = broker;
  }

  async connect() {
    this.status = "ready";
    this.emit("ready");
  }

  async publish(channel: string, message: string) {
    if (this.shouldFailPublish) throw new Error("Simulated Redis publish failure");
    return this.broker.publish(channel, message);
  }

  async psubscribe(pattern: string) {
    this.broker.register(pattern, this);
  }

  async punsubscribe(_pattern: string) {
    this.broker.unregister(this);
  }

  async quit() {
    this.status = "end";
    this.broker.unregister(this);
  }

  disconnect() {
    this.status = "end";
    this.broker.unregister(this);
  }
}

const sampleEvent: WsServerEvent = {
  type: "commentary",
  seq: 42,
  commentary: "Brilliant cover drive!",
  source: "ai",
};

describe("EventBus (InMemory & Redis Pub/Sub — mocked broker)", () => {
  it("delivers events locally with InMemoryEventBus and supports unsubscribe", async () => {
    const bus = new InMemoryEventBus();
    const received: WsServerEvent[] = [];
    const unsub = bus.subscribe((_matchId, ev) => received.push(ev));

    await bus.publish("demo", sampleEvent);
    expect(received).toHaveLength(1);
    expect(bus.getStatus().mode).toBe("memory");
    expect(bus.getStatus().connected).toBe(true);

    unsub();
    await bus.publish("demo", sampleEvent);
    expect(received).toHaveLength(1);
    await bus.close();
  });

  it("fans out events across two RedisEventBus instances without echoing duplicates", async () => {
    const broker = new MockRedisBroker();
    const busA = new RedisEventBus({
      publisher: new MockRedisClient(broker),
      subscriber: new MockRedisClient(broker),
      originId: "instance-a",
    });
    const busB = new RedisEventBus({
      publisher: new MockRedisClient(broker),
      subscriber: new MockRedisClient(broker),
      originId: "instance-b",
    });

    await new Promise((r) => setTimeout(r, 20));

    const receivedA: WsServerEvent[] = [];
    const receivedB: WsServerEvent[] = [];
    busA.subscribe((_m, ev) => receivedA.push(ev));
    busB.subscribe((_m, ev) => receivedB.push(ev));

    await busA.publish("demo", sampleEvent);

    expect(receivedA).toHaveLength(1); // local once, NO echoed duplicate!
    expect(receivedB).toHaveLength(1); // remote instance received via Redis Pub/Sub!
    expect(busA.getStatus().connected).toBe(true);
    expect(busA.getStatus().fallbackCount).toBe(0);
    expect(busB.getStatus().receivedCount).toBe(1);

    await busA.close();
    await busB.close();
  });

  it("falls back gracefully to local delivery when Redis publish fails", async () => {
    const broker = new MockRedisBroker();
    const pub = new MockRedisClient(broker);
    const sub = new MockRedisClient(broker);
    const bus = new RedisEventBus({ publisher: pub, subscriber: sub, originId: "instance-c" });

    await new Promise((r) => setTimeout(r, 20));
    pub.shouldFailPublish = true;

    const received: WsServerEvent[] = [];
    bus.subscribe((_m, ev) => received.push(ev));

    await expect(bus.publish("demo", sampleEvent)).resolves.toBeUndefined();
    expect(received).toHaveLength(1);
    expect(bus.getStatus().fallbackCount).toBe(1);
    expect(bus.getStatus().lastError).toContain("Simulated Redis publish failure");

    await bus.close();
  });
});
