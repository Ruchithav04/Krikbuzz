# 🏏 Krikbuzz Live – Real-Time Cricket Match Centre

Krikbuzz Live is a real-time cricket match centre designed to provide an interactive cricket experience. It allows users to follow live matches, view ball-by-ball commentary, make match predictions, chat with other fans, and track leaderboard rankings.

The application uses React, Node.js, Express.js, MySQL, and WebSockets to deliver live match updates and interactive features.

## 🚀 Features

### 1. Live Match Centre
- Real-time cricket scores.
- Live ball-by-ball updates.
- Match status and results.
- Support for T20, ODI, and Test match formats.

### 2. Ball-by-Ball Commentary
- Displays every delivery.
- Shows runs, wickets, and extras.
- Provides live match commentary.

### 3. Match Predictions
- Users can predict match outcomes.
- Predictions are locked according to match rules.
- Automatic prediction scoring.
- Prediction history.

### 4. Leaderboard
- Displays player rankings.
- Tracks prediction accuracy.
- Awards points based on prediction results.

### 5. Fan Chat
- Real-time communication between cricket fans.
- Multiple-user chat support.
- Message validation and moderation.

### 6. Ask the Match
- Allows users to ask questions about a match.
- Provides answers using locally implemented, rule-based match analysis.
- Uses live match information such as scores, wickets, and player statistics.

### 7. Authentication
- User registration and login.
- JWT-based authentication.
- Protected API routes.

## 🛠️ Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React.js, Vite |
| Styling | CSS |
| Backend | Node.js, Express.js |
| Database | MySQL |
| Real-time Communication | WebSockets (ws) |
| Authentication | JWT |
| API Testing | Postman |
| Version Control | Git, GitHub |

## 📂 Project Structure

```text
Krikbuzz/
│
├── backend/
│   ├── config/
│   │   └── db.js
│   ├── middleware/
│   │   └── auth.js
│   ├── routes/
│   │   ├── auth.js
│   │   └── matches.js
│   ├── services/
│   │   ├── aiCommentary.js
│   │   ├── aiMatchAnswer.js
│   │   ├── dailyMatchGenerator.js
│   │   ├── live.js
│   │   ├── scheduler.js
│   │   └── simulator.js
│   ├── server.js
│   └── package.json
│
├── database/
│   └── schema.sql
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   └── index.css
│   ├── package.json
│   └── vite.config.js
│
├── postman/
├── .gitignore
└── README.md
```

## ⚙️ Installation and Setup

### Prerequisites

Install the following:
- Node.js
- MySQL Server
- Git
- VS Code

### 1. Clone the Repository

```bash
git clone https://github.com/Ruchithav04/Krikbuzz.git
```

```bash
cd Krikbuzz
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file inside the backend folder and configure your database credentials and application secrets.

Example:

```env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=krikbuzz
JWT_SECRET=your_secure_secret
```

Use the actual environment variable names expected by your backend configuration.

### 3. Database Setup

1. Open MySQL Workbench.
2. Create your database.
3. Execute the SQL script available at `database/schema.sql`.
4. Configure the database credentials in `backend/.env`.

### 4. Start the Backend

```bash
npm run dev
```

### 5. Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL displayed by Vite in your browser.

## 🔄 Real-Time Architecture

Krikbuzz Live uses WebSockets to deliver live match updates to connected users.

The ball simulator generates match events, the backend processes and stores match information in MySQL, and WebSocket connections distribute updates to the frontend.

## 🔐 Security

- JWT-based authentication.
- Protected API endpoints.
- Environment variables for sensitive credentials.
- Input validation.
- Chat message moderation.

## 🧪 API Testing

The backend APIs were tested using Postman.

Testing includes:
- Authentication and authorization.
- Match APIs.
- Live match updates.
- Prediction submission and scoring.
- Leaderboard updates.
- Fan chat.
- Ask the Match.

## 🎯 Future Enhancements

- Integration with official cricket data providers.
- Advanced match analytics.
- Player performance visualizations.
- Push notifications.
- Enhanced AI-powered cricket insights.

## 👩‍💻 Developer

**Project:** Krikbuzz Live  
**Category:** Full Stack Web Development  
**Repository:** https://github.com/Ruchithav04/Krikbuzz

---

*Bringing cricket fans closer to every ball, every run, and every moment!* 🏏
