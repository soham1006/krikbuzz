import { Router } from "express";
import { z } from "zod";
import { PREDICTION_BUCKETS } from "@krikbuzz/shared";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { getMatchLeaderboard, getUserPredictions, submitPrediction } from "./service.js";

export const predictionsRouter = Router({ mergeParams: true });

const createPredictionSchema = z.object({
  innings: z.coerce.number().int().min(1),
  over: z.coerce.number().int().min(1),
  bucket: z.enum(PREDICTION_BUCKETS),
});

predictionsRouter.post(
  "/predictions",
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = createPredictionSchema.parse(req.body);
    const prediction = await submitPrediction({ userId: req.user!.id, matchId: req.params.id, ...parsed });
    res.status(201).json({ prediction });
  })
);

predictionsRouter.get(
  "/predictions/me",
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    res.json({ predictions: await getUserPredictions(req.params.id, req.user!.id) });
  })
);

predictionsRouter.get(
  "/leaderboard",
  asyncHandler(async (req, res) => {
    res.json({ leaderboard: await getMatchLeaderboard(req.params.id) });
  })
);
