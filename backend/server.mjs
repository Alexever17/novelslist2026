import crypto from "node:crypto";
import { promises as fs } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 4000);
const TOKEN_SECRET = process.env.TOKEN_SECRET || "change-this-secret-in-production";
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7;
const MB_IN_BYTES = 1024 * 1024;
const MAX_BODY_MB = Number.parseInt(process.env.MAX_BODY_MB || "20", 10);
const MAX_IMAGE_MB = Number.parseInt(process.env.MAX_IMAGE_MB || "10", 10);
const MAX_BODY_BYTES = (Number.isFinite(MAX_BODY_MB) && MAX_BODY_MB > 0 ? MAX_BODY_MB : 20) * MB_IN_BYTES;
const MAX_IMAGE_BYTES =
  (Number.isFinite(MAX_IMAGE_MB) && MAX_IMAGE_MB > 0 ? MAX_IMAGE_MB : 10) * MB_IN_BYTES;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ||
  "http://localhost:5173,http://127.0.0.1:5173")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const CONTACT_EMAIL_FROM = (process.env.CONTACT_EMAIL_FROM || "").trim();
const CONTACT_EMAIL_TO = (process.env.CONTACT_EMAIL_TO || "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const RESEND_API_KEY = (process.env.RESEND_API_KEY || "").trim();
const RESEND_API_URL = (process.env.RESEND_API_URL || "https://api.resend.com/emails").trim();

const DATA_DIR = path.join(__dirname, "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const NOVELS_FILE = path.join(DATA_DIR, "novels.json");
const CONTACT_SUBMISSIONS_FILE = path.join(DATA_DIR, "contact-submissions.json");
const UPLOADS_DIR = path.join(__dirname, "uploads");
const FRONTEND_DIST_DIR = path.resolve(__dirname, "../frontend/dist");
const FRONTEND_INDEX_FILE = path.join(FRONTEND_DIST_DIR, "index.html");

const STATUS_VALUES = new Set(["reading", "finished", "dropped"]);

const IMAGE_MIME_TO_EXTENSION = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

const EXTENSION_TO_IMAGE_MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

const STATIC_MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function nowIso() {
  return new Date().toISOString();
}

function todayYmd() {
  return new Date().toISOString().slice(0, 10);
}

function unixNow() {
  return Math.floor(Date.now() / 1000);
}

function sanitizeText(value, maxLength = 4000) {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim().slice(0, maxLength);
}

function normalizeStatus(value) {
  if (value === null || value === undefined) {
    return undefined;
  }

  const normalized = String(value)
    .trim()
    .toLowerCase()
    .replace(/_/g, "-")
    .replace(/\s+/g, "-");

  if (!normalized) {
    return undefined;
  }

  return STATUS_VALUES.has(normalized) ? normalized : null;
}

function normalizeDateValue(value) {
  const candidate = sanitizeText(value, 25);

  if (!candidate) {
    return todayYmd();
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate)) {
    return null;
  }

  const parsedDate = new Date(`${candidate}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime())) {
    return null;
  }

  return candidate;
}

function parseRanking(value) {
  if (value === "" || value === null || value === undefined) {
    return { value: null, error: null };
  }

  const numericValue = Number(value);
  if (!Number.isFinite(numericValue) || numericValue < 0 || numericValue > 10) {
    return { value: null, error: "Ranking must be a number between 0 and 10." };
  }

  return { value: Math.round(numericValue * 10) / 10, error: null };
}

function readFieldByAliases(source, aliases) {
  if (!source || typeof source !== "object") {
    return undefined;
  }

  for (const alias of aliases) {
    if (Object.prototype.hasOwnProperty.call(source, alias)) {
      return source[alias];
    }
  }

  const normalizedAliasSet = new Set(
    aliases.map((alias) => alias.toLowerCase().replace(/[\s_-]+/g, "")),
  );

  for (const [key, value] of Object.entries(source)) {
    const normalizedKey = key.toLowerCase().replace(/[\s_-]+/g, "");
    if (normalizedAliasSet.has(normalizedKey)) {
      return value;
    }
  }

  return undefined;
}

function normalizeImportDate(value) {
  if (value === null || value === undefined || value === "") {
    return todayYmd();
  }

  if (typeof value !== "string") {
    const parsedNonStringDate = new Date(value);
    if (Number.isNaN(parsedNonStringDate.getTime())) {
      return null;
    }
    const fallbackIso = parsedNonStringDate.toISOString().slice(0, 10);
    return normalizeDateValue(fallbackIso);
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return todayYmd();
  }

  if (/^\d{2}\.\d{2}\.\d{4}$/.test(trimmed)) {
    const [day, month, year] = trimmed.split(".");
    return normalizeDateValue(`${year}-${month}-${day}`);
  }

  if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
    const [day, month, year] = trimmed.split("/");
    return normalizeDateValue(`${year}-${month}-${day}`);
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return normalizeDateValue(trimmed);
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed.toISOString().slice(0, 10);
}

function normalizeImportedNovel(inputEntry) {
  if (!inputEntry || typeof inputEntry !== "object") {
    return { error: "Entry must be an object." };
  }

  const body = {
    title: readFieldByAliases(inputEntry, ["title", "Title"]),
    description: readFieldByAliases(inputEntry, ["description", "Description"]),
    author: readFieldByAliases(inputEntry, ["author", "Author"]),
    countryOfOrigin: readFieldByAliases(inputEntry, [
      "countryOfOrigin",
      "country",
      "origin",
      "Country of Origin",
      "Origin",
    ]),
    progress: readFieldByAliases(inputEntry, ["progress", "Progress", "readProgress"]),
    review: readFieldByAliases(inputEntry, ["review", "Review"]),
    novelLink: readFieldByAliases(inputEntry, [
      "novelLink",
      "link",
      "url",
      "website",
      "Link to a website of the novel",
      "Novel Link",
    ]),
    status: readFieldByAliases(inputEntry, ["status", "Status"]),
    ranking: readFieldByAliases(inputEntry, ["ranking", "rank", "Ranking", "Rank", "Rating"]),
    pictureLink: readFieldByAliases(inputEntry, [
      "picture",
      "image",
      "cover",
      "pictureLink",
      "Picture Link",
      "Picture",
      "Cover",
    ]),
    dateOfEntry: readFieldByAliases(inputEntry, ["dateOfEntry", "date", "added", "Date of entry", "Added"]),
  };

  const normalizedDate = normalizeImportDate(body.dateOfEntry);
  if (!normalizedDate) {
    return { error: "Date of entry is invalid." };
  }
  body.dateOfEntry = normalizedDate;

  const draft = buildNovelPayload(body);
  if (draft.errors.length > 0) {
    return { error: draft.errors.join(" ") };
  }

  return {
    error: null,
    payload: {
      ...draft.payload,
      picture: normalizePictureReference(body.pictureLink),
    },
  };
}

function toPublicUser(user) {
  return {
    id: user.id,
    username: user.username,
    createdAt: user.createdAt,
  };
}

function getBearerToken(req) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return "";
  }
  return authHeader.slice("Bearer ".length).trim();
}

function base64UrlEncode(input) {
  return Buffer.from(input).toString("base64url");
}

function signToken(payload) {
  const header = { alg: "HS256", typ: "JWT" };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest("base64url");

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

function verifyToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }

  const [encodedHeader, encodedPayload, incomingSignature] = parts;
  const expectedSignature = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest("base64url");

  const incomingBuffer = Buffer.from(incomingSignature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (
    incomingBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(incomingBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const parsedPayload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );

    if (!parsedPayload.sub || !parsedPayload.exp || parsedPayload.exp < unixNow()) {
      return null;
    }

    return parsedPayload;
  } catch {
    return null;
  }
}

function createPasswordHash(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

function verifyPassword(password, userRecord) {
  const incomingHash = crypto.scryptSync(password, userRecord.passwordSalt, 64).toString("hex");
  const incomingBuffer = Buffer.from(incomingHash, "hex");
  const expectedBuffer = Buffer.from(userRecord.passwordHash, "hex");

  if (incomingBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(incomingBuffer, expectedBuffer);
}

function setCorsHeaders(req, res) {
  const requestOrigin = req.headers.origin;
  if (!requestOrigin) {
    res.setHeader("Access-Control-Allow-Origin", "*");
  } else if (ALLOWED_ORIGINS.includes(requestOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", requestOrigin);
  } else {
    res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGINS[0] || "*");
  }

  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function sendNoContent(res, status = 204) {
  res.writeHead(status);
  res.end();
}

function sendMethodNotAllowed(res, allowedMethods) {
  res.setHeader("Allow", allowedMethods.join(", "));
  sendJson(res, 405, { error: "Method not allowed." });
}

function isPathInsideDirectory(parentDir, candidatePath) {
  const relativePath = path.relative(parentDir, candidatePath);
  return relativePath === "" || (!relativePath.startsWith("..") && !path.isAbsolute(relativePath));
}

function getStaticMimeType(filePath) {
  return STATIC_MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
}

async function sendStaticFileIfExists(filePath, res, method, cacheControl) {
  let fileStats;

  try {
    fileStats = await fs.stat(filePath);
  } catch (error) {
    if (error.code === "ENOENT") {
      return false;
    }
    throw error;
  }

  if (!fileStats.isFile()) {
    return false;
  }

  res.writeHead(200, {
    "Content-Type": getStaticMimeType(filePath),
    "Cache-Control": cacheControl,
  });

  if (method === "HEAD") {
    res.end();
    return true;
  }

  const fileBuffer = await fs.readFile(filePath);
  res.end(fileBuffer);
  return true;
}

async function serveFrontendApp(pathname, req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return false;
  }

  let decodedPathname;
  try {
    decodedPathname = decodeURIComponent(pathname);
  } catch {
    throw createHttpError(400, "Invalid URL path.");
  }

  const normalizedPathname = decodedPathname || "/";
  const requestedFilePath = normalizedPathname === "/"
    ? FRONTEND_INDEX_FILE
    : path.resolve(FRONTEND_DIST_DIR, `.${normalizedPathname}`);

  if (!isPathInsideDirectory(FRONTEND_DIST_DIR, requestedFilePath)) {
    throw createHttpError(400, "Invalid file path.");
  }

  const isDirectAssetRequest = path.extname(normalizedPathname) !== "";
  const assetCacheControl = normalizedPathname.startsWith("/assets/")
    ? "public, max-age=31536000, immutable"
    : "public, max-age=3600";

  const servedRequestedFile = await sendStaticFileIfExists(
    requestedFilePath,
    res,
    req.method,
    isDirectAssetRequest ? assetCacheControl : "no-cache",
  );
  if (servedRequestedFile) {
    return true;
  }

  if (isDirectAssetRequest) {
    return false;
  }

  return sendStaticFileIfExists(FRONTEND_INDEX_FILE, res, req.method, "no-cache");
}

async function ensureJsonFile(filePath, fallbackData) {
  try {
    await fs.access(filePath);
  } catch {
    await fs.writeFile(filePath, JSON.stringify(fallbackData, null, 2), "utf8");
  }
}

async function ensureStorage() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  await ensureJsonFile(USERS_FILE, []);
  await ensureJsonFile(NOVELS_FILE, []);
  await ensureJsonFile(CONTACT_SUBMISSIONS_FILE, []);
}

async function readJson(filePath, fallbackData) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch (error) {
    if (error.code === "ENOENT") {
      return fallbackData;
    }

    throw createHttpError(500, `Could not read ${path.basename(filePath)}.`);
  }
}

async function writeJson(filePath, data) {
  await fs.writeFile(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

async function collectRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        const maxBodyMb = Math.round((MAX_BODY_BYTES / MB_IN_BYTES) * 10) / 10;
        reject(createHttpError(413, `Request payload is too large. Max size is ${maxBodyMb}MB.`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", () => reject(createHttpError(400, "Request stream failed.")));
  });
}

async function parseJsonBody(req) {
  const bodyBuffer = await collectRequestBody(req);
  if (!bodyBuffer.length) {
    return {};
  }

  try {
    return JSON.parse(bodyBuffer.toString("utf8"));
  } catch {
    throw createHttpError(400, "Invalid JSON body.");
  }
}

function extensionFromFileName(fileName) {
  const extension = path.extname(sanitizeText(fileName, 250)).toLowerCase().replace(".", "");
  if (!extension) {
    return "";
  }
  if (["jpg", "jpeg", "png", "gif", "webp", "svg"].includes(extension)) {
    return extension === "jpeg" ? "jpg" : extension;
  }
  return "";
}

function isLocalUploadReference(value) {
  return typeof value === "string" && value.startsWith("/uploads/");
}

function toLocalUploadReference(value) {
  const sanitized = sanitizeText(value, 2048);
  if (!sanitized) {
    return "";
  }

  if (/^\/uploads\/[^/\\]+$/.test(sanitized)) {
    const fileName = path.basename(sanitized);
    return `/uploads/${fileName}`;
  }

  if (!/^https?:\/\//i.test(sanitized)) {
    return "";
  }

  try {
    const parsedUrl = new URL(sanitized);
    const normalizedPath = decodeURIComponent(parsedUrl.pathname || "");
    if (!/^\/uploads\/[^/\\]+$/.test(normalizedPath)) {
      return "";
    }
    const fileName = path.basename(normalizedPath);
    return `/uploads/${fileName}`;
  } catch {
    return "";
  }
}

function normalizePictureReference(value) {
  const sanitized = sanitizeText(value, 2048);
  if (!sanitized) {
    return "";
  }
  return toLocalUploadReference(sanitized) || sanitized;
}

async function deleteLocalUpload(reference) {
  if (!isLocalUploadReference(reference)) {
    return;
  }

  const fileName = path.basename(reference);
  const filePath = path.join(UPLOADS_DIR, fileName);

  try {
    await fs.unlink(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
}

async function storePictureUpload(upload) {
  if (!upload || typeof upload !== "object") {
    return "";
  }

  const dataUrl = sanitizeText(upload.dataUrl, 10 * 1024 * 1024);
  const fileName = sanitizeText(upload.name, 250);
  const dataUrlMatch = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/);

  if (!dataUrlMatch) {
    throw createHttpError(422, "Picture upload must be a valid base64 image.");
  }

  const mimeType = dataUrlMatch[1];
  const encodedData = dataUrlMatch[2];
  const extensionFromMime = IMAGE_MIME_TO_EXTENSION[mimeType];
  const extension = extensionFromFileName(fileName) || extensionFromMime;

  if (!extension) {
    throw createHttpError(422, "Unsupported image format.");
  }

  const buffer = Buffer.from(encodedData, "base64");
  if (!buffer.length) {
    throw createHttpError(422, "Uploaded image is empty.");
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    const maxImageMb = Math.round((MAX_IMAGE_BYTES / MB_IN_BYTES) * 10) / 10;
    throw createHttpError(413, `Image file is too large. Max size is ${maxImageMb}MB.`);
  }

  const safeFileName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${extension}`;
  const destination = path.join(UPLOADS_DIR, safeFileName);
  await fs.writeFile(destination, buffer);
  return `/uploads/${safeFileName}`;
}

function buildNovelPayload(body, existingNovel = null) {
  const errors = [];

  const title = sanitizeText(
    Object.prototype.hasOwnProperty.call(body, "title") ? body.title : existingNovel?.title,
    180,
  );
  if (!title) {
    errors.push("Title is required.");
  }

  const author = sanitizeText(
    Object.prototype.hasOwnProperty.call(body, "author") ? body.author : existingNovel?.author,
    120,
  );

  const description = sanitizeText(
    Object.prototype.hasOwnProperty.call(body, "description")
      ? body.description
      : existingNovel?.description,
    5000,
  );

  const countryOfOrigin = sanitizeText(
    Object.prototype.hasOwnProperty.call(body, "countryOfOrigin")
      ? body.countryOfOrigin
      : existingNovel?.countryOfOrigin,
    80,
  );

  const progress = sanitizeText(
    Object.prototype.hasOwnProperty.call(body, "progress") ? body.progress : existingNovel?.progress,
    120,
  );

  const review = sanitizeText(
    Object.prototype.hasOwnProperty.call(body, "review") ? body.review : existingNovel?.review,
    5000,
  );

  const novelLink = sanitizeText(
    Object.prototype.hasOwnProperty.call(body, "novelLink") ? body.novelLink : existingNovel?.novelLink,
    2048,
  );

  const dateOfEntrySource = Object.prototype.hasOwnProperty.call(body, "dateOfEntry")
    ? body.dateOfEntry
    : existingNovel?.dateOfEntry;
  const dateOfEntry = normalizeDateValue(dateOfEntrySource || todayYmd());
  if (!dateOfEntry) {
    errors.push("Date of entry must be in YYYY-MM-DD format.");
  }

  const statusSource =
    Object.prototype.hasOwnProperty.call(body, "status") && body.status !== undefined
      ? body.status
      : existingNovel?.status;
  const status = normalizeStatus(statusSource);
  if (status === null) {
    errors.push("Status must be one of: reading, finished, dropped.");
  }

  const rankingSource = Object.prototype.hasOwnProperty.call(body, "ranking")
    ? body.ranking
    : existingNovel?.ranking;
  const rankingResult = parseRanking(rankingSource);
  if (rankingResult.error) {
    errors.push(rankingResult.error);
  }

  return {
    errors,
    payload: {
      title,
      author,
      description,
      countryOfOrigin,
      progress,
      review,
      novelLink,
      dateOfEntry,
      status,
      ranking: rankingResult.value,
    },
  };
}

function sortNovelsByRecent(novels) {
  return [...novels].sort((first, second) => {
    const firstTime = Date.parse(first.dateOfEntry || first.createdAt || "") || 0;
    const secondTime = Date.parse(second.dateOfEntry || second.createdAt || "") || 0;
    return secondTime - firstTime;
  });
}

function isValidEmail(value) {
  if (typeof value !== "string") {
    return false;
  }

  const email = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    if (char === "&") {
      return "&amp;";
    }
    if (char === "<") {
      return "&lt;";
    }
    if (char === ">") {
      return "&gt;";
    }
    if (char === "\"") {
      return "&quot;";
    }
    return "&#39;";
  });
}

