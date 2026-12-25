/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// base './' so the build works under any path, e.g. GitHub Pages at /aqrab/.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  // Two pages: the app, and the admin panel (not linked from the app).
  build: {
    rollupOptions: {
      input: { main: 'index.html', admin: 'admin.html' },
    },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    // A real user time zone (UTC+2), so local-vs-UTC day bugs show up in tests.
    env: { TZ: 'Africa/Cairo' },
  },
});
