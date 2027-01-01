import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit()],
  server: {
    port: 5173,
    proxy: {
      // Backend API (Rust) runs on localhost:8080
      '/api': 'http://localhost:8080'
    }
  }
});
