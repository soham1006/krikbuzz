import { Router } from "express";
import { z } from "zod";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { getUserById, loginUser, signupUser } from "./service.js";
import { prisma } from "../db/prisma.js";

export const authRouter = Router();

const signupSchema = z.object({
  email: z.string().email("Valid email is required").max(255),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(60),
});

const loginSchema = z.object({
  email: z.string().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

authRouter.post(
  "/signup",
  asyncHandler(async (req, res) => {
    const parsed = signupSchema.parse(req.body);
    res.status(201).json(await signupUser(parsed));
  })
);

authRouter.post(
  "/login",
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.parse(req.body);
    res.status(200).json(await loginUser(parsed));
  })
);

authRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = await getUserById(req.user!.id);
    if (!user) throw new HttpError(404, "User not found", "NOT_FOUND");
    const predictions = await prisma.prediction.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    const scored = predictions.filter((p) => p.scored);
    const totalPoints = scored.reduce((sum, p) => sum + (p.points ?? 0), 0);
    const exactCount = scored.filter((p) => p.points === 10).length;
    const chatCount = await prisma.chatMessage.count({ where: { userId: user.id } });
    res.json({
      user,
      stats: {
        totalPredictions: predictions.length,
        scoredPredictions: scored.length,
        exactPredictions: exactCount,
        totalPoints,
        accuracy: scored.length > 0 ? Math.round((exactCount / scored.length) * 100) : 0,
        chatMessages: chatCount,
      },
      recentPredictions: predictions,
    });
  })
);
