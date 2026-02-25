import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { useAuth } from "../context/AuthContext";

function LoginPage() {
  const { isAuthenticated, isBootstrapping, login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  if (isAuthenticated) {
    return <Navigate replace to="/admin" />;
  }

  async function onSubmit(event) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage("");

    const credentials = {
      username: username.trim(),
      password,
    };

    try {
      await login(credentials);
      navigate("/admin", { replace: true });
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="page-container narrow">
      <article className="auth-card">
        <h1>Sign In - Admin</h1>

        {isBootstrapping ? <div className="loading-card compact">Checking session...</div> : null}
        {errorMessage ? <div className="error-banner compact">{errorMessage}</div> : null}

        <form className="auth-form" onSubmit={onSubmit}>
          <label className="field">
            <span>Username</span>
            <input
              className="input-field"
              onChange={(event) => setUsername(event.target.value)}
              required
              type="text"
              value={username}
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              className="input-field"
              minLength={8}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>

          <button className="btn btn-primary full" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Please wait..." : "Login"}
          </button>
        </form>
      </article>
    </section>
  );
}

export default LoginPage;
