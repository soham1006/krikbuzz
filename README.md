# Krikbuzz Live

> **Every Ball. Every Moment. Every Fan.**

A real-time cricket match centre featuring a backend-driven ball simulator, race-free WebSocket delivery & replay, cross-instance **Redis Cloud Pub/Sub**, over prediction engine, live leaderboard, AI-moderated fan chat, AI ball-by-ball commentary, grounded **Ask the Match** Q&A, and a protected admin operations console.

---

## Architecture

```mermaid
flowchart LR
    subgraph Client["Next.js 15 App Router (Vercel)"]
        UI["Match Centre / Home / Admin UI"]
        WSClient["useMatchSocket (seq tracking + gap recovery)"]
        REST["Typed API Client"]
    end

    subgraph API["Express + Native WS API (Render)"]
        Auth["Auth & RBAC (JWT + bcrypt)"]
        Sim["Live Ball Simulator (FOR UPDATE lock)"]
        Score["Cricket Scoring Engine"]
        WSHub["WebSocket Hub (/ws?matchId&since)"]
        Bus["EventBus (RedisEventBus / InMemoryEventBus)"]
        Pred["Prediction Engine (10/3/0 scoring)"]
        Chat["Chat Service (5/10s limiter + moderation)"]
        AI["Gemini AI (@google/genai) + Fallback"]
    end

    subgraph Data["Persistence & External Services"]
        PG["PostgreSQL 16 (Prisma ORM / Neon)"]
        Redis["Redis Cloud Pub/Sub (optional scaling)"]
        Gemini["Google Gemini API"]
    end

    UI --> REST
    UI --> WSClient
    REST --> Auth & Pred & Chat & AI
    WSClient <--> WSHub
    Sim --> Score
    Sim --> PG
    Sim --> Bus
    Chat --> AI
    Chat --> PG
    Chat --> Bus
    Pred --> PG
    AI --> PG
    AI -.-> Gemini
    Bus --> WSHub
    Bus <--> Redis
```

---

## Key Features

- **Live Ball Simulator (`demo`)**: Continuously bowls realistic T20 deliveries (default 3s interval) with PostgreSQL `SELECT ... FOR UPDATE` row locking to prevent conflicting sequence numbers across instances.
- **Race-Free WebSocket Hub (`/ws?matchId=<id>&since=<seq>`)**:
  1. Registers the socket in the match room in `replaying` state **before** reading the database.
  2. Buffers live events arriving during replay inside `client.pendingLive`.
  3. Replays persisted deliveries with `seq > since` strictly in ascending order.
  4. Transitions to `live`, drains buffered events sorted by `seq`, and discards any `seq <= lastSentSeq`.
  - Frontend `useMatchSocket` tracks `lastSeq`, ignores duplicates, fills gaps via REST `GET /api/matches/:id/balls?since=N`, and reconnects with exponential backoff.
- **Redis Pub/Sub EventBus (`apps/api/src/websocket/eventBus.ts`)**:
  - Uses `ioredis` with dedicated `publisher` and `subscriber` connections when `REDIS_URL` is configured.
  - Publishes to `krikbuzz:match:<matchId>`, pattern-subscribes to `krikbuzz:match:*`, dispatches locally immediately for low latency, and suppresses self-echo via `originId`.
  - Auto-enables TLS when `REDIS_URL` uses `rediss://`; uses plain TCP for `redis://`.
  - Gracefully falls back to local delivery if Redis disconnects or errors, and uses `InMemoryEventBus` for tests or when `REDIS_URL` is empty.
- **Over Prediction Engine & Live Leaderboard**: One prediction per user/match/innings/over (`0-5`, `6-10`, `11+`), locked server-side once the over begins, scored transactionally (`10` exact / `3` adjacent / `0` miss).
- **AI-Moderated Fan Chat**: Authenticated-only, `5 msgs / 10s` per-user sliding-window rate limiter (`429`), HTML sanitization, moderation before persistence or broadcast (`422` on abuse), and `ModerationLog` audit history.
- **Gemini AI (`@google/genai`)**:
  - **Ball Commentary**: Bounded-concurrency async queue with grounded JSON facts and deterministic factual fallback.
  - **Ask the Match**: Deterministic intent classifier + parameterized Prisma queries + backend arithmetic → verified fact pack → Gemini synthesis, refusing out-of-scope questions with zero hallucination.
  - **Chat Moderation**: Fast local safety pre-filter + cached Gemini moderation with timeout and conservative fallback.
