import { defineConfig } from "vite";

const proxy = {
  "/api/provider-proxy": {
    target: "http://127.0.0.1:8787",
    changeOrigin: true,
  },
};

export default defineConfig({
  server: { proxy },
  preview: { proxy },
  build: {
    rolldownOptions: {
      input: ["index.html", "prototype/chat/index.html"],
    },
  },
});
