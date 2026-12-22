import type { PredictionBucket, WicketType } from "./constants.js";

export type UserRole = "fan" | "admin";

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt?: string;
}

export type ExtrasType = "none" | "wide" | "noball" | "bye" | "legbye";

export interface BallDTO {
  id?: string;
  matchId: string;
  seq: number;
  innings: number;
  over: number;
  ball: number;
  legalBallInOver: number;
  batter: string;
  nonStriker: string;
  bowler: string;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  extras: number;
  extrasType: ExtrasType;
  totalRuns: number;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType | string | null;
  dismissedBatter: string | null;
  commentary?: string | null;
  commentarySource?: "ai" | "fallback" | "pending" | null;
  timestamp: string;
}

export interface BatterStats {
  name: string;
  team: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissal: string | null;
  isStriker?: boolean;
  isNonStriker?: boolean;
}

export interface BowlerStats {
  name: string;
  team: string;
  legalBalls: number;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
  wides: number;
  noBalls: number;
}

export interface OverSummary {
  innings: number;
  over: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  completed: boolean;
  bowler: string;
  balls: BallDTO[];
}

export interface InningsSummary {
  innings: number;
  displayInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  fours: number;
  sixes: number;
  extras: number;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  overSummaries: OverSummary[];
  completed: boolean;
}

export interface MatchScoreboard {
  matchId: string;
  cycle: number;
  innings: number;
  displayInnings: number;
  maxOvers: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  target: number | null;
  requiredRuns: number | null;
  remainingBalls: number | null;
  requiredRunRate: number | null;
  currentStriker: BatterStats | null;
  currentNonStriker: BatterStats | null;
  currentBowler: BowlerStats | null;
  currentOver: number;
  nextPredictableOver: { innings: number; over: number };
  currentOverBalls: BallDTO[];
  lastBall: BallDTO | null;
  lastSeq: number;
  status: "live" | "innings_break" | "completed" | "scheduled" | "upcoming";
  statusText: string;
  firstInnings: InningsSummary | null;
  secondInnings: InningsSummary | null;
  activeInnings: InningsSummary;
  partnership: { runs: number; balls: number };
  recentOvers: OverSummary[];
}

export type MatchSource = "simulator" | "cricapi";

export interface ProviderInningScore {
  inning: string;
  runs: number;
  wickets: number;
  overs: number;
}

export interface ProviderTeamInfo {
  name: string;
  shortname: string;
  img?: string;
}

export interface CricketProviderStatus {
  configured: boolean;
  provider: "cricapi";
  pollingActive: boolean;
  hasLeaderLock: boolean;
  dateKey: string;
  requestsUsed: number;
  dailyLimit: number;
  providerHitsToday: number | null;
  quotaExhausted: boolean;
  lastRequestAt: string | null;
  lastSuccessAt: string | null;
  lastStatusCode: number | null;
  lastError: string | null;
  blockedUntil: string | null;
  activePollIntervalMs: number;
  idlePollIntervalMs: number;
  staleAfterMs: number;
  realMatchCount: number;
}

export interface MatchDTO {
  id: string;
  title: string;
  series: string;
  venue: string;
  format: string;
  maxOvers: number;
  teamA: string;
  teamAShort: string;
  teamAColor: string;
  teamB: string;
  teamBShort: string;
  teamBColor: string;
  status: "live" | "innings_break" | "completed" | "scheduled" | "upcoming";
  statusText: string;
  source?: MatchSource;
  providerMatchId?: string | null;
  matchType?: string | null;
  isInternational?: boolean;
  startTimeUtc?: string | null;
  providerScores?: ProviderInningScore[] | null;
  providerTeamInfo?: ProviderTeamInfo[] | null;
  matchStarted?: boolean;
  matchEnded?: boolean;
  hasBallByBall?: boolean;
  lastSyncedAt?: string | null;
  isDataDelayed?: boolean;
  isSimulated?: boolean;
  simulationNotice?: string | null;
  lastSeq: number;
  cycle: number;
  cycleStartSeq: number;
  scoreboard: MatchScoreboard;
  createdAt: string;
  updatedAt: string;
}

export interface PredictionDTO {
  id: string;
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  actualBucket: PredictionBucket | null;
  points: number | null;
  scored: boolean;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  totalPoints: number;
  correctPredictions: number;
  adjacentPredictions: number;
  totalPredictions: number;
  accuracy: number;
}

export interface ChatMessageDTO {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  text: string;
  createdAt: string;
}

export interface AskMatchResponse {
  answer: string;
  intent: string;
  grounded: boolean;
  aiPowered: boolean;
  sources: string[];
  data?: Record<string, unknown>;
}

export type WsServerEvent =
  | { type: "connected"; matchId: string; since: number; serverSeq: number; replayedCount?: number }
  | { type: "ball"; seq: number; ball: BallDTO }
  | { type: "commentary"; seq: number; commentary: string; source: "ai" | "fallback" }
  | { type: "chat"; message: ChatMessageDTO }
  | {
      type: "predictions_scored";
      matchId: string;
      innings: number;
      over: number;
      totalRuns: number;
      actualBucket: PredictionBucket;
      scoredCount: number;
    }
  | { type: "scoreboard"; scoreboard: MatchScoreboard }
  | { type: "match_update"; match: MatchDTO }
  | { type: "pong"; ts: number }
  | { type: "error"; message: string };
