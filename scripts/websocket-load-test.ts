import { WebSocket } from "ws";

const WS_URL = process.env.LOAD_TEST_WS_URL || "ws://localhost:4000/ws";
const API_URL = process.env.LOAD_TEST_API_URL || "http://localhost:4000";
const MATCH_ID = process.env.LOAD_TEST_MATCH_ID || "demo";
const CLIENT_COUNT = Number.parseInt(process.env.LOAD_TEST_CLIENTS || "60", 10);
const DURATION_MS = Number.parseInt(process.env.LOAD_TEST_DURATION_MS || "10000", 10);

interface ClientStats {
  connected: boolean;
  ballsReceived: number;
  latenciesMs: number[];
  duplicates: number;
  gaps: number;
  lastSeq: number;
}

async function main() {
  console.log(`Starting Krikbuzz Live WebSocket Load Test`);
  console.log(`Target: ${WS_URL}?matchId=${MATCH_ID} | Clients: ${CLIENT_COUNT} | Window: ${DURATION_MS}ms`);

  const health = await fetch(`${API_URL}/api/health`).then((r) => r.json()).catch(() => null);
  if (!health || health.status !== "ok") {
    throw new Error(`Backend not reachable at ${API_URL}/api/health. Start the API before running the load test.`);
  }

  const matchRes = await fetch(`${API_URL}/api/matches/${encodeURIComponent(MATCH_ID)}`).then((r) => r.json()) as {
    match: { lastSeq: number };
  };
  const startSeq = matchRes.match.lastSeq;
  console.log(`Baseline match seq: ${startSeq}`);

  const stats: ClientStats[] = [];
  const sockets: WebSocket[] = [];

  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, idx) => {
      const s: ClientStats = {
        connected: false,
        ballsReceived: 0,
        latenciesMs: [],
        duplicates: 0,
        gaps: 0,
        lastSeq: startSeq,
      };
      stats.push(s);

      return new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`${WS_URL}?matchId=${encodeURIComponent(MATCH_ID)}&since=${startSeq}`);
        sockets.push(ws);

        const timeout = setTimeout(() => reject(new Error(`Client ${idx} connection timeout`)), 8000);
        ws.once("open", () => {
          clearTimeout(timeout);
          s.connected = true;
          resolve();
        });
        ws.once("error", (err) => {
          clearTimeout(timeout);
          reject(err);
        });
        ws.on("message", (raw) => {
          const recvTime = Date.now();
          try {
            const ev = JSON.parse(raw.toString()) as { type: string; seq?: number; ball?: { timestamp: string } };
            if (ev.type === "ball" && typeof ev.seq === "number" && ev.ball) {
              if (ev.seq <= s.lastSeq) {
                s.duplicates += 1;
                return;
              }
              if (ev.seq > s.lastSeq + 1) {
                s.gaps += 1;
              }
              s.lastSeq = ev.seq;
              s.ballsReceived += 1;
              const sentMs = Date.parse(ev.ball.timestamp);
              if (Number.isFinite(sentMs)) {
                s.latenciesMs.push(Math.max(0, recvTime - sentMs));
              }
            }
          } catch {
            // ignore malformed frame
          }
        });
      });
    })
  );

  console.log(`All ${CLIENT_COUNT} WebSocket clients connected. Listening for ${DURATION_MS}ms...`);
  await new Promise((r) => setTimeout(r, DURATION_MS));

  for (const ws of sockets) {
    try {
      ws.close();
    } catch {
      // ignore
    }
  }

  const allLatencies = stats.flatMap((s) => s.latenciesMs).sort((a, b) => a - b);
  const totalBalls = stats.reduce((acc, s) => acc + s.ballsReceived, 0);
  const totalDuplicates = stats.reduce((acc, s) => acc + s.duplicates, 0);
  const totalGaps = stats.reduce((acc, s) => acc + s.gaps, 0);

  const p50 = allLatencies.length ? allLatencies[Math.floor(allLatencies.length * 0.5)] : 0;
  const p95 = allLatencies.length ? allLatencies[Math.floor(allLatencies.length * 0.95)] : 0;
  const max = allLatencies.length ? allLatencies[allLatencies.length - 1] : 0;

  console.log("\n=== Load Test Results ===");
  console.log(`Connected clients: ${stats.filter((s) => s.connected).length}/${CLIENT_COUNT}`);
  console.log(`Total ball deliveries received across clients: ${totalBalls}`);
  console.log(`Duplicates detected: ${totalDuplicates}`);
  console.log(`Sequence gaps detected: ${totalGaps}`);
  console.log(`Delivery latency p50: ${p50}ms | p95: ${p95}ms | max: ${max}ms`);

  if (totalDuplicates > 0 || totalGaps > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Load test failed:", err);
  process.exit(1);
});
