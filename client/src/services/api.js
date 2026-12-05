import axios from "axios";
import { useAuthStore } from "../store/authStore";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().access;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise = null;

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original?._retry) {
      const refresh = useAuthStore.getState().refresh;
      if (!refresh) {
        useAuthStore.getState().clearSession();
        return Promise.reject(error);
      }
      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = axios.post(`${API_BASE_URL}/auth/token/refresh/`, {
            refresh,
          });
        }
        const { data } = await refreshPromise;
        refreshPromise = null;
        useAuthStore.getState().setSession(data);
        original.headers.Authorization = `Bearer ${data.access}`;
        return api(original);
      } catch (refreshErr) {
        refreshPromise = null;
        useAuthStore.getState().clearSession();
        return Promise.reject(refreshErr);
      }
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(err, fallback = "Something went wrong.") {
  const data = err?.response?.data;
  if (!data) return err?.message || fallback;
  if (typeof data.detail === "string") return data.detail;
  if (typeof data === "object") {
    const firstKey = Object.keys(data)[0];
    const val = data[firstKey];
    if (Array.isArray(val) && val.length) return `${firstKey}: ${val[0]}`;
    if (typeof val === "string") return `${firstKey}: ${val}`;
  }
  return fallback;
}

export async function fetchAuthorizedDocumentBlob(downloadUrl) {
  // Normalize relative /api/... paths against API_BASE_URL root
  const origin = API_BASE_URL.replace(/\/api\/?$/, "");
  const fullUrl = downloadUrl.startsWith("http")
    ? downloadUrl
    : `${origin}${downloadUrl}`;
  const res = await api.get(fullUrl, { responseType: "blob" });
  return {
    blob: res.data,
    contentType: res.headers["content-type"] || res.data.type,
    objectUrl: URL.createObjectURL(res.data),
  };
}
