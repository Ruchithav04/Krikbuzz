import { useEffect, useState } from "react";
import api from "../services/api";

export default function Leaderboard({ matchId }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!matchId) return;

    let active = true;

    async function fetchLeaderboard() {
      try {
        const response = await api.get(
          `/matches/${matchId}/leaderboard`
        );

        if (active) {
          setRows(response.data.leaderboard || []);
          setError("");
        }
      } catch (err) {
        if (active) {
          setError("Unable to load leaderboard.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    setLoading(true);
    fetchLeaderboard();

    const timer = setInterval(fetchLeaderboard, 10000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [matchId]);

  return (
    <section className="card" id="leaderboard">
      <h2>🏆 Leaderboard</h2>

      {loading ? (
        <p className="muted">Loading leaderboard...</p>
      ) : error ? (
        <p className="notice">{error}</p>
      ) : rows.length > 0 ? (
        <ol className="rank-list">
          {rows.map((row, index) => (
            <li key={row.id}>
              <div>
                <strong>
                  {index + 1}. {row.name}
                </strong>
                <p className="muted">
                  {row.predictions_count} predictions submitted
                </p>
              </div>

              <b>{Number(row.points)} pts</b>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">
          No predictions submitted yet. Be the first to participate!
        </p>
      )}
    </section>
  );
}