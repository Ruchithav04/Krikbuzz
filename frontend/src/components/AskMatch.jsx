import { useState } from "react";
import api from "../services/api";

export default function AskMatch({ matchId }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(e) {
    e.preventDefault();

    if (!question.trim() || !matchId) return;

    setBusy(true);
    setAnswer("");

    try {
      const response = await api.post(
        `/matches/${matchId}/ask`,
        { question }
      );

      setAnswer(response.data.answer);
    } catch (error) {
      setAnswer(
        error.response?.data?.message ||
        "Unable to answer right now."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2>🤖 Ask the Match</h2>

      <p className="muted">
        Ask anything about this cricket match.
      </p>

      <form className="chat-form" onSubmit={ask}>
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Who scored the most runs?"
          maxLength={500}
          required
        />

        <button className="button" disabled={busy || !matchId}>
          {busy ? "Thinking..." : "Ask"}
        </button>
      </form>

      {answer && (
        <div className="answer">
          <strong>AI Answer:</strong>
          <p>{answer}</p>
        </div>
      )}
    </section>
  );
}