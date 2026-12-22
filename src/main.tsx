import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { applyTheme, loadThemePreference } from "./utils/theme";

// Apply theme before first React paint to avoid a light/dark flash
applyTheme(loadThemePreference());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
