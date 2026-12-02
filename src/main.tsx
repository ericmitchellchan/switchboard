import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { RootErrorBoundary } from "./components/RootErrorBoundary";
import "./styles/global.css";
// Tailwind utilities for PROJECT SURFACES only (no preflight) — see the file.
import "./styles/surfaces.css";
// The button set. After surfaces.css, so the layer order global.css fixes holds.
import "./styles/buttons.css";
import { ButtonGallery } from "./components/ButtonGallery";

// `?gallery=buttons` shows every button, kind and state on one screen, alone:
// no router, no side menu, no Tauri call. It is how the set is looked at in a
// browser against the Vite dev server; the router's `?screen=` is untouched.
const showGallery = new URLSearchParams(window.location.search).get("gallery") === "buttons";

// RootErrorBoundary sits OUTSIDE StrictMode so it also catches a throw from
// App's own render / effects / commit phase — the class of failure that paints
// a BLACK WINDOW, because it propagates above every per-screen boundary (those
// mount inside App) and React unmounts the whole tree.
ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <RootErrorBoundary>
    <React.StrictMode>
      {showGallery ? <ButtonGallery /> : <App />}
    </React.StrictMode>
  </RootErrorBoundary>
);
