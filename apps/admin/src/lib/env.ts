export interface AdminPublicEnv {
  clientId: string;
  apiBaseUrl: string;
  appEnv: string;
}

/**
 * Reads ONLY public VITE_* environment variables.
 * Never place secrets or private credentials in the admin frontend.
 */
export const adminEnv: AdminPublicEnv = {
  clientId: import.meta.env.VITE_CLIENT_ID ?? 'cosmetics',
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1',
  appEnv: import.meta.env.VITE_APP_ENV ?? 'development',
};
