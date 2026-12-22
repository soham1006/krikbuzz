import type { MatchDTO } from "./types.js";

export const RECENT_RESULT_WINDOW_MS = 48 * 60 * 60 * 1000; // 48 hours
export const STALE_LIVE_LIMITED_OVERS_MS = 24 * 60 * 60 * 1000; // 24 hours for T20I/ODI
export const STALE_LIVE_TEST_MS = 6 * 24 * 60 * 60 * 1000; // 6 days for Test matches

export type MatchCategory = "live" | "upcoming" | "recent_result" | "archive" | "demo";

const ENDED_STATUS_RE =
  /\b(won by|no result|abandoned|cancelled|canceled|match tied|match drawn|draw|washed out|forfeit)\b/i;

const STALE_PREMATCH_RE = /^match starts at\b/i;

const IN_PROGRESS_TEXT_RE =
  /\b(opt to bat|opt to bowl|elected to bat|elected to bowl|need \d+ runs|trail by|lead by|innings break|lunch|tea|stumps|rain delay)\b/i;

export function isAbandonedOrEndedStatus(text?: string | null): boolean {
  if (!text) return false;
  return ENDED_STATUS_RE.test(text);
}

export function isStalePreMatchStatus(text?: string | null): boolean {
  if (!text) return false;
  return STALE_PREMATCH_RE.test(text.trim());
}

export function isInProgressStatusText(text?: string | null): boolean {
  if (!text) return false;
  return IN_PROGRESS_TEXT_RE.test(text);
}

export type CategorizableMatch = Pick<
  MatchDTO,
  "id" | "source" | "status" | "statusText" | "format" | "matchType" | "startTimeUtc" | "matchEnded"
>;

/**
 * Classify a match honestly into live, upcoming, recent_result (<=48h),
 * archive (>48h or stale/ambiguous), or demo simulation.
 * Never classifies stale, abandoned, or completed matches as LIVE or UPCOMING.
 */
export function classifyMatchCategory(
  match: CategorizableMatch,
  nowMs: number = Date.now()
): MatchCategory {
  if (match.source !== "cricapi") return "demo";

  const startMs = match.startTimeUtc ? Date.parse(match.startTimeUtc) : Number.NaN;
  const hasStart = Number.isFinite(startMs);
  const isTest =
    (match.matchType ?? "").toLowerCase() === "test" ||
    (match.format ?? "").toLowerCase() === "test";

  // 1. Completed / abandoned / no-result matches
  if (match.status === "completed" || match.matchEnded || isAbandonedOrEndedStatus(match.statusText)) {
    if (hasStart && startMs <= nowMs && nowMs - startMs <= RECENT_RESULT_WINDOW_MS) {
      return "recent_result";
    }
    return "archive";
  }

  // 2. Claimed live / innings_break matches — guard against stale or pre-match rows
  if (match.status === "live" || match.status === "innings_break") {
    if (isStalePreMatchStatus(match.statusText)) {
      return hasStart && startMs > nowMs ? "upcoming" : "archive";
    }
    const maxAge = isTest ? STALE_LIVE_TEST_MS : STALE_LIVE_LIMITED_OVERS_MS;
    if (hasStart && nowMs - startMs > maxAge) {
      return "archive";
    }
    return "live";
  }

  // 3. Upcoming fixtures — MUST have a strictly future start time & not already be underway
  if (match.status === "upcoming" || match.status === "scheduled") {
    if (hasStart && startMs > nowMs && !isInProgressStatusText(match.statusText)) {
      return "upcoming";
    }
    return "archive";
  }

  return "archive";
}

export interface CategorizedMatches<T extends CategorizableMatch = MatchDTO> {
  live: T[];
  upcoming: T[];
  recentResults: T[];
  archiveResults: T[];
  demo: T[];
}

export function categorizeMatches<T extends CategorizableMatch>(
  matches: T[],
  nowMs: number = Date.now()
): CategorizedMatches<T> {
  const result: CategorizedMatches<T> = {
    live: [],
    upcoming: [],
    recentResults: [],
    archiveResults: [],
    demo: [],
  };

  for (const m of matches) {
    const cat = classifyMatchCategory(m, nowMs);
    if (cat === "live") result.live.push(m);
    else if (cat === "upcoming") result.upcoming.push(m);
    else if (cat === "recent_result") result.recentResults.push(m);
    else if (cat === "archive") result.archiveResults.push(m);
    else result.demo.push(m);
  }

  const ts = (m: CategorizableMatch) => (m.startTimeUtc ? Date.parse(m.startTimeUtc) || 0 : 0);

  // Live: active play before innings break, most recent start first
  result.live.sort((a, b) => {
    const aBreak = a.status === "innings_break" ? 1 : 0;
    const bBreak = b.status === "innings_break" ? 1 : 0;
    if (aBreak !== bBreak) return aBreak - bBreak;
    return ts(b) - ts(a);
  });

  // Upcoming: nearest kickoff FIRST
  result.upcoming.sort((a, b) => ts(a) - ts(b));

  // Recent results (<=48h) & archive (>48h): newest FIRST
  result.recentResults.sort((a, b) => ts(b) - ts(a));
  result.archiveResults.sort((a, b) => ts(b) - ts(a));

  return result;
}

/**
 * Homepage featured match priority:
 * 1. Genuine LIVE international match
 * 2. Nearest UPCOMING international fixture
 * 3. Recent international result from the last 48 hours
 * 4. null (NEVER a 4-5 day old completed match or demo simulation)
 */
export function selectFeaturedMatch<T extends CategorizableMatch>(
  matches: T[],
  nowMs: number = Date.now()
): { match: T | null; category: "live" | "upcoming" | "recent_result" | "none"; grouped: CategorizedMatches<T> } {
  const grouped = categorizeMatches(matches, nowMs);
  if (grouped.live.length > 0) return { match: grouped.live[0], category: "live", grouped };
  if (grouped.upcoming.length > 0) return { match: grouped.upcoming[0], category: "upcoming", grouped };
  if (grouped.recentResults.length > 0) return { match: grouped.recentResults[0], category: "recent_result", grouped };
  return { match: null, category: "none", grouped };
}
