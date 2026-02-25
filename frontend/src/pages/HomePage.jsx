import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { api, resolvePictureUrl } from "../api/client";
import DropdownSelect from "../components/DropdownSelect";
import NovelCarousel from "../components/NovelCarousel";
import NovelModal from "../components/NovelModal";
import NovelTable from "../components/NovelTable";
import heroAvatar from "../assets/274858_1Whw0i.png";
import NotFoundPage from "./NotFoundPage";
import {
  STATUS_OPTIONS,
  buildNovelSlugIndex,
  formatStatus,
  getNovelSlugForNovel,
  normalizeNovelSlug,
  sortNovels,
} from "../utils/novels";

const NOVELS_PER_PAGE = 20;
const STATS_SELECTOR_OPTIONS = [
  { value: "rating", label: "Rating" },
  { value: "status", label: "Status" },
  { value: "origin", label: "Origin" },
];

const STATUS_SORT_ORDER = {
  reading: 0,
  finished: 1,
  dropped: 2,
  unknown: 3,
};
const VALID_STATUS_VALUES = new Set(
  STATUS_OPTIONS
    .filter((option) => option.value !== "all")
    .map((option) => option.value),
);
const REQUIRED_TEXT_FIELDS = [
  "title",
  "author",
  "description",
  "countryOfOrigin",
  "progress",
  "novelLink",
  "picture",
];

function hasTextValue(value) {
  return typeof value === "string" && value.trim() !== "";
}

function isCompleteNovelEntry(novel) {
  if (!novel || typeof novel !== "object") {
    return false;
  }

  const hasAllTextFields = REQUIRED_TEXT_FIELDS.every((fieldName) => hasTextValue(novel[fieldName]));
  if (!hasAllTextFields) {
    return false;
  }

  const rankingValue = Number(novel.ranking);
  if (!Number.isFinite(rankingValue)) {
    return false;
  }

  if (!hasTextValue(novel.dateOfEntry)) {
    return false;
  }

  const statusValue = String(novel.status || "").trim().toLowerCase();
  return VALID_STATUS_VALUES.has(statusValue);
}

function formatOriginLabel(originValue) {
  return String(originValue || "")
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => `${word.slice(0, 1).toUpperCase()}${word.slice(1).toLowerCase()}`)
    .join(" ");
}

