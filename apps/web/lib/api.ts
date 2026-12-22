import type {
  AskMatchResponse,
  BallDTO,
  ChatMessageDTO,
  CricketProviderStatus,
  LeaderboardEntry,
  MatchDTO,
  PredictionBucket,
  PredictionDTO,
  PublicUser,
} from "@krikbuzz/shared";

export const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:4000";
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, "") || API_URL.replace(/^http/, "ws") + "/ws";

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const TOKEN_STORAGE_KEY = "krikbuzz_auth_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try { return window.localStorage.getItem(TOKEN_STORAGE_KEY); } catch { return null; }
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch { /* ignore */ }
}

async function request<T>(path: string, options: RequestInit & { token?: string | null } = {}): Promise<T> {
  const { token, headers, ...rest } = options;
  const authToken = token !== undefined ? token : getStoredToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...rest,
    headers: {
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...(headers ?? {}),
    },
    cache: "no-store",
  });
  let data: Record<string, unknown> | null = null;
  try { data = (await res.json()) as Record<string, unknown>; } catch { data = null; }
  if (!res.ok) {
    throw new ApiError(
      res.status,
      typeof data?.error === "string" ? data.error : `Request failed (${res.status})`,
      typeof data?.code === "string" ? data.code : undefined,
      data?.details
    );
  }
  return data as T;
}

export const api = {
  health: () => request<{ status: string; ai: string; redis?: string; cricketApi?: string; websocketClients: number; simulatorRunning: boolean; timestamp: string }>("/api/health"),
  getProviderStatus: () => request<CricketProviderStatus>("/api/matches/provider-status"),
  syncProvider: () => request<{ synced: boolean; skippedReason?: string; fetchedTotal: number; internationalCount: number; upsertedCount: number; broadcastCount: number; requestsUsed: number; dailyLimit: number }>("/api/matches/sync", { method: "POST" }),
  signup: (body: { email: string; password: string; name: string }) => request<{ token: string; user: PublicUser }>("/api/auth/signup", { method: "POST", body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) => request<{ token: string; user: PublicUser }>("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),
  me: (token?: string | null) => request<{ user: PublicUser; stats: { totalPredictions: number; scoredPredictions: number; exactPredictions: number; totalPoints: number; accuracy: number; chatMessages: number }; recentPredictions: PredictionDTO[] }>("/api/auth/me", { token }),
  getMatches: () => request<{ matches: MatchDTO[] }>("/api/matches"),
  getMatch: (id: string) => request<{ match: MatchDTO }>(`/api/matches/${encodeURIComponent(id)}`),
  getBalls: (id: string, since = 0, limit?: number) => {
    const params = new URLSearchParams({ since: String(since) });
    if (limit) params.set("limit", String(limit));
    return request<{ balls: BallDTO[] }>(`/api/matches/${encodeURIComponent(id)}/balls?${params.toString()}`);
  },
  submitPrediction: (matchId: string, body: { innings: number; over: number; bucket: PredictionBucket }) =>
    request<{ prediction: PredictionDTO }>(`/api/matches/${encodeURIComponent(matchId)}/predictions`, { method: "POST", body: JSON.stringify(body) }),
  getMyPredictions: (matchId: string) => request<{ predictions: PredictionDTO[] }>(`/api/matches/${encodeURIComponent(matchId)}/predictions/me`),
  getLeaderboard: (matchId: string) => request<{ leaderboard: LeaderboardEntry[] }>(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`),
  getChat: (matchId: string, limit = 60) => request<{ messages: ChatMessageDTO[] }>(`/api/matches/${encodeURIComponent(matchId)}/chat?limit=${limit}`),
  sendChat: (matchId: string, text: string) => request<{ message: ChatMessageDTO }>(`/api/matches/${encodeURIComponent(matchId)}/chat`, { method: "POST", body: JSON.stringify({ text }) }),
  askMatch: (matchId: string, question: string) => request<AskMatchResponse>(`/api/matches/${encodeURIComponent(matchId)}/ask`, { method: "POST", body: JSON.stringify({ question }) }),
  simulateBall: (matchId: string) => request<{ ball: BallDTO; scoreboard: MatchDTO["scoreboard"]; scoredPredictions: number }>(`/api/matches/${encodeURIComponent(matchId)}/simulate`, { method: "POST" }),
  getAdminOverview: () =>
    request<{
      system: { status: string; uptimeSeconds: number; memoryMb: number; nodeVersion: string; timestamp: string };
      simulator: { running: boolean; matchId: string; intervalMs: number; lastTickAt: string | null; generatedInSession: number };
      cricketProvider?: CricketProviderStatus | null;
      websocket: { totalClients: number; busMode: string; rooms: Array<{ matchId: string; clients: number }> };
      ai: { configured: boolean; commentaryModel: string; qaModel: string; moderationModel: string; mode: string; commentaryQueueDepth: number };
      analytics: { totalUsers: number; totalBalls: number; totalPredictions: number; totalChatMessages: number; blockedMessages: number };
      demoMatch: MatchDTO | null;
      recentBalls: Array<{ seq: number; innings: number; over: number; ball: number; batter: string; bowler: string; runs: number; extras: number; extrasType: string; isWicket: boolean; commentary: string | null; commentarySource: string | null; timestamp: string }>;
      moderationLogs: Array<{ id: string; matchId: string; userName: string | null; text: string; decision: string; reason: string; provider: string; createdAt: string }>;
    }>("/api/admin/overview"),
  startSimulator: () => request<{ simulator: { running: boolean } }>("/api/admin/simulator/start", { method: "POST" }),
  stopSimulator: () => request<{ simulator: { running: boolean } }>("/api/admin/simulator/stop", { method: "POST" }),
};
