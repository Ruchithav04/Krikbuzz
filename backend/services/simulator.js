import { pool } from "../config/db.js";
import { broadcastBall } from "./live.js";

import { generateCommentary } from "./aiCommentary.js";
// ==========================================
// MATCH CONFIGURATION
// ==========================================

const FORMAT_OVERS = {
  T20: 20,
  ODI: 50,
  TEST: null
};

const BOWLER_MAX_OVERS = {
  T20: 4,
  ODI: 10,
  TEST: 100
};

const MAX_WICKETS = 10;
const INNINGS_BREAK_SECONDS = 30;
const SIMULATOR_INTERVAL = 3000;

const OUTCOMES = [
  { runs: 0, extras: 0, wicket: 0, legal: true, type: "normal" },
  { runs: 1, extras: 0, wicket: 0, legal: true, type: "normal" },
  { runs: 2, extras: 0, wicket: 0, legal: true, type: "normal" },
  { runs: 3, extras: 0, wicket: 0, legal: true, type: "normal" },
  { runs: 4, extras: 0, wicket: 0, legal: true, type: "normal" },
  { runs: 6, extras: 0, wicket: 0, legal: true, type: "normal" },
  { runs: 0, extras: 0, wicket: 1, legal: true, type: "wicket" },
  { runs: 0, extras: 1, wicket: 0, legal: false, type: "wide" },
  { runs: 0, extras: 1, wicket: 0, legal: false, type: "noball" }
];

let simulatorStarted = false;
let simulatorRunning = false;
let simulatorTimer = null;

// ==========================================
// GENERAL HELPERS
// ==========================================

function getMaxOvers(format) {
  return FORMAT_OVERS[format] ?? 20;
}

function getInningsCount(format) {
  return format === "TEST" ? 4 : 2;
}

function getBattingTeam(match, innings) {
  return innings % 2 === 1
    ? match.team_a
    : match.team_b;
}

function getBowlingTeam(match, innings) {
  return innings % 2 === 1
    ? match.team_b
    : match.team_a;
}

function getCommentary(outcome) {
  if (outcome.wicket) {
    return "WICKET! The batter is dismissed!";
  }

  if (outcome.type === "wide") {
    return "WIDE! One extra run.";
  }

  if (outcome.type === "noball") {
    return "NO BALL! One extra run.";
  }

  if (outcome.runs === 6) {
    return "SIX! Amazing shot!";
  }

  if (outcome.runs === 4) {
    return "FOUR! Beautiful boundary!";
  }

  return `${outcome.runs} run${outcome.runs === 1 ? "" : "s"} taken.`;
}

// ==========================================
// PLAYER HELPERS
// ==========================================

async function getTeamPlayers(conn, teamCode) {
  const [players] = await conn.query(
    `SELECT id, team_code, player_name, role,
            is_captain, is_wicketkeeper
     FROM players
     WHERE team_code = ?
     ORDER BY is_captain DESC, id ASC`,
    [teamCode]
  );

  if (players.length !== 11) {
    throw new Error(
      `${teamCode} must have 11 players. Found ${players.length}.`
    );
  }

  return players;
}

async function initializePlayerStats(
  conn,
  matchId,
  innings,
  players
) {
  for (const player of players) {
    await conn.query(
      `INSERT IGNORE INTO player_match_stats
       (match_id, innings, player_id)
       VALUES (?, ?, ?)`,
      [matchId, innings, player.id]
    );
  }
}

async function getDismissedPlayers(
  conn,
  matchId,
  innings
) {
  const [rows] = await conn.query(
    `SELECT striker_id
     FROM balls
     WHERE match_id = ?
       AND innings = ?
       AND wicket = 1`,
    [matchId, innings]
  );

  return rows.map(row => Number(row.striker_id));
}

async function getPlayerStats(
  conn,
  matchId,
  innings,
  playerId
) {
  const [rows] = await conn.query(
    `SELECT *
     FROM player_match_stats
     WHERE match_id = ?
       AND innings = ?
       AND player_id = ?
     LIMIT 1`,
    [matchId, innings, playerId]
  );

  return rows[0] || null;
}

// ==========================================
// BATTING STATISTICS
// ==========================================

