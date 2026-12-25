import { Router } from "express";
import { pool } from "../config/db.js";
import { auth, allowRoles } from "../middleware/auth.js";
import { simulateBall } from "../services/simulator.js";
import { scheduleUpcomingMatches } from "../services/scheduler.js";
import { answerMatchQuestion } from "../services/aiMatchAnswer.js";
const router = Router();

router.get("/", async (_req,res) => {
  const [rows] = await pool.query("SELECT * FROM matches ORDER BY created_at DESC");
  res.json({ matches: rows });
});
router.get("/:id/balls", async (req,res) => {
  const since = Math.max(0, Number(req.query.since || 0));
  const [rows] = await pool.query(
    "SELECT seq, innings, over_number, ball_number, batting_team, runs, wicket, extras, legal, commentary, created_at FROM balls WHERE match_id=? AND seq>? ORDER BY seq",
    [req.params.id, since]);
  res.json({ balls: rows });
});
router.post("/:id/simulate", auth(), allowRoles("admin"), async (req,res) => {
  try { res.status(201).json({ ball: await simulateBall(req.params.id) }); }
  catch(e) { res.status(404).json({ message: e.message }); }
});
router.get("/:id/leaderboard", async (req, res) => {
  try {
    const [leaderboard] = await pool.query(
      `SELECT
          u.id,
          u.name,
          COUNT(p.id) AS predictions_count,
          COALESCE(SUM(p.points), 0) AS points
       FROM predictions p
       JOIN users u ON u.id = p.user_id
       WHERE p.match_id = ?
       GROUP BY u.id, u.name
       ORDER BY points DESC, predictions_count DESC, u.name ASC`,
      [req.params.id]
    );

    res.json({ leaderboard });
  } catch (error) {
    console.error("Leaderboard error:", error);
    res.status(500).json({
      message: "Could not load leaderboard"
    });
  }
});
// ADMIN: Create a match and automatically schedule it
router.post("/", auth(), allowRoles("admin"), async (req, res) => {
  try {
    const { title, team_a, team_b, match_format } = req.body;

    // Validate required fields
    if (!title || !team_a || !team_b || !match_format) {
      return res.status(400).json({
        message: "Title, both teams and match format are required"
      });
    }

    if (team_a === team_b) {
      return res.status(400).json({
        message: "Both teams cannot be the same"
      });
    }

    const format = String(match_format).toUpperCase();

    if (!["T20", "ODI", "TEST"].includes(format)) {
      return res.status(400).json({
        message: "Match format must be T20, ODI or TEST"
      });
    }

    const matchId = `match_${Date.now()}`;

    // Create match without a manually assigned schedule
    await pool.query(
      `INSERT INTO matches
       (id, title, team_a, team_b, match_format, status, innings, scheduled_at)
       VALUES (?, ?, ?, ?, ?, 'UPCOMING', 1, NULL)`,
      [
        matchId,
        title.trim(),
        team_a.trim().toUpperCase(),
        team_b.trim().toUpperCase(),
        format
      ]
    );

    // Automatically calculate its schedule
    await scheduleUpcomingMatches();

    // Retrieve the newly scheduled match
    const [[match]] = await pool.query(
      "SELECT * FROM matches WHERE id = ?",
      [matchId]
    );

    res.status(201).json({
      message: "Match created and automatically scheduled!",
      match
    });

  } catch (error) {
    console.error("Create match error:", error);

    res.status(500).json({
      message: "Unable to create and schedule match"
    });
  }
});
router.post("/:id/predictions", auth(), async (req, res) => {
  try {
    const { innings, over, bucket } = req.body;

    const inningsNumber = Number(innings);
    const overNumber = Number(over);
    const bucketNumber = Number(bucket);
    // Get match format
const [[match]] = await pool.query(
  "SELECT match_format FROM matches WHERE id = ?",
  [req.params.id]
);

if (!match) {
  return res.status(404).json({
    message: "Match not found"
  });
}

// Maximum overs based on match format
const maxOvers = {
  T20: 20,
  ODI: 50,
  TEST: null
}[match.match_format];

// Validate prediction values
if (
  !Number.isInteger(inningsNumber) ||
  inningsNumber < 1 ||
  !Number.isInteger(overNumber) ||
  overNumber < 1 ||
  (maxOvers !== null && overNumber > maxOvers) ||
  ![0, 1, 2].includes(bucketNumber)
) {
  return res.status(400).json({
    message: "Invalid prediction values. Check innings, over and bucket."
  });
}

    if (
      !Number.isInteger(inningsNumber) ||
      inningsNumber < 1 ||
      !Number.isInteger(overNumber) ||
      overNumber < 1 ||
      ![0, 1, 2].includes(bucketNumber)
    ) {
      return res.status(400).json({
        message: "Invalid prediction values"
      });
    }

    const [[state]] = await pool.query(
      `SELECT COUNT(*) AS legal_count
       FROM balls
       WHERE match_id = ? AND innings = ? AND legal = 1`,
      [req.params.id, inningsNumber]
    );

    const legalCount = Number(state.legal_count);

    // An over becomes locked as soon as its first legal ball starts.
    const lockedThroughOver = Math.ceil(legalCount / 6);

    if (overNumber <= lockedThroughOver) {
      return res.status(409).json({
        message: `Over ${overNumber} has already started. Select a future over.`
      });
    }

    await pool.query(
      `INSERT INTO predictions
       (user_id, match_id, innings, over_number, bucket)
       VALUES (?, ?, ?, ?, ?)`,
      [
        req.user.id,
        req.params.id,
        inningsNumber,
        overNumber,
        bucketNumber
      ]
    );

    res.status(201).json({
      message: `Prediction saved for Over ${overNumber}!`
    });

  } catch (e) {
    if (e.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "You already predicted this over."
      });
    }

    console.error("Prediction error:", e);

    res.status(500).json({
      message: "Could not save prediction"
    });
  }
});
router.post("/:id/chat", auth(), async (req,res) => {
  const text = String(req.body.text || "").trim();
  if (!text || text.length > 500) return res.status(400).json({ message: "Message must be 1-500 characters" });
  const [recent] = await pool.query("SELECT COUNT(*) AS n FROM chat_messages WHERE user_id=? AND created_at > NOW() - INTERVAL 10 SECOND", [req.user.id]);
  if (Number(recent[0].n) >= 5) return res.status(429).json({ message: "Rate limit: maximum 5 messages per 10 seconds" });
  if (/\b(kill yourself|threaten|racial slur)\b/i.test(text))
    return res.status(422).json({ message: "Message blocked by moderation" });
  const [result] = await pool.query("INSERT INTO chat_messages(match_id,user_id,text) VALUES(?,?,?)", [req.params.id, req.user.id, text]);
  res.status(201).json({ message: { id: result.insertId, name: req.user.name, text } });
});
router.get("/:id/chat", async (req,res) => {
  const [rows] = await pool.query(
    "SELECT c.id,c.text,c.created_at,u.name FROM chat_messages c JOIN users u ON u.id=c.user_id WHERE c.match_id=? ORDER BY c.id DESC LIMIT 50",
    [req.params.id]);
  res.json({ messages: rows.reverse() });
});
router.post("/:id/ask", async (req, res) => {
  try {
    const question = String(req.body.question || "").trim();

    if (!question || question.length > 500) {
      return res.status(400).json({
        message: "Question must contain 1-500 characters"
      });
    }

    // Get match information
    const [[match]] = await pool.query(
      `SELECT id, title, team_a, team_b,
              match_format, status, innings
       FROM matches
       WHERE id = ?`,
      [req.params.id]
    );

    if (!match) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    // Get innings-wise score
    const [inningsScores] = await pool.query(
      `SELECT
          innings,
          batting_team,
          COALESCE(SUM(runs + extras), 0) AS total_runs,
          COALESCE(SUM(wicket), 0) AS wickets,
          SUM(CASE WHEN legal = 1 THEN 1 ELSE 0 END) AS legal_balls
       FROM balls
       WHERE match_id = ?
       GROUP BY innings, batting_team
       ORDER BY innings`,
      [req.params.id]
    );

    // Get top run scorers
    const [topScorers] = await pool.query(
      `SELECT
          p.player_name,
          s.innings,
          s.runs_scored,
          s.balls_faced,
          s.fours,
          s.sixes
       FROM player_match_stats s
       JOIN players p ON p.id = s.player_id
       WHERE s.match_id = ?
       ORDER BY s.runs_scored DESC
       LIMIT 5`,
      [req.params.id]
    );

    // Get recent deliveries
    const [recentBalls] = await pool.query(
      `SELECT innings, over_number, ball_number,
              batting_team, runs, extras, wicket, commentary
       FROM balls
       WHERE match_id = ?
       ORDER BY seq DESC
       LIMIT 12`,
      [req.params.id]
    );

    // Prepare match context for Gemini
    const matchContext = {
      match,
      inningsScores: inningsScores.map(row => ({
        ...row,
        total_runs: Number(row.total_runs),
        wickets: Number(row.wickets),
        legal_balls: Number(row.legal_balls),
        overs: `${Math.floor(Number(row.legal_balls) / 6)}.${Number(row.legal_balls) % 6}`
      })),
      topScorers,
      recentBalls: recentBalls.reverse()
    };

    const answer = await answerMatchQuestion(
      question,
      matchContext
    );

    res.json({
      matchId: match.id,
      question,
      answer
    });

  } catch (error) {
    console.error("Ask Match AI error:", error);

    res.status(500).json({
      message: "Unable to answer your question right now"
    });
  }
});
export default router;
