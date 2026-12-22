import type { AskMatchResponse, MatchScoreboard } from "@krikbuzz/shared";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { getMatchDetails, getMatchScoreboard } from "../matches/service.js";
import { isGeminiConfigured, runGeminiText } from "./client.js";

export type AskIntent =
  | "top_scorer" | "current_batter" | "wickets" | "run_rate" | "sixes" | "fours"
  | "last_over" | "current_bowler" | "top_bowler" | "score" | "extras"
  | "partnership" | "target" | "match_summary" | "player_stats" | "unknown";

const UNKNOWN_ANSWER = "I don't have enough match data to answer that accurately yet.";

export function classifyAskIntent(question: string): AskIntent {
  const q = question.toLowerCase().trim();
  if (/\b(weather|rain|forecast|salary|net worth|wife|girlfriend|born|age|height|world cup 19|history of|stadium food|ticket price|who will win|predict the winner|crypto|stock|recipe)\b/.test(q)) return "unknown";
  if (/\b(top scorer|highest scorer|most runs|leading run|best batter|best batsman|who scored the most)\b/.test(q)) return "top_scorer";
  if (/\b(current batter|current batsman|striker|on strike|batting now|runs has the current)\b/.test(q)) return "current_batter";
  if (/\b(last over|previous over|recent over|happened in the last)\b/.test(q)) return "last_over";
  if (/\b(current bowler|who is bowling|bowling now|bowler right now)\b/.test(q)) return "current_bowler";
  if (/\b(top bowler|best bowler|most wickets|leading wicket)\b/.test(q)) return "top_bowler";
  if (/\b(how many six|sixes|6s|maximums)\b/.test(q)) return "sixes";
  if (/\b(how many four|fours|4s|boundaries)\b/.test(q)) return "fours";
  if (/\b(wickets?|out so far|dismissals?)\b/.test(q)) return "wickets";
  if (/\b(run rate|required rate|rrr|crr|scoring rate)\b/.test(q)) return "run_rate";
  if (/\b(extra|extras|wide|wides|no ball|noball)\b/.test(q)) return "extras";
  if (/\b(partnership|stand)\b/.test(q)) return "partnership";
  if (/\b(target|need to win|chase|chasing|runs needed)\b/.test(q)) return "target";
  if (/\b(score|overs|who is batting|current total|status)\b/.test(q)) return "score";
  if (/\b(summary|recap|overview|match update|how is the match|what'?s happening)\b/.test(q)) return "match_summary";
  return "unknown";
}

function findPlayerStats(question: string, sb: MatchScoreboard) {
  const q = question.toLowerCase();
  const allBatters = [...(sb.firstInnings?.batters ?? []), ...(sb.secondInnings?.batters ?? [])];
  const allBowlers = [...(sb.firstInnings?.bowlers ?? []), ...(sb.secondInnings?.bowlers ?? [])];

  const matchName = (fullName: string) => {
    const lower = fullName.toLowerCase();
    const parts = lower.split(/[\s.]+/).filter((p) => p.length >= 3);
    return q.includes(lower) || parts.some((p) => new RegExp(`\\b${p}\\b`, "i").test(q));
  };

  const batter = allBatters.find((b) => matchName(b.name));
  const bowler = allBowlers.find((bw) => matchName(bw.name));
  if (!batter && !bowler) return null;

  if (batter && (batter.balls > 0 || batter.runs > 0 || batter.isOut)) {
    const bowlingSnippet =
      bowler && (bowler.legalBalls > 0 || bowler.wides > 0 || bowler.noBalls > 0)
        ? ` With the ball: ${bowler.wickets}/${bowler.runs} in ${bowler.overs} overs (econ ${bowler.economy.toFixed(2)}).`
        : "";
    return {
      intent: "player_stats" as const,
      facts: { batter, bowler: bowler ?? null },
      sources: ["Batting scorecard", ...(bowler ? ["Bowling scorecard"] : [])],
      deterministicAnswer: `${batter.name} (${batter.team}) has scored ${batter.runs} runs off ${batter.balls} ball${batter.balls === 1 ? "" : "s"} (${batter.fours} fours, ${batter.sixes} sixes, SR ${batter.strikeRate})${batter.isOut ? ` — ${batter.dismissal ?? "out"}.` : " (not out)."}${bowlingSnippet}`,
    };
  }

  if (bowler && (bowler.legalBalls > 0 || bowler.wides > 0 || bowler.noBalls > 0)) {
    return {
      intent: "player_stats" as const,
      facts: { bowler },
      sources: ["Bowling scorecard"],
      deterministicAnswer: `${bowler.name} (${bowler.team}) has bowling figures of ${bowler.wickets}/${bowler.runs} in ${bowler.overs} overs (economy ${bowler.economy.toFixed(2)}).`,
    };
  }

  const playerName = batter?.name ?? bowler?.name ?? "That player";
  return {
    intent: "player_stats" as const,
    facts: { player: playerName, batted: false, bowled: false },
    sources: ["Match scorecard"],
    deterministicAnswer: `${playerName} has not batted or bowled yet in the current match cycle.`,
  };
}

export function buildFactsForIntent(intent: AskIntent, sb: MatchScoreboard) {
  const active = sb.activeInnings;
  const allBatters = [...(sb.firstInnings?.batters ?? []), ...(sb.secondInnings?.batters ?? [])];
  const allBowlers = [...(sb.firstInnings?.bowlers ?? []), ...(sb.secondInnings?.bowlers ?? [])];

  switch (intent) {
    case "top_scorer": {
      const played = allBatters.filter((b) => b.balls > 0 || b.runs > 0);
      if (played.length === 0) return null;
      const top = [...played].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
      return {
        intent,
        facts: { topScorer: top.name, team: top.team, runs: top.runs, balls: top.balls, fours: top.fours, sixes: top.sixes, strikeRate: top.strikeRate, isOut: top.isOut },
        sources: ["Ball ledger", "Batting scorecard"],
        deterministicAnswer: `${top.name} (${top.team}) is the top scorer with ${top.runs} runs off ${top.balls} ball${top.balls === 1 ? "" : "s"} (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate})${top.isOut ? "." : ", currently not out."}`,
      };
    }
    case "current_batter": {
      if (!sb.currentStriker) return null;
      const s = sb.currentStriker;
      const ns = sb.currentNonStriker;
      return {
        intent,
        facts: { striker: s, nonStriker: ns, battingTeam: sb.battingTeam },
        sources: ["Live scoreboard", "Batting scorecard"],
        deterministicAnswer: `${s.name} is currently on strike with ${s.runs} runs off ${s.balls} ball${s.balls === 1 ? "" : "s"} (${s.fours} fours, ${s.sixes} sixes, SR ${s.strikeRate})${ns ? `, with ${ns.name} (${ns.runs}* off ${ns.balls}) at the non-striker's end.` : "."}`,
      };
    }
    case "wickets": {
      const total = (sb.firstInnings?.wickets ?? 0) + (sb.secondInnings?.wickets ?? 0);
      return {
        intent,
        facts: { battingTeam: sb.battingTeam, inningsWickets: sb.wickets, score: `${sb.runs}/${sb.wickets}`, overs: sb.overs, totalMatchWickets: total },
        sources: ["Ball ledger", "Live scoreboard"],
        deterministicAnswer: `${sb.battingTeam} have lost ${sb.wickets} wicket${sb.wickets === 1 ? "" : "s"} so far in the current innings (${sb.runs}/${sb.wickets} in ${sb.overs} overs). Total wickets in the match: ${total}.`,
      };
    }
    case "run_rate":
      return {
        intent,
        facts: { battingTeam: sb.battingTeam, score: `${sb.runs}/${sb.wickets}`, overs: sb.overs, currentRunRate: sb.runRate, target: sb.target, requiredRunRate: sb.requiredRunRate },
        sources: ["Live scoreboard"],
        deterministicAnswer: `The current run rate for ${sb.battingTeam} is ${sb.runRate.toFixed(2)} (${sb.runs}/${sb.wickets} in ${sb.overs} overs)${sb.requiredRunRate !== null ? `, with a required run rate of ${sb.requiredRunRate.toFixed(2)}.` : "."}`,
      };
    case "sixes": {
      const totalSixes = (sb.firstInnings?.sixes ?? 0) + (sb.secondInnings?.sixes ?? 0);
      return {
        intent,
        facts: { currentInningsSixes: active.sixes, battingTeam: sb.battingTeam, totalMatchSixes: totalSixes },
        sources: ["Ball ledger"],
        deterministicAnswer: `${active.sixes} six${active.sixes === 1 ? "" : "es"} have been hit in the current innings by ${sb.battingTeam} (${totalSixes} total in the match so far).`,
      };
    }
    case "fours": {
      const totalFours = (sb.firstInnings?.fours ?? 0) + (sb.secondInnings?.fours ?? 0);
      return {
        intent,
        facts: { currentInningsFours: active.fours, battingTeam: sb.battingTeam, totalMatchFours: totalFours },
        sources: ["Ball ledger"],
        deterministicAnswer: `${active.fours} four${active.fours === 1 ? "" : "s"} have been hit in the current innings by ${sb.battingTeam} (${totalFours} total in the match so far).`,
      };
    }
    case "last_over": {
      const last = [...active.overSummaries].reverse().find((o) => o.completed) ?? active.overSummaries[active.overSummaries.length - 1];
      if (!last) return null;
      const summary = last.balls.map((b) => (b.isWicket ? "W" : b.extrasType === "wide" ? "Wd" : b.extrasType === "noball" ? `${b.runs}NB` : String(b.runs))).join(", ");
      return {
        intent,
        facts: { over: last.over, bowler: last.bowler, runs: last.runs, wickets: last.wickets, ballSequence: summary },
        sources: ["Over-by-over summary", "Ball ledger"],
        deterministicAnswer: `In over ${last.over} (bowled by ${last.bowler}), ${last.runs} run${last.runs === 1 ? "" : "s"} were scored with ${last.wickets} wicket${last.wickets === 1 ? "" : "s"}. Deliveries: [${summary}].`,
      };
    }
    case "current_bowler": {
      if (!sb.currentBowler) return null;
      const bw = sb.currentBowler;
      return {
        intent,
        facts: { bowler: bw.name, team: bw.team, overs: bw.overs, runs: bw.runs, wickets: bw.wickets, economy: bw.economy },
        sources: ["Bowling scorecard"],
        deterministicAnswer: `${bw.name} (${bw.team}) is currently bowling with figures of ${bw.wickets}/${bw.runs} in ${bw.overs} overs (economy ${bw.economy.toFixed(2)}).`,
      };
    }
    case "top_bowler": {
      const bowled = allBowlers.filter((bw) => bw.legalBalls > 0);
      if (bowled.length === 0) return null;
      const top = [...bowled].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0];
      return {
        intent,
        facts: { bowler: top.name, team: top.team, wickets: top.wickets, runs: top.runs, overs: top.overs, economy: top.economy },
        sources: ["Bowling scorecard"],
        deterministicAnswer: `${top.name} (${top.team}) is the leading bowler with ${top.wickets} wicket${top.wickets === 1 ? "" : "s"} for ${top.runs} runs in ${top.overs} overs (economy ${top.economy.toFixed(2)}).`,
      };
    }
    case "extras":
      return {
        intent,
        facts: { battingTeam: sb.battingTeam, extras: active.extras, overs: sb.overs },
        sources: ["Ball ledger"],
        deterministicAnswer: `${sb.battingTeam} have received ${active.extras} extra run${active.extras === 1 ? "" : "s"} so far in ${sb.overs} overs.`,
      };
    case "partnership":
      return {
        intent,
        facts: { battingTeam: sb.battingTeam, partnershipRuns: sb.partnership.runs, partnershipBalls: sb.partnership.balls },
        sources: ["Live scoreboard"],
        deterministicAnswer: `The current partnership is worth ${sb.partnership.runs} runs off ${sb.partnership.balls} legal ball${sb.partnership.balls === 1 ? "" : "s"}.`,
      };
    case "target":
      return sb.target === null
        ? {
            intent,
            facts: { innings: sb.displayInnings, battingTeam: sb.battingTeam, score: `${sb.runs}/${sb.wickets}`, overs: sb.overs },
            sources: ["Live scoreboard"],
            deterministicAnswer: `No target has been set yet — ${sb.battingTeam} are currently batting first at ${sb.runs}/${sb.wickets} in ${sb.overs} overs.`,
          }
        : {
            intent,
            facts: { target: sb.target, battingTeam: sb.battingTeam, requiredRuns: sb.requiredRuns, remainingBalls: sb.remainingBalls, requiredRunRate: sb.requiredRunRate },
            sources: ["Live scoreboard"],
            deterministicAnswer: `The target is ${sb.target}. ${sb.battingTeam} need ${sb.requiredRuns} runs in ${sb.remainingBalls} balls (RRR ${sb.requiredRunRate?.toFixed(2) ?? "0.00"}).`,
          };
    case "score":
    case "match_summary":
      return {
        intent,
        facts: { battingTeam: sb.battingTeam, bowlingTeam: sb.bowlingTeam, score: `${sb.runs}/${sb.wickets}`, overs: sb.overs, runRate: sb.runRate, statusText: sb.statusText, target: sb.target },
        sources: ["Live scoreboard", "Ball ledger"],
        deterministicAnswer: `${sb.battingTeam} are ${sb.runs}/${sb.wickets} in ${sb.overs} overs (RR ${sb.runRate.toFixed(2)}). ${sb.statusText}${sb.currentStriker ? ` ${sb.currentStriker.name} is on ${sb.currentStriker.runs} (${sb.currentStriker.balls}).` : ""}`,
      };
    default:
      return null;
  }
}

export async function answerMatchQuestion(matchId: string, question: string): Promise<AskMatchResponse> {
  const cleanQuestion = question.trim();
  const isExplicitlyOutOfScope = /\b(weather|rain|forecast|salary|net worth|wife|girlfriend|born|age|height|world cup 19|history of|stadium food|ticket price|who will win|predict the winner|crypto|stock|recipe)\b/i.test(cleanQuestion);
  if (isExplicitlyOutOfScope) {
    return { answer: UNKNOWN_ANSWER, intent: "unknown", grounded: true, aiPowered: false, sources: [] };
  }
  const intent = classifyAskIntent(cleanQuestion);
  const match = await getMatchDetails(matchId);

  // For real CricAPI fixtures without ball-by-ball data, NEVER fabricate player or over details
  if (match.source === "cricapi" && !match.hasBallByBall) {
    const detailedIntents = new Set(["top_scorer", "current_batter", "sixes", "fours", "last_over", "current_bowler", "top_bowler", "extras", "partnership", "unknown"]);
    if (detailedIntents.has(intent)) {
      return {
        answer:
          "Detailed ball-by-ball and individual player statistics are unavailable for this international fixture on the current Cricket Data API free plan. I can answer questions about the match score, status, venue, teams, and format.",
        intent,
        grounded: true,
        aiPowered: false,
        sources: ["Cricket Data API summary"],
      };
    }
    const scoreLines = (match.providerScores ?? [])
      .map((s) => `${s.inning}: ${s.runs}/${s.wickets} (${s.overs} ov)`)
      .join(" | ");
    const summaryText = `${match.title} (${match.format}) at ${match.venue}. Status: ${match.statusText}.${scoreLines ? ` Scores: ${scoreLines}.` : ""}${match.lastSyncedAt ? ` Last synced: ${match.lastSyncedAt}.` : ""}`;
    if (!isGeminiConfigured()) {
      return {
        answer: summaryText,
        intent,
        grounded: true,
        aiPowered: false,
        sources: ["Cricket Data API summary"],
        data: { title: match.title, venue: match.venue, status: match.status, statusText: match.statusText, scores: match.providerScores ?? [], lastSyncedAt: match.lastSyncedAt },
      };
    }
    try {
      const response = await runGeminiText({
        model: env.GEMINI_QA_MODEL,
        systemInstruction:
          "You are Krikbuzz Live's grounded cricket analyst. Answer strictly from VERIFIED_FACTS in 1-2 sentences. " +
          "Do NOT invent ball events, batters, bowlers, or statistics not present in VERIFIED_FACTS.",
        input: `QUESTION: ${cleanQuestion}\nVERIFIED_FACTS:\n${JSON.stringify({ title: match.title, format: match.format, venue: match.venue, status: match.status, statusText: match.statusText, scores: match.providerScores ?? [], lastSyncedAt: match.lastSyncedAt })}`,
        timeoutMs: 6000,
      });
      if (response && response.length > 0) {
        return { answer: response, intent, grounded: true, aiPowered: true, sources: ["Cricket Data API summary"] };
      }
    } catch (err) {
      logger.warn("Gemini Ask the Match failed on provider match; using factual summary", { matchId, error: err instanceof Error ? err.message : String(err) });
    }
    return { answer: summaryText, intent, grounded: true, aiPowered: false, sources: ["Cricket Data API summary"] };
  }

  const scoreboard = match.scoreboard;
  const built = intent === "unknown" ? findPlayerStats(cleanQuestion, scoreboard) : buildFactsForIntent(intent, scoreboard);
  if (!built) {
    return { answer: UNKNOWN_ANSWER, intent, grounded: true, aiPowered: false, sources: [] };
  }
  if (!isGeminiConfigured()) {
    return { answer: built.deterministicAnswer, intent: built.intent, grounded: true, aiPowered: false, sources: built.sources, data: built.facts };
  }
  try {
    const response = await runGeminiText({
      model: env.GEMINI_QA_MODEL,
      systemInstruction:
        "You are Krikbuzz Live's grounded cricket analyst. Answer in 1-2 sentences using ONLY numbers and names inside VERIFIED_FACTS. " +
        `If insufficient, respond verbatim: "${UNKNOWN_ANSWER}"`,
      input: `QUESTION: ${cleanQuestion}\nVERIFIED_FACTS:\n${JSON.stringify(built.facts)}`,
      timeoutMs: 6000,
    });
    if (response && response.length > 0) {
      return { answer: response, intent: built.intent, grounded: true, aiPowered: true, sources: built.sources, data: built.facts };
    }
  } catch (err) {
    logger.warn("Gemini Ask the Match failed, using deterministic grounded answer", { matchId, intent, error: err instanceof Error ? err.message : String(err) });
  }
  return { answer: built.deterministicAnswer, intent: built.intent, grounded: true, aiPowered: false, sources: built.sources, data: built.facts };
}