function isContactEmailConfigured() {
  return Boolean(RESEND_API_KEY && CONTACT_EMAIL_FROM && CONTACT_EMAIL_TO.length > 0);
}

function buildContactEmailPayload(submission) {
  const fullName = `${submission.firstName} ${submission.lastName}`.trim();
  const submittedAt = submission.createdAt;

  return {
    from: CONTACT_EMAIL_FROM,
    to: CONTACT_EMAIL_TO,
    reply_to: submission.email,
    subject: `New contact request from ${fullName}`,
    text: [
      "A new contact form request was submitted.",
      "",
      `Name: ${fullName}`,
      `Email: ${submission.email}`,
      `Submitted: ${submittedAt}`,
      "",
      "Message:",
      submission.message,
    ].join("\n"),
    html: [
      "<h2>New contact form request</h2>",
      `<p><strong>Name:</strong> ${escapeHtml(fullName)}</p>`,
      `<p><strong>Email:</strong> ${escapeHtml(submission.email)}</p>`,
      `<p><strong>Submitted:</strong> ${escapeHtml(submittedAt)}</p>`,
      `<p><strong>Message:</strong></p>`,
      `<pre style="white-space: pre-wrap; font-family: inherit;">${escapeHtml(submission.message)}</pre>`,
    ].join(""),
  };
}

