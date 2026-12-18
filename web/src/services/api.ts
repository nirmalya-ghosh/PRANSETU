/**
 * Single source of truth for the EOC FastAPI backend origin.
 * Override per environment with VITE_API_BASE_URL.
 */
const RAW_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8000';

export const API_BASE = RAW_BASE.replace(/\/+$/, '');

export const isBackendConfigured = (): boolean => {
  if (typeof window === 'undefined') return true;
  const isHttpsPage = window.location.protocol === 'https:';
  const isLocalHttp = API_BASE.startsWith('http://localhost') || API_BASE.startsWith('http://127.0.0.1');
  // Avoid mixed-content errors from HTTPS deployed Vercel origins to local HTTP
  return !(isHttpsPage && isLocalHttp);
};

export const authHeaders = (): Record<string, string> => {
  const token = localStorage.getItem('access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const FAILURE_THRESHOLD = 2;
const COOLDOWN_MS = 60_000;

let consecutiveFailures = 0;
let offlineUntil = 0;

export const isBackendOffline = () => !isBackendConfigured() || Date.now() < offlineUntil;

export class BackendUnreachableError extends Error {
  constructor() {
    super('EOC FastAPI backend unreachable');
    this.name = 'BackendUnreachableError';
  }
}

/**
 * fetch() against the FastAPI backend with auth, timeout, and circuit breaker.
 */
export async function apiFetch(path: string, init: RequestInit = {}, timeoutMs = 4500): Promise<Response> {
  if (isBackendOffline()) throw new BackendUnreachableError();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, {
      ...init,
      signal: init.signal ?? controller.signal,
      headers: { ...authHeaders(), ...(init.headers as Record<string, string> | undefined) }
    });
    consecutiveFailures = 0;
    return res;
  } catch (err) {
    consecutiveFailures += 1;
    if (consecutiveFailures >= FAILURE_THRESHOLD) {
      offlineUntil = Date.now() + COOLDOWN_MS;
      consecutiveFailures = 0;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
