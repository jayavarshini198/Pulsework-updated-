 
import { useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useNavigate
} from "react-router-dom";
import "./App.css";
import "./App.css";
import Register from "./pages/Register";
// ================= LANDING PAGE =================

function LandingPage() {
  return (
    <div className="app">
      <nav className="navbar">
        <Link to="/" className="brand">
          <span className="brand-icon">P</span>
          <span>PULSEWORK<span className="gold"> AI</span></span>
        </Link>

        <div className="nav-links">
          <a href="#features">Features</a>
          <a href="#solutions">Solutions</a>
          <a href="#about">About</a>
        </div>

        <div className="nav-actions">
          <Link to="/login" className="login-link">Log in</Link>
          <Link to="/register" className="nav-button">
            Get Started ↗
          </Link>
        </div>
      </nav>

      <main>
        <section className="hero">
          <div className="hero-content">
            <div className="eyebrow">
              <span className="live-dot"></span>
              SMARTER WORK. STRONGER TEAMS.
            </div>

            <h1>
              Bring your team.
              <br />
              <span>Work into focus.</span>
            </h1>

            <p className="hero-description">
              A smarter way to manage teams, assign tasks and track
              performance. Everything your team needs, in one place.
            </p>

            <div className="hero-actions">
              <Link to="/register" className="primary-button">
                Get Started ↗
              </Link>

              <a href="#features" className="secondary-button">
                Explore Platform ↓
              </a>
            </div>

            <div className="hero-note">
              ✦ Intelligent task management for modern teams
            </div>
          </div>

          <div className="hero-visual">
            <div className="dashboard-preview">
              <div className="preview-top">
                <div>
                  <span className="preview-label">
                    WORKSPACE OVERVIEW
                  </span>
                  <h3>Team Performance</h3>
                </div>
                <span className="preview-menu">•••</span>
              </div>

              <div className="preview-stats">
                <div className="stat-card">
                  <span>Total Tasks</span>
                  <strong>128</strong>
                  <small>Across your team</small>
                </div>

                <div className="stat-card">
                  <span>Completed</span>
                  <strong className="gold-text">86</strong>
                  <small>Tasks finished</small>
                </div>
              </div>

              <div className="progress-heading">
                <span>Team Progress</span>
                <strong>72%</strong>
              </div>

              <div className="progress-track">
                <div className="progress-fill"></div>
              </div>

              <div className="preview-divider"></div>

              <div className="preview-task-heading">
                <span>Recent Tasks</span>
                <span className="gold-text">View all →</span>
              </div>

              <div className="task-row">
                <span className="task-icon">✦</span>
                <div>
                  <strong>Website Redesign</strong>
                  <small>Design Team</small>
                </div>
                <span className="task-status completed">Done</span>
              </div>

              <div className="task-row">
                <span className="task-icon">◇</span>
                <div>
                  <strong>Project Documentation</strong>
                  <small>Development Team</small>
                </div>
                <span className="task-status ongoing">Active</span>
              </div>

              <div className="task-row">
                <span className="task-icon">◎</span>
                <div>
                  <strong>Performance Review</strong>
                  <small>Management</small>
                </div>
                <span className="task-status pending">Pending</span>
              </div>
            </div>
          </div>
        </section>

        <section className="trust-section">
          <p>ONE PLATFORM. BETTER TEAMWORK.</p>
          <div className="trust-items">
            <span>✦ Task Management</span>
            <span>◇ Team Collaboration</span>
            <span>◎ Progress Tracking</span>
            <span>✧ AI Assistance</span>
          </div>
        </section>

        <section className="features-section" id="features">
          <div className="section-heading">
            <span className="section-label">WHAT WE OFFER</span>
            <h2>Everything your team needs.</h2>
            <p>
              Simplify daily operations and keep everyone moving
              towards the same goals.
            </p>
          </div>

          <div className="feature-grid">
            <div className="feature-card">
              <div className="feature-icon">◈</div>
              <h3>Smart Task Assignment</h3>
              <p>
                Assign responsibilities, set deadlines and keep
                every task organised.
              </p>
              <span className="feature-number">01</span>
            </div>

            <div className="feature-card">
              <div className="feature-icon">◎</div>
              <h3>Team Management</h3>
              <p>
                Manage employees, organise teams and oversee
                everyday activities.
              </p>
              <span className="feature-number">02</span>
            </div>

            <div className="feature-card">
              <div className="feature-icon">↗</div>
              <h3>Progress Tracking</h3>
              <p>
                Monitor task status and understand your team's
                overall productivity.
              </p>
              <span className="feature-number">03</span>
            </div>

            <div className="feature-card">
              <div className="feature-icon">✧</div>
              <h3>AI-Powered Assistance</h3>
              <p>
                Get intelligent assistance to support better
                planning and task management.
              </p>
              <span className="feature-number">04</span>
            </div>
          </div>
        </section>

        <section className="solutions-section" id="solutions">
          <div className="section-heading">
            <span className="section-label">BUILT FOR EVERY ROLE</span>
            <h2>One workspace. Two perspectives.</h2>
          </div>

          <div className="role-grid">
            <div className="role-card">
              <span className="role-label">01 / MANAGEMENT</span>
              <h3>Manager Workspace</h3>
              <p>
                Take control of your team's workflow. Add employees,
                assign tasks and monitor performance from one place.
              </p>
              <ul>
                <li>Employee management</li>
                <li>Task assignment</li>
                <li>Team progress monitoring</li>
              </ul>
            </div>

            <div className="role-card">
              <span className="role-label">02 / TEAM MEMBERS</span>
              <h3>Employee Workspace</h3>
              <p>
                Stay organised and focused. View assigned tasks,
                update progress and manage your daily responsibilities.
              </p>
              <ul>
                <li>Personal task dashboard</li>
                <li>Task status updates</li>
                <li>Deadline tracking</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="cta-section" id="about">
          <span className="section-label">MAKE WORK COUNT</span>
          <h2>Ready to work smarter?</h2>
          <p>Bring clarity, structure and intelligence to your workflow.</p>

          <Link to="/register" className="primary-button">
            Get Started Today ↗
          </Link>
        </section>
      </main>

      <footer className="footer">
        <Link to="/" className="brand">
          <span className="brand-icon">P</span>
          <span>PULSEWORK<span className="gold"> AI</span></span>
        </Link>

        <p>© 2026 Pulsework AI. All rights reserved.</p>
        <span className="footer-tag">WORK SMARTER. TOGETHER.</span>
      </footer>
    </div>
  );
}