async function sendContactSubmissionEmail(submission) {
  if (!isContactEmailConfigured()) {
    return { attempted: false, sent: false, reason: "not-configured" };
  }

  try {
    const response = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(buildContactEmailPayload(submission)),
    });

    if (!response.ok) {
      const details = await response.text();
      return {
        attempted: true,
        sent: false,
        reason: `provider-error:${response.status}`,
        details,
      };
    }

    return { attempted: true, sent: true };
  } catch (error) {
    return {
      attempted: true,
      sent: false,
      reason: "network-error",
      details: error instanceof Error ? error.message : String(error),
    };
  }
}

async function requireAuth(req, res) {
  const token = getBearerToken(req);
  if (!token) {
    sendJson(res, 401, { error: "Authentication required." });
    return null;
  }

  const payload = verifyToken(token);
  if (!payload) {
    sendJson(res, 401, { error: "Invalid or expired authentication token." });
    return null;
  }

  const users = await readJson(USERS_FILE, []);
  const user = users.find((candidate) => candidate.id === payload.sub);
  if (!user) {
    sendJson(res, 401, { error: "Authentication token is no longer valid." });
    return null;
  }

  return user;
}

async function handleRegister(req, res) {
  const users = await readJson(USERS_FILE, []);
  if (users.length > 0) {
    throw createHttpError(
      403,
      "Registration is closed because an account already exists. Use login instead.",
    );
  }

  const body = await parseJsonBody(req);
  const username = sanitizeText(body.username, 40);
  const password = typeof body.password === "string" ? body.password : "";

  if (!/^[A-Za-z0-9_.-]{3,40}$/.test(username)) {
    throw createHttpError(
      422,
      "Username must be 3-40 characters long and contain only letters, numbers, underscore, dot, or dash.",
    );
  }

  if (password.length < 8) {
    throw createHttpError(422, "Password must contain at least 8 characters.");
  }

  const usernameLower = username.toLowerCase();
  if (users.some((candidate) => candidate.usernameLower === usernameLower)) {
    throw createHttpError(409, "Username already exists.");
  }

  const passwordHash = createPasswordHash(password);
  const user = {
    id: crypto.randomUUID(),
    username,
    usernameLower,
    passwordHash: passwordHash.hash,
    passwordSalt: passwordHash.salt,
    createdAt: nowIso(),
  };

  users.push(user);
  await writeJson(USERS_FILE, users);

  const token = signToken({
    sub: user.id,
    username: user.username,
    exp: unixNow() + TOKEN_TTL_SECONDS,
  });

  sendJson(res, 201, { token, user: toPublicUser(user) });
}

