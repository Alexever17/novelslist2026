import { useState } from "react";
import { api } from "../api/client";
import contactHeroImage from "../assets/navbackground.jpg";

const INITIAL_FORM = {
  firstName: "",
  lastName: "",
  email: "",
  message: "",
};

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function ContactPage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  function onFieldChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  async function onSubmit(event) {
    event.preventDefault();
    setSubmitError("");
    setSubmitSuccess("");

    const payload = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
      message: form.message.trim(),
    };

    if (!payload.firstName) {
      setSubmitError("Please enter your first name.");
      return;
    }

    if (!payload.lastName) {
      setSubmitError("Please enter your last name.");
      return;
    }

    if (!payload.email) {
      setSubmitError("Please enter your email address.");
      return;
    }

    if (!isValidEmail(payload.email)) {
      setSubmitError("Please enter a valid email address.");
      return;
    }

    if (!payload.message) {
      setSubmitError("Please enter your message.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await api.submitContact(payload);
      setSubmitSuccess(
        response?.emailSent
          ? "Your message was sent successfully."
          : "Your message was submitted successfully.",
      );
      setForm(INITIAL_FORM);
    } catch (error) {
      setSubmitError(error.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="page-container contact-page">
      <section className="contact-hero">
        <div className="contact-hero-image-wrap">
          <img
            alt="City river landscape at sunset"
            className="contact-hero-image"
            src={contactHeroImage}
          />
        </div>

        <article className="contact-intro-card">
          <h1>Alexever17</h1>
          <p>
            This website started as a personal reading tracker and grew into a full archive of novels
            I have read, ranked, and reviewed over time.
          </p>
          <p>
            I built it to keep my notes organized, make rankings easier to compare, and share useful
            recommendations with other readers.
          </p>
        </article>
      </section>

      <section className="contact-content">
        <article className="contact-copy">
          <h2>Get in Touch</h2>
          <p>Use the form for questions, website feedback, or novel recommendations.</p>
        </article>

        <article className="contact-form-card">
          {submitError ? <div className="error-banner">{submitError}</div> : null}
          {submitSuccess ? <div className="success-banner">{submitSuccess}</div> : null}

          <form className="contact-form" noValidate onSubmit={onSubmit}>
            <div className="contact-name-grid">
              <label className="field">
                <span>First Name</span>
                <input
                  className="input-field"
                  name="firstName"
                  onChange={onFieldChange}
                  type="text"
                  value={form.firstName}
                />
              </label>

              <label className="field">
                <span>Last Name</span>
                <input
                  className="input-field"
                  name="lastName"
                  onChange={onFieldChange}
                  type="text"
                  value={form.lastName}
                />
              </label>
            </div>

            <label className="field">
              <span>Email</span>
              <input
                className="input-field"
                name="email"
                onChange={onFieldChange}
                type="email"
                value={form.email}
              />
            </label>

            <label className="field">
              <span>Message</span>
              <textarea
                className="textarea-field"
                name="message"
                onChange={onFieldChange}
                rows={6}
                value={form.message}
              />
            </label>

            <button className="btn btn-secondary full contact-submit" disabled={isSubmitting} type="submit">
              {isSubmitting ? "Submitting..." : "SUBMIT"}
            </button>

            <p className="contact-privacy-note">
              Your first name, last name, email, and message are only used to reply to your inquiry.
            </p>
          </form>
        </article>
      </section>
    </section>
  );
}

export default ContactPage;