// ================= REGISTER PAGE =================

function RegisterPage() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: ""
  });

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (formData.password.length < 6) {
      setError("Password must contain at least 6 characters.");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        "http://localhost:5000/api/auth/register",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            name: formData.name,
            email: formData.email,
            password: formData.password,
            role: "manager"
          })
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Registration failed.");
      }

      alert("Registration successful!");

      navigate("/login");

    } catch (err) {
      setError(err.message || "Unable to connect to server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">

      <header className="auth-navbar">
        <Link to="/" className="brand">
          <span className="brand-icon">P</span>
          <span>PULSEWORK<span className="gold"> AI</span></span>
        </Link>

        <Link to="/" className="auth-back">
          ← Back to Home
        </Link>
      </header>

      <main className="auth-main">

        <div className="register-card">

          <div className="register-heading">
            <span className="section-label">CREATE ACCOUNT</span>

            <h1>Get started with Pulsework AI</h1>

            <p>
              Create your manager account to manage your team
              and organise your work.
            </p>
          </div>

          <form onSubmit={handleSubmit}>

            <div className="register-field">
              <label htmlFor="name">Full Name</label>
              <input
                id="name"
                type="text"
                name="name"
                placeholder="Enter your full name"
                value={formData.name}
                onChange={handleChange}
                required
              />
            </div>

            <div className="register-field">
              <label htmlFor="email">Email Address</label>
              <input
                id="email"
                type="email"
                name="email"
                placeholder="Enter your email address"
                value={formData.email}
                onChange={handleChange}
                required
              />
            </div>

            <div className="register-field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                name="password"
                placeholder="Create a password"
                value={formData.password}
                onChange={handleChange}
                minLength={6}
                required
              />
            </div>

            <div className="register-field">
              <label htmlFor="confirmPassword">
                Confirm Password
              </label>
              <input
                id="confirmPassword"
                type="password"
                name="confirmPassword"
                placeholder="Re-enter your password"
                value={formData.confirmPassword}
                onChange={handleChange}
                required
              />
            </div>

            {error && (
              <p className="auth-error">{error}</p>
            )}

            <button
              type="submit"
              className="register-submit"
              disabled={loading}
            >
              {loading ? "Creating Account..." : "Create Account"}
            </button>

          </form>

          <div className="register-login">
            Already have an account?
            <Link to="/login"> Log in</Link>
          </div>

        </div>

      </main>

      <footer className="auth-footer">
        © 2026 Pulsework AI. All rights reserved.
      </footer>

    </div>
  );
}

// ================= LOGIN PLACEHOLDER =================

function LoginPage() {
  return (
    <div className="coming-soon">
      <Link to="/" className="brand">
        <span className="brand-icon">P</span>
        <span>PULSEWORK<span className="gold"> AI</span></span>
      </Link>

      <h1>Login Page</h1>
      <p>Login page will be connected in the next step.</p>

      <Link to="/" className="primary-button">
        Back to Home
      </Link>
    </div>
  );
}

// ================= APP ROUTES =================

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
          <Route path="/register" element={<Register />} />
        <Route path="/login" element={<LoginPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