async function handleLogin(req, res) {
  const body = await parseJsonBody(req);
  const username = sanitizeText(body.username, 40).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";

  if (!username || !password) {
    throw createHttpError(422, "Username and password are required.");
  }

  const users = await readJson(USERS_FILE, []);
  const user = users.find((candidate) => candidate.usernameLower === username);

  if (!user || !verifyPassword(password, user)) {
    throw createHttpError(401, "Invalid username or password.");
  }

  const token = signToken({
    sub: user.id,
    username: user.username,
    exp: unixNow() + TOKEN_TTL_SECONDS,
  });

  sendJson(res, 200, { token, user: toPublicUser(user) });
}

async function handleAuthMe(req, res) {
  const user = await requireAuth(req, res);
  if (!user) {
    return;
  }
  sendJson(res, 200, { user: toPublicUser(user) });
}

async function handleListNovels(_req, res) {
  const novels = await readJson(NOVELS_FILE, []);
  sendJson(res, 200, { novels: sortNovelsByRecent(novels) });
}

async function handleCreateContactSubmission(req, res) {
  const body = await parseJsonBody(req);

  const firstName = sanitizeText(body.firstName, 80);
  const lastName = sanitizeText(body.lastName, 80);
  const email = sanitizeText(body.email, 180).toLowerCase();
  const message = sanitizeText(body.message, 6000);
  const errors = [];

  if (!firstName) {
    errors.push("First name is required.");
  }

  if (!lastName) {
    errors.push("Last name is required.");
  }

  if (!email) {
    errors.push("Email is required.");
  } else if (!isValidEmail(email)) {
    errors.push("Email must be valid.");
  }

  if (!message) {
    errors.push("Message is required.");
  }

  if (errors.length > 0) {
    throw createHttpError(422, errors.join(" "));
  }

  const submissions = await readJson(CONTACT_SUBMISSIONS_FILE, []);
  const submission = {
    id: crypto.randomUUID(),
    firstName,
    lastName,
    email,
    message,
    createdAt: nowIso(),
  };

  submissions.push(submission);
  await writeJson(CONTACT_SUBMISSIONS_FILE, submissions);

  const emailDelivery = await sendContactSubmissionEmail(submission);
  if (emailDelivery.attempted && !emailDelivery.sent) {
    console.error("Contact email delivery failed:", emailDelivery.reason, emailDelivery.details || "");
  }

  sendJson(res, 201, {
    message: emailDelivery.sent
      ? "Your message was sent successfully."
      : "Your message was saved successfully.",
    submissionId: submission.id,
    emailSent: emailDelivery.sent,
  });
}

