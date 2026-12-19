/**
 * The one way the app talks to its backend.
 *
 * Requests go to the same origin as the page (/api/...). In development Vite
 * proxies them to the backend; in production the backend serves the page
 * itself. Same-origin is what lets the session live in an HttpOnly cookie that
 * no script on the page can read.
 */

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export async function api<T>(path: string, options: { method?: Method; body?: unknown } = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const init: RequestInit = { method, credentials: 'same-origin', headers: {} };
  if (method !== 'GET') {
    // The server only accepts JSON for anything that changes data (a CSRF defence).
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(options.body ?? {});
  }

  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError(0, 'Could not reach MediScan. Check your connection and try again.');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = (data && typeof data.error === 'string' && data.error) || `Request failed (${res.status}).`;
    throw new ApiError(res.status, message);
  }
  return data as T;
}

/** The message to show a person for any thrown error. */
export const errorMessage = (err: unknown, fallback = 'Something went wrong. Please try again.'): string =>
  err instanceof ApiError ? err.message : fallback;

/** Only same-site paths are followed after sign-in, never "//evil.com" or "/\evil.com". */
export const safeRedirectPath = (path: unknown): string | null =>
  typeof path === 'string' && /^\/(?![/\\])[^\s]*$/.test(path) ? path : null;
