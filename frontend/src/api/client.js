const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

function authHeaders(token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function fetchJson(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) {
        message = typeof errBody.detail === "string" ? errBody.detail : JSON.stringify(errBody.detail);
      }
    } catch {
      // ignore json parse failure
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export function loginAuth(username, password) {
  return fetchJson("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export function getAuthMe(token) {
  return fetchJson("/api/auth/me", {
    headers: authHeaders(token),
  });
}

export function getHealth() {
  return fetchJson("/api/health");
}

export function refreshCache(token) {
  return fetchJson("/api/cache/refresh", {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function getOverview(token) {
  return fetchJson("/api/overview", {
    headers: authHeaders(token),
  });
}

export function getBatches({ tujuan, status, search, customOnly } = {}, token) {
  const params = new URLSearchParams();
  if (tujuan && tujuan !== "Semua") params.set("tujuan", tujuan);
  if (status && status !== "Semua") params.set("status", status);
  if (search && search.trim()) params.set("search", search.trim());
  if (customOnly) params.set("custom_only", "true");
  const qs = params.toString();
  return fetchJson(`/api/batches${qs ? `?${qs}` : ""}`, {
    headers: authHeaders(token),
  });
}

export function getBatchDetail(fgId) {
  return fetchJson(`/api/batches/${encodeURIComponent(fgId)}`);
}

export function getBatchFormOptions(token) {
  return fetchJson("/api/batch-form-options", {
    headers: authHeaders(token),
  });
}

export function createBatch(payload, token) {
  return fetchJson("/api/batches", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function deleteBatch(fgId, token) {
  return fetchJson(`/api/batches/${encodeURIComponent(fgId)}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
}

export function getCarbonAnalysis(token) {
  return fetchJson("/api/carbon-analysis", {
    headers: authHeaders(token),
  });
}

export function postSimulate(payload, token, signal) {
  return fetchJson("/api/simulate", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(payload),
    signal,
  });
}

export function getAudit(onlyReview = false, token) {
  return fetchJson(`/api/audit?only_review=${onlyReview ? "true" : "false"}`, {
    headers: authHeaders(token),
  });
}

export function getMethodology(token) {
  return fetchJson("/api/methodology", {
    headers: authHeaders(token),
  });
}

export const DOWNLOAD_URLS = {
  emisiPerBatch: `${API_BASE}/api/download/emisi_per_batch.csv`,
  faktorEmisi: `${API_BASE}/api/download/faktor_emisi.csv`,
};
