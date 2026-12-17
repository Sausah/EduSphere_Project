import type { ApiErrorBody, AuthSessionResponse } from '@edusphere/shared';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:4000/api/v1';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly requestId?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<AuthSessionResponse | null> | null = null;
let onSessionExpiredHandler: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpiredHandler = handler;
}

async function parseErrorResponse(res: Response): Promise<ApiClientError> {
  try {
    const data = (await res.json()) as Partial<ApiErrorBody>;
    if (data.error) {
      return new ApiClientError(
        res.status,
        data.error.code,
        data.error.message,
        data.error.requestId,
        data.error.details,
      );
    }
  } catch {
    // Non-JSON error body fallback
  }
  return new ApiClientError(res.status, 'HTTP_ERROR', res.statusText || 'Request failed');
}

export async function refreshAccessTokenSingleFlight(): Promise<AuthSessionResponse | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        });
        if (!res.ok) {
          inMemoryAccessToken = null;
          return null;
        }
        const session = (await res.json()) as AuthSessionResponse;
        inMemoryAccessToken = session.accessToken;
        return session;
      } catch {
        inMemoryAccessToken = null;
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export interface ApiFetchOptions extends RequestInit {
  skipAuthRefresh?: boolean;
  idempotencyKey?: string;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { skipAuthRefresh = false, idempotencyKey, headers, ...rest } = options;
  const reqHeaders = new Headers(headers);
  if (!reqHeaders.has('Content-Type') && rest.body && !(rest.body instanceof FormData)) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  if (inMemoryAccessToken) {
    reqHeaders.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }
  if (idempotencyKey) {
    reqHeaders.set('Idempotency-Key', idempotencyKey);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: reqHeaders,
    credentials: 'include',
  });

  if (res.status === 401 && !skipAuthRefresh && !path.startsWith('/auth/')) {
    const refreshed = await refreshAccessTokenSingleFlight();
    if (refreshed) {
      const retryHeaders = new Headers(reqHeaders);
      retryHeaders.set('Authorization', `Bearer ${refreshed.accessToken}`);
      const retryRes = await fetch(`${API_BASE}${path}`, {
        ...rest,
        headers: retryHeaders,
        credentials: 'include',
      });
      if (!retryRes.ok) {
        throw await parseErrorResponse(retryRes);
      }
      return (await retryRes.json()) as T;
    }
    onSessionExpiredHandler?.();
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}
