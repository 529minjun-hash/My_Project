import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        admin: resolve(__dirname, "admin.html"),
        main: resolve(__dirname, "index.html"),
        meeting: resolve(__dirname, "meeting.html"),
        join: resolve(__dirname, "join.html")
      }
    }
  }
});
