const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");

const STORAGE_KEY = "signconnect_tokens";

export function getStoredTokens() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredTokens(tokens) {
  if (!tokens) {
    localStorage.removeItem(STORAGE_KEY);
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
  }
}

let refreshingPromise = null;

async function refreshAccessToken() {
  const tokens = getStoredTokens();
  if (!tokens?.refresh) return null;
  if (refreshingPromise) return refreshingPromise;

  refreshingPromise = fetch(`${API_BASE}/auth/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh: tokens.refresh }),
  })
    .then(async (res) => {
      if (!res.ok) {
        setStoredTokens(null);
        return null;
      }
      const data = await res.json();
      const updated = { ...tokens, access: data.access, refresh: data.refresh || tokens.refresh };
      setStoredTokens(updated);
      return updated.access;
    })
    .catch(() => null)
    .finally(() => {
      refreshingPromise = null;
    });

  return refreshingPromise;
}

export async function apiRequest(path, options = {}) {
  const { method = "GET", body, isFormData = false, auth = true, responseType = "json" } = options;
  const headers = {};
  if (!isFormData && body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let tokens = getStoredTokens();
  if (auth && tokens?.access) {
    headers["Authorization"] = `Bearer ${tokens.access}`;
  }

  const makeCall = () =>
    fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    });

  let res = await makeCall();
  if (res.status === 401 && auth && tokens?.refresh) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      headers["Authorization"] = `Bearer ${newAccess}`;
      res = await makeCall();
    }
  }

  if (responseType === "blob") {
    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const err = await res.json();
        msg = err.error || err.detail || msg;
      } catch {}
      throw new Error(msg);
    }
    return res.blob();
  }

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const errMsg = data?.error || data?.detail || `Request failed (${res.status})`;
    const err = new Error(errMsg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  get: (path, opts) => apiRequest(path, { ...opts, method: "GET" }),
  post: (path, body, opts) => apiRequest(path, { ...opts, method: "POST", body }),
  patch: (path, body, opts) => apiRequest(path, { ...opts, method: "PATCH", body }),
  del: (path, opts) => apiRequest(path, { ...opts, method: "DELETE" }),
  upload: (path, formData, opts) => apiRequest(path, { ...opts, method: "POST", body: formData, isFormData: true }),
};
