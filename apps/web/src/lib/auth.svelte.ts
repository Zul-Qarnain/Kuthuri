import { browser } from '$app/environment';
import type { Role, User } from './types';

const STORAGE_KEY = 'kuthuri.auth';

interface StoredAuth {
  access_token: string;
  refresh_token: string;
  user: User;
}

function loadStored(): StoredAuth | null {
  if (!browser) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredAuth) : null;
  } catch {
    return null;
  }
}

/**
 * Reactive auth state (Svelte 5 runes). Tokens + user persist in localStorage
 * under 'kuthuri.auth'.
 */
class AuthState {
  user = $state<User | null>(null);
  accessToken = $state<string | null>(null);
  refreshToken = $state<string | null>(null);

  constructor() {
    const stored = loadStored();
    if (stored) {
      this.user = stored.user;
      this.accessToken = stored.access_token;
      this.refreshToken = stored.refresh_token;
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

  /** Dashboard link for the current user's highest-privilege role */
  get dashboardPath(): string {
    if (this.isAdmin) return '/admin';
    if (this.isHomeowner) return '/owner';
    return '/dashboard';
  }

  login(auth: StoredAuth): void {
    this.user = auth.user;
    this.accessToken = auth.access_token;
    this.refreshToken = auth.refresh_token;
    this.persist();
  }

  logout(): void {
    this.user = null;
    this.accessToken = null;
    this.refreshToken = null;
    if (browser) localStorage.removeItem(STORAGE_KEY);
  }

  private persist(): void {
    if (!browser || !this.user || !this.accessToken || !this.refreshToken) return;
    const stored: StoredAuth = {
      access_token: this.accessToken,
      refresh_token: this.refreshToken,
      user: this.user
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  }
}

export const auth = new AuthState();
