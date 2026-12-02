import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { RootErrorBoundary } from "./components/RootErrorBoundary";
import "./styles/global.css";
// Tailwind utilities for PROJECT SURFACES only (no preflight) — see the file.
import "./styles/surfaces.css";
// The button set. After surfaces.css, so the layer order global.css fixes holds.
import "./styles/buttons.css";
// The chat bar's rules, here and not in ComposerBar: a stylesheet a component
// imports evaluates BEFORE global.css (App is imported above), and its
// `@layer components` would then be the first layer declared, ahead of `base`
// and its reset, which would zero every padding the layer sets.
import "./styles/composer.css";
import { ButtonGallery } from "./components/ButtonGallery";
import { ThreadGallery } from "./components/ThreadGallery";

// `?gallery=buttons` shows every button, kind and state on one screen, alone:
// no router, no side menu, no Tauri call. It is how the set is looked at in a
// browser against the Vite dev server; the router's `?screen=` is untouched.
// `?gallery=thread` lays out the thread screen from made-up data the same way
// (`&notes=open` opens the page's Notes and History).
const params = new URLSearchParams(window.location.search);
const gallery = params.get("gallery");
const showGallery = gallery === "buttons";
const showThreadGallery = gallery === "thread";

// RootErrorBoundary sits OUTSIDE StrictMode so it also catches a throw from
// App's own render / effects / commit phase — the class of failure that paints
// a BLACK WINDOW, because it propagates above every per-screen boundary (those
// mount inside App) and React unmounts the whole tree.
ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <RootErrorBoundary>
    <React.StrictMode>
      {showGallery ? (
        <ButtonGallery />
      ) : showThreadGallery ? (
        <ThreadGallery notesOpen={params.get("notes") === "open"} scrollToEnd={params.get("scroll") === "end"} tasksOpen={params.get("tasks") === "open"} />
      ) : (
        <App />
      )}
    </React.StrictMode>
  </RootErrorBoundary>
);
