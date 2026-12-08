export const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export class ApiError extends Error {
  constructor(message, status, code, retryAfterSeconds = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function apiRequest(path, { token, ...options } = {}) {
  const headers = new Headers(options.headers || {});
  headers.set("Accept", "application/json");

  if (options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers
  });
  const text = await response.text();
  let data = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new ApiError("The server returned an invalid response.", response.status);
    }
  }

  if (!response.ok || data.success === false) {
    const retryAfterHeader = Number(response.headers.get("Retry-After") || 0);
    throw new ApiError(
      data.message || `Request failed with status ${response.status}.`,
      response.status,
      data.code,
      Number(data.retryAfterSeconds || retryAfterHeader || 0)
    );
  }

  return data;
}

export async function apiDownload(path, { token, filename }) {
  const headers = new Headers({ Accept: "application/octet-stream" });
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, { headers });
  if (!response.ok) {
    const text = await response.text();
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        throw new ApiError("The server returned an invalid response.", response.status);
      }
    }

    throw new ApiError(
      data.message || `Request failed with status ${response.status}.`,
      response.status,
      data.code
    );
  }

  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename || "attachment";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
