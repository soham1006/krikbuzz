import { describe, expect, it } from "vitest";
import { getBucketForRuns, scorePredictionBucket } from "@krikbuzz/shared";
import { buildLeaderboardEntries } from "../src/predictions/service.js";

describe("Prediction Engine Scoring & Leaderboard", () => {
  it("maps actual over runs to the correct bucket", () => {
    expect(getBucketForRuns(0)).toBe("0-5");
    expect(getBucketForRuns(5)).toBe("0-5");
    expect(getBucketForRuns(6)).toBe("6-10");
    expect(getBucketForRuns(10)).toBe("6-10");
    expect(getBucketForRuns(11)).toBe("11+");
    expect(getBucketForRuns(24)).toBe("11+");
  });

  it("awards 10 points for exact bucket, 3 for adjacent, and 0 for miss", () => {
    expect(scorePredictionBucket("6-10", 8)).toEqual({ points: 10, actualBucket: "6-10", outcome: "exact" });
    expect(scorePredictionBucket("0-5", 7)).toEqual({ points: 3, actualBucket: "6-10", outcome: "adjacent" });
    expect(scorePredictionBucket("11+", 9)).toEqual({ points: 3, actualBucket: "6-10", outcome: "adjacent" });
    expect(scorePredictionBucket("0-5", 14)).toEqual({ points: 0, actualBucket: "11+", outcome: "miss" });
    expect(scorePredictionBucket("11+", 3)).toEqual({ points: 0, actualBucket: "0-5", outcome: "miss" });
  });

  it("ranks leaderboard users by total points, then exact hits, then accuracy", () => {
    const entries = buildLeaderboardEntries([
      { userId: "u1", userName: "Aarav", scored: true, points: 10 },
      { userId: "u1", userName: "Aarav", scored: true, points: 3 },
      { userId: "u2", userName: "Maya", scored: true, points: 10 },
      { userId: "u2", userName: "Maya", scored: true, points: 10 },
      { userId: "u3", userName: "Liam", scored: true, points: 0 },
      { userId: "u3", userName: "Liam", scored: false, points: null },
    ]);
    expect(entries.map((e) => [e.rank, e.name, e.totalPoints, e.accuracy])).toEqual([
      [1, "Maya", 20, 100],
      [2, "Aarav", 13, 50],
      [3, "Liam", 0, 0],
    ]);
  });
});
