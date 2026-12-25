# Krikbuzz Live

A learning/demo full-stack live cricket centre using React + Vite, Express, MySQL and native WebSockets.

## Requirements
- Node.js 20+
- MySQL 8+
- Google Chrome (optional; Vite opens the default browser)

## 1. Database
Open MySQL Workbench, run `database/schema.sql`, and confirm database `krikbuzz_db` exists.

## 2. Backend
```bash
cd backend
npm install
```
Copy `.env.example` to `.env`, set your MySQL password and a long JWT secret. Set `ADMIN_EMAIL` to the email you will use for your admin account.
```bash
npm run dev
```
Backend: `http://localhost:5000`. Health check: `http://localhost:5000/api/health`.

## 3. Frontend
Open a second terminal:
```bash
cd frontend
npm install
```
Optionally copy `.env.example` to `.env`.
```bash
npm run dev
```
Vite opens the default browser at `http://localhost:5173`.

## 4. Demo
The backend creates the `demo` match and inserts a simulated delivery every 3 seconds. The dashboard loads persisted balls and reconnects through native WebSocket `/ws?matchId=demo&since=<seq>`.

Sign up to use predictions and chat. For an admin account, set `ADMIN_EMAIL` before signing up with that email. The role is assigned at signup; do not expose admin signup in a public production deployment.

## API
- `GET /api/health`
- `POST /api/auth/signup` `{name,email,password}`
- `POST /api/auth/login` `{email,password}`
- `GET /api/matches`
- `GET /api/matches/demo/balls?since=0`
- `GET /api/matches/demo/leaderboard`
- `POST /api/matches/demo/predictions` (Bearer token)
- `GET/POST /api/matches/demo/chat` (POST requires Bearer token)
- `POST /api/matches/demo/ask` `{question}`
- `POST /api/matches/demo/simulate` (admin Bearer token)

## Important limitations
This is a runnable educational starter, not production-ready. Chat moderation is a small keyword demonstration, not an AI moderation service. Ask Match uses deterministic SQL-backed answers, not an LLM, so it does not invent match facts. Prediction settlement/points, innings transitions, real teams/fixtures, Redis fan-out, push notifications and production-grade moderation/LLM integration are not implemented yet. Simulator uses a simplified demo scoring model.
