import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    include: [
      'packages/**/*.test.{ts,tsx}',
      'apps/backend/**/*.test.ts',
      'apps/admin/**/*.test.{ts,tsx}',
      'tests/**/*.test.{ts,tsx}',
    ],
    css: {
      modules: {
        classNameStrategy: 'non-scoped',
      },
    },
  },
});
