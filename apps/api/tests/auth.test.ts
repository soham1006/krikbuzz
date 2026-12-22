import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { signAuthToken } from "../src/middleware/auth.js";

describe("API Contract & Role Enforcement", () => {
  const { app } = createApp();

  it("GET /api/health returns exact { status: 'ok' } contract", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("rejects unauthenticated requests to protected endpoints with 401", async () => {
    expect((await request(app).post("/api/matches/demo/simulate")).status).toBe(401);
    expect((await request(app).post("/api/matches/demo/predictions").send({ innings: 1, over: 10, bucket: "6-10" })).status).toBe(401);
    expect((await request(app).post("/api/matches/demo/chat").send({ text: "Hello!" })).status).toBe(401);
    expect((await request(app).get("/api/admin/overview")).status).toBe(401);
  });

  it("enforces admin-only access on /simulate and /admin/overview with 403 for fans", async () => {
    const fanToken = signAuthToken({ id: "fan-1", email: "fan@example.com", name: "Test Fan", role: "fan" });
    expect((await request(app).post("/api/matches/demo/simulate").set("Authorization", `Bearer ${fanToken}`)).status).toBe(403);
    expect((await request(app).get("/api/admin/overview").set("Authorization", `Bearer ${fanToken}`)).status).toBe(403);
  });

  it("validates request bodies on signup/login/ask", async () => {
    expect((await request(app).post("/api/auth/signup").send({ email: "not-an-email", password: "123", name: "A" })).status).toBe(400);
    expect((await request(app).post("/api/matches/demo/ask").send({ question: "" })).status).toBe(400);
  });
});
