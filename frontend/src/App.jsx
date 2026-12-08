 
import { BrowserRouter, Routes, Route, Navigate, Link } from "react-router-dom";
import "./App.css";

import Register from "./pages/Register";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import { useAuth } from "./context/auth";

// Landing Page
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
          <a href="#about">About</a>
        </div>

        <div className="nav-actions">
          <Link to="/login" className="login-link">Login</Link>
          <Link to="/register" className="nav-button">Get Started</Link>
        </div>
      </nav>

      <main className="hero">
        <div className="hero-content">
          <div className="eyebrow">
            <span className="live-dot" />
            SMARTER WORK MANAGEMENT
          </div>

          <h1>
            Work Better.
            <br />
            Achieve <span>More.</span>
          </h1>

          <p className="hero-description">
            Manage your team, organize tasks, and track productivity
            with one simple workspace built for modern teams.
          </p>

          <div className="hero-actions">
            <Link to="/register" className="primary-button">Get Started ↗</Link>
            <Link to="/login" className="secondary-button">Login to Account</Link>
          </div>
          <p className="hero-note">✦ One clear workspace for your whole team</p>
        </div>

        <div className="hero-visual">
          <div className="visual-glow" />
          <div className="dashboard-preview">
            <div className="preview-top">
              <div>
                <span className="preview-label">WORKSPACE OVERVIEW</span>
                <h3>Team Productivity</h3>
              </div>
              <span className="preview-menu">•••</span>
            </div>

            <div className="preview-stats">
              <div className="stat-card"><span>Total tasks</span><strong>24</strong><small>Across your team</small></div>
              <div className="stat-card"><span>Completed</span><strong className="gold-text">18</strong><small>Tasks finished</small></div>
            </div>

            <div className="progress-heading">
              <span>Overall Progress</span>
              <strong>75%</strong>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: "75%" }} />
            </div>

            <div className="preview-divider" />
            <div className="preview-task-heading">
              <span>Recent tasks</span>
              <span className="gold-text">Team workspace</span>
            </div>
            <div className="task-row">
              <span className="task-icon">✦</span>
              <div><strong>Project planning</strong><small>Operations team</small></div>
              <span className="task-status completed">Done</span>
            </div>
            <div className="task-row">
              <span className="task-icon">◇</span>
              <div><strong>Website updates</strong><small>Design team</small></div>
              <span className="task-status ongoing">Active</span>
            </div>
          </div>
        </div>
      </main>

      <section className="features-section" id="features">
        <div className="section-heading">
          <span className="section-label">WHAT WE OFFER</span>
          <h2>Everything your team needs</h2>
          <p>One workspace to keep work organized and teams connected.</p>
        </div>

        <div className="feature-grid">
          <div className="feature-card">
            <span className="feature-icon">◈</span>
            <span className="feature-number">01</span>
            <h3>Task Management</h3>
            <p>Create, assign, and monitor tasks with a clear workflow.</p>
          </div>

          <div className="feature-card">
            <span className="feature-icon">◎</span>
            <span className="feature-number">02</span>
            <h3>Team Management</h3>
            <p>Manage employees and organize responsibilities efficiently.</p>
          </div>

          <div className="feature-card">
            <span className="feature-icon">↗</span>
            <span className="feature-number">03</span>
            <h3>Progress Tracking</h3>
            <p>Understand team progress and keep projects on track.</p>
          </div>

          <div className="feature-card">
            <span className="feature-icon">✧</span>
            <span className="feature-number">04</span>
            <h3>Role-based workspaces</h3>
            <p>Give managers and employees the tools that fit their work.</p>
          </div>
        </div>
      </section>

      <section className="cta-section" id="about">
        <span className="section-label">ABOUT PULSEWORK AI</span>
        <h2>A simpler way to work together.</h2>
        <p>
          Pulsework AI brings tasks, people, and productivity into
          one organized workspace.
        </p>
        <Link to="/register" className="primary-button">Create your workspace ↗</Link>
      </section>

      <footer className="footer">
        <Link to="/" className="brand">
          <span className="brand-icon">P</span>
          <span>PULSEWORK<span className="gold"> AI</span></span>
        </Link>
        <p>© 2026 Pulsework AI. All rights reserved.</p>
      </footer>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { session } = useAuth();
  return session ? children : <Navigate to="/login" replace />;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route
          path="/dashboard"
          element={<ProtectedRoute><Dashboard /></ProtectedRoute>}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
