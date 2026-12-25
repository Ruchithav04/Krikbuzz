import { pool } from "../config/db.js";
import { scheduleUpcomingMatches } from "./scheduler.js";

const TEAMS = [
  "IND", "AUS", "ENG", "PAK", "NZ",
  "SA", "SL", "BAN", "AFG", "WI"
];

const FORMATS = ["T20", "ODI"];

const VENUES = [
  "M. Chinnaswamy Stadium, Bengaluru",
  "Wankhede Stadium, Mumbai",
  "Eden Gardens, Kolkata",
  "Narendra Modi Stadium, Ahmedabad",
  "Arun Jaitley Stadium, Delhi",
  "MA Chidambaram Stadium, Chennai",
  "Sawai Mansingh Stadium, Jaipur",
  "Rajiv Gandhi International Stadium, Hyderabad",
  "Lord's Cricket Ground, London",
  "Melbourne Cricket Ground, Melbourne"
];

const MATCHES_PER_DAY = 10;
const DAYS_TO_GENERATE = 7;

function shuffle(items) {
  const array = [...items];

  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }

  return array;
}

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function getDateString(daysFromToday) {
  const date = new Date();

  date.setDate(date.getDate() + daysFromToday);

  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
}

function generateFixtures() {
  const teams = shuffle(TEAMS);
  const venues = shuffle(VENUES);

  const fixtures = [];

  for (let i = 0; i < MATCHES_PER_DAY; i++) {
    const teamA = teams[i];
    const teamB = teams[(i + 1) % teams.length];

    fixtures.push({
      teamA,
      teamB,
      format: randomItem(FORMATS),
      venue: venues[i]
    });
  }

  return fixtures;
}

export async function generateDailyMatches() {
  const connection = await pool.getConnection();

  let generated = 0;

  try {
    for (let day = 0; day < DAYS_TO_GENERATE; day++) {
      const date = getDateString(day);
      const fixtures = generateFixtures();

      for (let i = 0; i < MATCHES_PER_DAY; i++) {
        const fixture = fixtures[i];

        const id = `auto_${date}_${String(i + 1).padStart(2, "0")}`;

        const title = `${fixture.teamA} vs ${fixture.teamB}`;

        const [result] = await connection.query(
          `INSERT IGNORE INTO matches
          (
            id,
            title,
            team_a,
            team_b,
            match_format,
            venue,
            status,
            innings,
            scheduled_at
          )
          VALUES (?, ?, ?, ?, ?, ?, 'UPCOMING', 1, NULL)`,
          [
            id,
            title,
            fixture.teamA,
            fixture.teamB,
            fixture.format,
            fixture.venue
          ]
        );

        generated += result.affectedRows;

        // Also fill venues for previously generated matches.
        await connection.query(
          `UPDATE matches
           SET venue = ?
           WHERE id = ?
           AND (venue IS NULL OR venue = '')`,
          [fixture.venue, id]
        );
      }

      console.log(`Fixtures checked for ${date}`);
    }

    console.log(`${generated} new matches generated.`);

  } catch (error) {
    console.error("Match generation error:", error.message);
    throw error;

  } finally {
    connection.release();
  }

  await scheduleUpcomingMatches();
}