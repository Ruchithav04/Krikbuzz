import { useEffect, useRef, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";

import Navbar from "../components/Navbar";
import Scoreboard from "../components/Scoreboard";
import Commentary from "../components/Commentary";
import Predictions from "../components/Predictions";
import Leaderboard from "../components/Leaderboard";
import FanChat from "../components/FanChat";
import AskMatch from "../components/AskMatch";
import api from "../services/api";

export default function Dashboard() {
  const { id: matchId } = useParams();
  const navigate = useNavigate();

  const [balls, setBalls] = useState([]);
  const [status, setStatus] = useState("Connecting...");
  const [matchInfo, setMatchInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  const lastSeqRef = useRef(0);

  useEffect(() => {
    let cancelled = false;

    const fetchMatchInfo = async () => {
      try {
        const response = await api.get("/matches");

        const matches = Array.isArray(response.data)
          ? response.data
          : response.data.matches || [];

        const selectedMatch = matches.find(
          match => String(match.id) === String(matchId)
        );

        if (!cancelled) {
          setMatchInfo(selectedMatch || null);
        }
      } catch (error) {
        console.error("Failed to fetch match information:", error);
      }
    };

    fetchMatchInfo();

    const interval = setInterval(fetchMatchInfo, 3000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [matchId]);

  useEffect(() => {
    let socket;
    let reconnectTimer;
    let cancelled = false;

    lastSeqRef.current = 0;
    setBalls([]);
    setLoading(true);
    setStatus("Connecting...");

    const fetchBalls = async () => {
      try {
        const response = await api.get(
          `/matches/${matchId}/balls?since=0`
        );

        if (cancelled) return;

        const existingBalls = response.data.balls || [];

        setBalls(existingBalls);

        lastSeqRef.current = existingBalls.reduce(
          (maximum, ball) =>
            Math.max(maximum, Number(ball.seq) || 0),
          0
        );
      } catch (error) {
        console.error("Failed to fetch match balls:", error);
        setStatus("Unable to load match data");
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    const connectWebSocket = () => {
      if (cancelled) return;

      const apiUrl =
        import.meta.env.VITE_API_URL ||
        "http://localhost:5000/api";

      const wsBase = apiUrl
        .replace(/^http/, "ws")
        .replace(/\/api\/?$/, "");

      socket = new WebSocket(
        `${wsBase}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`
      );

      socket.onopen = () => {
        if (!cancelled) setStatus("Connected");
      };

      socket.onmessage = event => {
        if (cancelled) return;

        try {
          const data = JSON.parse(event.data);

          if (data.type === "ball") {
            const newBall = data.ball || data;
            const newSeq = Number(newBall.seq);

            if (!newSeq || newSeq <= lastSeqRef.current) return;

            lastSeqRef.current = newSeq;

            setBalls(previous => {
              if (previous.some(ball => Number(ball.seq) === newSeq)) {
                return previous;
              }

              return [...previous, newBall];
            });
          }
        } catch (error) {
          console.error("WebSocket message error:", error);
        }
      };

      socket.onerror = () => {
        if (!cancelled) setStatus("Connection error");
      };

      socket.onclose = () => {
        if (!cancelled) {
          setStatus("Reconnecting...");
          reconnectTimer = setTimeout(connectWebSocket, 3000);
        }
      };
    };

    const initialize = async () => {
      await fetchBalls();

      if (!cancelled) connectWebSocket();
    };

    initialize();

    return () => {
      cancelled = true;
      clearTimeout(reconnectTimer);

      if (socket) {
        socket.onclose = null;
        socket.close();
      }
    };
  }, [matchId]);

  if (!matchId) {
    return <p>Invalid match.</p>;
  }

  return (
    <div className="app-shell">
      <Navbar />

      {/* BACK TO MATCHES BUTTON */}
      <div className="dashboard-back">
        <button
          className="button ghost"
          onClick={() => navigate("/")}
        >
          ← Back to Matches
        </button>
      </div>

      {loading ? (
        <div className="container">
          <p>Loading match...</p>
        </div>
      ) : !matchInfo ? (
        <div className="container">
          <h2>Match not found</h2>
          <Link to="/">Back to matches</Link>
        </div>
      ) : (
        <div className="container">
          <div className="page-heading">
            <div>
              <h1>{matchInfo.title}</h1>

              <p>
                {matchInfo.team_a} vs {matchInfo.team_b}
                {" | "}
                {matchInfo.match_format} Format
              </p>
            </div>

            <span className="connection-status">
              {status}
            </span>
          </div>

          <Scoreboard
            balls={balls}
            matchInfo={matchInfo}
          />

          <div className="layout">
            <div className="main-column">
              <Commentary
                balls={balls}
                matchId={matchId}
              />

              <Predictions
                balls={balls}
                matchId={matchId}
                matchFormat={matchInfo?.match_format}
  innings={matchInfo?.innings || 1}
              />

              <AskMatch matchId={matchId} />
            </div>

            <div className="side-column">
              <Leaderboard matchId={matchId} />

              <FanChat matchId={matchId} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}