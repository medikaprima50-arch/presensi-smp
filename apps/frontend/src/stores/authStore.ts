import { create } from 'zustand';
import type { AuthUser, RoleName } from '@smp/shared';

interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  initialized: boolean;
  setSession: (token: string, user: AuthUser) => void;
  clearSession: () => void;
  setInitialized: () => void;
  hasRole: (...roles: RoleName[]) => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  user: null,
  initialized: false,
  setSession: (accessToken, user) => set({ accessToken, user, initialized: true }),
  clearSession: () => set({ accessToken: null, user: null, initialized: true }),
  setInitialized: () => set({ initialized: true }),
  hasRole: (...roles) => {
    const user = get().user;
    if (!user) return false;
    return user.roles.some((r) => roles.includes(r));
  },
}));
