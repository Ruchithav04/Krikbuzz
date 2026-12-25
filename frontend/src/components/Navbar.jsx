import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Navbar({ showTabs = true }) {
  const { user, logout } = useAuth();

  return (
    <header className="navbar">
      <Link className="brand" to="/">
        🏏 Krikbuzz <b>Live</b>
      </Link>

      {showTabs && (
        <nav>
          <a href="#commentary">Live</a>
          <a href="#predictions">Predictions</a>
          <a href="#leaderboard">Leaderboard</a>
        </nav>
      )}

      {user ? (
        <button className="button ghost" onClick={logout}>
          Logout · {user.name}
        </button>
      ) : (
        <div className="nav-actions">
          <Link to="/login">Login</Link>
          <Link className="button" to="/signup">Sign up</Link>
        </div>
      )}
    </header>
  );
}