async function updateBattingStats(
  conn,
  matchId,
  innings,
  striker,
  outcome
) {
  const ballsFaced =
    outcome.type === "wide" ? 0 : 1;

  await conn.query(
    `UPDATE player_match_stats
     SET runs_scored = COALESCE(runs_scored, 0) + ?,
         balls_faced = COALESCE(balls_faced, 0) + ?,
         fours = COALESCE(fours, 0) + ?,
         sixes = COALESCE(sixes, 0) + ?
     WHERE match_id = ?
       AND innings = ?
       AND player_id = ?`,
    [
      outcome.runs,
      ballsFaced,
      outcome.runs === 4 ? 1 : 0,
      outcome.runs === 6 ? 1 : 0,
      matchId,
      innings,
      striker
    ]
  );
}

// ==========================================
// BOWLING STATISTICS
// ==========================================

async function updateBowlingStats(
  conn,
  matchId,
  innings,
  bowler,
  outcome
) {
  // This simulator currently generates only wides,
  // no-balls and bowled dismissals.
  // All generated extras are charged to the bowler.

  const runsConceded =
    outcome.runs + outcome.extras;

  const ballsBowled =
    outcome.legal ? 1 : 0;

  // Only bowled dismissals are generated here.
  const bowlerWicket =
    outcome.type === "wicket" ? 1 : 0;

  await conn.query(
    `UPDATE player_match_stats
     SET runs_conceded =
           COALESCE(runs_conceded, 0) + ?,
         balls_bowled =
           COALESCE(balls_bowled, 0) + ?,
         wickets_taken =
           COALESCE(wickets_taken, 0) + ?
     WHERE match_id = ?
       AND innings = ?
       AND player_id = ?`,
    [
      runsConceded,
      ballsBowled,
      bowlerWicket,
      matchId,
      innings,
      bowler
    ]
  );
}

// ==========================================
// BOWLER SELECTION
// ==========================================

async function getPreviousOverBowler(
  conn,
  matchId,
  innings,
  overNumber
) {
  if (overNumber === 0) {
    return null;
  }

  const [rows] = await conn.query(
    `SELECT bowler_id
     FROM balls
     WHERE match_id = ?
       AND innings = ?
       AND over_number = ?
       AND legal = 1
     ORDER BY seq DESC
     LIMIT 1`,
    [
      matchId,
      innings,
      overNumber - 1
    ]
  );

  return rows.length
    ? Number(rows[0].bowler_id)
    : null;
}

async function chooseBowler(
  conn,
  matchId,
  innings,
  bowlingPlayers,
  previousBowler,
  format
) {
  const maxOvers =
    BOWLER_MAX_OVERS[format] || 4;

  const eligible = [];

  for (const player of bowlingPlayers) {
    if (
      previousBowler &&
      Number(player.id) === Number(previousBowler)
    ) {
      continue;
    }

    const stats = await getPlayerStats(
      conn,
      matchId,
      innings,
      player.id
    );

    const ballsBowled =
      Number(stats?.balls_bowled || 0);

    if (ballsBowled < maxOvers * 6) {
      eligible.push(player);
    }
  }

  if (!eligible.length) {
    throw new Error(
      "No eligible bowler available. Check bowling statistics."
    );
  }

  return eligible[
    Math.floor(Math.random() * eligible.length)
  ];
}

// ==========================================
// SCORE CALCULATION
// ==========================================

async function getInningsScore(
  conn,
  matchId,
  innings
) {
  const [[score]] = await conn.query(
    `SELECT
       COALESCE(SUM(runs + extras), 0) AS total_runs,
       COALESCE(SUM(wicket), 0) AS wickets,
       COUNT(CASE WHEN legal = 1 THEN 1 END) AS legal_balls
     FROM balls
     WHERE match_id = ?
       AND innings = ?`,
    [matchId, innings]
  );

  return {
    runs: Number(score.total_runs),
    wickets: Number(score.wickets),
    legalBalls: Number(score.legal_balls)
  };
}

async function getInningsTotals(
  conn,
  matchId
) {
  const [rows] = await conn.query(
    `SELECT
       innings,
       COALESCE(SUM(runs + extras), 0) AS total
     FROM balls
     WHERE match_id = ?
     GROUP BY innings`,
    [matchId]
  );

  const totals = {};

  rows.forEach(row => {
    totals[Number(row.innings)] =
      Number(row.total);
  });

  return totals;
}

// ==========================================
// MATCH RESULT
// ==========================================

