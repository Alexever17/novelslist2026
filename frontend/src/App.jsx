import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { useAuth } from "./context/AuthContext";
import logoImage from "./assets/logo.png";

function App() {
  const { isAuthenticated, logout, user } = useAuth();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  const handleNavItemClick = () => {
    setIsMobileMenuOpen(false);
  };

  const handleLogout = () => {
    setIsMobileMenuOpen(false);
    logout();
  };

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className={`header-inner${isMobileMenuOpen ? " nav-open" : ""}`}>
          <NavLink
            aria-label="Alexever17 Novel Ranking"
            className="brand"
            onClick={handleNavItemClick}
            to="/"
          >
            <img alt="Alexever17 Novel Ranking" className="brand-logo" src={logoImage} />
          </NavLink>

          <button
            aria-controls="site-menu-panel"
            aria-expanded={isMobileMenuOpen}
            aria-label={isMobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            className={`nav-toggle${isMobileMenuOpen ? " active" : ""}`}
            onClick={() => setIsMobileMenuOpen((isOpen) => !isOpen)}
            type="button"
          >
            <span className="nav-toggle-line" />
            <span className="nav-toggle-line" />
            <span className="nav-toggle-line" />
          </button>

          <div className="menu-panel" id="site-menu-panel">
            <nav className="main-nav">
              <NavLink
                className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
                end
                onClick={handleNavItemClick}
                to="/"
              >
                Full List
              </NavLink>

              <NavLink
                className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
                onClick={handleNavItemClick}
                to="/contact"
              >
                Contact
              </NavLink>

              {isAuthenticated ? (
                <NavLink
                  className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
                  onClick={handleNavItemClick}
                  to="/admin"
                >
                  Creator
                </NavLink>
              ) : null}

              {!isAuthenticated && (
                <NavLink
                  className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
                  onClick={handleNavItemClick}
                  to="/login"
                >
                  Login
                </NavLink>
              )}
            </nav>

            {isAuthenticated ? (
              <div className="session-box">
                <span className="session-user">{user?.username}</span>
                <button className="btn btn-secondary" onClick={handleLogout} type="button">
                  Logout
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <main className="site-main">
        <Outlet />
      </main>

      <footer className="site-footer">
        This site does not use tracking cookies, analytics scripts, or advertising pixels. Only
        essential browser storage is used to keep the admin login session active.{" "}
        <Link className="site-footer-link" to="/privacy">
          Privacy Policy
        </Link>
        .
      </footer>
    </div>
  );
}

export default App;
