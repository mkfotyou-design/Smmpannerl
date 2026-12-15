import { auth } from './firebase.ts';

const SESSION_STORAGE_KEY = 'familysmm_session';

function readStoredSessionToken(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY) || sessionStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

let inMemorySessionToken: string | null = readStoredSessionToken();

export function setInMemorySessionToken(token: string | null, rememberMe = true) {
  inMemorySessionToken = token;
  try {
    if (!token) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else if (rememberMe) {
      localStorage.setItem(SESSION_STORAGE_KEY, token);
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      sessionStorage.setItem(SESSION_STORAGE_KEY, token);
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors in restricted contexts
  }
}

export function getInMemorySessionToken(): string | null {
  return inMemorySessionToken;
}

export async function getActiveBearerToken(): Promise<string | null> {
  if (inMemorySessionToken) {
    return inMemorySessionToken;
  }
  await auth.authStateReady();
  const firebaseUser = auth.currentUser;
  if (firebaseUser) {
    return firebaseUser.getIdToken();
  }
  return null;
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {},
  requireToken = false,
): Promise<T> {
  const headers = new Headers(options.headers);
  const token = await getActiveBearerToken();

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  } else if (requireToken) {
    throw new Error('Please sign in to continue.');
  }

  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, { ...options, headers });
  const text = await response.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new Error('Unexpected response from server.');
  }

  if (!response.ok) {
    throw new Error(typeof data['error'] === 'string' ? data['error'] : `Request failed (${response.status})`);
  }

  return data as T;
}