async function handleExportNovels(req, res) {
  const user = await requireAuth(req, res);
  if (!user) {
    return;
  }

  const novels = await readJson(NOVELS_FILE, []);
  sendJson(res, 200, {
    exportedAt: nowIso(),
    exportedBy: user.username,
    count: novels.length,
    novels: sortNovelsByRecent(novels),
  });
}

async function handleImportNovels(req, res) {
  const user = await requireAuth(req, res);
  if (!user) {
    return;
  }

  const body = await parseJsonBody(req);
  const mode = String(body.mode || "append").toLowerCase();

  if (!["append", "replace"].includes(mode)) {
    throw createHttpError(422, "Import mode must be either append or replace.");
  }

  const candidates = Array.isArray(body)
    ? body
    : Array.isArray(body.entries)
      ? body.entries
      : Array.isArray(body.novels)
        ? body.novels
        : null;

  if (!candidates) {
    throw createHttpError(
      422,
      "Import payload must be an array or include an entries/novels array.",
    );
  }

  if (candidates.length > 1000) {
    throw createHttpError(413, "Import is limited to 1000 entries per request.");
  }

  const existingNovels = await readJson(NOVELS_FILE, []);
  const nextNovels = mode === "replace" ? [] : [...existingNovels];
  const importErrors = [];
  let importedCount = 0;

  for (let index = 0; index < candidates.length; index += 1) {
    const candidate = candidates[index];
    const normalized = normalizeImportedNovel(candidate);

    if (normalized.error) {
      importErrors.push({
        index,
        message: normalized.error,
      });
      continue;
    }

    const timestamp = nowIso();
    nextNovels.push({
      id: crypto.randomUUID(),
      ...normalized.payload,
      createdAt: timestamp,
      updatedAt: timestamp,
      updatedBy: user.username,
    });
    importedCount += 1;
  }

  let uploadedReferencesToDelete = [];
  if (mode === "replace") {
    const nextUploadedReferences = new Set(
      nextNovels.map((novel) => toLocalUploadReference(novel.picture)).filter(Boolean),
    );
    const existingUploadedReferences = new Set(
      existingNovels.map((novel) => toLocalUploadReference(novel.picture)).filter(Boolean),
    );

    uploadedReferencesToDelete = [...existingUploadedReferences].filter(
      (reference) => !nextUploadedReferences.has(reference),
    );
  }

  await writeJson(NOVELS_FILE, nextNovels);

  for (const reference of uploadedReferencesToDelete) {
    await deleteLocalUpload(reference);
  }

  sendJson(res, 200, {
    mode,
    importedCount,
    skippedCount: importErrors.length,
    totalReceived: candidates.length,
    totalNow: nextNovels.length,
    errors: importErrors,
  });
}

