import {
  DEFAULT_ROSTERS,
  DEMO_MATCH_ID,
  MAX_OVERS_T20,
  SIMULATION_DISCLAIMER,
  categorizeMatches,
  classifyMatchCategory,
  reconstructScoreboard,
  type BallDTO,
  type ExtrasType,
  type MatchDTO,
  type MatchScoreboard,
  type MatchSource,
  type ProviderInningScore,
  type ProviderTeamInfo,
  type RosterConfig,
} from "@krikbuzz/shared";
import { env } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";
import { buildProviderScoreboard } from "../providers/cricapi/normalizer.js";

export function mapBallRecordToDTO(record: {
  id: string;
  matchId: string;
  seq: number;
  innings: number;
  over: number;
  ball: number;
  legalBallInOver: number;
  battingTeam: string;
  bowlingTeam: string;
  batter: string;
  nonStriker: string;
  bowler: string;
  runs: number;
  extras: number;
  extrasType: string;
  totalRuns: number;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  dismissedBatter: string | null;
  timestamp: Date;
  commentary?: { text: string; source: string } | null;
}): BallDTO {
  return {
    id: record.id,
    matchId: record.matchId,
    seq: record.seq,
    innings: record.innings,
    over: record.over,
    ball: record.ball,
    legalBallInOver: record.legalBallInOver,
    battingTeam: record.battingTeam,
    bowlingTeam: record.bowlingTeam,
    batter: record.batter,
    nonStriker: record.nonStriker,
    bowler: record.bowler,
    runs: record.runs,
    extras: record.extras,
    extrasType: (record.extrasType as ExtrasType) || "none",
    totalRuns: record.totalRuns,
    isLegal: record.isLegal,
    isWicket: record.isWicket,
    wicketType: record.wicketType,
    dismissedBatter: record.dismissedBatter,
    commentary: record.commentary?.text ?? null,
    commentarySource: (record.commentary?.source as "ai" | "fallback") ?? null,
    timestamp: record.timestamp.toISOString(),
  };
}

export async function getBallsSince(matchId: string, sinceSeq: number = 0, limit?: number): Promise<BallDTO[]> {
  const safeSince = Number.isFinite(sinceSeq) && sinceSeq >= 0 ? sinceSeq : 0;
  const rows = await prisma.ball.findMany({
    where: { matchId, seq: { gt: safeSince } },
    include: { commentary: true },
    orderBy: { seq: "asc" },
    ...(limit && limit > 0 ? { take: limit } : {}),
  });
  return rows.map(mapBallRecordToDTO);
}

export async function getMatchScoreboard(matchId: string): Promise<MatchScoreboard> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { players: { orderBy: { order: "asc" } } },
  });
  if (!match) throw new HttpError(404, `Match '${matchId}' not found`, "MATCH_NOT_FOUND");

  // Real provider matches without ball-by-ball build scoreboard from actual provider innings totals only
  if (match.source === "cricapi") {
    const providerScores = Array.isArray(match.providerScoreJson)
      ? (match.providerScoreJson as unknown as ProviderInningScore[])
      : [];
    return buildProviderScoreboard({
      id: match.id,
      maxOvers: match.maxOvers,
      teamA: match.teamA,
      teamAShort: match.teamAShort,
      teamB: match.teamB,
      teamBShort: match.teamBShort,
      status: match.status,
      providerStatusText: match.providerStatusText,
      providerScores,
    });
  }

  const cycleBalls = await prisma.ball.findMany({
    where: { matchId, seq: { gt: match.cycleStartSeq } },
    include: { commentary: true },
    orderBy: { seq: "asc" },
  });

  const roster: RosterConfig = {
    teamAShort: match.teamAShort,
    teamBShort: match.teamBShort,
    teamAPlayers: match.players.filter((p) => p.teamShort === match.teamAShort).map((p) => p.name),
    teamBPlayers: match.players.filter((p) => p.teamShort === match.teamBShort).map((p) => p.name),
    maxOvers: match.maxOvers,
  };

  return reconstructScoreboard(matchId, cycleBalls.map(mapBallRecordToDTO), roster, match.cycle);
}

