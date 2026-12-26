import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import Navbar from "../components/Navbar";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const INDIA_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const getDateKey = (date) => {
  if (!date) return "date-tba";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "date-tba";

  const parts = INDIA_DATE_FORMATTER.formatToParts(parsedDate);
  const values = {};

  parts.forEach((part) => {
    values[part.type] = part.value;
  });

  return `${values.year}-${values.month}-${values.day}`;
};

const getTodayKey = () => getDateKey(new Date());

const formatTabDate = (dateKey) => {
  if (dateKey === "date-tba") return "Date TBA";

  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
};

const formatHeadingDate = (dateKey) => {
  if (dateKey === "date-tba") return "Schedule Not Announced";

  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
};

export default function Matches() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedDate, setSelectedDate] = useState(getTodayKey);

  const navigate = useNavigate();

  useEffect(() => {
    const fetchMatches = async () => {
      try {
        const response = await fetch(`${API}/matches`);

        if (!response.ok) {
          throw new Error("Unable to load matches");
        }

        const data = await response.json();

        setMatches(
          Array.isArray(data) ? data : data.matches || []
        );

        setError("");
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchMatches();

    const timer = setInterval(fetchMatches, 5000);

    return () => clearInterval(timer);
  }, []);

  const formatDate = (date) =>
    new Date(date).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });

  const visibleMatches = matches.filter(
    (match) => match.id !== "demo"
  );

  // Group matches by scheduled date
  const dateGroups = useMemo(() => {
    const groups = {};

    visibleMatches.forEach((match) => {
      const dateKey = getDateKey(match.scheduled_at);

      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }

      groups[dateKey].push(match);
    });

    return groups;
  }, [visibleMatches]);

  // Sort date tabs chronologically
  const dateTabs = useMemo(() => {
    return Object.keys(dateGroups).sort((a, b) => {
      if (a === "date-tba") return 1;
      if (b === "date-tba") return -1;

      return a.localeCompare(b);
    });
  }, [dateGroups]);

  // Select today's matches by default.
  // If today has no matches, select the earliest available date.
  useEffect(() => {
    if (dateTabs.length === 0) return;

    if (dateTabs.includes(selectedDate)) return;

    const today = getTodayKey();

    setSelectedDate(
      dateTabs.includes(today)
        ? today
        : dateTabs.find((date) => date !== "date-tba") || dateTabs[0]
    );
  }, [dateTabs, selectedDate]);

  const selectedMatches = dateGroups[selectedDate] || [];

  return (
    <div className="app-shell matches-page">

      <Navbar showTabs={false} />

      <section className="matches-container">

        <div className="section-title">
          <h2>Upcoming Matches</h2>
          <span>{visibleMatches.length} Matches</span>
        </div>

        {loading && <p>Loading matches...</p>}

        {error && <p className="error-message">{error}</p>}

        {!loading && !error && dateTabs.length > 0 && (
          <>
            {/* Date-wise tabs */}
            <div className="match-date-tabs" role="tablist" aria-label="Match dates">
              {dateTabs.map((date) => (
                <button
                  key={date}
                  type="button"
                  role="tab"
                  aria-selected={selectedDate === date}
                  className={`match-date-tab ${
                    selectedDate === date ? "active" : ""
                  }`}
                  onClick={() => setSelectedDate(date)}
                >
                  <span>{formatTabDate(date)}</span>
                  <small>{dateGroups[date].length} Matches</small>
                </button>
              ))}
            </div>

            {/* Selected date heading */}
            <div className="section-title selected-date-heading">
              <h2>{formatHeadingDate(selectedDate)}</h2>
              <span>{selectedMatches.length} Matches</span>
            </div>

            {/* Existing match cards - details unchanged */}
            <div className="matches-grid">
              {selectedMatches.map((match) => (
                <article className="match-card" key={match.id}>

                  <div className="match-card-top">
                    <span>{match.match_format}</span>

                    <span className={`status ${match.status.toLowerCase()}`}>
                      {match.status}
                    </span>
                  </div>

                  <h3>{match.title}</h3>

                  <div className="teams">
                    <div>{match.team_a}</div>
                    <strong>VS</strong>
                    <div>{match.team_b}</div>
                  </div>

                  <p>📍 {match.venue || "Venue TBA"}</p>

                  <p>
                    🕒{" "}
                    {match.scheduled_at
                      ? formatDate(match.scheduled_at)
                      : "Time TBA"}
                  </p>

                  <button
                    onClick={() => navigate(`/match/${match.id}`)}
                  >
                    Open Match →
                  </button>

                </article>
              ))}
            </div>
          </>
        )}

        {!loading && !error && visibleMatches.length === 0 && (
          <p>No matches available.</p>
        )}

        {!loading && !error && dateTabs.length > 0 && selectedMatches.length === 0 && (
          <p>No matches scheduled for this date.</p>
        )}

      </section>
    </div>
  );
}