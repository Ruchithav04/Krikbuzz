// ==========================================
// KRIKBUZZ LIVE - LOCAL ASK THE MATCH
// Works without Gemini API or API quota
// ==========================================

function getMatchResult(context) {
  const match = context.match;
  const scores = context.inningsScores || [];

  if (String(match.status).toUpperCase() !== "COMPLETED") {
    return "The match has not been completed yet.";
  }

  if (scores.length < 2) {
    return "The match is completed, but both innings scores are unavailable.";
  }

  const first = scores[0];
  const second = scores[1];

  const firstRuns = Number(first.total_runs);
  const secondRuns = Number(second.total_runs);

  if (firstRuns === secondRuns) {
    return `The match between ${match.team_a} and ${match.team_b} ended in a tie. Both teams scored ${firstRuns} runs.`;
  }

  if (firstRuns > secondRuns) {
    const margin = firstRuns - secondRuns;

    return `${first.batting_team} won the match by ${margin} runs. ${first.batting_team} scored ${firstRuns}/${first.wickets} in the first innings, while ${second.batting_team} scored ${secondRuns}/${second.wickets} in the second innings.`;
  }

  const wicketsRemaining = 10 - Number(second.wickets);
  const margin = Math.max(0, wicketsRemaining);

  return `${second.batting_team} won the match by ${margin} wickets. ${first.batting_team} scored ${firstRuns}/${first.wickets}, while ${second.batting_team} successfully scored ${secondRuns}/${second.wickets}.`;
}

export async function answerMatchQuestion(question, matchContext) {
  try {
    if (!question || !question.trim()) {
      return "Please enter a question about the match.";
    }

    if (!matchContext || !matchContext.match) {
      return "Match information is currently unavailable.";
    }

    const q = question.toLowerCase();
    const match = matchContext.match;
    const scores = matchContext.inningsScores || [];
    const scorers = matchContext.topScorers || [];
    const recentBalls = matchContext.recentBalls || [];

    // 1. Match winner
    if (
      q.includes("who won") ||
      q.includes("winner") ||
      q.includes("match result") ||
      q.includes("result")
    ) {
      return getMatchResult(matchContext);
    }

    // 2. Highest run scorer
    if (
      q.includes("highest scorer") ||
      q.includes("most runs") ||
      q.includes("top scorer") ||
      q.includes("scored the most")
    ) {
      if (scorers.length === 0) {
        return "Player batting statistics are not available.";
      }

      const player = scorers[0];

      return `${player.player_name === undefined ? "The top scorer" : player.player_name} is the highest run scorer with ${player.runs_scored} runs, including ${player.fours} fours and ${player.sixes} sixes.`;
    }

    // 3. Current or final score
    if (
      q.includes("score") ||
      q.includes("runs") ||
      q.includes("how many wickets")
    ) {
      if (scores.length === 0) {
        return "No innings score is available yet.";
      }

      const latest = scores[scores.length - 1];

      return `${latest.batting_team} scored ${latest.total_runs}/${latest.wickets} in ${latest.overs} overs.`;
    }

    // 4. Match status
    if (q.includes("status") || q.includes("live")) {
      return `The match between ${match.team_a} and ${match.team_b} is currently ${match.status}.`;
    }

    // 5. Teams
    if (q.includes("teams") || q.includes("playing")) {
      return `The match is between ${match.team_a} and ${match.team_b}.`;
    }

    // 6. Match format
    if (q.includes("format") || q.includes("t20") || q.includes("odi")) {
      return `This match is being played in ${match.match_format} format.`;
    }

    // 7. Innings information
    if (q.includes("innings")) {
      if (scores.length === 0) {
        return "No innings information is available yet.";
      }

      return scores.map((s, index) =>
        `${index + 1}${index === 0 ? "st" : index === 1 ? "nd" : "th"} innings: ${s.batting_team} scored ${s.total_runs}/${s.wickets} in ${s.overs} overs.`
      ).join(" ");
    }

    // 8. Recent delivery
    if (
      q.includes("last ball") ||
      q.includes("recent ball") ||
      q.includes("last delivery")
    ) {
      if (recentBalls.length === 0) {
        return "No recent delivery information is available.";
      }

      const ball = recentBalls[recentBalls.length - 1];

      return ball.commentary ||
        `The latest delivery recorded ${ball.runs} runs.`;
    }

    // 9. General match summary
    const summary = scores.map((s, index) =>
      `${index + 1}${index === 0 ? "st" : index === 1 ? "nd" : "th"} innings: ${s.batting_team} ${s.total_runs}/${s.wickets} (${s.overs} overs).`
    ).join(" ");

    return `
Match: ${match.title}
Teams: ${match.team_a} vs ${match.team_b}
Format: ${match.match_format}
Status: ${match.status}
${summary}
${match.status === "COMPLETED" ? getMatchResult(matchContext) : ""}
    `.trim();

  } catch (error) {
    console.error("Local Ask Match error:", error);
    return "Unable to retrieve match information right now.";
  }
}