import { pool } from "../config/db.js";

const FORMAT_TIMINGS = {
  T20: {
    durationMinutes: 30,
    restMinutes: 15
  },
  ODI: {
    durationMinutes: 120,
    restMinutes: 30
  },
  TEST: {
    durationMinutes: 1440,
    restMinutes: 120
  }
};

function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * 60000);
}

function getMatchTiming(format) {
  return FORMAT_TIMINGS[format] || FORMAT_TIMINGS.T20;
}

export async function scheduleUpcomingMatches() {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [matches] = await connection.query(
      `SELECT
        id,
        title,
        team_a,
        team_b,
        match_format,
        status,
        scheduled_at
       FROM matches
       WHERE status IN ('UPCOMING', 'LIVE')
       ORDER BY scheduled_at ASC, created_at ASC, id ASC
       FOR UPDATE`
    );

    const availability = new Map();
    const now = new Date();

    // Reserve teams that are already playing.
    for (const match of matches) {
      if (match.status !== "LIVE") continue;

      const timing = getMatchTiming(match.match_format);

      const start = match.scheduled_at
        ? new Date(match.scheduled_at)
        : now;

      const availableAt = addMinutes(
        start,
        timing.durationMinutes + timing.restMinutes
      );

      for (const team of [match.team_a, match.team_b]) {
        const previous = availability.get(team);

        if (!previous || availableAt > previous) {
          availability.set(team, availableAt);
        }
      }
    }

    // Schedule every upcoming match in chronological order.
    for (const match of matches) {
      if (match.status !== "UPCOMING") continue;

      const timing = getMatchTiming(match.match_format);

      const existingStart = match.scheduled_at
        ? new Date(match.scheduled_at)
        : now;

      const teamAAvailable =
        availability.get(match.team_a)?.getTime() || 0;

      const teamBAvailable =
        availability.get(match.team_b)?.getTime() || 0;

      const startTime = Math.max(
        existingStart.getTime(),
        now.getTime(),
        teamAAvailable,
        teamBAvailable
      );

      const start = new Date(startTime);

      const availableAgain = addMinutes(
        start,
        timing.durationMinutes + timing.restMinutes
      );

      await connection.query(
        `UPDATE matches
         SET scheduled_at = ?
         WHERE id = ?`,
        [start, match.id]
      );

      availability.set(match.team_a, availableAgain);
      availability.set(match.team_b, availableAgain);

      console.log(
        `Scheduled ${match.title}: ${start.toISOString()}`
      );
    }

    await connection.commit();

  } catch (error) {
    await connection.rollback();

    console.error("Scheduler error:", error.message);

    throw error;

  } finally {
    connection.release();
  }
}