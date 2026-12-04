import { defineConfig } from "vite";

const proxy = {
  "/api": {
    target: process.env.SWARMEX_API_URL ?? "http://127.0.0.1:8787",
    changeOrigin: true,
  },
};

const webHost = process.env.SWARMEX_WEB_HOST;

export default defineConfig({
  server: { host: webHost === "" ? true : webHost, proxy },
  preview: { proxy },
});
