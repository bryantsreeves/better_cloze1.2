// client/src/api.js
const API = "http://localhost:5179";

function getToken() {
  return localStorage.getItem("bc_token") || "";
}
function setToken(t) {
  if (!t) localStorage.removeItem("bc_token");
  else localStorage.setItem("bc_token", t);
}

async function j(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(opts.headers || {})
    }
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) {
    const msg = (data && data.error) ? data.error : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

function authHeaders() {
  const t = getToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

const api = {
  setToken,
  getToken,

  async register(payload) {
    const data = await j(`${API}/api/register`, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    if (data?.token) setToken(data.token);
    return data;
  },

  async login(payload) {
    const data = await j(`${API}/api/login`, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    if (data?.token) setToken(data.token);
    return data;
  },

  async me() {
    return j(`${API}/api/me`, { headers: authHeaders() });
  },

  logout() {
    setToken("");
  },

  async dashboard() {
    return j(`${API}/api/dashboard`, { headers: authHeaders() });
  },

  // ✅ now requires runId to enforce "unique per session"
  async next({ runId }) {
    const qs = new URLSearchParams({ runId });
    return j(`${API}/api/next?${qs.toString()}`, { headers: authHeaders() });
  },

  async answer(payload) {
    return j(`${API}/api/answer`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });
  }
};

export default api;