- **Admin Dashboard (`/admin`)**: Role-protected console for simulator start/stop/manual trigger, connected WebSocket client stats, Redis/AI health, and moderation audit logs.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | Next.js 15 (App Router), TypeScript, Tailwind CSS, Framer Motion, Lucide React, Recharts |
| **Backend** | Node.js 22, Express 4, TypeScript, Native `ws`, `ioredis`, Zod validation |
| **Auth** | JWT (`jsonwebtoken`), `bcryptjs` password hashing, server-side RBAC (`fan` / `admin`) |
| **Database** | PostgreSQL 16 with Prisma ORM (Neon-compatible) |
| **Realtime Pub/Sub** | Redis Cloud (`ioredis` Pub/Sub) with `InMemoryEventBus` fallback |
| **AI** | Official `@google/genai` SDK (`gemini-3.5-flash-lite`, `gemini-4-hydrogen`) with graceful fallback |
| **Testing** | Vitest, Supertest, native `ws` tests, 50+ concurrent client load test |
| **Deployment** | Frontend: Vercel (`apps/web/vercel.json`) · Backend: Render (`render.yaml`) · DB: Neon · Redis Cloud |

---

## Project Structure

```text
krikbuzz-live/
├── apps/
│   ├── web/                       # Next.js 15 frontend (port 3001)
│   │   ├── app/                   # Routes: /, /matches, /matches/[id], /predictions, /leaderboard, /login, /signup, /profile, /admin
│   │   ├── components/            # Brand, layout, scoreboard, commentary, scorecard, predictions, leaderboard, chat, Ask AI
│   │   ├── hooks/                 # useMatchSocket, useAuth, useToast
│   │   └── lib/                   # Typed REST client & utilities
│   └── api/                       # Express + native WebSocket API (port 4001)
│       ├── src/
│       │   ├── ai/                # Gemini client, commentary queue, moderation, grounded Ask the Match
│       │   ├── admin/             # Admin overview, simulator controls, WS/Redis stats, moderation log
│       │   ├── auth/              # Signup, login, me, admin env bootstrap
│       │   ├── chat/              # Rate limiter, sanitization, moderation, broadcast
│       │   ├── config/            # Zod env validation & structured JSON logger
│       │   ├── db/                # Prisma singleton
│       │   ├── matches/           # Scoring engine, state reconstruction, REST routes
│       │   ├── middleware/        # Auth, RBAC, centralized error handler
│       │   ├── predictions/       # Over lock, duplicate guard, 10/3/0 scoring, leaderboard
│       │   ├── simulator/         # Continuous concurrency-safe ball simulator
│       │   └── websocket/         # Race-free WS hub & Redis/InMemory EventBus
│       └── tests/                 # Vitest unit & integration test suites
├── packages/shared/               # Shared types, cricket rules & scoreboard reconstructor
├── prisma/                        # PostgreSQL schema, SQL migrations & idempotent seed
├── scripts/websocket-load-test.ts # 50+ concurrent WebSocket load & latency test
├── docker-compose.yml             # Local PostgreSQL 16 (5433:5432) + optional Redis 7
├── render.yaml                    # Render API deployment blueprint
└── .env.example                   # Environment variable template (placeholders only)
```

---

## Local Setup

### 1. Copy Environment Files
```bash
cp .env.example .env
# Edit .env with your DATABASE_URL, JWT_SECRET, ADMIN_* values, and optional GEMINI_API_KEY / REDIS_URL
```

Create `apps/web/.env.local`:
```env
NEXT_PUBLIC_API_URL="http://localhost:4001"
NEXT_PUBLIC_WS_URL="ws://localhost:4001/ws"
```

### 2. Start PostgreSQL & Install Dependencies
```bash
# Start local PostgreSQL container (mapped to host port 5433 to avoid conflicts with default 5432)
docker compose up -d postgres

pnpm install
pnpm db:generate
pnpm build:shared
pnpm db:migrate
pnpm db:seed
```

### 3. Run Locally
```bash
# Start both frontend (3001) and backend (4001)
pnpm dev

# Or run separately:
pnpm dev:api   # http://localhost:4001  |  ws://localhost:4001/ws
pnpm dev:web   # http://localhost:3001  |  http://localhost:3001/matches/demo
```

---

## Environment Variables

