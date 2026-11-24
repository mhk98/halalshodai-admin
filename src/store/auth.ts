import { create } from 'zustand';
import type { AdminUser } from '../types';

/**
 * Auth state. The access token lives only in memory (never localStorage) to limit
 * XSS exposure; the refresh token is an httpOnly cookie managed by the API.
 */
interface AuthState {
  admin: AdminUser | null;
  accessToken: string | null;
  status: 'idle' | 'loading' | 'authenticated' | 'guest';
  setSession: (admin: AdminUser, accessToken: string) => void;
  setAccessToken: (token: string) => void;
  clear: () => void;
  setStatus: (status: AuthState['status']) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  admin: null,
  accessToken: null,
  status: 'idle',
  setSession: (admin, accessToken) => set({ admin, accessToken, status: 'authenticated' }),
  setAccessToken: (accessToken) => set({ accessToken }),
  clear: () => set({ admin: null, accessToken: null, status: 'guest' }),
  setStatus: (status) => set({ status }),
}));

export function hasPermission(admin: AdminUser | null, permission?: string | string[]) {
  if (!permission) return true;
  const perms = admin?.permissions ?? [];
  if (perms.includes('*')) return true;
  return ([] as string[]).concat(permission).every((p) => perms.includes(p));
}
