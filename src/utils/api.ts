const SESSION_STORAGE_KEY = 'shwe_mandalay_session_token';

export function getStoredSessionToken(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(SESSION_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

export async function apiFetch<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredSessionToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['x-session-token'] = token;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => ({}))
    : await res.json().catch(() => null);

  if (url.startsWith('/api/') && data === null) {
    throw new Error(
      `BACKEND_404: Backend API server is not reachable at this URL (${res.status}).`
    );
  }

  if (!res.ok) {
    if ((res.status === 404 || res.status === 405) && url.startsWith('/api/') && !data?.error) {
      throw new Error(
        `BACKEND_404: Backend API server is not reachable at this URL (${res.status}).`
      );
    }
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return (data ?? {}) as T;
}
