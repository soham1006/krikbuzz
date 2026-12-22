import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env.js";

let cachedClient: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  return Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 10);
}

export function getGeminiClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  if (!cachedClient) cachedClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY.trim() });
  return cachedClient;
}

export async function runGeminiText(options: {
  model: string;
  systemInstruction: string;
  input: string;
  timeoutMs?: number;
}): Promise<string | null> {
  const client = getGeminiClient();
  if (!client) return null;
  const timeoutMs = options.timeoutMs ?? 6000;
  const callPromise = client.interactions
    .create({ model: options.model, system_instruction: options.systemInstruction, input: options.input, store: false })
    .then((interaction) => interaction.output_text?.trim() || null);
  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
    timer.unref?.();
  });
  try {
    return await Promise.race([callPromise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function getAiStatus() {
  return {
    configured: isGeminiConfigured(),
    commentaryModel: env.GEMINI_COMMENTARY_MODEL,
    qaModel: env.GEMINI_QA_MODEL,
    moderationModel: env.GEMINI_MODERATION_MODEL,
    mode: isGeminiConfigured() ? "gemini-live" : "deterministic-fallback",
  };
}