export async function getMatchDetails(matchId: string): Promise<MatchDTO> {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) throw new HttpError(404, `Match '${matchId}' not found`, "MATCH_NOT_FOUND");
  const scoreboard = await getMatchScoreboard(matchId);
  const source: MatchSource = match.source === "cricapi" ? "cricapi" : "simulator";
  const isSimulated = source === "simulator";
  const providerScores = Array.isArray(match.providerScoreJson)
    ? (match.providerScoreJson as unknown as ProviderInningScore[])
    : null;
  const providerTeamInfo = Array.isArray(match.providerTeamInfoJson)
    ? (match.providerTeamInfoJson as unknown as ProviderTeamInfo[])
    : null;
  // Guard against stale/completed/abandoned CricAPI records falsely claiming "live"
  let effectiveStatus = scoreboard.status;
  if (source === "cricapi") {
    const category = classifyMatchCategory({
      id: match.id,
      source,
      status: scoreboard.status,
      statusText: scoreboard.statusText,
      format: match.format,
      matchType: match.matchType,
      startTimeUtc: match.startTimeUtc?.toISOString() ?? null,
      matchEnded: match.matchEnded,
    });
    if ((effectiveStatus === "live" || effectiveStatus === "innings_break") && category !== "live") {
      effectiveStatus = category === "upcoming" ? "upcoming" : "completed";
    } else if ((effectiveStatus === "upcoming" || effectiveStatus === "scheduled") && category !== "upcoming") {
      effectiveStatus = "completed";
    }
  }
  const adjustedScoreboard =
    effectiveStatus === scoreboard.status ? scoreboard : { ...scoreboard, status: effectiveStatus };
  const isActiveReal =
    source === "cricapi" && (effectiveStatus === "live" || effectiveStatus === "innings_break");
  const isDataDelayed =
    isActiveReal &&
    (!match.lastSyncedAt || Date.now() - match.lastSyncedAt.getTime() > env.CRICKET_STALE_AFTER_MS);

  return {
    id: match.id,
    title: match.title,
    series: match.series,
    venue: match.venue,
    format: match.format,
    maxOvers: match.maxOvers,
    teamA: match.teamA,
    teamAShort: match.teamAShort,
    teamAColor: match.teamAColor,
    teamB: match.teamB,
    teamBShort: match.teamBShort,
    teamBColor: match.teamBColor,
    status: effectiveStatus,
    statusText: adjustedScoreboard.statusText,
    source,
    providerMatchId: match.providerMatchId,
    matchType: match.matchType,
    isInternational: match.isInternational,
    startTimeUtc: match.startTimeUtc?.toISOString() ?? null,
    providerScores,
    providerTeamInfo,
    matchStarted: match.matchStarted,
    matchEnded: match.matchEnded,
    hasBallByBall: isSimulated ? true : match.hasBallByBall,
    lastSyncedAt: match.lastSyncedAt?.toISOString() ?? null,
    isDataDelayed,
    isSimulated,
    simulationNotice: isSimulated ? SIMULATION_DISCLAIMER : null,
    lastSeq: match.lastSeq,
    cycle: match.cycle,
    cycleStartSeq: match.cycleStartSeq,
    scoreboard: adjustedScoreboard,
    createdAt: match.createdAt.toISOString(),
    updatedAt: match.updatedAt.toISOString(),
  };
}

export async function listMatches(): Promise<MatchDTO[]> {
  const matches = await prisma.match.findMany({ orderBy: { createdAt: "asc" } });
  const results: MatchDTO[] = [];
  for (const m of matches) results.push(await getMatchDetails(m.id));
  // Strict ordering: LIVE -> UPCOMING (nearest first) -> RECENT (<=48h) -> ARCHIVE -> DEMO
  const grouped = categorizeMatches(results);
  return [
    ...grouped.live,
    ...grouped.upcoming,
    ...grouped.recentResults,
    ...grouped.archiveResults,
    ...grouped.demo,
  ];
}

export async function ensureDemoMatchExists(matchId: string = DEMO_MATCH_ID): Promise<void> {
  const existing = await prisma.match.findUnique({ where: { id: matchId } });
  if (existing) return;

  await prisma.match.create({
    data: {
      id: matchId,
      title: "India vs Australia (Demo Simulation)",
      series: "Demo Simulation — T20 Showcase",
      venue: "Melbourne Cricket Ground",
      format: "T20",
      maxOvers: MAX_OVERS_T20,
      teamA: DEFAULT_ROSTERS.IND.name,
      teamAShort: DEFAULT_ROSTERS.IND.shortName,
      teamAColor: DEFAULT_ROSTERS.IND.color,
      teamB: DEFAULT_ROSTERS.AUS.name,
      teamBShort: DEFAULT_ROSTERS.AUS.shortName,
      teamBColor: DEFAULT_ROSTERS.AUS.color,
      status: "live",
      source: "simulator",
      isInternational: false,
      hasBallByBall: true,
      lastSeq: 0,
      cycle: 0,
      cycleStartSeq: 0,
    },
  });

  for (const team of [DEFAULT_ROSTERS.IND, DEFAULT_ROSTERS.AUS]) {
    for (let i = 0; i < team.players.length; i++) {
      const p = team.players[i];
      await prisma.player.upsert({
        where: { matchId_teamShort_name: { matchId, teamShort: team.shortName, name: p.name } },
        update: {},
        create: { matchId, teamShort: team.shortName, name: p.name, role: p.role, order: i },
      });
    }
  }
}
