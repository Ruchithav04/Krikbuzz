import { useEffect, useState, useRef } from "react";
import api from "../services/api";

export default function FanChat({ matchId = "demo" }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const chatEndRef = useRef(null);

  // Load chat messages
  async function loadMessages() {
    try {
      const response = await api.get(`/matches/${matchId}/chat`);

      setMessages(response.data.messages || []);
      setNotice("");
    } catch (error) {
      console.error("Chat loading error:", error);
    } finally {
      setLoading(false);
    }
  }

  // Initial load and automatic refresh
  useEffect(() => {
    loadMessages();

    const interval = setInterval(loadMessages, 4000);

    return () => clearInterval(interval);
  }, [matchId]);

  // Scroll only the chat messages container
useEffect(() => {
  const chatContainer = chatEndRef.current?.parentElement;

  if (chatContainer) {
    chatContainer.scrollTo({
      top: chatContainer.scrollHeight,
      behavior: "smooth"
    });
  }
}, [messages]);

  // Send message
  async function sendMessage(e) {
    e.preventDefault();

    const message = text.trim();

    if (!message) {
      setNotice("Please enter a message.");
      return;
    }

    if (sending) return;

    try {
      setSending(true);
      setNotice("");

      await api.post(`/matches/${matchId}/chat`, {
        text: message
      });

      setText("");

      await loadMessages();

    } catch (error) {
      setNotice(
        error.response?.data?.message ||
        "Unable to send message. Please log in and try again."
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="card fan-chat">

      <h2>💬 Fan Chat</h2>

      <div className="chat-list">

        {loading ? (
          <p>Loading messages...</p>
        ) : messages.length === 0 ? (
          <p className="empty-chat">
            No messages yet. Start the conversation!
          </p>
        ) : (
          messages.map((message) => (
            <p key={message.id}>
              <b>{message.name}: </b>
              {message.text}
            </p>
          ))
        )}

        <div ref={chatEndRef} />

      </div>

      <form className="chat-form" onSubmit={sendMessage}>

        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Share your thoughts..."
          maxLength={500}
          disabled={sending}
        />

        <button
          type="submit"
          className="button"
          disabled={sending || !text.trim()}
        >
          {sending ? "Sending..." : "Send"}
        </button>

      </form>

      {notice && (
        <small className="notice">
          {notice}
        </small>
      )}

    </section>
  );
}