async function handleGetNovelById(res, novelId) {
  const novels = await readJson(NOVELS_FILE, []);
  const novel = novels.find((item) => item.id === novelId);

  if (!novel) {
    throw createHttpError(404, "Novel not found.");
  }

  sendJson(res, 200, { novel });
}

async function handleCreateNovel(req, res) {
  const user = await requireAuth(req, res);
  if (!user) {
    return;
  }

  const body = await parseJsonBody(req);
  const draft = buildNovelPayload(body);
  if (draft.errors.length > 0) {
    throw createHttpError(422, draft.errors.join(" "));
  }

  const imageFromUpload = body.pictureUpload ? await storePictureUpload(body.pictureUpload) : "";
  const picture = imageFromUpload || normalizePictureReference(body.pictureLink);

  const novels = await readJson(NOVELS_FILE, []);
  const timestamp = nowIso();
  const novel = {
    id: crypto.randomUUID(),
    ...draft.payload,
    picture,
    createdAt: timestamp,
    updatedAt: timestamp,
    updatedBy: user.username,
  };

  novels.push(novel);
  await writeJson(NOVELS_FILE, novels);

  sendJson(res, 201, { novel });
}

async function handleUpdateNovel(req, res, novelId) {
  const user = await requireAuth(req, res);
  if (!user) {
    return;
  }

  const body = await parseJsonBody(req);
  const novels = await readJson(NOVELS_FILE, []);
  const novelIndex = novels.findIndex((item) => item.id === novelId);

  if (novelIndex < 0) {
    throw createHttpError(404, "Novel not found.");
  }

  const currentNovel = novels[novelIndex];
  const draft = buildNovelPayload(body, currentNovel);
  if (draft.errors.length > 0) {
    throw createHttpError(422, draft.errors.join(" "));
  }

  const hasPictureUpload = Boolean(body.pictureUpload);
  const hasPictureLink = Object.prototype.hasOwnProperty.call(body, "pictureLink");
  const clearPicture = body.clearPicture === true;

  let nextPicture = currentNovel.picture || "";

  if (hasPictureUpload) {
    nextPicture = await storePictureUpload(body.pictureUpload);
  } else if (clearPicture) {
    nextPicture = "";
  } else if (hasPictureLink) {
    nextPicture = normalizePictureReference(body.pictureLink);
  }

  const currentLocalUpload = toLocalUploadReference(currentNovel.picture);
  const nextLocalUpload = toLocalUploadReference(nextPicture);
  if (currentLocalUpload && currentLocalUpload !== nextLocalUpload) {
    await deleteLocalUpload(currentLocalUpload);
  }

  const updatedNovel = {
    ...currentNovel,
    ...draft.payload,
    picture: nextPicture,
    updatedAt: nowIso(),
    updatedBy: user.username,
  };

  novels[novelIndex] = updatedNovel;
  await writeJson(NOVELS_FILE, novels);
  sendJson(res, 200, { novel: updatedNovel });
}

