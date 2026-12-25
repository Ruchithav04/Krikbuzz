import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-3.6-flash";

const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

// Stop repeated requests after quota exhaustion.
let quotaBlockedUntil = 0;

export async function generateCommentary(delivery) {
  if (!ai) {
    return null;
  }

  if (Date.now() < quotaBlockedUntil) {
    return null;
  }

  try {
    const prompt = `
You are a professional cricket commentator.

Generate 1 or 2 short, exciting sentences for this delivery.

Match: ${delivery.match}
Format: ${delivery.format}
Batting team: ${delivery.battingTeam}
Bowling team: ${delivery.bowlingTeam}
Innings: ${delivery.innings}
Over: ${delivery.over}
Ball: ${delivery.ball}
Runs: ${delivery.runs}
Extras: ${delivery.extras}
Wicket: ${delivery.wicket}
Score: ${delivery.totalScore}/${delivery.totalWickets}
Overs completed: ${delivery.overs}

Rules:
- Use only the supplied match information.
- Be natural and exciting.
- Do not invent player names or events.
- Return commentary only.
`;

    const response = await ai.models.generateContent({
      model,
      contents: prompt
    });

    return response.text?.trim() || null;

  } catch (error) {
    const status = error.status || error.code;
    const message = error.message || "";

    if (
      status === 429 ||
      message.includes("RESOURCE_EXHAUSTED") ||
      message.includes("quota")
    ) {
      quotaBlockedUntil = Date.now() + 24 * 60 * 60 * 1000;

      console.warn(
        "Gemini quota exhausted. AI commentary paused for 24 hours."
      );

      return null;
    }

    console.error("Gemini commentary error:", message);

    return null;
  }
}