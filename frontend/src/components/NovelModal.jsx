import { useEffect } from "react";
import { createPortal } from "react-dom";
import { resolvePictureUrl } from "../api/client";
import { getResponsiveImageProps, handleImageFallbackError } from "../utils/images";
import { FALLBACK_COVER, formatDate, formatStatus } from "../utils/novels";

function formatOrigin(value) {
  const normalized = String(value || "").trim();
  if (!normalized) {
    return "-";
  }

  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function NovelModal({ novel, onClose }) {
  useEffect(() => {
    if (!novel) {
      return undefined;
    }

    function onKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [novel, onClose]);

  useEffect(() => {
    if (!novel) {
      return undefined;
    }

    const { style } = document.body;
    const previousOverflow = style.overflow;
    const previousPaddingRight = style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      style.overflow = previousOverflow;
      style.paddingRight = previousPaddingRight;
    };
  }, [novel]);

  if (!novel) {
    return null;
  }

  const resolvedCover = resolvePictureUrl(novel.picture) || FALLBACK_COVER;
  const responsiveImageProps = getResponsiveImageProps(resolvedCover, "modalCover");

  return createPortal(
    <div
      aria-modal="true"
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="dialog"
    >
      <article className="modal-card">
        <button className="btn btn-secondary modal-close" onClick={onClose} type="button">
          Close
        </button>

        <div className="modal-columns">
          <div className="modal-column modal-column-left">
            <div className="cover-wrap large modal-cover">
              <img
                alt={`${novel.title} cover`}
                className="cover-image"
                decoding="async"
                onError={(event) => {
                  handleImageFallbackError(event, FALLBACK_COVER);
                }}
                sizes={responsiveImageProps.sizes}
                src={responsiveImageProps.src || FALLBACK_COVER}
                srcSet={responsiveImageProps.srcSet}
              />
            </div>

            <section className="modal-section modal-section-review">
              <h3>Review</h3>
              <p>{novel.review || "No review yet."}</p>
            </section>
          </div>

          <div className="modal-column modal-column-right">
            <div className="modal-summary">
              <header className="modal-header">
                <h2>{novel.title}</h2>
                <p className="modal-author">By {novel.author || "Unknown author"}</p>
              </header>

              <div className="modal-chips" aria-label="Novel metadata">
                <div className="modal-chip-row">
                  <span className={`status-pill status-${novel.status}`}>{formatStatus(novel.status)}</span>
                  <span className="modal-chip modal-chip-outline">Rank: {novel.ranking ?? "-"} / 10</span>
                  <span className="modal-chip modal-chip-outline">Progress: {novel.progress || "-"}</span>
                </div>
                <div className="modal-chip-row">
                  <span className="modal-chip modal-chip-muted">Entry: {formatDate(novel.dateOfEntry)}</span>
                  <span className="modal-chip modal-chip-muted">Origin: {formatOrigin(novel.countryOfOrigin)}</span>
                </div>
              </div>
            </div>

            <section className="modal-section modal-section-description">
              <h3>Description</h3>
              <p>{novel.description || "No description yet."}</p>
              {novel.novelLink ? (
              <div className="action-row modal-action-row">
                <a className="btn btn-primary" href={novel.novelLink} rel="noreferrer" target="_blank">
                  Open Novel Link
                </a>
              </div>
            ) : null}
            </section>

            
          </div>
        </div>
      </article>
    </div>,
    document.body,
  );
}

export default NovelModal;
