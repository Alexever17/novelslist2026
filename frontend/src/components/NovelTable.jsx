import { resolvePictureUrl } from "../api/client";
import { getResponsiveImageProps, handleImageFallbackError } from "../utils/images";
import { FALLBACK_COVER, formatDate, formatStatus } from "../utils/novels";

const DESCRIPTION_PREVIEW_WORDS = 24;

function sortArrow(currentSortField, currentDirection, headerField) {
  if (currentSortField !== headerField) {
    return "";
  }
  return currentDirection === "asc" ? "^" : "v";
}

function sortButtonClass(currentSortField, headerField) {
  return currentSortField === headerField ? "table-sort is-active" : "table-sort";
}

function formatDescriptionPreview(description, maxWords = DESCRIPTION_PREVIEW_WORDS) {
  const normalizedDescription = String(description || "").replace(/\s+/g, " ").trim();
  if (!normalizedDescription) {
    return "-";
  }

  const words = normalizedDescription.split(" ");
  if (words.length <= maxWords) {
    return normalizedDescription;
  }

  return `${words.slice(0, maxWords).join(" ")}...`;
}

function formatDateShort(value) {
  if (!value) {
    return "Unknown";
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-");
    return `${day}.${month}.${year.slice(-2)}`;
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return value;
  }

  const day = String(parsedDate.getDate()).padStart(2, "0");
  const month = String(parsedDate.getMonth() + 1).padStart(2, "0");
  const year = String(parsedDate.getFullYear()).slice(-2);
  return `${day}.${month}.${year}`;
}

function NovelTable({
  novels,
  sortField,
  sortDirection,
  onSort,
  onOpenNovel,
  showManageActions = false,
  onEditNovel,
  onDeleteNovel,
}) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Picture</th>
            <th>
              <button
                className={sortButtonClass(sortField, "title")}
                onClick={() => onSort("title")}
                type="button"
              >
                <span className="table-sort-label">Title</span>
                <span className="table-sort-arrow">{sortArrow(sortField, sortDirection, "title") || "\u00A0"}</span>
              </button>
            </th>
            <th>
              <button
                className={sortButtonClass(sortField, "author")}
                onClick={() => onSort("author")}
                type="button"
              >
                <span className="table-sort-label">Author</span>
                <span className="table-sort-arrow">
                  {sortArrow(sortField, sortDirection, "author") || "\u00A0"}
                </span>
              </button>
            </th>
            <th>
              <button
                className={sortButtonClass(sortField, "ranking")}
                onClick={() => onSort("ranking")}
                type="button"
              >
                <span className="table-sort-label">Rank</span>
                <span className="table-sort-arrow">
                  {sortArrow(sortField, sortDirection, "ranking") || "\u00A0"}
                </span>
              </button>
            </th>
            <th>
              <button
                className={sortButtonClass(sortField, "dateOfEntry")}
                onClick={() => onSort("dateOfEntry")}
                type="button"
              >
                <span className="table-sort-label">Added</span>
                <span className="table-sort-arrow">
                  {sortArrow(sortField, sortDirection, "dateOfEntry") || "\u00A0"}
                </span>
              </button>
            </th>
            <th>
              <button
                className={sortButtonClass(sortField, "status")}
                onClick={() => onSort("status")}
                type="button"
              >
                <span className="table-sort-label">Status</span>
                <span className="table-sort-arrow">
                  {sortArrow(sortField, sortDirection, "status") || "\u00A0"}
                </span>
              </button>
            </th>
            <th>
              <button
                className={sortButtonClass(sortField, "progress")}
                onClick={() => onSort("progress")}
                type="button"
              >
                <span className="table-sort-label">Progress</span>
                <span className="table-sort-arrow">
                  {sortArrow(sortField, sortDirection, "progress") || "\u00A0"}
                </span>
              </button>
            </th>
            <th>Description</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody>
          {!novels.length ? (
            <tr>
              <td className="empty-row" colSpan={9}>
                No entries match this filter.
              </td>
            </tr>
          ) : (
            novels.map((novel) => {
              const resolvedCover = resolvePictureUrl(novel.picture) || FALLBACK_COVER;
              const responsiveImageProps = getResponsiveImageProps(resolvedCover, "tableCover");

              return (
                <tr key={novel.id}>
                  <td>
                    <img
                      alt={`${novel.title} cover`}
                      className="table-cover"
                      decoding="async"
                      loading="lazy"
                      onError={(event) => {
                        handleImageFallbackError(event, FALLBACK_COVER);
                      }}
                      sizes={responsiveImageProps.sizes}
                      src={responsiveImageProps.src || FALLBACK_COVER}
                      srcSet={responsiveImageProps.srcSet}
                    />
                  </td>
                  <td className="title-cell">{novel.title}</td>
                  <td className="author-cell">{novel.author || "-"}</td>
                  <td>{novel.ranking ?? "-"} / 10</td>
                  <td>
                    <span className="table-date-long">{formatDate(novel.dateOfEntry)}</span>
                    <span className="table-date-short">{formatDateShort(novel.dateOfEntry)}</span>
                  </td>
                  <td>
                    <span className={`status-pill status-${novel.status}`}>{formatStatus(novel.status)}</span>
                  </td>
                  <td>{novel.progress || "-"}</td>
                  <td className="description-cell">{formatDescriptionPreview(novel.description)}</td>
                  <td>
                    <div className="action-row">
                      <button
                        className={`btn btn-secondary${showManageActions ? "" : " table-action-btn"}`}
                        onClick={() => onOpenNovel(novel)}
                        type="button"
                      >
                        <span className="table-action-label-full">More Info</span>
                        <span className="table-action-label-short">Info</span>
                      </button>

                      {!showManageActions && novel.novelLink ? (
                        <a
                          className="btn btn-secondary table-action-btn link-btn"
                          href={novel.novelLink}
                          rel="noreferrer"
                          target="_blank"
                        >
                          <span className="table-action-label-full">Novel Link</span>
                          <span className="table-action-label-short">Link</span>
                        </a>
                      ) : null}

                      {showManageActions ? (
                        <>
                          <button className="btn btn-secondary" onClick={() => onEditNovel(novel)} type="button">
                            Edit
                          </button>
                          <button className="btn btn-danger" onClick={() => onDeleteNovel(novel)} type="button">
                            Delete
                          </button>
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

export default NovelTable;
