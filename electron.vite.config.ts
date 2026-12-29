import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";

export default defineConfig({
  // Minified, because the build otherwise writes the path of this folder into the app.
  main: { build: { minify: true, rollupOptions: { input: "src/main/main.ts" } } },
  preload: {
    build: {
      // Sandboxed preload scripts must be CommonJS.
      rollupOptions: { input: "src/preload/preload.ts", output: { format: "cjs", entryFileNames: "[name].cjs" } },
    },
  },
  renderer: { root: "src/renderer", plugins: [react()], build: { rollupOptions: { input: "src/renderer/index.html" } } },
});
