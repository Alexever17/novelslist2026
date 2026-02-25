import { useRef } from "react";
import { resolvePictureUrl } from "../api/client";
import { getResponsiveImageProps, handleImageFallbackError } from "../utils/images";
import { FALLBACK_COVER } from "../utils/novels";

function NovelCarousel({ novels, onOpenNovel }) {
  const stripRef = useRef(null);
  const novelsWithCover = novels.filter((novel) => {
    const coverSource = resolvePictureUrl(novel.picture);
    return typeof coverSource === "string" && coverSource.trim() !== "";
  });

  function scrollStrip(direction) {
    if (!stripRef.current) {
      return;
    }

    const strip = stripRef.current;
    const cardOffsets = [...strip.querySelectorAll(".carousel-card")]
      .map((card) => card.offsetLeft)
      .sort((first, second) => first - second);

    if (!cardOffsets.length) {
      return;
    }

    const currentLeft = strip.scrollLeft;
    const tolerance = 2;
    let nextLeft = currentLeft;

    if (direction > 0) {
      nextLeft = cardOffsets.find((offset) => offset > currentLeft + tolerance) ?? strip.scrollWidth;
    } else {
      const previousOffsets = cardOffsets.filter((offset) => offset < currentLeft - tolerance);
      nextLeft = previousOffsets[previousOffsets.length - 1] ?? 0;
    }

    strip.scrollTo({
      left: Math.round(nextLeft),
      behavior: "smooth",
    });
  }

  if (!novelsWithCover.length) {
    return (
      <section className="panel feature-panel">
        <h2 className="section-title">Newest additions</h2>
        <p className="muted-text">No novels with covers yet. Add your first entry in the Admin section.</p>
      </section>
    );
  }

  return (
    <section className="panel feature-panel">
      <div className="panel-head">
        <h2 className="section-title">Newest additions</h2>
        <div className="carousel-controls">
          <button className="btn btn-secondary" onClick={() => scrollStrip(-1)} type="button">
            Prev
          </button>
          <button className="btn btn-secondary" onClick={() => scrollStrip(1)} type="button">
            Next
          </button>
        </div>
      </div>

      <div className="feature-carousel-shell">
        <div className="carousel-strip" ref={stripRef}>
          {novelsWithCover.map((novel) => {
            const resolvedCover = resolvePictureUrl(novel.picture) || FALLBACK_COVER;
            const responsiveImageProps = getResponsiveImageProps(resolvedCover, "carouselCover");

            return (
              <article className="carousel-card" key={novel.id}>
                <h3 className="card-title carousel-card-title">
                  <span className="carousel-card-clamp">{novel.title}</span>
                </h3>

                <div className="cover-wrap">
                  <img
                    alt={`${novel.title} cover`}
                    className="cover-image"
                    decoding="async"
                    loading="lazy"
                    onError={(event) => {
                      handleImageFallbackError(event, FALLBACK_COVER);
                    }}
                    sizes={responsiveImageProps.sizes}
                    src={responsiveImageProps.src || FALLBACK_COVER}
                    srcSet={responsiveImageProps.srcSet}
                  />
                </div>

                <div className="card-content">
                  <p className="card-meta carousel-card-clamp">
                    Rating: {novel.ranking ?? "-"} / 10
                  </p>

                  <div className="action-row">
                    <button className="btn btn-secondary" onClick={() => onOpenNovel(novel)} type="button">
                      <span className="carousel-card-clamp">More Info</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default NovelCarousel;
