import {
  isAbandonedOrEndedStatus,
  isInProgressStatusText,
  isStalePreMatchStatus,
  type MatchDTO,
  type MatchScoreboard,
  type ProviderInningScore,
  type ProviderTeamInfo,
} from "@krikbuzz/shared";
import { formatLabelForMatchType, maxOversForMatchType } from "./filter.js";
import type { CricApiMatch, CricScoreItem } from "./schemas.js";

export interface NormalizedProviderMatch {
  id: string;
  providerMatchId: string;
  title: string;
  series: string;
  venue: string;
  format: "Test" | "ODI" | "T20I" | "INTL";
  matchType: string;
  maxOvers: number;
  teamA: string;
  teamAShort: string;
  teamAColor: string;
  teamB: string;
  teamBShort: string;
  teamBColor: string;
  status: "upcoming" | "live" | "innings_break" | "completed";
  statusText: string;
  startTimeUtc: Date | null;
  matchStarted: boolean;
  matchEnded: boolean;
  providerScores: ProviderInningScore[];
  providerTeamInfo: ProviderTeamInfo[];
  hasBallByBall: boolean;
}

const TEAM_COLORS: Record<string, string> = {
  IND: "#38D9F5",
  AUS: "#C7F464",
  ENG: "#FF4D5E",
  PAK: "#34D399",
  SA: "#22C55E",
  NZ: "#E2E8F0",
  WI: "#A855F7",
  SL: "#60A5FA",
  BAN: "#10B981",
  AFG: "#3B82F6",
  ZIM: "#F59E0B",
  IRE: "#4ADE80",
};

function deriveShortName(teamName: string, infoShort?: string): string {
  if (infoShort && infoShort.trim().length >= 2) {
    return infoShort.trim().toUpperCase().slice(0, 6);
  }
  const words = teamName.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words.map((w) => w[0]).join("").toUpperCase().slice(0, 4);
  }
  return teamName.trim().slice(0, 3).toUpperCase();
}

