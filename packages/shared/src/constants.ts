export const PREDICTION_BUCKETS = ["0-5", "6-10", "11+"] as const;
export type PredictionBucket = (typeof PREDICTION_BUCKETS)[number];

export const PREDICTION_POINTS = {
  EXACT: 10,
  ADJACENT: 3,
  MISS: 0,
} as const;

export const MAX_OVERS_T20 = 20;
export const MAX_WICKETS = 10;
export const DEMO_MATCH_ID = "demo";

export const SIMULATION_DISCLAIMER =
  "Simulated match data — not an actual live fixture.";

export const CHAT_RATE_LIMIT = {
  MAX_MESSAGES: 5,
  WINDOW_MS: 10_000,
} as const;

export const DEFAULT_ROSTERS = {
  IND: {
    name: "India",
    shortName: "IND",
    color: "#38D9F5",
    players: [
      { name: "R. Sharma", role: "batter" },
      { name: "V. Kohli", role: "batter" },
      { name: "S. Yadav", role: "batter" },
      { name: "R. Pant", role: "wicketkeeper" },
      { name: "H. Pandya", role: "allrounder" },
      { name: "R. Jadeja", role: "allrounder" },
      { name: "A. Patel", role: "allrounder" },
      { name: "K. Yadav", role: "bowler" },
      { name: "J. Bumrah", role: "bowler" },
      { name: "M. Shami", role: "bowler" },
      { name: "A. Singh", role: "bowler" },
    ],
  },
  AUS: {
    name: "Australia",
    shortName: "AUS",
    color: "#C7F464",
    players: [
      { name: "T. Head", role: "batter" },
      { name: "M. Marsh", role: "allrounder" },
      { name: "S. Smith", role: "batter" },
      { name: "G. Maxwell", role: "allrounder" },
      { name: "M. Stoinis", role: "allrounder" },
      { name: "J. Inglis", role: "wicketkeeper" },
      { name: "T. David", role: "batter" },
      { name: "P. Cummins", role: "bowler" },
      { name: "M. Starc", role: "bowler" },
      { name: "A. Zampa", role: "bowler" },
      { name: "J. Hazlewood", role: "bowler" },
    ],
  },
} as const;

export const WICKET_TYPES = [
  "caught",
  "bowled",
  "lbw",
  "run out",
  "stumped",
] as const;

export type WicketType = (typeof WICKET_TYPES)[number];
