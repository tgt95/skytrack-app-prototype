import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "skytrack-ui/styles.css";
import "./ui/styles/tailwind-utilities.css";
import { applyThemePreference, readThemePreference } from "@/shared/theme-preference";
import { setPublicAssetBaseUrl } from "@/shared/public-asset-url";
import MissionStudioApp from "./App";

setPublicAssetBaseUrl(import.meta.env.BASE_URL);
applyThemePreference(readThemePreference());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MissionStudioApp />
  </StrictMode>,
);