function parseStartTime(dateTimeGMT?: string, dateOnly?: string): Date | null {
  if (dateTimeGMT && dateTimeGMT.trim()) {
    const raw = dateTimeGMT.trim().endsWith("Z") ? dateTimeGMT.trim() : `${dateTimeGMT.trim()}Z`;
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (dateOnly && dateOnly.trim()) {
    const parsed = new Date(`${dateOnly.trim()}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return null;
}

function deriveStatus(match: CricApiMatch, startTimeUtc: Date | null, nowMs: number = Date.now()): NormalizedProviderMatch["status"] {
  const statusText = match.status ?? "";
  if (match.matchEnded || isAbandonedOrEndedStatus(statusText)) return "completed";
  if (isStalePreMatchStatus(statusText)) {
    return startTimeUtc && startTimeUtc.getTime() > nowMs ? "upcoming" : "completed";
  }
  if (!match.matchStarted) {
    if (isInProgressStatusText(statusText)) return "completed";
    return startTimeUtc && startTimeUtc.getTime() > nowMs ? "upcoming" : "completed";
  }
  if (/\b(innings break|lunch|tea|stumps|rain delay|delayed)\b/i.test(statusText)) {
    return "innings_break";
  }
  return "live";
}

function oversDecimalToLegalBalls(overs: number): number {
  if (!Number.isFinite(overs) || overs <= 0) return 0;
  const whole = Math.floor(overs);
  const frac = Math.round((overs - whole) * 10);
  return whole * 6 + Math.min(Math.max(frac, 0), 5);
}

/**
 * Normalize a verified international CricAPI fixture into our internal representation.
 * Strictly preserves actual provider fields — NEVER fabricates balls, players, or commentary.
 */
export function normalizeCricApiMatch(match: CricApiMatch): NormalizedProviderMatch {
  const format = formatLabelForMatchType(match.matchType);
  const maxOvers = maxOversForMatchType(match.matchType);
  const teamA = match.teams[0] ?? match.teamInfo[0]?.name ?? "Team A";
  const teamB = match.teams[1] ?? match.teamInfo[1]?.name ?? "Team B";

  const infoA = match.teamInfo.find((t) => t.name.toLowerCase() === teamA.toLowerCase()) ?? match.teamInfo[0];
  const infoB = match.teamInfo.find((t) => t.name.toLowerCase() === teamB.toLowerCase()) ?? match.teamInfo[1];

  const teamAShort = deriveShortName(teamA, infoA?.shortname);
  const teamBShort = deriveShortName(teamB, infoB?.shortname);

  const startTimeUtc = parseStartTime(match.dateTimeGMT, match.date);
  const status = deriveStatus(match, startTimeUtc);
  const statusText =
    match.status?.trim() ||
    (status === "upcoming"
      ? "Match yet to begin"
      : status === "completed"
        ? "Match completed"
        : "In progress");

  const providerScores: ProviderInningScore[] = (match.score ?? []).map((s) => ({
    inning: s.inning,
    runs: s.r,
    wickets: s.w,
    overs: s.o,
  }));

  const providerTeamInfo: ProviderTeamInfo[] = (match.teamInfo ?? []).map((t) => ({
    name: t.name,
    shortname: deriveShortName(t.name, t.shortname),
    ...(t.img ? { img: t.img } : {}),
  }));

  // Derive a clean series label if match name contains a comma (e.g. "India vs Australia, 1st ODI")
  const commaParts = match.name.split(",");
  const seriesLabel =
    commaParts.length > 1
      ? `International ${format} • ${commaParts.slice(1).join(",").trim()}`
      : `International ${format}`;

  return {
    id: `cricapi-${match.id}`,
    providerMatchId: match.id,
    title: match.name.trim(),
    series: seriesLabel,
    venue: match.venue?.trim() || "TBD",
    format,
    matchType: match.matchType.trim().toLowerCase(),
    maxOvers,
    teamA,
    teamAShort,
    teamAColor: TEAM_COLORS[teamAShort] ?? "#38D9F5",
    teamB,
    teamBShort,
    teamBColor: TEAM_COLORS[teamBShort] ?? "#C7F464",
    status,
    statusText,
    startTimeUtc,
    matchStarted: Boolean(match.matchStarted),
    matchEnded: Boolean(match.matchEnded),
    providerScores,
    providerTeamInfo,
    // CricAPI free tier does not reliably provide ball-by-ball streaming
    hasBallByBall: false,
  };
}

function parseTeamLabel(raw: string): { name: string; shortname: string } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
  if (match) {
    const name = match[1].trim();
    const shortname = match[2].trim().toUpperCase().slice(0, 6);
    return { name, shortname: shortname || deriveShortName(name) };
  }
  return { name: trimmed, shortname: deriveShortName(trimmed) };
}

function parseScoreString(teamName: string, scoreRaw: string): ProviderInningScore | null {
  const clean = scoreRaw.trim();
  if (!clean) return null;
  // Matches e.g. "141/4 (13)", "378/5 (50)", "168/8 (20)", "245/10 (48.3)"
  const m = clean.match(/(\d+)\s*\/\s*(\d+)(?:\s*\(([\d.]+)\))?/);
  if (!m) return null;
  return {
    inning: teamName,
    runs: Number.parseInt(m[1], 10) || 0,
    wickets: Number.parseInt(m[2], 10) || 0,
    overs: m[3] ? Number.parseFloat(m[3]) || 0 : 0,
  };
}

/**
 * Normalize a CricAPI /v1/cricScore entry strictly from provider data.
 * Never fabricates balls, batters, bowlers, commentary, or live status.
 */
export function normalizeCricScoreMatch(
  item: CricScoreItem,
  nowMs: number = Date.now()
): NormalizedProviderMatch {
  const teamAInfo = parseTeamLabel(item.t1 || "Team A");
  const teamBInfo = parseTeamLabel(item.t2 || "Team B");
  const scoreA = parseScoreString(teamAInfo.name, item.t1s);
  const scoreB = parseScoreString(teamBInfo.name, item.t2s);
  const providerScores: ProviderInningScore[] = [];
  if (scoreA) providerScores.push(scoreA);
  if (scoreB) providerScores.push(scoreB);

  const rawMt = (item.matchType ?? "").trim().toLowerCase();
  const maxOversSeen = Math.max(0, ...providerScores.map((s) => s.overs));
  let inferredType = rawMt;
  // CricAPI cricScore occasionally mislabels 50-over ODIs as "t20" or leaves Tests blank
  if (maxOversSeen > 50) {
    inferredType = "test";
  } else if (maxOversSeen > 20 && rawMt !== "test") {
    inferredType = "odi";
  } else if (!inferredType) {
    if (/\b(day \d|stumps|lunch|tea|trail by|lead by|test)\b/i.test(`${item.series} ${item.status}`)) {
      inferredType = "test";
    }
  }

  const format = formatLabelForMatchType(inferredType);
  const maxOvers = inferredType ? maxOversForMatchType(inferredType) : 50;
  const startTimeUtc = parseStartTime(item.dateTimeGMT);
  const ms = (item.ms ?? "").trim().toLowerCase();
  const statusText = (item.status ?? "").trim();

  let status: NormalizedProviderMatch["status"];
  let matchStarted = false;
  let matchEnded = false;

  if (ms === "result" || isAbandonedOrEndedStatus(statusText)) {
    status = "completed";
    matchStarted = true;
    matchEnded = true;
  } else if (ms === "live" && !isStalePreMatchStatus(statusText)) {
    matchStarted = true;
    status = /\b(innings break|lunch|tea|stumps|rain delay|delayed)\b/i.test(statusText)
      ? "innings_break"
      : "live";
    const maxAge = inferredType === "test" ? 6 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    if (startTimeUtc && nowMs - startTimeUtc.getTime() > maxAge) {
      status = "completed";
      matchEnded = true;
    }
  } else if (
    ms === "fixture" &&
    startTimeUtc &&
    startTimeUtc.getTime() > nowMs &&
    !isInProgressStatusText(statusText)
  ) {
    status = "upcoming";
  } else {
    status = "completed";
    matchEnded = true;
  }

  const providerTeamInfo: ProviderTeamInfo[] = [
    { name: teamAInfo.name, shortname: teamAInfo.shortname, ...(item.t1img ? { img: item.t1img } : {}) },
    { name: teamBInfo.name, shortname: teamBInfo.shortname, ...(item.t2img ? { img: item.t2img } : {}) },
  ];

  // Order scores so the chasing / latest active innings appears last
  if (scoreA && scoreB && status === "live") {
    const lowerStatus = statusText.toLowerCase();
    if (lowerStatus.includes(`${teamAInfo.name.toLowerCase()} need`)) {
      providerScores.length = 0;
      providerScores.push(scoreB, scoreA);
    } else if (lowerStatus.includes(`${teamBInfo.name.toLowerCase()} need`)) {
      providerScores.length = 0;
      providerScores.push(scoreA, scoreB);
    }
  }

  return {
    id: `cricapi-${item.id}`,
    providerMatchId: item.id,
    title: `${teamAInfo.name} vs ${teamBInfo.name}`,
    series: item.series?.trim() || `International ${format}`,
    venue: "TBD",
    format,
    matchType: inferredType || "intl",
    maxOvers,
    teamA: teamAInfo.name,
    teamAShort: teamAInfo.shortname,
    teamAColor: TEAM_COLORS[teamAInfo.shortname] ?? "#38D9F5",
    teamB: teamBInfo.name,
    teamBShort: teamBInfo.shortname,
    teamBColor: TEAM_COLORS[teamBInfo.shortname] ?? "#C7F464",
    status,
    statusText:
      statusText ||
      (status === "upcoming"
        ? "Scheduled international fixture"
        : status === "completed"
          ? "Match completed"
          : "In progress"),
    startTimeUtc,
    matchStarted,
    matchEnded,
    providerScores,
    providerTeamInfo,
    hasBallByBall: false,
  };
}

/**
 * Construct a scoreboard DTO for a real provider match strictly from stored innings totals.
 * Never fabricates batters, bowlers, partnerships, or ball-by-ball chips.
 */
export function buildProviderScoreboard(row: {
  id: string;
  maxOvers: number;
  teamA: string;
  teamAShort: string;
  teamB: string;
  teamBShort: string;
  status: "upcoming" | "live" | "innings_break" | "completed" | "scheduled";
  providerStatusText: string | null;
  providerScores: ProviderInningScore[];
}): MatchScoreboard {
  const scores = row.providerScores ?? [];
  const latest = scores.length > 0 ? scores[scores.length - 1] : null;
  const first = scores.length > 0 ? scores[0] : null;
  const second = scores.length > 1 ? scores[1] : null;

  const isTeamABatting = latest
    ? latest.inning.toLowerCase().includes(row.teamA.toLowerCase()) ||
      latest.inning.toLowerCase().startsWith(row.teamAShort.toLowerCase())
    : true;

  const battingTeam = isTeamABatting ? row.teamAShort : row.teamBShort;
  const bowlingTeam = isTeamABatting ? row.teamBShort : row.teamAShort;

  const runs = latest?.runs ?? 0;
  const wickets = latest?.wickets ?? 0;
  const legalBalls = latest ? oversDecimalToLegalBalls(latest.overs) : 0;
  const oversStr = latest ? String(latest.overs) : "0.0";
  const runRate = legalBalls > 0 ? Number(((runs * 6) / legalBalls).toFixed(2)) : 0;

  const toSummary = (s: ProviderInningScore, displayInnings: number) => {
    const isA =
      s.inning.toLowerCase().includes(row.teamA.toLowerCase()) ||
      s.inning.toLowerCase().startsWith(row.teamAShort.toLowerCase());
    const lb = oversDecimalToLegalBalls(s.overs);
    return {
      innings: displayInnings,
      displayInnings,
      battingTeam: isA ? row.teamAShort : row.teamBShort,
      bowlingTeam: isA ? row.teamBShort : row.teamAShort,
      runs: s.runs,
      wickets: s.wickets,
      legalBalls: lb,
      overs: String(s.overs),
      runRate: lb > 0 ? Number(((s.runs * 6) / lb).toFixed(2)) : 0,
      fours: 0,
      sixes: 0,
      extras: 0,
      batters: [],
      bowlers: [],
      overSummaries: [],
      completed: row.status === "completed" || scores.length > displayInnings,
    };
  };

  const firstSummary = first ? toSummary(first, 1) : null;
  const secondSummary = second ? toSummary(second, 2) : null;
  const activeSummary = secondSummary ?? firstSummary ?? toSummary({ inning: `${row.teamA} Innings 1`, runs: 0, wickets: 0, overs: 0 }, 1);

  return {
    matchId: row.id,
    cycle: 0,
    innings: Math.max(1, scores.length),
    displayInnings: Math.max(1, scores.length),
    maxOvers: row.maxOvers,
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: oversStr,
    runRate,
    target: null,
    requiredRuns: null,
    remainingBalls: null,
    requiredRunRate: null,
    currentStriker: null,
    currentNonStriker: null,
    currentBowler: null,
    currentOver: Math.floor(legalBalls / 6) + 1,
    nextPredictableOver: { innings: Math.max(1, scores.length), over: Math.floor(legalBalls / 6) + 2 },
    currentOverBalls: [],
    lastBall: null,
    lastSeq: 0,
    status: row.status,
    statusText: row.providerStatusText || (row.status === "upcoming" ? "Scheduled international fixture" : "Official score update"),
    firstInnings: firstSummary,
    secondInnings: secondSummary,
    activeInnings: activeSummary,
    partnership: { runs: 0, balls: 0 },
    recentOvers: [],
  };
}

/**
 * Deterministic fingerprint to detect actual scoreboard/status changes before broadcasting via Redis/WS.
 */
export function buildMatchFingerprint(match: Pick<MatchDTO, "status" | "statusText" | "providerScores" | "venue">): string {
  return JSON.stringify({
    status: match.status,
    statusText: match.statusText,
    scores: match.providerScores ?? [],
    venue: match.venue,
  });
}
