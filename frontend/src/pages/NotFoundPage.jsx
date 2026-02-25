import { Link } from "react-router";

function NotFoundPage() {
  return (
    <section className="page-container narrow">
      <article className="panel not-found-panel">
        <p aria-hidden="true" className="not-found-code">
          404
        </p>
        <h1>This page is missing from the shelf</h1>
        <p className="not-found-lead">
          The link you opened does not point to an available page. It may have been moved, removed,
          or typed incorrectly.
        </p>

        <div className="not-found-actions">
          <Link className="btn btn-primary" to="/">
            Back to library
          </Link>
          <Link className="btn btn-secondary" to="/contact">
            Contact
          </Link>
        </div>

        <p className="not-found-hint">Tip: Use the header navigation to continue browsing.</p>
      </article>
    </section>
  );
}

export default NotFoundPage;
