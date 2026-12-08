// Thin fetch wrapper; section services (memories, habits, ...) build on this.
const BASE = "/api";

export async function request(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      credentials: "include", // sends the httpOnly auth cookie
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the server. Is the backend running?");
  }
  if (!res.ok) {
    // A 401 on any normal request means the session ended: let the app show the login page.
    // (Login/register 401s are just "wrong password" and stay on the form.)
    if (res.status === 401 && !path.startsWith("/auth/")) {
      window.dispatchEvent(new Event("auth:expired"));
    }
    const data = await res.json().catch(() => ({}));
    // FastAPI validation errors arrive as a list of { msg } objects.
    const detail = Array.isArray(data.detail) ? data.detail.map((d) => d.msg).join("; ") : data.detail;
    if (!detail && res.status >= 500) {
      throw new Error("The server is not responding correctly. Is the backend running?");
    }
    throw new Error(detail || `Request failed (${res.status})`);
  }
  return res.status === 204 ? null : res.json();
}