async function handleDeleteNovel(req, res, novelId) {
  const user = await requireAuth(req, res);
  if (!user) {
    return;
  }

  const novels = await readJson(NOVELS_FILE, []);
  const novelIndex = novels.findIndex((item) => item.id === novelId);

  if (novelIndex < 0) {
    throw createHttpError(404, "Novel not found.");
  }

  const [removedNovel] = novels.splice(novelIndex, 1);
  await writeJson(NOVELS_FILE, novels);
  await deleteLocalUpload(removedNovel.picture);

  sendJson(res, 200, { deletedId: removedNovel.id });
}

async function serveUploadedImage(pathname, res) {
  const fileName = decodeURIComponent(path.basename(pathname));
  if (!fileName || fileName.includes("..") || fileName.includes("/") || fileName.includes("\\")) {
    throw createHttpError(400, "Invalid file path.");
  }

  const filePath = path.join(UPLOADS_DIR, fileName);
  let fileBuffer;

  try {
    fileBuffer = await fs.readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT") {
      throw createHttpError(404, "File not found.");
    }
    throw error;
  }

  const extension = path.extname(fileName).toLowerCase();
  const mimeType = EXTENSION_TO_IMAGE_MIME[extension] || "application/octet-stream";

  res.writeHead(200, {
    "Content-Type": mimeType,
    "Cache-Control": "public, max-age=86400",
  });
  res.end(fileBuffer);
}

