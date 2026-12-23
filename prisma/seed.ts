import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  DEFAULT_ROSTERS,
  DEMO_MATCH_ID,
  MAX_OVERS_T20,
  scorePredictionBucket,
  type PredictionBucket,
} from "../packages/shared/dist/index.js";

const prisma = new PrismaClient();

async function seed() {
  console.log("Seeding Krikbuzz Live database...");

  const adminEmail = (process.env.ADMIN_EMAIL || "admin@krikbuzz.live").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "ChangeMeAdmin123!";
  const adminName = process.env.ADMIN_NAME || "Krikbuzz Admin";

  const adminHash = await bcrypt.hash(adminPassword, 10);
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: { name: adminName, role: "admin" },
    create: { email: adminEmail, passwordHash: adminHash, name: adminName, role: "admin" },
  });

  const fanSeeds = [
    { email: "aarav.sharma@example.com", name: "Aarav Sharma" },
    { email: "priya.nair@example.com", name: "Priya Nair" },
    { email: "liam.oconnor@example.com", name: "Liam O'Connor" },
    { email: "maya.patel@example.com", name: "Maya Patel" },
    { email: "rohan.verma@example.com", name: "Rohan Verma" },
  ];
  const demoFanHash = await bcrypt.hash("FanPass123!", 10);
  const fans = [];
  for (const f of fanSeeds) {
    const user = await prisma.user.upsert({
      where: { email: f.email },
      update: { name: f.name },
      create: { email: f.email, passwordHash: demoFanHash, name: f.name, role: "fan" },
    });
    fans.push(user);
  }

  const match = await prisma.match.upsert({
    where: { id: DEMO_MATCH_ID },
    update: {},
    create: {
      id: DEMO_MATCH_ID,
      title: "India vs Australia (Demo Simulation)",
      series: "Demo Simulation — T20 Showcase",
      venue: "Melbourne Cricket Ground",
      format: "T20",
      maxOvers: MAX_OVERS_T20,
      teamA: DEFAULT_ROSTERS.IND.name,
      teamAShort: DEFAULT_ROSTERS.IND.shortName,
      teamAColor: DEFAULT_ROSTERS.IND.color,
      teamB: DEFAULT_ROSTERS.AUS.name,
      teamBShort: DEFAULT_ROSTERS.AUS.shortName,
      teamBColor: DEFAULT_ROSTERS.AUS.color,
      status: "live",
      source: "simulator",
      isInternational: false,
      hasBallByBall: true,
      lastSeq: 0,
      cycle: 0,
      cycleStartSeq: 0,
    },
  });

  for (const team of [DEFAULT_ROSTERS.IND, DEFAULT_ROSTERS.AUS]) {
    for (let i = 0; i < team.players.length; i++) {
      const p = team.players[i];
      await prisma.player.upsert({
        where: { matchId_teamShort_name: { matchId: match.id, teamShort: team.shortName, name: p.name } },
        update: { role: p.role, order: i },
        create: { matchId: match.id, teamShort: team.shortName, name: p.name, role: p.role, order: i },
      });
    }
  }

  const existingBalls = await prisma.ball.count({ where: { matchId: match.id } });
  if (existingBalls === 0) {
    const now = Date.now();
    const openingDeliveries = [
      { seq: 1, innings: 1, over: 1, ball: 1, legalBallInOver: 1, battingTeam: "IND", bowlingTeam: "AUS", batter: "R. Sharma", nonStriker: "V. Kohli", bowler: "T. David", runs: 0, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, commentary: "Good length outside off, R. Sharma defends solidly back to the bowler." },
      { seq: 2, innings: 1, over: 1, ball: 2, legalBallInOver: 2, battingTeam: "IND", bowlingTeam: "AUS", batter: "R. Sharma", nonStriker: "V. Kohli", bowler: "T. David", runs: 4, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, commentary: "FOUR! Crisp drive through extra cover by R. Sharma to get off the mark in style." },
      { seq: 3, innings: 1, over: 1, ball: 3, legalBallInOver: 3, battingTeam: "IND", bowlingTeam: "AUS", batter: "R. Sharma", nonStriker: "V. Kohli", bowler: "T. David", runs: 1, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, commentary: "Tucked into the leg side for a quick single. V. Kohli takes strike." },
      { seq: 4, innings: 1, over: 1, ball: 4, legalBallInOver: 4, battingTeam: "IND", bowlingTeam: "AUS", batter: "V. Kohli", nonStriker: "R. Sharma", bowler: "T. David", runs: 2, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, commentary: "Punched into the gap at deep point, easy two for V. Kohli." },
      { seq: 5, innings: 1, over: 1, ball: 5, legalBallInOver: 5, battingTeam: "IND", bowlingTeam: "AUS", batter: "V. Kohli", nonStriker: "R. Sharma", bowler: "T. David", runs: 0, extras: 1, extrasType: "wide", isLegal: false, isWicket: false, wicketType: null, dismissedBatter: null, commentary: "Wide down the leg side from T. David, one extra added to the total." },
      { seq: 6, innings: 1, over: 1, ball: 5, legalBallInOver: 5, battingTeam: "IND", bowlingTeam: "AUS", batter: "V. Kohli", nonStriker: "R. Sharma", bowler: "T. David", runs: 1, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, commentary: "Guided neatly to third man for a single." },
      { seq: 7, innings: 1, over: 1, ball: 6, legalBallInOver: 6, battingTeam: "IND", bowlingTeam: "AUS", batter: "R. Sharma", nonStriker: "V. Kohli", bowler: "T. David", runs: 0, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, commentary: "Dot ball to close the opening over. IND move to 9/0." },
      { seq: 8, innings: 1, over: 2, ball: 1, legalBallInOver: 1, battingTeam: "IND", bowlingTeam: "AUS", batter: "V. Kohli", nonStriker: "R. Sharma", bowler: "P. Cummins", runs: 4, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, commentary: "FOUR! Classic cover drive off P. Cummins, races across the MCG turf." },
      { seq: 9, innings: 1, over: 2, ball: 2, legalBallInOver: 2, battingTeam: "IND", bowlingTeam: "AUS", batter: "V. Kohli", nonStriker: "R. Sharma", bowler: "P. Cummins", runs: 6, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, commentary: "SIX! Picked up off the hip and deposited high over square leg!" },
      { seq: 10, innings: 1, over: 2, ball: 3, legalBallInOver: 3, battingTeam: "IND", bowlingTeam: "AUS", batter: "V. Kohli", nonStriker: "R. Sharma", bowler: "P. Cummins", runs: 1, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, commentary: "Smart rotation to mid-on after the big hit." },
      { seq: 11, innings: 1, over: 2, ball: 4, legalBallInOver: 4, battingTeam: "IND", bowlingTeam: "AUS", batter: "R. Sharma", nonStriker: "V. Kohli", bowler: "P. Cummins", runs: 0, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, commentary: "Sharp bounce from P. Cummins, safely left alone outside off." },
      { seq: 12, innings: 1, over: 2, ball: 5, legalBallInOver: 5, battingTeam: "IND", bowlingTeam: "AUS", batter: "R. Sharma", nonStriker: "V. Kohli", bowler: "P. Cummins", runs: 1, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, commentary: "Dropped into the off side for a brisk single." },
      { seq: 13, innings: 1, over: 2, ball: 6, legalBallInOver: 6, battingTeam: "IND", bowlingTeam: "AUS", batter: "V. Kohli", nonStriker: "R. Sharma", bowler: "P. Cummins", runs: 0, extras: 0, extrasType: "none", isLegal: true, isWicket: false, wicketType: null, dismissedBatter: null, commentary: "End of over 2. 12 runs from the over, India off to a brisk start." },
    ];

    for (const d of openingDeliveries) {
      const ball = await prisma.ball.create({
        data: {
          matchId: match.id,
          seq: d.seq,
          innings: d.innings,
          over: d.over,
          ball: d.ball,
          legalBallInOver: d.legalBallInOver,
          battingTeam: d.battingTeam,
          bowlingTeam: d.bowlingTeam,
          batter: d.batter,
          nonStriker: d.nonStriker,
          bowler: d.bowler,
          runs: d.runs,
          extras: d.extras,
          extrasType: d.extrasType,
          totalRuns: d.runs + d.extras,
          isLegal: d.isLegal,
          isWicket: d.isWicket,
          wicketType: d.wicketType,
          dismissedBatter: d.dismissedBatter,
          timestamp: new Date(now - (openingDeliveries.length - d.seq) * 3500),
        },
      });
      await prisma.commentary.create({
        data: { matchId: match.id, ballId: ball.id, seq: d.seq, text: d.commentary, source: "fallback", model: "seed" },
      });
    }

    await prisma.match.update({ where: { id: match.id }, data: { lastSeq: openingDeliveries.length } });

    const seedPredictions: Array<{ fanIdx: number; over: number; actual: number; bucket: PredictionBucket }> = [
      { fanIdx: 0, over: 1, actual: 9, bucket: "6-10" },
      { fanIdx: 0, over: 2, actual: 12, bucket: "11+" },
      { fanIdx: 1, over: 1, actual: 9, bucket: "6-10" },
      { fanIdx: 1, over: 2, actual: 12, bucket: "6-10" },
      { fanIdx: 2, over: 1, actual: 9, bucket: "0-5" },
      { fanIdx: 2, over: 2, actual: 12, bucket: "11+" },
      { fanIdx: 3, over: 1, actual: 9, bucket: "6-10" },
      { fanIdx: 3, over: 2, actual: 12, bucket: "0-5" },
      { fanIdx: 4, over: 1, actual: 9, bucket: "11+" },
      { fanIdx: 4, over: 2, actual: 12, bucket: "6-10" },
    ];
    for (const sp of seedPredictions) {
      const scored = scorePredictionBucket(sp.bucket, sp.actual);
      await prisma.prediction.upsert({
        where: { userId_matchId_innings_over: { userId: fans[sp.fanIdx].id, matchId: match.id, innings: 1, over: sp.over } },
        update: {},
        create: {
          userId: fans[sp.fanIdx].id,
          matchId: match.id,
          innings: 1,
          over: sp.over,
          bucket: sp.bucket,
          actualRuns: sp.actual,
          actualBucket: scored.actualBucket,
          points: scored.points,
          scored: true,
        },
      });
    }

    const existingChat = await prisma.chatMessage.count({ where: { matchId: match.id } });
    if (existingChat === 0) {
      await prisma.chatMessage.createMany({
        data: [
          { matchId: match.id, userId: fans[0].id, userName: fans[0].name, userRole: "fan", text: "Electric atmosphere at the MCG! That pull shot for six was pure timing." },
          { matchId: match.id, userId: fans[1].id, userName: fans[1].name, userRole: "fan", text: "Backing 11+ runs for over 3 if Kohli keeps rotating strike cleanly." },
          { matchId: match.id, userId: fans[2].id, userName: fans[2].name, userRole: "fan", text: "Cummins still looks dangerous on this length. Crucial next two overs!" },
        ],
      });
    }
  }

  console.log("Seed complete.");
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
