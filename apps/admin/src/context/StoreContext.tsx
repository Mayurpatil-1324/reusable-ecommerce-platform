import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { StoreConfig } from '@platform/shared-types';
import { applyThemeVariables, resolveTheme } from '@platform/theme-engine';
import { adminApi } from '../lib/admin-api.js';

interface StoreContextValue {
  storeConfig: StoreConfig | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [storeConfig, setStoreConfig] = useState<StoreConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const cfg = await adminApi.getStoreConfig();
      setStoreConfig(cfg);
      const tokens = resolveTheme(cfg.theme);
      applyThemeVariables(tokens);
      document.title = `${cfg.storeName} — Admin`;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load store configuration');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <StoreContext.Provider value={{ storeConfig, loading, error, reload: load }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStoreConfig(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStoreConfig must be used inside StoreProvider');
  }
  return ctx;
}