async function handleRequest(req, res) {
  setCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    sendNoContent(res, 204);
    return;
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  if (pathname.startsWith("/uploads/")) {
    if (req.method !== "GET") {
      sendMethodNotAllowed(res, ["GET"]);
      return;
    }

    await serveUploadedImage(pathname, res);
    return;
  }

  if (pathname === "/api/health") {
    if (req.method !== "GET") {
      sendMethodNotAllowed(res, ["GET"]);
      return;
    }
    sendJson(res, 200, { ok: true, timestamp: nowIso() });
    return;
  }

  if (pathname === "/api/auth/register") {
    if (req.method !== "POST") {
      sendMethodNotAllowed(res, ["POST"]);
      return;
    }

    await handleRegister(req, res);
    return;
  }

  if (pathname === "/api/auth/login") {
    if (req.method !== "POST") {
      sendMethodNotAllowed(res, ["POST"]);
      return;
    }

    await handleLogin(req, res);
    return;
  }

  if (pathname === "/api/auth/me") {
    if (req.method !== "GET") {
      sendMethodNotAllowed(res, ["GET"]);
      return;
    }

    await handleAuthMe(req, res);
    return;
  }

  if (pathname === "/api/contact") {
    if (req.method !== "POST") {
      sendMethodNotAllowed(res, ["POST"]);
      return;
    }

    await handleCreateContactSubmission(req, res);
    return;
  }

  if (pathname === "/api/novels/export") {
    if (req.method !== "GET") {
      sendMethodNotAllowed(res, ["GET"]);
      return;
    }

    await handleExportNovels(req, res);
    return;
  }

  if (pathname === "/api/novels/import") {
    if (req.method !== "POST") {
      sendMethodNotAllowed(res, ["POST"]);
      return;
    }

    await handleImportNovels(req, res);
    return;
  }

  if (pathname === "/api/novels") {
    if (req.method === "GET") {
      await handleListNovels(req, res);
      return;
    }

    if (req.method === "POST") {
      await handleCreateNovel(req, res);
      return;
    }

    sendMethodNotAllowed(res, ["GET", "POST"]);
    return;
  }

  const novelIdMatch = pathname.match(/^\/api\/novels\/([^/]+)$/);
  if (novelIdMatch) {
    const novelId = decodeURIComponent(novelIdMatch[1]);

    if (req.method === "GET") {
      await handleGetNovelById(res, novelId);
      return;
    }

    if (req.method === "PUT") {
      await handleUpdateNovel(req, res, novelId);
      return;
    }

    if (req.method === "DELETE") {
      await handleDeleteNovel(req, res, novelId);
      return;
    }

    sendMethodNotAllowed(res, ["GET", "PUT", "DELETE"]);
    return;
  }

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    sendJson(res, 404, { error: "Endpoint not found." });
    return;
  }

  if (pathname === "/uploads" || pathname.startsWith("/uploads/")) {
    sendJson(res, 404, { error: "Endpoint not found." });
    return;
  }

  if (await serveFrontendApp(pathname, req, res)) {
    return;
  }

  sendJson(res, 404, { error: "Endpoint not found." });
}

await ensureStorage();

const server = createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    if (error.status) {
      sendJson(res, error.status, { error: error.message });
      return;
    }

    console.error("Unexpected server error:", error);
    sendJson(res, 500, { error: "Internal server error." });
  });
});

server.listen(PORT, () => {
  console.log(`Novels backend running on http://localhost:${PORT}`);
});
