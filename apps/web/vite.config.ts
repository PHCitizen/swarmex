import { defineConfig } from "vite";

const proxy = {
  "/api": {
    target: process.env.SWARMEX_API_URL ?? "http://127.0.0.1:8787",
    changeOrigin: true,
  },
};

export default defineConfig({
  server: { proxy },
  preview: { proxy },
});
