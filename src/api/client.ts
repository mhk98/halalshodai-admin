import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import { useAuthStore } from '../store/auth';
import type { AdminUser, ApiFieldError } from '../types';

export const API_URL = (import.meta.env.VITE_API_URL || 'https://api.halalshodai.xyz/api/v1').replace(/\/$/, '');

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true, // send the httpOnly refresh cookie
  timeout: 30_000,
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ─── Silent refresh (single flight) ──────────────────────────────────

let refreshing: Promise<string | null> | null = null;

export async function refreshSession(): Promise<string | null> {
  if (!refreshing) {
    refreshing = axios
      .post<{ data: { admin: AdminUser; accessToken: string } }>(`${API_URL}/admin/auth/refresh`, null, { withCredentials: true })
      .then((res) => {
        const { admin, accessToken } = res.data.data;
        useAuthStore.getState().setSession(admin, accessToken);
        return accessToken;
      })
      .catch((err) => {
        const store = useAuthStore.getState();
        // Only an explicit 401 means the session is gone. On network errors / 429 / 5xx keep an
        // existing session (the request just fails); on first load there is nothing to keep.
        if (axios.isAxiosError(err) && err.response?.status === 401) store.clear();
        else if (store.status !== 'authenticated') store.clear();
        return null;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError<{ code?: string }>) => {
    const original = error.config as (AxiosRequestConfig & { _retry?: boolean }) | undefined;
    const status = error.response?.status;
    const isAuthCall = original?.url?.includes('/admin/auth/');
    if (status === 401 && original && !original._retry && !isAuthCall) {
      original._retry = true;
      const token = await refreshSession();
      if (token) {
        original.headers = { ...original.headers, Authorization: `Bearer ${token}` };
        return api(original);
      }
    }
    return Promise.reject(error);
  },
);

// ─── Error helpers ───────────────────────────────────────────────────

interface ApiErrorBody {
  message?: string;
  code?: string;
  errors?: ApiFieldError[];
}

export function errorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError<ApiErrorBody>(err)) {
    if (!err.response) {
      // No answer at all: either it took longer than the 30 s timeout, or the API couldn't be reached.
      if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') return 'The server took too long to respond — please try again.';
      return 'Network error — is the API running?';
    }
    const body = err.response.data;
    if (body?.errors?.length && body.message === 'Validation failed') {
      return `${body.message}: ${body.errors.map((e) => e.message).join(', ')}`;
    }
    return body?.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export function fieldErrors(err: unknown): ApiFieldError[] {
  if (axios.isAxiosError<ApiErrorBody>(err)) return err.response?.data?.errors ?? [];
  return [];
}
