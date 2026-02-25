function PrivacyPage() {
  return (
    <section className="page-container narrow">
      <article className="panel privacy-panel">
        <h1>Privacy Policy</h1>
        <p className="muted-text privacy-updated">Last updated: February 14, 2026</p>

        <section className="privacy-section">
          <h2>Scope</h2>
          <p>
            This policy explains which personal data is processed on this website and why.
          </p>
        </section>

        <section className="privacy-section">
          <h2>Data We Process</h2>
          <ul>
            <li>
              Contact form submissions: first name, last name, email address, and message text.
            </li>
            <li>Admin account data: username, password hash, and password salt.</li>
            <li>
              Admin session data: an authentication token stored in browser storage for admin login
              persistence.
            </li>
          </ul>
        </section>

        <section className="privacy-section">
          <h2>Why We Process Data</h2>
          <ul>
            <li>To respond to contact inquiries.</li>
            <li>To secure admin access and manage the novel catalog.</li>
            <li>To maintain and protect the website.</li>
          </ul>
        </section>

        <section className="privacy-section">
          <h2>Cookies And Tracking</h2>
          <p>
            This website does not use tracking cookies, advertising pixels, or analytics scripts.
            Only essential storage for admin authentication is used.
          </p>
        </section>

        <section className="privacy-section">
          <h2>Third-Party Services</h2>
          <ul>
            <li>
              Contact emails may be delivered through Resend when configured by the website owner.
            </li>
            <li>
              Google Fonts are loaded from Google servers, which may receive technical request data
              such as IP address and user-agent information.
            </li>
          </ul>
        </section>

        <section className="privacy-section">
          <h2>Data Retention</h2>
          <p>
            Contact form submissions are currently retained until manually removed. Admin account and
            catalog data are retained while the website is maintained.
          </p>
        </section>

        <section className="privacy-section">
          <h2>Your Rights And Requests</h2>
          <p>
            To request access, correction, or deletion of your contact submission data, use the
            contact form on the Contact page.
          </p>
        </section>

        <section className="privacy-section">
          <h2>Policy Changes</h2>
          <p>This policy may be updated. The date at the top shows the most recent revision.</p>
        </section>
      </article>
    </section>
  );
}

export default PrivacyPage;
