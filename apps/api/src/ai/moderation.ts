import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { isGeminiConfigured, runGeminiText } from "./client.js";

export interface ModerationResult {
  allowed: boolean;
  decision: "allowed" | "blocked" | "fallback_allowed" | "fallback_blocked";
  reason: string;
  provider: "local" | "gemini" | "cache";
}

const BLOCKED_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\b(kill yourself|kys|i will kill you|i'?m going to kill|shoot you|murder you)\b/i, reason: "Contains violent threat or self-harm encouragement" },
  { pattern: /\b(fuck(ing|er|off|you)?|motherfucker|bitch(es)?|asshole|bastard|dickhead|slut|whore|cunt)\b/i, reason: "Contains abusive or profane language" },
  { pattern: /\b(nigger|nigga|faggot|retard(ed)?|chink|kike|paki)\b/i, reason: "Contains hate speech or slur" },
  { pattern: /\b(die in a fire|hope you die|go die|terrorist)\b/i, reason: "Contains harassment or violent abuse" },
  { pattern: /(.)\1{10,}/i, reason: "Detected repetitive spam characters" },
  { pattern: /(https?:\/\/[^\s]+){3,}/i, reason: "Detected excessive spam links" },
];

const moderationCache = new Map<string, { result: ModerationResult; ts: number }>();
const CACHE_TTL_MS = 5 * 60_000;
const CACHE_MAX = 300;

function setCache(key: string, result: ModerationResult) {
  if (moderationCache.size >= CACHE_MAX) {
    const oldestKey = moderationCache.keys().next().value;
    if (oldestKey) moderationCache.delete(oldestKey);
  }
  moderationCache.set(key, { result, ts: Date.now() });
}

function getCache(key: string): ModerationResult | null {
  const entry = moderationCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL_MS) {
    moderationCache.delete(key);
    return null;
  }
  return entry.result;
}

export function clearModerationCache() {
  moderationCache.clear();
}

export async function moderateChatMessage(rawText: string): Promise<ModerationResult> {
  const normalized = rawText.trim().toLowerCase().replace(/\s+/g, " ");
  for (const rule of BLOCKED_PATTERNS) {
    if (rule.pattern.test(rawText)) {
      return { allowed: false, decision: "blocked", reason: rule.reason, provider: "local" };
    }
  }
  const cached = getCache(normalized);
  if (cached) return { ...cached, provider: "cache" };

  if (!isGeminiConfigured()) {
    const res: ModerationResult = { allowed: true, decision: "fallback_allowed", reason: "Passed local safety filters (Gemini API key not configured)", provider: "local" };
    setCache(normalized, res);
    return res;
  }

  try {
    const raw = await runGeminiText({
      model: env.GEMINI_MODERATION_MODEL,
      systemInstruction:
        "You are a strict real-time sports chat safety moderator. Respond ONLY with valid JSON: " +
        '{"allowed": true|false, "reason": "short reason"}. Block abuse, hate speech, threats, slurs, severe profanity, or spam.',
      input: `MESSAGE TO MODERATE:\n${JSON.stringify(rawText)}`,
      timeoutMs: 3500,
    });
    if (!raw) {
      return { allowed: true, decision: "fallback_allowed", reason: "Moderation provider timed out; passed local safety filters", provider: "local" };
    }
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("Non-JSON moderation response");
    const parsed = JSON.parse(jsonMatch[0]) as { allowed?: boolean; reason?: string };
    const allowed = Boolean(parsed.allowed);
    const result: ModerationResult = {
      allowed,
      decision: allowed ? "allowed" : "blocked",
      reason: (parsed.reason || (allowed ? "Appropriate message" : "Blocked by AI safety moderation")).slice(0, 180),
      provider: "gemini",
    };
    setCache(normalized, result);
    return result;
  } catch (err) {
    logger.warn("Gemini moderation error; applying conservative local fallback", { error: err instanceof Error ? err.message : String(err) });
    return { allowed: true, decision: "fallback_allowed", reason: "Moderation provider unavailable; passed local safety filters", provider: "local" };
  }
}
