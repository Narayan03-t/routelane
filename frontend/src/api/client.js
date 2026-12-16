import API_URL from "../config";

let accessToken = null;
let onSessionExpiredCallback = null;
let refreshPromise = null;

export const setAccessToken = (token) => {
  accessToken = token || null;
};

export const setOnSessionExpired = (callback) => {
  onSessionExpiredCallback = callback;
};

export const refreshAccessToken = async () => {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_URL}/api/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        setAccessToken(null);
        return null;
      }

      const data = await response.json();
      setAccessToken(data.accessToken);
      return data;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
};

export const authFetch = async (path, options = {}) => {
  const buildHeaders = () => {
    const headers = new Headers(options.headers || {});
    if (accessToken) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }
    return headers;
  };

  let response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: buildHeaders(),
    credentials: "include",
  });

  if (response.status === 401) {
    const refreshed = await refreshAccessToken();

    if (refreshed?.accessToken) {
      response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers: buildHeaders(),
        credentials: "include",
      });
    } else if (onSessionExpiredCallback) {
      onSessionExpiredCallback();
    }
  }

  return response;
};
