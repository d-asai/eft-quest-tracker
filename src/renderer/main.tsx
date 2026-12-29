import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { TrackerApi } from "../shared/types";
import { App } from "./App";
import "@fontsource/chakra-petch/latin-500.css";
import "@fontsource/chakra-petch/latin-600.css";
import "./styles.css";

declare global {
  interface Window {
    tracker: TrackerApi;
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
