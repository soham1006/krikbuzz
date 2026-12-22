import { z } from "zod";

export const cricApiTeamInfoSchema = z.object({
  name: z.string().min(1),
  shortname: z.string().optional().default(""),
  img: z.string().optional().default(""),
});

export const cricApiScoreSchema = z.object({
  r: z.coerce.number().finite().default(0),
  w: z.coerce.number().finite().default(0),
  o: z.coerce.number().finite().default(0),
  inning: z.string().default("Innings"),
});

export const cricApiMatchSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  matchType: z.string().optional().default("t20"),
  status: z.string().optional().default(""),
  venue: z.string().optional().default("TBD"),
  date: z.string().optional().default(""),
  dateTimeGMT: z.string().optional().default(""),
  teams: z.array(z.string()).optional().default([]),
  teamInfo: z.array(cricApiTeamInfoSchema).optional().default([]),
  score: z.array(cricApiScoreSchema).optional().default([]),
  series_id: z.string().optional(),
  matchStarted: z.boolean().optional().default(false),
  matchEnded: z.boolean().optional().default(false),
});

export const cricApiInfoSchema = z
  .object({
    hitsToday: z.coerce.number().int().nonnegative().optional(),
    hitsUsed: z.coerce.number().int().nonnegative().optional(),
    hitsLimit: z.coerce.number().int().nonnegative().optional(),
    hitsLeft: z.coerce.number().int().nonnegative().optional(),
  })
  .passthrough();

export const cricApiCurrentMatchesResponseSchema = z.object({
  status: z.string(),
  reason: z.string().optional(),
  data: z.array(cricApiMatchSchema).optional().default([]),
  info: cricApiInfoSchema.optional(),
});

export const cricApiMatchInfoResponseSchema = z.object({
  status: z.string(),
  reason: z.string().optional(),
  data: cricApiMatchSchema.optional(),
  info: cricApiInfoSchema.optional(),
});

export const cricScoreItemSchema = z.object({
  id: z.string().min(1),
  dateTimeGMT: z.string().optional().default(""),
  matchType: z.string().optional().default(""),
  status: z.string().optional().default(""),
  ms: z.string().optional().default(""), // "live" | "fixture" | "result"
  t1: z.string().optional().default(""),
  t2: z.string().optional().default(""),
  t1s: z.string().optional().default(""),
  t2s: z.string().optional().default(""),
  t1img: z.string().optional().default(""),
  t2img: z.string().optional().default(""),
  series: z.string().optional().default(""),
});

export const cricScoreResponseSchema = z.object({
  status: z.string(),
  reason: z.string().optional(),
  data: z.array(cricScoreItemSchema).optional().default([]),
  info: cricApiInfoSchema.optional(),
});

export type CricApiMatch = z.infer<typeof cricApiMatchSchema>;
export type CricApiInfo = z.infer<typeof cricApiInfoSchema>;
export type CricScoreItem = z.infer<typeof cricScoreItemSchema>;
