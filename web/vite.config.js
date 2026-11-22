/* global process */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const apiProxyTarget = process.env.SEFERPAKT_DEV_API_PROXY_TARGET || "http://127.0.0.1:3000";
const socketProxyTarget = apiProxyTarget.replace(/^http:/, "ws:").replace(/^https:/, "wss:");

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-map": ["leaflet", "react-leaflet"],
          "vendor-ws": ["socket.io-client"],
        },
      },
    },
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    allowedHosts: true,

    watch: {
      usePolling: true,
      interval: 250,
    },

    proxy: {
      // The public tunnel terminates at Vite in development. Keep the
      // canonical backend health contract reachable through the same public
      // origin without exposing any diagnostic route beyond /health.
      "/health": {
        target: apiProxyTarget,
        changeOrigin: true,
      },
      "/api": {
        target: apiProxyTarget,
        changeOrigin: true,
      },
      "/socket.io": {
        target: apiProxyTarget,
        ws: true,
        changeOrigin: true,
      },
      "/ws": {
        target: socketProxyTarget,
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
