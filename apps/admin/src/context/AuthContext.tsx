import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { adminApi } from '../lib/admin-api.js';
import { registerOnUnauthenticated, setCsrfToken } from '../lib/api.js';
import type { AdminSessionUser } from '../lib/auth-helpers.js';
import { canAccessAdmin, hasPermission } from '../lib/auth-helpers.js';
import type { PermissionKey } from '@platform/shared-types';

interface AuthContextValue {
  user: AdminSessionUser | null;
  loading: boolean;
  isAuthorizedAdmin: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  can: (permission: PermissionKey) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminSessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    registerOnUnauthenticated(() => setUser(null));
    let cancelled = false;

    const bootstrap = async () => {
      try {
        const session = await adminApi.getSession();
        if (!cancelled) {
          setUser(session);
        }
      } catch {
        if (!cancelled) {
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void bootstrap();
    return () => {
      cancelled = true;
      registerOnUnauthenticated(undefined);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await adminApi.login(email, password);
    setCsrfToken(result.csrfToken);
    const sessionUser: AdminSessionUser = {
      userId: result.user.id,
      email: result.user.email,
      role: result.user.role,
      permissions: result.user.permissions,
    };
    if (!canAccessAdmin(sessionUser)) {
      await adminApi.logout().catch(() => {});
      setCsrfToken(undefined);
      throw new Error('This account does not have admin dashboard access.');
    }
    setUser(sessionUser);
  }, []);

  const logout = useCallback(async () => {
    try {
      await adminApi.logout();
    } finally {
      setCsrfToken(undefined);
      setUser(null);
    }
  }, []);

  const can = useCallback((permission: PermissionKey) => hasPermission(user, permission), [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthorizedAdmin: canAccessAdmin(user),
        login,
        logout,
        can,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
