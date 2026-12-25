import { useEffect, useState } from "react";
import api from "../services/api";

export default function Predictions({
  balls = [],
  matchId,
  matchFormat = "T20",
  innings = 1,
}) {
  const [bucket, setBucket] = useState("0");
  const [message, setMessage] = useState("");

  const format = String(matchFormat).toUpperCase();

  // Maximum overs based on match format.
  const maxOvers =
    format === "T20" ? 20 :
    format === "ODI" ? 50 :
    null; // TEST has no fixed over limit.

  // Count legal balls only from the current innings.
  const inningsBalls = balls.filter(
    (b) => Number(b.innings ?? innings) === Number(innings)
  );

  const legal = inningsBalls.filter(
    (b) =>
      b.legal === 1 ||
      b.legal === true ||
      b.legal === "1"
  ).length;

  const completedOvers = Math.floor(legal / 6);

  // Do not allow predictions for an over that has already started.
  const firstAvailableOver =
    legal % 6 === 0
      ? completedOvers + 1
      : completedOvers + 2;

  const [selectedOver, setSelectedOver] = useState(firstAvailableOver);

  useEffect(() => {
    setSelectedOver(firstAvailableOver);
    setMessage("");
  }, [firstAvailableOver, matchId, innings]);

  // Generate upcoming over options.
  const availableOvers = Array.from(
    { length: 5 },
    (_, index) => firstAvailableOver + index
  ).filter(
    (over) => maxOvers === null || over <= maxOvers
  );

  async function submit(e) {
    e.preventDefault();
    setMessage("");

    if (!matchId) {
      setMessage("Match ID is missing.");
      return;
    }

    if (
      !Number.isInteger(selectedOver) ||
      selectedOver < firstAvailableOver ||
      (maxOvers !== null && selectedOver > maxOvers)
    ) {
      setMessage("Please select a valid upcoming over.");
      return;
    }

    try {
      const response = await api.post(
        `/matches/${matchId}/predictions`,
        {
          innings: Number(innings),
          over: Number(selectedOver),
          bucket: Number(bucket),
        }
      );

      setMessage(
        response.data.message ||
        "Prediction submitted successfully!"
      );
    } catch (err) {
      setMessage(
        err.response?.data?.message ||
        "Unable to submit prediction. Please try again."
      );
    }
  }

  return (
    <section className="card" id="predictions">
      <h2>Predict an upcoming over</h2>

      <p className="muted">
        Select an upcoming over and predict its total runs.
      </p>

      {availableOvers.length === 0 ? (
        <p className="notice">
          No more overs are available for predictions in this innings.
        </p>
      ) : (
        <form className="prediction-form" onSubmit={submit}>
          <label>
            Select over

            <select
              value={selectedOver}
              onChange={(e) => {
                setSelectedOver(Number(e.target.value));
                setMessage("");
              }}
            >
              {availableOvers.map((over) => (
                <option key={over} value={over}>
                  Over {over}
                </option>
              ))}
            </select>
          </label>

          <label>
            Predict total runs

            <select
              value={bucket}
              onChange={(e) => setBucket(e.target.value)}
            >
              <option value="0">0–5 runs</option>
              <option value="1">6–10 runs</option>
              <option value="2">11+ runs</option>
            </select>
          </label>

          <button className="button" type="submit">
            Submit prediction
          </button>
        </form>
      )}

      {message && <p className="notice">{message}</p>}
    </section>
  );
}