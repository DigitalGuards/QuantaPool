import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import tailwindcss from "@tailwindcss/vite";
import { nodePolyfills } from "./scripts/nodePolyfills.ts";

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(path.dirname(fileURLToPath(import.meta.url)), "src"),
      // Node polyfills required by @theqrl/web3 in the browser
      stream: "rollup-plugin-node-polyfills/polyfills/stream",
      buffer: "rollup-plugin-node-polyfills/polyfills/buffer-es6",
      events: "rollup-plugin-node-polyfills/polyfills/events",
      util: "rollup-plugin-node-polyfills/polyfills/util",
      process: "rollup-plugin-node-polyfills/polyfills/process-es6",
    },
  },
  optimizeDeps: {
    include: ["buffer", "process", "events", "util"],
  },
  build: {
    rolldownOptions: {
      plugins: [nodePolyfills(mode)],
      output: {
        // Production bundles carry no console output or debugger statements.
        ...(mode === "production"
          ? {
              minify: {
                compress: { dropConsole: true, dropDebugger: true },
                mangle: true,
              },
            }
          : {}),
        codeSplitting: {
          groups: [
            { name: "vendor-radix", test: /@radix-ui/ },
            // ~600 KB of post-quantum crypto - keep out of the initial chunk
            { name: "vendor-qrl-web3", test: /@theqrl\/web3/ },
            { name: "vendor-mobx", test: /mobx/ },
            { name: "vendor-react-dom", test: /react-dom\// },
          ],
        },
      },
    },
  },
}));
