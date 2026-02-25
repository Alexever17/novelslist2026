const API_BASE_FALLBACK = import.meta.env.DEV
  ? "http://localhost:4000"
  : (typeof window !== "undefined" ? window.location.origin : "");

const RAW_API_BASE_URL = String(import.meta.env.VITE_API_URL || "").trim();
export const API_BASE_URL = (RAW_API_BASE_URL || API_BASE_FALLBACK).replace(/\/$/, "");

function joinBaseAndPath(baseUrl, path) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const normalizedBase = String(baseUrl || "").replace(/\/$/, "");

  if (!normalizedBase) {
    return normalizedPath;
  }

  if (normalizedBase.endsWith("/api") && normalizedPath.startsWith("/api/")) {
    return `${normalizedBase}${normalizedPath.slice(4)}`;
  }

  return `${normalizedBase}${normalizedPath}`;
}

function getAssetBaseUrl(apiBaseUrl) {
  const normalizedBase = String(apiBaseUrl || "").replace(/\/$/, "");
  if (!normalizedBase) {
    return "";
  }

  if (normalizedBase.endsWith("/api")) {
    return normalizedBase.slice(0, -4);
  }

  return normalizedBase;
}

function buildUrl(path) {
  return joinBaseAndPath(API_BASE_URL, path);
}

export function resolvePictureUrl(picture) {
  if (!picture) {
    return "";
  }

  if (/^https?:\/\//i.test(picture) || picture.startsWith("data:")) {
    return picture;
  }

  if (picture.startsWith("/")) {
    return joinBaseAndPath(getAssetBaseUrl(API_BASE_URL), picture);
  }

  return picture;
}

async function request(path, options = {}) {
  const { method = "GET", token, body, headers = {} } = options;

  const requestHeaders = {
    ...headers,
  };

  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  const requestOptions = {
    method,
    headers: requestHeaders,
  };

  if (body !== undefined) {
    requestHeaders["Content-Type"] = "application/json";
    requestOptions.body = JSON.stringify(body);
  }

  const response = await fetch(buildUrl(path), requestOptions);

  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message =
      typeof payload === "string"
        ? payload
        : payload.error || "The request failed. Please try again.";
    const error = new Error(message);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return payload;
}

export const api = {
  register(credentials) {
    return request("/api/auth/register", { method: "POST", body: credentials });
  },
  login(credentials) {
    return request("/api/auth/login", { method: "POST", body: credentials });
  },
  me(token) {
    return request("/api/auth/me", { token });
  },
  submitContact(payload) {
    return request("/api/contact", { method: "POST", body: payload });
  },
  getNovels() {
    return request("/api/novels");
  },
  exportNovels(token) {
    return request("/api/novels/export", { token });
  },
  importNovels(token, payload) {
    return request("/api/novels/import", { method: "POST", token, body: payload });
  },
  getNovel(id) {
    return request(`/api/novels/${encodeURIComponent(id)}`);
  },
  createNovel(token, payload) {
    return request("/api/novels", { method: "POST", token, body: payload });
  },
  updateNovel(token, id, payload) {
    return request(`/api/novels/${encodeURIComponent(id)}`, {
      method: "PUT",
      token,
      body: payload,
    });
  },
  deleteNovel(token, id) {
    return request(`/api/novels/${encodeURIComponent(id)}`, {
      method: "DELETE",
      token,
    });
  },
};