Never commit `.env` or `.env.local` — both are ignored by `.gitignore`.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string (local Docker on port `5433`, or Neon in production) |
| `PORT` | No | Backend port (default `4000`, isolated local setup uses `4001`) |
| `NODE_ENV` | No | `development` / `test` / `production` |
| `CORS_ORIGINS` | No | Comma-separated allowed frontend origins (e.g. `http://localhost:3001`) |
| `JWT_SECRET` | Yes | Random signing secret (minimum 16 chars; 32+ recommended in production) |
| `JWT_EXPIRES_IN` | No | Token TTL (default `7d`) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | No | Optional admin account bootstrap for seed/startup |
| `DEMO_MATCH_ID` | No | Always-running match ID (default `demo`) |
| `SIMULATOR_AUTO_START` | No | `true` to auto-start simulator with API |
| `SIMULATOR_INTERVAL_MS` | No | Delay between simulated deliveries in ms (default `3000`) |
| `GEMINI_API_KEY` | No | Google Gemini API key (falls back to deterministic output if omitted) |
| `GEMINI_COMMENTARY_MODEL` | No | Default: `gemini-3.5-flash-lite` |
| `GEMINI_QA_MODEL` | No | Default: `gemini-4-hydrogen` |
| `GEMINI_MODERATION_MODEL` | No | Default: `gemini-3.5-flash-lite` |
| `REDIS_URL` | No | Redis Cloud connection URL (`redis://` for plain TCP, `rediss://` for TLS). Leaves `InMemoryEventBus` active when empty |
| `NEXT_PUBLIC_API_URL` | Yes (web) | Backend HTTP base URL (e.g. `http://localhost:4001`) |
| `NEXT_PUBLIC_WS_URL` | Yes (web) | Backend WebSocket URL (e.g. `ws://localhost:4001/ws`) |

### Configuring Gemini & Redis Cloud
- **Gemini**: Set `GEMINI_API_KEY` in `.env` from Google AI Studio. Without it, all core features remain operational using deterministic fallbacks.
- **Redis Cloud**: In Redis Cloud → **Databases** → your database → copy **Public endpoint** (`host:port`) and **Security → Default user password**, then set `REDIS_URL` using `redis://default:<PASSWORD>@<HOST>:<PORT>` (or `rediss://` if TLS is enabled). Verify via `GET /api/health` → `"redis": "connected"`.

---

## API & WebSocket Contract

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | `{ status: "ok", ai, redis, websocketClients, simulatorRunning, timestamp }` |
| `POST` | `/api/auth/signup` | Public | Creates `fan` user (ignores client-supplied role), returns `{ token, user }` |
| `POST` | `/api/auth/login` | Public | Authenticates user, returns `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer | Current user profile, stats, and recent predictions |
| `GET` | `/api/matches` | Public | Lists matches with reconstructed live scoreboards |
| `GET` | `/api/matches/:id` | Public | Full match details + live scoreboard |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Returns `{ balls: [...] }` with `seq > since` ascending |
| `POST` | `/api/matches/:id/predictions` | Bearer | Submit `{ innings, over, bucket }` (`409` on duplicate/locked over) |
| `GET` | `/api/matches/:id/predictions/me` | Bearer | Logged-in user's predictions for the match |
| `GET` | `/api/matches/:id/leaderboard` | Public | Live ranked fan leaderboard |
| `GET` | `/api/matches/:id/chat` | Public | Match room chat history |
| `POST` | `/api/matches/:id/chat` | Bearer | Send `{ text }` (`429` rate limit, `422` moderation rejection) |
| `POST` | `/api/matches/:id/ask` | Public | Grounded Q&A `{ question }` → `{ answer, intent, grounded, aiPowered, sources }` |
| `POST` | `/api/matches/:id/simulate` | Admin | Triggers one immediate delivery (`401`/`403` for non-admin) |
| `GET` | `/api/admin/overview` | Admin | System health, simulator status, WS/Redis stats, AI status, moderation log |
| `POST` | `/api/admin/simulator/start` | Admin | Starts continuous demo simulator |
| `POST` | `/api/admin/simulator/stop` | Admin | Pauses continuous demo simulator |

### WebSocket Endpoint

```text
ws://localhost:4001/ws?matchId=<id>&since=<seq>
```

Delivery event format:
```json
{
  "type": "ball",
  "seq": 123,
  "ball": { "matchId": "demo", "seq": 123, "over": 21, "ball": 3, "runs": 4 }
}
```

Additional server events: `connected`, `commentary`, `chat`, `predictions_scored`, `scoreboard`, `pong`, `error`.

---

## Testing & Verification

```bash
pnpm typecheck     # TypeScript checks across shared, api, and web
pnpm test          # Vitest unit & integration suites
pnpm build         # Production builds for shared, api, and web
pnpm test:load     # 50+ concurrent WebSocket load & latency test (requires API running)
```

---

## Deployment

- **Frontend (Vercel)**: Import repo with root directory `apps/web` (uses [apps/web/vercel.json](apps/web/vercel.json)). Set `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL`.
- **Backend (Render)**: Deploy via [render.yaml](render.yaml). Set `DATABASE_URL` (Neon), `CORS_ORIGINS`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optional `GEMINI_API_KEY` and `REDIS_URL`.
