const RESPONSIVE_IMAGE_VARIANTS = {
  carouselCover: {
    sizes: "(max-width: 720px) 240px, 280px",
    widths: [240, 360, 480, 640],
  },
  tableCover: {
    sizes: "62px",
    widths: [62, 124, 186],
  },
  modalCover: {
    sizes: "(max-width: 900px) min(70vw, 250px), 250px",
    widths: [250, 400, 500],
  },
  previewCover: {
    sizes: "230px",
    widths: [230, 460],
  },
};

function getUrlBase() {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }

  return "http://localhost";
}

function withNumericQueryParam(urlString, paramName, nextValue) {
  const url = new URL(urlString, getUrlBase());
  url.searchParams.set(paramName, String(nextValue));
  return url.toString();
}

function normalizeCandidateWidths(widths, maxWidth) {
  return [...new Set(
    widths
      .map((value) => Math.round(Math.min(value, maxWidth)))
      .filter((value) => Number.isFinite(value) && value > 0),
  )].sort((first, second) => first - second);
}

export function getResponsiveImageProps(source, variantName) {
  const normalizedSource = String(source || "").trim();
  const variant = RESPONSIVE_IMAGE_VARIANTS[variantName];

  if (!normalizedSource) {
    return {
      sizes: variant?.sizes,
      src: "",
      srcSet: undefined,
    };
  }

  if (!variant || normalizedSource.startsWith("data:")) {
    return {
      src: normalizedSource,
      srcSet: undefined,
      sizes: variant?.sizes,
    };
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(normalizedSource, getUrlBase());
  } catch {
    return {
      src: normalizedSource,
      srcSet: undefined,
      sizes: variant.sizes,
    };
  }

  const widthParamName = parsedUrl.searchParams.has("width")
    ? "width"
    : (parsedUrl.searchParams.has("w") ? "w" : "");

  if (!widthParamName) {
    return {
      src: normalizedSource,
      srcSet: undefined,
      sizes: variant.sizes,
    };
  }

  const rawWidth = parsedUrl.searchParams.get(widthParamName);
  const originalWidth = Number.parseInt(String(rawWidth || ""), 10);

  if (!Number.isFinite(originalWidth) || originalWidth <= 0) {
    return {
      src: normalizedSource,
      srcSet: undefined,
      sizes: variant.sizes,
    };
  }

  const candidateWidths = normalizeCandidateWidths(variant.widths, originalWidth);
  if (!candidateWidths.length) {
    return {
      src: normalizedSource,
      srcSet: undefined,
      sizes: variant.sizes,
    };
  }

  const srcSet = candidateWidths
    .map((width) => `${withNumericQueryParam(normalizedSource, widthParamName, width)} ${width}w`)
    .join(", ");

  return {
    sizes: variant.sizes,
    src: withNumericQueryParam(normalizedSource, widthParamName, candidateWidths[0]),
    srcSet,
  };
}

export function handleImageFallbackError(event, fallbackSrc) {
  if (!event?.currentTarget) {
    return;
  }

  const image = event.currentTarget;
  image.onerror = null;
  image.srcset = "";
  image.sizes = "";
  if (typeof fallbackSrc === "string") {
    image.src = fallbackSrc;
  }
}