async function calculateMatchResult(
  conn,
  match,
  format
) {
  const totals = await getInningsTotals(
    conn,
    match.id
  );

  const inningsCount = getInningsCount(format);

  if (format !== "TEST") {
    const first = totals[1] || 0;
    const second = totals[2] || 0;

    if (second > first) {
      return `${match.team_b} won by ${
        MAX_WICKETS -
        (await getInningsScore(conn, match.id, 2)).wickets
      } wickets`;
    }

    if (first > second) {
      return `${match.team_a} won by ${first - second} runs`;
    }

    return "Match tied";
  }

  const firstTeamTotal =
    (totals[1] || 0) + (totals[3] || 0);

  const secondTeamTotal =
    (totals[2] || 0) + (totals[4] || 0);

  if (firstTeamTotal > secondTeamTotal) {
    return `${match.team_a} won by ${
      firstTeamTotal - secondTeamTotal
    } runs`;
  }

  if (secondTeamTotal > firstTeamTotal) {
    return `${match.team_b} won the match`;
  }

  return "Match drawn";
}

// ==========================================
// DEMO MATCH
// ==========================================

export async function ensureDemoMatch() {
  await pool.query(
    `INSERT IGNORE INTO matches
     (id, title, team_a, team_b, status, innings, match_format)
     VALUES
     ('demo', 'Krikbuzz Live Demo', 'IND', 'AUS', 'LIVE', 1, 'T20')`
  );
}

// ==========================================
// FINISH INNINGS
// ==========================================

async function finishInnings(
  conn,
  match,
  innings,
  format
) {
  const totalInnings = getInningsCount(format);

  if (innings >= totalInnings) {
    const result = await calculateMatchResult(
      conn,
      match,
      format
    );

    await conn.query(
      `UPDATE matches
       SET status = 'COMPLETED',
           innings_break_until = NULL,
           current_striker = NULL,
           current_non_striker = NULL,
           current_bowler = NULL
       WHERE id = ?`,
      [match.id]
    );

    console.log(
      `MATCH COMPLETED: ${match.title} - ${result}`
    );

    return {
      type: "match_complete",
      result
    };
  }

  await conn.query(
    `UPDATE matches
     SET innings_break_until =
       DATE_ADD(NOW(), INTERVAL ? SECOND),
         current_striker = NULL,
         current_non_striker = NULL,
         current_bowler = NULL
     WHERE id = ?`,
    [INNINGS_BREAK_SECONDS, match.id]
  );

  return {
    type: "innings_complete",
    completedInnings: innings,
    nextInnings: innings + 1,
    breakDuration: INNINGS_BREAK_SECONDS
  };
}

// ==========================================
// CHASE TARGET
// ==========================================

async function getChaseTarget(
  conn,
  matchId,
  format,
  innings
) {
  const totals = await getInningsTotals(
    conn,
    matchId
  );

  if (format !== "TEST" && innings === 2) {
    return (totals[1] || 0) + 1;
  }

  if (format === "TEST" && innings === 4) {
    return (
      (totals[1] || 0) +
      (totals[3] || 0) -
      (totals[2] || 0) +
      1
    );
  }

  return null;
}
// ==========================================
// PREDICTION SCORING
// ==========================================

async function scoreCompletedOver(
  conn,
  matchId,
  innings,
  overNumber
) {
  // Calculate total runs in the completed over.
  // Simulator stores over_number starting from 0.

  const [[overResult]] = await conn.query(
    `SELECT
       COALESCE(SUM(runs + extras), 0) AS total_runs
     FROM balls
     WHERE match_id = ?
       AND innings = ?
       AND over_number = ?`,
    [matchId, innings, overNumber]
  );

  const actualRuns = Number(overResult.total_runs);

  // Convert actual runs into a prediction bucket.
  // 0 = 0-5 runs
  // 1 = 6-10 runs
  // 2 = 11+ runs

  const actualBucket =
    actualRuns <= 5 ? 0 :
    actualRuns <= 10 ? 1 : 2;

  // Predictions use one-based over numbers.
  const predictionOver = overNumber + 1;

  const [predictions] = await conn.query(
    `SELECT id, bucket
     FROM predictions
     WHERE match_id = ?
       AND innings = ?
       AND over_number = ?
     FOR UPDATE`,
    [matchId, innings, predictionOver]
  );

  for (const prediction of predictions) {
    const predictedBucket = Number(prediction.bucket);

    let points = 0;

    if (predictedBucket === actualBucket) {
      points = 10;
    } else if (
      Math.abs(predictedBucket - actualBucket) === 1
    ) {
      points = 3;
    }

    await conn.query(
      `UPDATE predictions
       SET points = ?
       WHERE id = ?`,
      [points, prediction.id]
    );

    console.log(
      `Prediction ${prediction.id}: Actual runs ${actualRuns}, Points ${points}`
    );
  }
}
// ==========================================
// SIMULATE ONE BALL
// ==========================================

