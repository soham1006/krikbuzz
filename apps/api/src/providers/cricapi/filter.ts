import type { CricApiMatch, CricScoreItem } from "./schemas.js";

/**
 * Recognized senior international cricket teams (ICC Full Members + active ODI/T20I nations).
 * Normalized lowercase keys.
 */
const INTERNATIONAL_TEAMS = new Set([
  // Full Members
  "india", "australia", "england", "pakistan", "south africa", "new zealand",
  "west indies", "sri lanka", "bangladesh", "afghanistan", "zimbabwe", "ireland",
  // Major Women's & Associate International Teams
  "india women", "australia women", "england women", "pakistan women",
  "south africa women", "new zealand women", "west indies women",
  "sri lanka women", "bangladesh women", "afghanistan women", "zimbabwe women", "ireland women",
  "scotland", "netherlands", "namibia", "nepal", "oman", "united states", "usa",
  "united arab emirates", "uae", "canada", "papua new guinea", "hong kong",
  "uganda", "kenya", "bermuda", "jersey", "italy", "germany", "singapore",
  "malaysia", "japan", "qatar", "kuwait", "bahrain", "saudi arabia", "tanzania",
  "thailand", "philippines", "bhutan", "maldives",
  "scotland women", "netherlands women", "united states women", "usa women",
  "thailand women", "uae women", "united arab emirates women",
  "namibia women", "nepal women", "papua new guinea women",
  "bhutan women", "philippines women", "maldives women",
]);

/**
 * Patterns identifying franchise leagues, domestic competitions, youth/A-team,
 * softball/tennis-ball leagues, or exhibition matches that must NOT be classified
 * as senior international cricket.
 */
const EXCLUDED_NAME_PATTERNS: RegExp[] = [
  /\b(ipl|indian premier league|wpl|bbl|big bash|wbbl|psl|cpl|sa20|ilt20|mlc|lpl|bpl|the hundred|vitality blast|t20 blast|super smash)\b/i,
  /\b(ranji|duleep|deodhar|vijay hazare|syed mushtaq|sheffield shield|marsh cup|county championship|one-day cup|plunket shield|ford trophy|logan cup)\b/i,
  /\b(u-?19|under-?19|u-?17|under-?17|legends|masters|veterans|celebrity|warm-?up|practice|intra-?squad|invitational|emerging|academy)\b/i,
  /\b(softball|tennis ball|box cricket|corporate|club|district|state)\b/i,
  /\b(xi|a team|president'?s|chairman'?s|board)\b/i,
];

const EXCLUDED_TEAM_SUFFIX =
  /\b(a|b|u-?19|under-?19|xi|emerging|legends|masters|academy|tbc|tbd|royals|kings|indians|super kings|knight riders|capitals|giants|titans|challengers|sunrisers|warriors|strikers|scorchers|hurricanes|heat|sixers|thunder|stars|renegades|zalmi|qalandars|united|gladiators|sultans|knights|patriots|tallawahs|zouks|riders|brave|spirit|invincibles|rockets|fire|phoenix|originals|welsh)\b/i;

const SUPPORTED_FORMATS = new Set(["test", "odi", "t20"]);

function normalizeTeamName(name: string): string {
  return name
    .replace(/\s*\[[^\]]+\]\s*$/g, "") // strip "[IND]" bracket suffix from cricScore
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function isValidInternationalTeam(rawName: string): boolean {
  const norm = normalizeTeamName(rawName);
  if (!norm || norm === "tbc" || norm === "tbd") return false;
  if (EXCLUDED_TEAM_SUFFIX.test(norm) && !INTERNATIONAL_TEAMS.has(norm)) return false;
  return INTERNATIONAL_TEAMS.has(norm);
}

export function isSupportedInternationalFormat(matchType?: string): boolean {
  if (!matchType) return false;
  return SUPPORTED_FORMATS.has(matchType.trim().toLowerCase());
}

/**
 * Strictly classify whether a CricAPI currentMatches fixture is a genuine senior
 * international Test, ODI, or T20I match.
 */
export function isInternationalFixture(match: CricApiMatch): boolean {
  if (!isSupportedInternationalFormat(match.matchType)) {
    return false;
  }

  const nameText = `${match.name} ${match.status}`.trim();
  if (EXCLUDED_NAME_PATTERNS.some((re) => re.test(nameText))) {
    return false;
  }

  const teams = (match.teams ?? []).filter(Boolean);
  if (teams.length !== 2) return false;

  return isValidInternationalTeam(teams[0]) && isValidInternationalTeam(teams[1]);
}

/**
 * Strictly classify whether a CricAPI /v1/cricScore entry is a genuine senior
 * international fixture. Allows empty matchType (cricScore omits it on some ODIs/Tests)
 * only when BOTH teams are verified senior national teams and series is not excluded.
 */
export function isInternationalCricScore(item: CricScoreItem): boolean {
  const mt = (item.matchType ?? "").trim().toLowerCase();
  if (mt && !SUPPORTED_FORMATS.has(mt)) {
    return false;
  }

  const contextText = `${item.series} ${item.status} ${item.t1} ${item.t2}`.trim();
  if (EXCLUDED_NAME_PATTERNS.some((re) => re.test(contextText))) {
    return false;
  }

  return isValidInternationalTeam(item.t1) && isValidInternationalTeam(item.t2);
}

export function formatLabelForMatchType(matchType: string): "Test" | "ODI" | "T20I" | "INTL" {
  const lower = matchType.trim().toLowerCase();
  if (lower === "test") return "Test";
  if (lower === "odi") return "ODI";
  if (lower === "t20") return "T20I";
  return "INTL";
}

export function maxOversForMatchType(matchType: string): number {
  const lower = matchType.trim().toLowerCase();
  if (lower === "test") return 90;
  if (lower === "odi") return 50;
  return 20;
}
