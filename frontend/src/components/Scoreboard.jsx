import { useEffect, useState } from "react";

export default function Scoreboard({ balls = [], matchInfo }) {
  const [remaining, setRemaining] = useState(0);

  const breakUntil = matchInfo?.innings_break_until;

  useEffect(() => {
    if (!breakUntil) {
      setRemaining(0);
      return;
    }

    const updateCountdown = () => {
      const endTime = new Date(breakUntil).getTime();

      setRemaining(
        Math.max(0, Math.ceil((endTime - Date.now()) / 1000))
      );
    };

    updateCountdown();

    const timer = setInterval(updateCountdown, 1000);

    return () => clearInterval(timer);
  }, [breakUntil]);

  const teamA = matchInfo?.team_a || "TEAM A";
  const teamB = matchInfo?.team_b || "TEAM B";

  const teamNames = {
    IND: "INDIA",
    AUS: "AUSTRALIA",
    ENG: "ENGLAND",
    PAK: "PAKISTAN",
    NZ: "NEW ZEALAND",
    SA: "SOUTH AFRICA",
    SL: "SRI LANKA",
    BAN: "BANGLADESH"
  };

  const getTeamName = code => teamNames[code] || code;

  const currentInnings = Number(
    matchInfo?.innings ||
    (balls.length
      ? Math.max(...balls.map(b => Number(b.innings)))
      : 1)
  );

  const getInningsScore = inningsNumber => {
    const inningsBalls = balls.filter(
      b => Number(b.innings) === inningsNumber
    );

    const runs = inningsBalls.reduce(
      (sum, b) =>
        sum + Number(b.runs || 0) + Number(b.extras || 0),
      0
    );

    const wickets = inningsBalls.reduce(
      (sum, b) => sum + Number(b.wicket || 0),
      0
    );

    const legalBalls = inningsBalls.reduce(
      (sum, b) =>
        sum + (
          b.legal === 1 ||
          b.legal === true ||
          b.legal === "1"
            ? 1
            : 0
        ),
      0
    );

    const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

    const runRate = legalBalls
      ? (runs / (legalBalls / 6)).toFixed(2)
      : "0.00";

    return { runs, wickets, overs, runRate };
  };

  const firstInnings = getInningsScore(1);
  const secondInnings = getInningsScore(2);

  const isBreak = Boolean(breakUntil) && remaining > 0;
  const isCompleted = matchInfo?.status === "COMPLETED";

  const firstBattingTeam = getTeamName(teamA);
  const secondBattingTeam = getTeamName(teamB);

  const currentBattingTeam =
    currentInnings % 2 === 1
      ? firstBattingTeam
      : secondBattingTeam;

  const format = matchInfo?.match_format || "T20";

  const firstTeamWon = firstInnings.runs > secondInnings.runs;
  const secondTeamWon = secondInnings.runs > firstInnings.runs;

  const result = firstTeamWon
    ? `${firstBattingTeam} WON BY ${firstInnings.runs - secondInnings.runs} RUNS!`
    : secondTeamWon
    ? `${secondBattingTeam} WON BY ${secondInnings.wickets < 10 ? 10 - secondInnings.wickets : 0} WICKETS!`
    : "MATCH TIED!";

  return (
    <section className="scoreboard">

      <div className="live-label">
        <span className="pulse"></span>

        {isCompleted
          ? "MATCH COMPLETED"
          : isBreak
          ? "INNINGS BREAK"
          : matchInfo?.status === "UPCOMING"
          ? "UPCOMING MATCH"
          : "LIVE MATCH"}
      </div>

      <div className="match-format">
        🏏 {format} FORMAT
      </div>

      {isBreak && (
        <div className="innings-break">
          <h2>⏳ INNINGS BREAK</h2>
          <strong>{remaining} seconds remaining</strong>
          <p>Get ready for the next innings!</p>
        </div>
      )}

      <div className="score-row">

        <div>
          <h2>{firstBattingTeam}</h2>

          <strong>
            {firstInnings.runs}/{firstInnings.wickets}
          </strong>

          <p>Overs {firstInnings.overs}</p>

          {currentInnings === 1 && !isCompleted && (
            <small>{isBreak ? "Innings completed" : "Batting"}</small>
          )}

          {currentInnings >= 2 && (
            <small>First innings</small>
          )}
        </div>

        <div className="versus">VS</div>

        <div>
          <h2>{secondBattingTeam}</h2>

          <strong>
            {currentInnings >= 2 || isCompleted
              ? `${secondInnings.runs}/${secondInnings.wickets}`
              : "—"}
          </strong>

          <p>
            {currentInnings >= 2 || isCompleted
              ? `Overs ${secondInnings.overs}`
              : "Yet to bat"}
          </p>

          {currentInnings === 2 && !isCompleted && (
            <small>{isBreak ? "Innings break" : "Batting"}</small>
          )}
        </div>

      </div>

      {!isBreak && !isCompleted && (
        <div className="score-footer">
          {currentBattingTeam} batting
          <span> · </span>
          Run rate: {
            currentInnings === 1
              ? firstInnings.runRate
              : secondInnings.runRate
          }
          <span> · </span>
          Ball updates every 3 seconds
        </div>
      )}

      {currentInnings >= 2 && (
        <div className="target-info">
          Target: {firstInnings.runs + 1} runs
        </div>
      )}

      {isCompleted && (
        <div className="match-result">
          🏆 {result}
        </div>
      )}

    </section>
  );
}