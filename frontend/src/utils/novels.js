export const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "reading", label: "Reading" },
  { value: "finished", label: "Finished" },
  { value: "dropped", label: "Dropped" },
];

export const STATUS_LABELS = {
  reading: "Reading",
  finished: "Finished",
  dropped: "Dropped",
};

export const FALLBACK_COVER =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='320' viewBox='0 0 240 320'%3E%3Crect width='240' height='320' fill='%23dde7e7'/%3E%3Ctext x='50%25' y='45%25' text-anchor='middle' font-family='Arial' font-size='18' fill='%23606d6d'%3ENo Cover%3C/text%3E%3Ctext x='50%25' y='55%25' text-anchor='middle' font-family='Arial' font-size='16' fill='%23606d6d'%3EAvailable%3C/text%3E%3C/svg%3E";

export function formatStatus(status) {
  return STATUS_LABELS[status] || "Unknown";
}

export function formatDate(value) {
  if (!value) {
    return "Unknown";
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-");
    return `${day}.${month}.${year}`;
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return value;
  }

  return parsedDate.toLocaleDateString();
}

export function normalizeNovelSlug(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9-]+/g, "")
    .trim();
}

function tokenizeTitleForSlug(title) {
  return String(title || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function buildNovelSlugBase(title, fallback = "novel") {
  const words = tokenizeTitleForSlug(title);
  if (!words.length) {
    return normalizeNovelSlug(fallback) || "novel";
  }

  const slugBase = words.length > 3
    ? words.map((word) => word.slice(0, 1)).join("")
    : words.join("");

  return normalizeNovelSlug(slugBase) || "novel";
}

function getNovelIdKey(novel, fallbackIndex) {
  if (novel && novel.id !== null && novel.id !== undefined && String(novel.id).trim() !== "") {
    return String(novel.id);
  }

  return `row-${fallbackIndex}`;
}

export function buildNovelSlugIndex(novels) {
  const preparedEntries = (novels || []).map((novel, index) => {
    const idKey = getNovelIdKey(novel, index);
    const baseSlug = buildNovelSlugBase(novel?.title, idKey);

    return {
      baseSlug,
      idKey,
      novel,
    };
  });

  const baseSlugCounts = new Map();
  preparedEntries.forEach(({ baseSlug }) => {
    baseSlugCounts.set(baseSlug, (baseSlugCounts.get(baseSlug) || 0) + 1);
  });

  const novelBySlug = new Map();
  const slugByNovelId = new Map();

  preparedEntries.forEach(({ novel, idKey, baseSlug }) => {
    const isDuplicateBase = (baseSlugCounts.get(baseSlug) || 0) > 1;
    const finalSlug = isDuplicateBase ? `${baseSlug}-${normalizeNovelSlug(idKey)}` : baseSlug;

    novelBySlug.set(finalSlug, novel);
    slugByNovelId.set(idKey, finalSlug);
  });

  return {
    novelBySlug,
    slugByNovelId,
  };
}

export function getNovelSlugForNovel(novel, slugIndex) {
  if (!novel || !slugIndex?.slugByNovelId) {
    return "";
  }

  const idKey = getNovelIdKey(novel, 0);
  return slugIndex.slugByNovelId.get(idKey) || "";
}

function normalizeForSort(value) {
  return String(value || "").trim().toLowerCase();
}

function toDateTimestamp(value) {
  const timestamp = Date.parse(value || "");
  if (Number.isNaN(timestamp)) {
    return 0;
  }
  return timestamp;
}

function toRankingValue(value) {
  if (value === "" || value === null || value === undefined) {
    return -1;
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return -1;
  }
  return numeric;
}

function toDirectionalNumberComparison(firstValue, secondValue, sortDirection) {
  return sortDirection === "asc" ? firstValue - secondValue : secondValue - firstValue;
}

function parseProgressForSort(value) {
  const normalized = String(value || "").trim().replace(/\s+/g, "");
  const hasVolumeMarker = /v/i.test(normalized);
  const hasChapterMarker = /c/i.test(normalized);
  const volumeMatch = normalized.match(/v(\d+(?:\.\d+)?)/i);
  const chapterMatch = normalized.match(/c(\d+(?:\.\d+)?)/i);
  const volumeValue = volumeMatch ? Number.parseFloat(volumeMatch[1]) : Number.NEGATIVE_INFINITY;
  const chapterValue = chapterMatch ? Number.parseFloat(chapterMatch[1]) : Number.NEGATIVE_INFINITY;

  if (hasChapterMarker && !hasVolumeMarker && chapterMatch) {
    return {
      group: "chapterOnly",
      volumeValue,
      chapterValue,
      normalized,
    };
  }

  if (hasVolumeMarker && volumeMatch) {
    return {
      group: "volumeBased",
      volumeValue,
      chapterValue,
      normalized,
    };
  }

  return {
    group: "fallback",
    volumeValue,
    chapterValue,
    normalized,
  };
}

function compareProgress(firstProgress, secondProgress, sortDirection) {
  const first = parseProgressForSort(firstProgress);
  const second = parseProgressForSort(secondProgress);
  const groupOrder = {
    chapterOnly: 0,
    volumeBased: 1,
    fallback: 2,
  };

  if (first.group !== second.group) {
    return groupOrder[first.group] - groupOrder[second.group];
  }

  if (first.group === "chapterOnly") {
    return toDirectionalNumberComparison(first.chapterValue, second.chapterValue, sortDirection);
  }

  if (first.group === "volumeBased") {
    const volumeComparison = toDirectionalNumberComparison(first.volumeValue, second.volumeValue, sortDirection);
    if (volumeComparison !== 0) {
      return volumeComparison;
    }

    return toDirectionalNumberComparison(first.chapterValue, second.chapterValue, sortDirection);
  }

  return sortDirection === "asc"
    ? first.normalized.localeCompare(second.normalized)
    : second.normalized.localeCompare(first.normalized);
}

export function sortNovels(novels, sortField = "dateOfEntry", sortDirection = "desc") {
  const direction = sortDirection === "asc" ? 1 : -1;

  return [...novels].sort((first, second) => {
    let comparison = 0;

    switch (sortField) {
      case "title":
        comparison = normalizeForSort(first.title).localeCompare(normalizeForSort(second.title));
        break;
      case "author":
        comparison = normalizeForSort(first.author).localeCompare(normalizeForSort(second.author));
        break;
      case "ranking":
        comparison = toRankingValue(first.ranking) - toRankingValue(second.ranking);
        break;
      case "status":
        comparison = normalizeForSort(first.status).localeCompare(normalizeForSort(second.status));
        break;
      case "progress":
        comparison = compareProgress(first.progress, second.progress, sortDirection);
        break;
      case "dateOfEntry":
      default:
        comparison = toDateTimestamp(first.dateOfEntry) - toDateTimestamp(second.dateOfEntry);
        break;
    }

    if (comparison === 0) {
      comparison = normalizeForSort(first.title).localeCompare(normalizeForSort(second.title));
    }

    if (sortField === "progress") {
      return comparison;
    }

    return comparison * direction;
  });
}