export async function simulateBall(matchId = "demo") {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [[match]] = await conn.query(
      `SELECT *
       FROM matches
       WHERE id = ?
       FOR UPDATE`,
      [matchId]
    );

    if (!match || match.status !== "LIVE") {
      await conn.commit();
      return null;
    }


    const format = match.match_format || "T20";
    const innings = Number(match.innings);

    const maxOvers = getMaxOvers(format);

    // --------------------------------------
    // INNINGS BREAK
    // --------------------------------------

    if (match.innings_break_until) {
      const [[breakState]] = await conn.query(
        `SELECT
           TIMESTAMPDIFF(
             SECOND,
             NOW(),
             ?
           ) AS remaining`,
        [match.innings_break_until]
      );

      const remaining = Number(
        breakState.remaining
      );

      if (remaining > 0) {
        await conn.commit();

        return {
          type: "innings_break",
          remainingSeconds: remaining
        };
      }

      await conn.query(
        `UPDATE matches
         SET innings = innings + 1,
             innings_break_until = NULL,
             current_striker = NULL,
             current_non_striker = NULL,
             current_bowler = NULL
         WHERE id = ?`,
        [matchId]
      );

      await conn.commit();

      return {
        type: "innings_started",
        innings: innings + 1
      };
    }

    // --------------------------------------
    // LOAD PLAYERS
    // --------------------------------------

    const teamA = await getTeamPlayers(
      conn,
      match.team_a
    );

    const teamB = await getTeamPlayers(
      conn,
      match.team_b
    );

    const battingPlayers =
      innings % 2 === 1 ? teamA : teamB;

    const bowlingPlayers =
      innings % 2 === 1 ? teamB : teamA;

    await initializePlayerStats(
      conn,
      matchId,
      innings,
      battingPlayers
    );

    await initializePlayerStats(
      conn,
      matchId,
      innings,
      bowlingPlayers
    );

    // --------------------------------------
    // CURRENT SCORE
    // --------------------------------------

    const state = await getInningsScore(
      conn,
      matchId,
      innings
    );

    const {
      runs: totalRuns,
      wickets,
      legalBalls: legalCount
    } = state;

    const inningsFinished =
      wickets >= MAX_WICKETS ||
      (
        maxOvers !== null &&
        legalCount >= maxOvers * 6
      );

    if (inningsFinished) {
      const result = await finishInnings(
        conn,
        match,
        innings,
        format
      );

      await conn.commit();
      return result;
    }

    // --------------------------------------
    // BATTERS
    // --------------------------------------

    const dismissedPlayers =
      await getDismissedPlayers(
        conn,
        matchId,
        innings
      );

    let striker =
      Number(match.current_striker) || null;

    let nonStriker =
      Number(match.current_non_striker) || null;

    if (
      !striker ||
      !nonStriker ||
      dismissedPlayers.includes(striker) ||
      dismissedPlayers.includes(nonStriker)
    ) {
      const available = battingPlayers.filter(
        player =>
          !dismissedPlayers.includes(
            Number(player.id)
          )
      );

      if (available.length < 2) {
        const result = await finishInnings(
          conn,
          match,
          innings,
          format
        );

        await conn.commit();
        return result;
      }

      striker = Number(available[0].id);
      nonStriker = Number(available[1].id);
    }

    // --------------------------------------
    // OVER AND BALL NUMBER
    // --------------------------------------

    const overNumber = Math.floor(
      legalCount / 6
    );

    const ballNumber =
      (legalCount % 6) + 1;

    // --------------------------------------
    // BOWLER
    // --------------------------------------

    let bowler =
      Number(match.current_bowler) || null;

    if (ballNumber === 1 || !bowler) {
      const previousBowler =
        await getPreviousOverBowler(
          conn,
          matchId,
          innings,
          overNumber
        );

      const selected = await chooseBowler(
        conn,
        matchId,
        innings,
        bowlingPlayers,
        previousBowler,
        format
      );

      bowler = Number(selected.id);
    }

    // --------------------------------------
   // --------------------------------------
// GENERATE DELIVERY
// --------------------------------------

const outcome =
  OUTCOMES[
    Math.floor(
      Math.random() * OUTCOMES.length
    )
  ];

const [[last]] = await conn.query(
  `SELECT COALESCE(MAX(seq), 0) AS seq
   FROM balls
   WHERE match_id = ?`,
  [matchId]
);

const seq = Number(last.seq) + 1;

const battingTeam =
  getBattingTeam(match, innings);

const totalDeliveryRuns =
  outcome.runs + outcome.extras;

// Capture player names before strike rotation
const batterName = battingPlayers.find(
  player => Number(player.id) === Number(striker)
)?.player_name;

const bowlerName = bowlingPlayers.find(
  player => Number(player.id) === Number(bowler)
)?.player_name;

// Initial fallback commentary
let commentary = getCommentary(outcome);

    // --------------------------------------
    // SAVE BALL
    // --------------------------------------

    await conn.query(
      `INSERT INTO balls
       (
         match_id,
         seq,
         innings,
         over_number,
         ball_number,
         batting_team,
         runs,
         wicket,
         extras,
         legal,
         commentary,
         striker_id,
         non_striker_id,
         bowler_id,
         dismissal_type
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        matchId,
        seq,
        innings,
        overNumber,
        ballNumber,
        battingTeam,
        outcome.runs,
        outcome.wicket,
        outcome.extras,
        outcome.legal ? 1 : 0,
        commentary,
        striker,
        nonStriker,
        bowler,
        outcome.wicket ? "bowled" : null
      ]
    );

    // --------------------------------------
    // UPDATE STATISTICS
    // --------------------------------------

    await updateBattingStats(
      conn,
      matchId,
      innings,
      striker,
      outcome
    );

    await updateBowlingStats(
      conn,
      matchId,
      innings,
      bowler,
      outcome
    );

    // --------------------------------------
    // STRIKE ROTATION
    // --------------------------------------

    if (outcome.wicket) {
      const dismissed =
        await getDismissedPlayers(
          conn,
          matchId,
          innings
        );

      const nextBatter =
        battingPlayers.find(
          player =>
            Number(player.id) !== nonStriker &&
            !dismissed.includes(
              Number(player.id)
            )
        );

      striker = nextBatter
        ? Number(nextBatter.id)
        : null;

    } else {
      // Rotate for odd runs.
      if (totalDeliveryRuns % 2 === 1) {
        [striker, nonStriker] = [
          nonStriker,
          striker
        ];
      }
    }

    const updatedLegalBalls =
      legalCount +
      (outcome.legal ? 1 : 0);

    const updatedRuns =
      totalRuns + totalDeliveryRuns;

    const updatedWickets =
      wickets + outcome.wicket;

    // Swap strike at the end of a completed over.
    const overCompleted =
  outcome.legal &&
  updatedLegalBalls % 6 === 0;

if (overCompleted) {

  // Award prediction points for this completed over.
  await scoreCompletedOver(
    conn,
    matchId,
    innings,
    overNumber
  );

  [striker, nonStriker] = [
    nonStriker,
    striker
  ];

  bowler = null;
}

    // --------------------------------------
    // CHECK TARGET
    // --------------------------------------

    const target = await getChaseTarget(
      conn,
      matchId,
      format,
      innings
    );

    const targetReached =
      target !== null &&
      target > 0 &&
      updatedRuns >= target;

    // --------------------------------------
    // CHECK INNINGS END
    // --------------------------------------

    const inningsCompleted =
      updatedWickets >= MAX_WICKETS ||
      (
        maxOvers !== null &&
        updatedLegalBalls >= maxOvers * 6
      );

    const finalInnings =
      innings >= getInningsCount(format);

    const matchCompleted =
      targetReached ||
      (inningsCompleted && finalInnings);

    let matchResult = null;

    if (matchCompleted) {
      matchResult = await calculateMatchResult(
        conn,
        match,
        format
      );

      await conn.query(
        `UPDATE matches
         SET status = 'COMPLETED',
             innings_break_until = NULL,
             current_striker = NULL,
             current_non_striker = NULL,
             current_bowler = NULL
         WHERE id = ?`,
        [matchId]
      );

    } else if (inningsCompleted) {
      await conn.query(
        `UPDATE matches
         SET innings_break_until =
           DATE_ADD(NOW(), INTERVAL ? SECOND),
             current_striker = NULL,
             current_non_striker = NULL,
             current_bowler = NULL
         WHERE id = ?`,
        [INNINGS_BREAK_SECONDS, matchId]
      );

    } else {
      await conn.query(
        `UPDATE matches
         SET current_striker = ?,
             current_non_striker = ?,
             current_bowler = ?
         WHERE id = ?`,
        [
          striker,
          nonStriker,
          bowler,
          matchId
        ]
      );
    }

    await conn.commit();
// -// --------------------------------------
// SMART AI COMMENTARY
// --------------------------------------

const shouldUseAI =
  outcome.wicket === 1 ||
  outcome.runs === 4 ||
  outcome.runs === 6 ||
  overCompleted;

if (shouldUseAI) {
  const aiCommentary = await generateCommentary({
    match: match.title,
    format,
    battingTeam,
    bowlingTeam: getBowlingTeam(match, innings),
    innings,
    over: overNumber + 1,
    ball: ballNumber,
    runs: outcome.runs,
    extras: outcome.extras,
    wicket: outcome.wicket === 1,
    totalScore: updatedRuns,
    totalWickets: updatedWickets,
    overs: `${Math.floor(updatedLegalBalls / 6)}.${updatedLegalBalls % 6}`
  });

  if (aiCommentary) {
    commentary = aiCommentary;

    await pool.query(
      `UPDATE balls
       SET commentary = ?
       WHERE match_id = ? AND seq = ?`,
      [commentary, matchId, seq]
    );
  }
}
    // --------------------------------------
    // BROADCAST DELIVERY
    // --------------------------------------

    const ball = {
      type: "ball",
      seq,
      innings,
      over_number: overNumber,
      ball_number: ballNumber,
      batting_team: battingTeam,
      runs: outcome.runs,
      wicket: outcome.wicket,
      extras: outcome.extras,
      legal: outcome.legal,
      striker_id: striker,
      non_striker_id: nonStriker,
      bowler_id: bowler,
      commentary,
      matchCompleted,
      result: matchResult
    };

    broadcastBall(matchId, ball);

    if (matchCompleted) {
      console.log(
        `MATCH COMPLETED: ${match.title}`
      );

      console.log(matchResult);
    }

    return ball;

  } catch (error) {
    await conn.rollback();

    console.error(
      `Simulator error for ${matchId}:`,
      error.message
    );

    throw error;

  } finally {
    conn.release();
  }
}

// ==========================================
// AUTOMATIC MATCH ACTIVATION
// ==========================================

async function activateScheduledMatches() {
  const [upcomingMatches] = await pool.query(
    `SELECT id, title, team_a, team_b
     FROM matches
     WHERE status = 'UPCOMING'
       AND scheduled_at <= NOW()
     ORDER BY scheduled_at ASC`
  );

  for (const match of upcomingMatches) {
    const [conflicts] = await pool.query(
      `SELECT id
       FROM matches
       WHERE status = 'LIVE'
         AND (team_a IN (?, ?) OR team_b IN (?, ?))
       LIMIT 1`,
      [
        match.team_a,
        match.team_b,
        match.team_a,
        match.team_b
      ]
    );

    if (conflicts.length > 0) {
      continue;
    }

    const [result] = await pool.query(
      `UPDATE matches
       SET status = 'LIVE'
       WHERE id = ?
         AND status = 'UPCOMING'
         AND scheduled_at <= NOW()`,
      [match.id]
    );

    if (result.affectedRows > 0) {
      console.log(
        `MATCH STARTED: ${match.title}`
      );
    }
  }
}

// ==========================================
// RUN ALL LIVE MATCHES
// ==========================================

async function runAllLiveMatches() {
  await activateScheduledMatches();

  const [liveMatches] = await pool.query(
    `SELECT id
     FROM matches
     WHERE status = 'LIVE'`
  );

  await Promise.all(
    liveMatches.map(match =>
      simulateBall(match.id).catch(error => {
        console.error(
          `Match ${match.id} failed:`,
          error.message
        );
      })
    )
  );
}

// ==========================================
// START SIMULATOR
// ==========================================

export function startSimulator() {
  if (simulatorStarted) {
    return;
  }

  simulatorStarted = true;

  simulatorTimer = setInterval(async () => {
    if (simulatorRunning) {
      return;
    }

    simulatorRunning = true;

    try {
      await runAllLiveMatches();
    } catch (error) {
      console.error(
        "Simulator error:",
        error.message
      );
    } finally {
      simulatorRunning = false;
    }

  }, SIMULATOR_INTERVAL);

  console.log(
    "Multi-match cricket simulator started."
  );
}