import { browser } from '$app/environment';
import type { Role, User } from './types';

const STORAGE_KEY = 'kuthuri.auth';

interface StoredAuth {
  access_token: string;
  user: User;
}

function loadStored(): StoredAuth | null {
  if (!browser) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAuth & { refresh_token?: unknown };
    if ('refresh_token' in parsed) {
      // Remove tokens written by the previous localStorage-based web flow.
      const stored: StoredAuth = { access_token: parsed.access_token, user: parsed.user };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
      return stored;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Reactive auth state. Refresh tokens stay in the API's HttpOnly cookie. */
class AuthState {
  user = $state<User | null>(null);
  accessToken = $state<string | null>(null);

  constructor() {
    const stored = loadStored();
    if (stored) {
      this.user = stored.user;
      this.accessToken = stored.access_token;
    }
  }

  get isAuthenticated(): boolean {
    return this.user !== null && this.accessToken !== null;
  }

  hasRole(role: Role): boolean {
    return this.user?.roles.includes(role) ?? false;
  }

  get isAdmin(): boolean {
    return this.hasRole('admin');
  }

  get isHomeowner(): boolean {
    return this.hasRole('homeowner');
  }

  get dashboardPath(): string {
    if (this.isAdmin) return '/admin';
    if (this.isHomeowner) return '/owner';
    return '/dashboard';
  }

  login(auth: StoredAuth): void {
    this.user = auth.user;
    this.accessToken = auth.access_token;
    this.persist();
  }

  setAccessToken(token: string): void {
    this.accessToken = token;
    this.persist();
  }

  logout(): void {
    this.user = null;
    this.accessToken = null;
    if (browser) localStorage.removeItem(STORAGE_KEY);
  }

  private persist(): void {
    if (!browser || !this.user || !this.accessToken) return;
    const stored: StoredAuth = {
      access_token: this.accessToken,
      user: this.user
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  }
}

export const auth = new AuthState();
