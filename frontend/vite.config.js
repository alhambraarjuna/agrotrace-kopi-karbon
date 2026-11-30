import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, "/");
          if (
            norm.includes("/node_modules/react/") ||
            norm.includes("/node_modules/react-dom/") ||
            norm.includes("/node_modules/scheduler/") ||
            norm.includes("vite/preload-helper") ||
            norm.includes("commonjsHelpers")
          ) {
            return "react-vendor";
          }
          if (!norm.includes("/node_modules/")) return undefined;
          if (norm.includes("/node_modules/framer-motion/")) {
            return "motion";
          }
          if (norm.includes("/node_modules/echarts/") || norm.includes("/node_modules/zrender/")) {
            return "echarts";
          }
          if (norm.includes("/node_modules/leaflet/")) {
            return "leaflet";
          }
          if (norm.includes("/node_modules/three/") || norm.includes("/node_modules/@react-three/")) {
            return "three";
          }
          return undefined;
        },
      },
    },
  },
});
