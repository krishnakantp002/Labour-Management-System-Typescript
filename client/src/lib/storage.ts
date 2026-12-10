export interface StoredUser {
  id: string;
  name: string;
  email: string;
  role: string;
  worker_id?: string | null;
  [key: string]: unknown;
}

/**
 * Read the logged-in user from localStorage without ever throwing.
 *
 * A corrupted value (for example the literal string "undefined" left behind
 * by an older login flow, or a half-written entry) used to make `JSON.parse`
 * throw during render. Without an error boundary that unmounts the whole
 * React tree and leaves a blank white page — most noticeably on refresh.
 */
export function getStoredUser(): StoredUser | null {
  if (typeof window === 'undefined') return null;

  const raw = window.localStorage.getItem('user');
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid stored user');
    }
    return parsed as StoredUser;
  } catch {
    // Drop the corrupt entry so the app can recover and ask for a fresh login.
    window.localStorage.removeItem('user');
    return null;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('token');
}

export function saveAuthStorage(token: string, user: unknown): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem('token', token);
  window.localStorage.setItem('user', JSON.stringify(user ?? null));
}

export function clearAuthStorage(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('token');
  window.localStorage.removeItem('user');
}
