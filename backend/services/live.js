import { WebSocketServer } from "ws";
import { pool } from "../config/db.js";

const clients = new Map();
const buffers = new Map();

export function attachWebSocket(server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname !== "/ws") return socket.destroy();
    wss.handleUpgrade(req, socket, head, ws => wss.emit("connection", ws, req));
  });

  wss.on("connection", async (ws, req) => {
    const url = new URL(req.url, "http://localhost");
    const matchId = url.searchParams.get("matchId") || "demo";
    const since = Number(url.searchParams.get("since") || 0);
    if (!clients.has(matchId)) clients.set(matchId, new Set());
    const room = clients.get(matchId);
    room.add(ws);
    ws.on("close", () => room.delete(ws));

    // Register first, buffer live events during replay, then flush without gaps.
    const pending = [];
    buffers.set(ws, pending);
    try {
      const [rows] = await pool.query(
        "SELECT seq, innings, over_number, ball_number, batting_team, runs, wicket, extras, commentary FROM balls WHERE match_id=? AND seq>? ORDER BY seq",
        [matchId, since]
      );
      for (const row of rows) if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "ball", ball: row }));
      const seen = new Set(rows.map(r => Number(r.seq)));
      pending.sort((a,b) => Number(a.seq)-Number(b.seq));
      for (const ball of pending) {
        if (!seen.has(Number(ball.seq)) && ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify({ type: "ball", ball }));
          seen.add(Number(ball.seq));
        }
      }
    } catch (e) {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "error", message: "Replay failed" }));
    } finally {
      buffers.delete(ws);
    }
  });
}

export function broadcastBall(matchId, ball) {
  const room = clients.get(String(matchId));
  if (!room) return;
  for (const ws of room) {
    if (ws.readyState !== ws.OPEN) continue;
    const pending = buffers.get(ws);
    if (pending) pending.push(ball);
    else ws.send(JSON.stringify({ type: "ball", ball }));
  }
}
