import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import http from "http";

import authRoutes from "./routes/auth.js";
import matchRoutes from "./routes/matches.js";

import { pool } from "./config/db.js";

import { attachWebSocket } from "./services/live.js";

import {
  ensureDemoMatch,
  startSimulator
} from "./services/simulator.js";

import { scheduleUpcomingMatches } from "./services/scheduler.js";

import { generateDailyMatches } from "./services/dailyMatchGenerator.js";

dotenv.config();

const app = express();

app.use(cors({ origin: true }));

app.use(express.json({ limit: "1mb" }));

// Health API
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok"
  });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);

// HTTP server
const server = http.createServer(app);

// WebSocket
attachWebSocket(server);

const port = process.env.PORT || 5000;

try {
  // Check database connection
  await pool.query("SELECT 1");

  console.log("MySQL connected successfully.");

  // Create demo match
  await ensureDemoMatch();

  // Generate today's matches
  await generateDailyMatches();

  // Schedule upcoming matches
  await scheduleUpcomingMatches();

  server.listen(port, "0.0.0.0", () => {
    console.log(`Krikbuzz API running at http://localhost:${port}`);

    // Check automatic match generation and scheduling every minute.
    setInterval(async () => {
      try {
        await generateDailyMatches();

        await scheduleUpcomingMatches();

      } catch (error) {
        console.error(
          "Automatic scheduling error:",
          error.message
        );
      }
    }, 60000);

    // Start the cricket simulator
    startSimulator();

    console.log("Automatic daily match generation enabled.");
    console.log("Automatic match scheduler started.");
    console.log("Cricket simulator started.");
  });

} catch (error) {
  console.error("Database startup failed:", error.message);

  process.exit(1);
}