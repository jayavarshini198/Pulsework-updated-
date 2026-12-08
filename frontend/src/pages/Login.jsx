import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/auth";
import { apiRequest, ApiError } from "../lib/api";
import "./Auth.css";

function formatCountdown(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function Login() {
  const navigate = useNavigate();
  const { session, signIn } = useAuth();
  const [formData, setFormData] = useState({
    email: "",
    password: ""
  });
  const [message, setMessage] = useState("");
  const [lockSeconds, setLockSeconds] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (lockSeconds <= 0) return undefined;
    const timer = window.setInterval(() => {
      setLockSeconds((current) => (current > 1 ? current - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSeconds]);

  if (session) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleChange = (event) => {
    setFormData({
      ...formData,
      [event.target.name]: event.target.value
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const data = await apiRequest("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(formData)
      });
      setLockSeconds(0);
      signIn(data);
      navigate("/dashboard", { replace: true });
    } catch (error) {
      setMessage(error.message);
      if (error instanceof ApiError && error.status === 429 && error.retryAfterSeconds > 0) {
        setLockSeconds(error.retryAfterSeconds);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <nav className="auth-navbar">
        <Link to="/" className="brand">
          <span className="brand-icon">P</span>
          Pulsework <span>AI</span>
        </Link>
        <Link to="/" className="auth-back">Back to Home</Link>
      </nav>

      <main className="auth-main">
        <div className="register-card">
          <div className="register-heading">
            <span className="auth-label">WELCOME BACK</span>
            <h1>Login to your account</h1>
            <p>Enter your details to continue to Pulsework AI.</p>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="register-field">
              <label htmlFor="login-email">Email or Username</label>
              <input
                id="login-email"
                type="text"
                inputMode="email"
                name="email"
                placeholder="Enter your email or username"
                value={formData.email}
                onChange={handleChange}
                required
                autoComplete="email"
              />
            </div>
            <div className="register-field">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                type="password"
                name="password"
                placeholder="Enter your password"
                value={formData.password}
                onChange={handleChange}
                required
                autoComplete="current-password"
              />
            </div>
            {message && (
              <p className="auth-message" role="alert">
                {message}
                {lockSeconds > 0 ? ` (${formatCountdown(lockSeconds)} remaining)` : ""}
              </p>
            )}
            <button type="submit" className="register-submit" disabled={loading || lockSeconds > 0}>
              {loading
                ? "Logging in..."
                : lockSeconds > 0
                  ? `Locked (${formatCountdown(lockSeconds)})`
                  : "Login"}
            </button>
          </form>

          <p className="register-login">
            Don&apos;t have an account? <Link to="/register">Create Account</Link>
          </p>
        </div>
      </main>
      <footer className="auth-footer">© 2026 Pulsework AI. All rights reserved.</footer>
    </div>
  );
}

export default Login;
