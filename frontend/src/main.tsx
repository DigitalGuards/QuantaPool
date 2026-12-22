import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Self-hosted variable fonts (CSP-safe, bundled by Vite): Sora = display,
// Instrument Sans = body, Inter = numeric (balances/amounts/fees),
// JetBrains Mono = data (addresses/hashes). Imported here, not in index.css,
// so Vite rewrites the woff2 asset URLs.
import "@fontsource-variable/sora/index.css";
import "@fontsource-variable/instrument-sans/index.css";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/jetbrains-mono/index.css";
import "./index.css";
import App from "./App";
import { startTheme } from "./utils/theme";

startTheme();

const root = document.getElementById("root");
if (!root) throw new Error("Application root element is missing");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
