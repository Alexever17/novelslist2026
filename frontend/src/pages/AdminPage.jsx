import { useCallback, useEffect, useMemo, useState } from "react";
import { api, resolvePictureUrl } from "../api/client";
import DropdownSelect from "../components/DropdownSelect";
import NovelModal from "../components/NovelModal";
import NovelTable from "../components/NovelTable";
import { getResponsiveImageProps, handleImageFallbackError } from "../utils/images";
import { STATUS_OPTIONS, sortNovels } from "../utils/novels";
import { useAuth } from "../context/AuthContext";

function createEmptyForm() {
  return {
    title: "",
    description: "",
    ranking: "",
    author: "",
    pictureLink: "",
    countryOfOrigin: "",
    progress: "",
    dateOfEntry: new Date().toISOString().slice(0, 10),
    review: "",
    novelLink: "",
    status: "",
    clearPicture: false,
  };
}

function mapNovelToForm(novel) {
  return {
    title: novel.title || "",
    description: novel.description || "",
    ranking: novel.ranking ?? "",
    author: novel.author || "",
    pictureLink: novel.picture || "",
    countryOfOrigin: novel.countryOfOrigin || "",
    progress: novel.progress || "",
    dateOfEntry: novel.dateOfEntry || new Date().toISOString().slice(0, 10),
    review: novel.review || "",
    novelLink: novel.novelLink || "",
    status: novel.status || "",
    clearPicture: false,
  };
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

function normalizeImportPayload(rawInput, mode) {
  if (Array.isArray(rawInput)) {
    return { entries: rawInput, mode };
  }

  if (!rawInput || typeof rawInput !== "object") {
    throw new Error("Import JSON must be an array or object.");
  }

  const normalized = { ...rawInput, mode };
  const hasEntries = Array.isArray(normalized.entries);
  const hasNovels = Array.isArray(normalized.novels);

  if (!hasEntries && !hasNovels) {
    throw new Error("Import JSON must include an entries or novels array.");
  }

  return normalized;
}

function triggerJsonDownload(fileName, content) {
  const blob = new Blob([content], { type: "application/json" });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(objectUrl);
}

function AdminPage() {
  const { token, user } = useAuth();
  const [novels, setNovels] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState(createEmptyForm);
  const [pictureUpload, setPictureUpload] = useState(null);
  const [searchValue, setSearchValue] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortField, setSortField] = useState("dateOfEntry");
  const [sortDirection, setSortDirection] = useState("desc");
  const [activeNovel, setActiveNovel] = useState(null);
  const [importMode, setImportMode] = useState("append");
  const [importText, setImportText] = useState("");
  const [importSummary, setImportSummary] = useState(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const isEditing = Boolean(editingId);
  const editingNovel = useMemo(
    () => novels.find((novel) => novel.id === editingId) || null,
    [novels, editingId],
  );

  const previewPicture = useMemo(() => {
    if (pictureUpload?.dataUrl) {
      return pictureUpload.dataUrl;
    }
    return form.pictureLink;
  }, [pictureUpload, form.pictureLink]);
  const previewPictureResolved = useMemo(
    () => resolvePictureUrl(previewPicture),
    [previewPicture],
  );
  const previewPictureImageProps = useMemo(
    () => getResponsiveImageProps(previewPictureResolved, "previewCover"),
    [previewPictureResolved],
  );

  const visibleNovels = useMemo(() => {
    const query = searchValue.trim().toLowerCase();
    const filtered = novels.filter((novel) => {
      const statusMatch = statusFilter === "all" ? true : novel.status === statusFilter;
      if (!statusMatch) {
        return false;
      }

      if (!query) {
        return true;
      }

      const haystack = [novel.title, novel.author, novel.description, novel.review]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });

    return sortNovels(filtered, sortField, sortDirection);
  }, [novels, searchValue, statusFilter, sortField, sortDirection]);

  const adminOverview = useMemo(() => {
    const statusTotals = {
      reading: 0,
      finished: 0,
      dropped: 0,
    };

    novels.forEach((novel) => {
      const normalizedStatus = String(novel.status || "").trim().toLowerCase();
      if (Object.hasOwn(statusTotals, normalizedStatus)) {
        statusTotals[normalizedStatus] += 1;
      }
    });

    return {
      total: novels.length,
      reading: statusTotals.reading,
      finished: statusTotals.finished,
      dropped: statusTotals.dropped,
    };
  }, [novels]);

  const loadNovels = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");

    try {
      const response = await api.getNovels();
      setNovels(response.novels || []);
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNovels();
  }, [loadNovels]);

  function resetForm() {
    setEditingId("");
    setPictureUpload(null);
    setForm(createEmptyForm());
  }

  function onSort(nextField) {
    setSortDirection((currentDirection) => {
      if (sortField === nextField) {
        return currentDirection === "asc" ? "desc" : "asc";
      }
      return "desc";
    });
    setSortField(nextField);
  }

  function onFieldChange(event) {
    const { name, value, checked, type } = event.target;
    setForm((currentForm) => ({
      ...currentForm,
      [name]: type === "checkbox" ? checked : value,
    }));

    if (name === "pictureLink" && value.trim()) {
      setPictureUpload(null);
    }
  }

  async function onFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) {
      setPictureUpload(null);
      return;
    }

    try {
      const dataUrl = await fileToDataUrl(file);
      setPictureUpload({
        name: file.name,
        dataUrl,
      });
      setForm((currentForm) => ({
        ...currentForm,
        clearPicture: false,
      }));
      setFormError("");
    } catch (error) {
      setFormError(error.message);
    }
  }

  function startEditing(novel) {
    setEditingId(novel.id);
    setPictureUpload(null);
    setForm(mapNovelToForm(novel));
    setFeedbackMessage("");
    setFormError("");
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (!token) {
      setFormError("Your session expired. Please log in again.");
      return;
    }

    setIsSaving(true);
    setFormError("");
    setFeedbackMessage("");

    const payload = {
      title: form.title,
      description: form.description,
      ranking: form.ranking === "" ? "" : Number(form.ranking),
      author: form.author,
      pictureLink: form.pictureLink,
      countryOfOrigin: form.countryOfOrigin,
      progress: form.progress,
      dateOfEntry: form.dateOfEntry,
      review: form.review,
      novelLink: form.novelLink,
      status: form.status,
      clearPicture: form.clearPicture,
    };

    if (pictureUpload) {
      payload.pictureUpload = pictureUpload;
    }

    try {
      if (isEditing) {
        await api.updateNovel(token, editingId, payload);
      } else {
        await api.createNovel(token, payload);
      }

      await loadNovels();
      setFeedbackMessage(isEditing ? "Novel updated successfully." : "Novel added successfully.");
      resetForm();
    } catch (error) {
      const status = Number.isFinite(error?.status) ? error.status : 0;
      const message = typeof error?.message === "string" ? error.message : "The save request failed.";
      const looksLikeProxyBodyLimit =
        pictureUpload && (status === 413 || /failed to fetch/i.test(message));

      if (looksLikeProxyBodyLimit) {
        setFormError(
          "Picture upload was rejected as too large by the server/proxy. Increase reverse-proxy body size limits (for Nginx: client_max_body_size 10m).",
        );
      } else {
        setFormError(message);
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function onDeleteNovel(novel) {
    if (!token) {
      setFormError("Your session expired. Please log in again.");
      return;
    }

    const confirmDelete = window.confirm(`Delete "${novel.title}" permanently?`);
    if (!confirmDelete) {
      return;
    }

    setDeletingId(novel.id);
    setFormError("");
    setFeedbackMessage("");

    try {
      await api.deleteNovel(token, novel.id);
      await loadNovels();

      if (editingId === novel.id) {
        resetForm();
      }

      setFeedbackMessage("Novel deleted.");
    } catch (error) {
      setFormError(error.message);
    } finally {
      setDeletingId("");
    }
  }

  async function onImportFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      const fileText = await file.text();
      setImportText(fileText);
      setImportSummary(null);
      setFormError("");
      setFeedbackMessage(`Loaded import file: ${file.name}`);
    } catch {
      setFormError("Could not read the selected JSON file.");
    }
  }

  async function onImportSubmit(event) {
    event.preventDefault();
    if (!token) {
      setFormError("Your session expired. Please log in again.");
      return;
    }

    if (!importText.trim()) {
      setFormError("Paste JSON data or choose a JSON file before importing.");
      return;
    }

    setIsImporting(true);
    setFormError("");
    setFeedbackMessage("");
    setImportSummary(null);

    try {
      const parsedInput = JSON.parse(importText);
      const payload = normalizeImportPayload(parsedInput, importMode);
      const result = await api.importNovels(token, payload);
      await loadNovels();

      if (importMode === "replace") {
        resetForm();
      }

      setImportSummary(result);
      setFeedbackMessage(
        `Import finished: ${result.importedCount} imported, ${result.skippedCount} skipped.`,
      );
    } catch (error) {
      if (error instanceof SyntaxError) {
        setFormError("Import JSON is not valid.");
      } else {
        setFormError(error.message);
      }
    } finally {
      setIsImporting(false);
    }
  }

  async function onExportClick() {
    if (!token) {
      setFormError("Your session expired. Please log in again.");
      return;
    }

    setIsExporting(true);
    setFormError("");
    setFeedbackMessage("");

    try {
      const result = await api.exportNovels(token);
      const fileName = `novels-export-${new Date().toISOString().slice(0, 10)}.json`;
      triggerJsonDownload(fileName, JSON.stringify(result.novels || [], null, 2));
      setFeedbackMessage(`Exported ${result.count} novels to ${fileName}.`);
    } catch (error) {
      setFormError(error.message);
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <section className="page-container admin-page">
      <section className="home-intro-grid admin-intro-grid">
        <section className="hero home-hero admin-hero">
          <div className="home-hero-top">
            <div className="home-hero-identity">
              <p className="hero-kicker admin-hero-kicker">Admin Console</p>
              <p className="home-hero-name">Signed in as {user?.username}</p>
              <p className="home-hero-role admin-hero-role">Secure Library Management</p>
            </div>
          </div>

          <div className="home-hero-copy">
            <h1 className="home-hero-title">Manage your novels securely</h1>
            <p className="home-hero-text">
              Add new entries, revise reviews, import or export backups, and keep the archive in
              sync.
            </p>
          </div>
        </section>

        <section className="panel home-statistics admin-overview-panel">
          <div className="home-statistics-head">
            <h2 className="section-title">Overview</h2>
          </div>

          {isLoading ? <p className="muted-text">Loading overview...</p> : null}

          {!isLoading ? (
            <>
              <div className="admin-overview-list">
                <p className="admin-overview-row">
                  <span className="admin-overview-label">Total entries</span>
                  <strong className="admin-overview-value">{adminOverview.total}</strong>
                </p>
                <p className="admin-overview-row">
                  <span className="admin-overview-label">Reading</span>
                  <strong className="admin-overview-value">{adminOverview.reading}</strong>
                </p>
                <p className="admin-overview-row">
                  <span className="admin-overview-label">Finished</span>
                  <strong className="admin-overview-value">{adminOverview.finished}</strong>
                </p>
                <p className="admin-overview-row">
                  <span className="admin-overview-label">Dropped</span>
                  <strong className="admin-overview-value">{adminOverview.dropped}</strong>
                </p>
              </div>
            </>
          ) : null}
        </section>
      </section>

      {feedbackMessage ? <div className="success-banner">{feedbackMessage}</div> : null}
      {formError ? <div className="error-banner">{formError}</div> : null}

      <section className="admin-workspace-grid">
        <section className="panel admin-panel">
          <div className="panel-head">
            <h2 className="section-title">
              {isEditing && editingNovel ? `Editing: ${editingNovel.title}` : "Add a new novel"}
            </h2>
          </div>

          <form className="admin-form" onSubmit={onSubmit}>
            <div className="form-grid">
              <label className="field">
                <span>Title *</span>
                <input
                  className="input-field"
                  name="title"
                  onChange={onFieldChange}
                  required
                  type="text"
                  value={form.title}
                />
              </label>

              <label className="field">
                <span>Author</span>
                <input
                  className="input-field"
                  name="author"
                  onChange={onFieldChange}
                  type="text"
                  value={form.author}
                />
              </label>

              <label className="field">
                <span>Status</span>
                <select className="select-field" name="status" onChange={onFieldChange} value={form.status}>
                  <option value="">Unspecified</option>
                  {STATUS_OPTIONS.filter((option) => option.value !== "all").map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Ranking (0-10)</span>
                <input
                  className="input-field"
                  max={10}
                  min={0}
                  name="ranking"
                  onChange={onFieldChange}
                  step={0.1}
                  type="number"
                  value={form.ranking}
                />
              </label>

              <label className="field">
                <span>Date of Entry</span>
                <input
                  className="input-field"
                  name="dateOfEntry"
                  onChange={onFieldChange}
                  type="date"
                  value={form.dateOfEntry}
                />
              </label>

              <label className="field">
                <span>Country of Origin</span>
                <input
                  className="input-field"
                  name="countryOfOrigin"
                  onChange={onFieldChange}
                  type="text"
                  value={form.countryOfOrigin}
                />
              </label>

              <label className="field">
                <span>Progress</span>
                <input
                  className="input-field"
                  name="progress"
                  onChange={onFieldChange}
                  placeholder="e.g. C235"
                  type="text"
                  value={form.progress}
                />
              </label>

              <label className="field">
                <span>Novel Website Link</span>
                <input
                  className="input-field"
                  name="novelLink"
                  onChange={onFieldChange}
                  type="url"
                  value={form.novelLink}
                />
              </label>

              <label className="field">
                <span>Picture Link</span>
                <input
                  className="input-field"
                  name="pictureLink"
                  onChange={onFieldChange}
                  placeholder="https://... or /uploads/filename.jpg"
                  type="text"
                  value={form.pictureLink}
                />
              </label>

              <label className="field">
                <span>Upload Picture</span>
                <input
                  accept="image/*"
                  className="input-field file-input"
                  onChange={onFileChange}
                  type="file"
                />
              </label>
            </div>

            <label className="checkbox-row">
              <input
                checked={form.clearPicture}
                name="clearPicture"
                onChange={onFieldChange}
                type="checkbox"
              />
              <span>Remove current picture on save</span>
            </label>

            {previewPicture ? (
              <div className="preview-box">
                <img
                  alt="Selected cover preview"
                  className="preview-image"
                  decoding="async"
                  onError={(event) => {
                    handleImageFallbackError(event, "");
                  }}
                  sizes={previewPictureImageProps.sizes}
                  src={previewPictureImageProps.src || previewPictureResolved}
                  srcSet={previewPictureImageProps.srcSet}
                />
              </div>
            ) : null}

            <label className="field full">
              <span>Review</span>
              <textarea
                className="textarea-field"
                name="review"
                onChange={onFieldChange}
                rows={4}
                value={form.review}
              />
            </label>

            <label className="field full">
              <span>Description</span>
              <textarea
                className="textarea-field"
                name="description"
                onChange={onFieldChange}
                rows={5}
                value={form.description}
              />
            </label>

            <div className="action-row">
              <button className="btn btn-primary" disabled={isSaving} type="submit">
                {isSaving ? "Saving..." : isEditing ? "Update Novel" : "Create Novel"}
              </button>

              {isEditing ? (
                <button className="btn btn-secondary" onClick={resetForm} type="button">
                  Cancel Editing
                </button>
              ) : null}
            </div>
          </form>
        </section>

        <section className="panel admin-panel admin-import-panel">
          <div className="panel-head">
            <h2 className="section-title">Import / Export JSON</h2>
          </div>

          <p className="muted-text">
            Import from your legacy JSON file (array or object with entries/novels arrays) or
            export a full backup.
          </p>

          <form className="admin-form admin-import-form" onSubmit={onImportSubmit}>
            <div className="form-grid">
              <label className="field">
                <span>Import Mode</span>
                <select
                  className="select-field"
                  onChange={(event) => setImportMode(event.target.value)}
                  value={importMode}
                >
                  <option value="append">Append to existing list</option>
                  <option value="replace">Replace current list</option>
                </select>
              </label>

              <label className="field">
                <span>Import JSON File</span>
                <input
                  accept="application/json,.json"
                  className="input-field file-input"
                  onChange={onImportFileChange}
                  type="file"
                />
              </label>
            </div>

            <label className="field full">
              <span>Paste JSON</span>
              <textarea
                className="textarea-field"
                onChange={(event) => setImportText(event.target.value)}
                placeholder='[{"title":"My Novel","author":"Author Name"}]'
                rows={8}
                value={importText}
              />
            </label>

            <div className="action-row">
              <button className="btn btn-primary" disabled={isImporting} type="submit">
                {isImporting ? "Importing..." : "Import JSON"}
              </button>
              <button
                className="btn btn-secondary"
                disabled={isExporting}
                onClick={onExportClick}
                type="button"
              >
                {isExporting ? "Exporting..." : "Export Backup"}
              </button>
            </div>
          </form>

          {importSummary ? (
            <div className="loading-card compact">
              <p className="muted-text">
                Imported: {importSummary.importedCount} | Skipped: {importSummary.skippedCount} |
                Total now: {importSummary.totalNow}
              </p>
              {importSummary.errors?.length ? (
                <div className="import-errors">
                  {importSummary.errors.slice(0, 6).map((entry) => (
                    <p className="muted-text" key={`${entry.index}-${entry.message}`}>
                      Row {entry.index + 1}: {entry.message}
                    </p>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      </section>

      <section className="panel database-panel admin-database-panel">
        <div className="panel-head">
          <h2 className="section-title">Manage existing entries</h2>
        </div>

        <div className="control-grid">
          <input
            className="input-field"
            onChange={(event) => setSearchValue(event.target.value)}
            placeholder="Filter by title, author, description, review..."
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

        {isLoading ? <div className="loading-card compact">Loading novels...</div> : null}
        {loadError ? <div className="error-banner compact">{loadError}</div> : null}

        {!isLoading && !loadError ? (
          <NovelTable
            novels={visibleNovels}
            onDeleteNovel={onDeleteNovel}
            onEditNovel={startEditing}
            onOpenNovel={setActiveNovel}
            onSort={onSort}
            showManageActions
            sortDirection={sortDirection}
            sortField={sortField}
          />
        ) : null}

        {deletingId ? <p className="muted-text">Deleting entry...</p> : null}
      </section>

      <NovelModal novel={activeNovel} onClose={() => setActiveNovel(null)} />
    </section>
  );
}

export default AdminPage;