function HomePage() {
  const navigate = useNavigate();
  const { novelSlug: routeNovelSlug } = useParams();
  const [novels, setNovels] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [searchValue, setSearchValue] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortField, setSortField] = useState("dateOfEntry");
  const [sortDirection, setSortDirection] = useState("desc");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInputValue, setPageInputValue] = useState("1");
  const [statsSelector, setStatsSelector] = useState("rating");

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setErrorMessage("");

    api.getNovels()
      .then((response) => {
        if (!cancelled) {
          const completeNovels = (response.novels || []).filter(isCompleteNovelEntry);
          setNovels(completeNovels);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setErrorMessage(error.message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const newestNovels = useMemo(() => {
    return sortNovels(novels, "dateOfEntry", "desc")
      .filter((novel) => {
        const coverSource = resolvePictureUrl(novel.picture);
        return typeof coverSource === "string" && coverSource.trim() !== "";
      })
      .slice(0, 10);
  }, [novels]);

  const slugIndex = useMemo(() => buildNovelSlugIndex(novels), [novels]);
  const normalizedRouteNovelSlug = useMemo(
    () => normalizeNovelSlug(routeNovelSlug),
    [routeNovelSlug],
  );
  const activeNovel = useMemo(() => {
    if (!normalizedRouteNovelSlug) {
      return null;
    }

    return slugIndex.novelBySlug.get(normalizedRouteNovelSlug) || null;
  }, [normalizedRouteNovelSlug, slugIndex]);

  const visibleNovels = useMemo(() => {
    const query = searchValue.trim().toLowerCase();

    const filtered = novels.filter((novel) => {
      const matchesStatus = statusFilter === "all" ? true : novel.status === statusFilter;
      if (!matchesStatus) {
        return false;
      }

      if (!query) {
        return true;
      }

      const haystack = [
        novel.title,
        novel.author,
        novel.description,
        novel.review,
        novel.countryOfOrigin,
        novel.progress,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });

    return sortNovels(filtered, sortField, sortDirection);
  }, [novels, searchValue, statusFilter, sortField, sortDirection]);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(visibleNovels.length / NOVELS_PER_PAGE)),
    [visibleNovels.length],
  );

  const pagedNovels = useMemo(() => {
    const startIndex = (currentPage - 1) * NOVELS_PER_PAGE;
    const endIndex = startIndex + NOVELS_PER_PAGE;
    return visibleNovels.slice(startIndex, endIndex);
  }, [visibleNovels, currentPage]);

  const pageStartEntry = visibleNovels.length === 0 ? 0 : (currentPage - 1) * NOVELS_PER_PAGE + 1;
  const pageEndEntry = Math.min(currentPage * NOVELS_PER_PAGE, visibleNovels.length);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchValue, statusFilter, sortField, sortDirection]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  useEffect(() => {
    setPageInputValue(String(currentPage));
  }, [currentPage]);

  const statsChart = useMemo(() => {
    const buckets = new Map();

    novels.forEach((novel) => {
      if (statsSelector === "status") {
        const normalizedStatus = String(novel.status || "").trim().toLowerCase();
        const statusKey = normalizedStatus || "unknown";
        const statusLabel = statusKey === "unknown" ? "Unknown" : formatStatus(statusKey);

        const existingStatus = buckets.get(statusKey) || {
          key: statusKey,
          label: statusLabel,
          count: 0,
        };
        existingStatus.count += 1;
        buckets.set(statusKey, existingStatus);
        return;
      }

      if (statsSelector === "origin") {
        const normalizedOrigin = String(novel.countryOfOrigin || "").trim().toLowerCase();
        const originKey = normalizedOrigin || "unknown";
        const originLabel = originKey === "unknown" ? "Unknown" : formatOriginLabel(originKey);

        const existingOrigin = buckets.get(originKey) || {
          key: originKey,
          label: originLabel,
          count: 0,
        };
        existingOrigin.count += 1;
        buckets.set(originKey, existingOrigin);
        return;
      }

      const numericRanking = Number(novel.ranking);
      const isRankingValid = Number.isFinite(numericRanking);
      const roundedRanking = isRankingValid ? String(Math.round(numericRanking)) : "unrated";
      const rankingLabel = roundedRanking === "unrated" ? "Unrated" : `${roundedRanking} / 10`;
      const existingRanking = buckets.get(roundedRanking) || {
        key: roundedRanking,
        label: rankingLabel,
        count: 0,
      };
      existingRanking.count += 1;
      buckets.set(roundedRanking, existingRanking);
    });

    const values = Array.from(buckets.values());

    values.sort((first, second) => {
      if (statsSelector === "status") {
        const firstOrder = STATUS_SORT_ORDER[first.key] ?? 99;
        const secondOrder = STATUS_SORT_ORDER[second.key] ?? 99;
        return firstOrder - secondOrder || second.count - first.count;
      }

      if (statsSelector === "origin") {
        return second.count - first.count || first.label.localeCompare(second.label);
      }

      if (first.key === "unrated") {
        return 1;
      }
      if (second.key === "unrated") {
        return -1;
      }
      return Number(second.key) - Number(first.key);
    });

    return {
      groups: values,
      maxCount: values.reduce((maxValue, entry) => Math.max(maxValue, entry.count), 1),
    };
  }, [novels, statsSelector]);

  function handleSort(nextField) {
    setSortDirection((currentDirection) => {
      if (sortField === nextField) {
        return currentDirection === "asc" ? "desc" : "asc";
      }
      return "desc";
    });
    setSortField(nextField);
  }

  function commitPageInput(rawValue) {
    const parsedPage = Number.parseInt(rawValue, 10);
    if (!Number.isFinite(parsedPage)) {
      setPageInputValue(String(currentPage));
      return;
    }

    const boundedPage = Math.min(totalPages, Math.max(1, parsedPage));
    setCurrentPage(boundedPage);
    setPageInputValue(String(boundedPage));
  }

  function onPageInputChange(event) {
    const nextValue = event.target.value.replace(/[^\d]/g, "");
    setPageInputValue(nextValue);
  }

  function onPageInputBlur() {
    commitPageInput(pageInputValue);
  }

  function onPageInputSubmit(event) {
    event.preventDefault();
    commitPageInput(pageInputValue);
  }

  function handleOpenNovel(novel) {
    const novelSlug = getNovelSlugForNovel(novel, slugIndex);
    if (!novelSlug) {
      return;
    }

    navigate(`/${encodeURIComponent(novelSlug)}`);
  }

  function handleCloseNovel() {
    if (!normalizedRouteNovelSlug) {
      return;
    }

    navigate("/", { replace: true });
  }

  const isUnknownNovelRoute = Boolean(normalizedRouteNovelSlug)
    && !isLoading
    && !errorMessage
    && !activeNovel;

  if (isUnknownNovelRoute) {
    return <NotFoundPage />;
  }

  return (
    <section className="page-container">
      {!isLoading && !errorMessage ? (
        <NovelCarousel novels={newestNovels} onOpenNovel={handleOpenNovel} />
      ) : null}

      <section className="home-intro-grid">
        <section className="hero home-hero">
          <div className="home-hero-top">
            <div className="home-hero-profile">
              <div className="home-hero-avatar">
                <img alt="Alex avatar" className="home-hero-avatar-image" src={heroAvatar} />
              </div>

              <div className="home-hero-identity">
                <p className="home-hero-name">Alex</p>
                <p className="home-hero-role">Reader of Novels</p>
              </div>
            </div>
          </div>

          <div className="home-hero-copy">
            <h1 className="home-hero-title">Welcome!</h1>

            <p className="home-hero-text">
              Novels have been my favorite escape for years, and I built this website to share that passion with you. This is my complete reading archive, where you can browse every novel I’ve read and discover the stories that stayed with me. I hope it also helps you find your next great read.
            </p>
          </div>
        </section>

        <section className="panel home-statistics">
          <div className="home-statistics-head">
            <h2 className="section-title">Statistics</h2>
            <div className="home-statistics-selector">
              <span>Group by</span>
              <DropdownSelect
                ariaLabel="Group statistics by"
                onChange={setStatsSelector}
                options={STATS_SELECTOR_OPTIONS}
                value={statsSelector}
              />
            </div>
          </div>

          <p className="home-statistics-summary">
            {novels.length} complete novels currently in the database.
          </p>

          {isLoading ? <p className="muted-text">Loading statistics...</p> : null}

          {!isLoading && !statsChart.groups.length ? (
            <p className="muted-text">No data available yet.</p>
          ) : null}

          {!isLoading && statsChart.groups.length ? (
            <div className="statistics-chart">
              {statsChart.groups.map((entry) => {
                const barWidth = (entry.count / statsChart.maxCount) * 100;

                return (
                  <div className="statistics-row" key={entry.key}>
                    <span className="statistics-label">{entry.label}</span>

                    <div className="statistics-track">
                      <span className="statistics-bar" style={{ width: `${barWidth}%` }} />
                    </div>

                    <span className="statistics-count">{entry.count}</span>
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>
      </section>

      {isLoading ? <div className="loading-card">Loading novels...</div> : null}
      {errorMessage ? <div className="error-banner">{errorMessage}</div> : null}

      {!isLoading && !errorMessage ? (
        <>
          <section className="panel database-panel">
            <div className="panel-head">
              <h2 className="section-title">Novel database</h2>
            </div>

            <div className="control-grid">
              <input
                className="input-field"
                onChange={(event) => setSearchValue(event.target.value)}
                placeholder="Search title, author, review, description..."
                type="search"
                value={searchValue}
              />

              <DropdownSelect
                ariaLabel="Filter novels by status"
                onChange={setStatusFilter}
                options={STATUS_OPTIONS}
                value={statusFilter}
              />
            </div>

            <NovelTable
              novels={pagedNovels}
              onOpenNovel={handleOpenNovel}
              onSort={handleSort}
              sortDirection={sortDirection}
              sortField={sortField}
            />

            <div className="panel-foot">
              <div aria-label="Novel database pagination" className="pagination-bar" role="navigation">
                <p className="pagination-meta">
                  Showing {pageStartEntry}-{pageEndEntry} of {visibleNovels.length} entries
                </p>

                <div className="pagination-actions">
                  <button
                    className="btn btn-secondary"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                    type="button"
                  >
                    Previous
                  </button>
                  <form className="pagination-page-form" onSubmit={onPageInputSubmit}>
                    <label className="pagination-meta" htmlFor="pagination-page-input">
                      Page
                    </label>
                    <input
                      className="pagination-page-input"
                      id="pagination-page-input"
                      inputMode="numeric"
                      onBlur={onPageInputBlur}
                      onChange={onPageInputChange}
                      type="text"
                      value={pageInputValue}
                    />
                    <span className="pagination-meta">of {totalPages}</span>
                  </form>
                  <button
                    className="btn btn-secondary"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                    type="button"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </section>
        </>
      ) : null}

      <NovelModal novel={activeNovel} onClose={handleCloseNovel} />
    </section>
  );
}

export default HomePage;
