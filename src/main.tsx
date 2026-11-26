import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { pixelCheck } from "./pixel/canvas";

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);

// Dev-only overlay: audits every pixel canvas on screen once a second.
if (import.meta.env.DEV || new URLSearchParams(location.search).has("pxcheck")) {
  const el = document.createElement("div"); el.id = "pxcheck"; document.body.appendChild(el);
  setInterval(() => {
    const r = pixelCheck();
    el.className = r.ok ? "" : "bad";
    el.textContent = r.ok ? `pixel check ok: ${r.count}` : `pixel check FAILED: ${r.problems.slice(0, 3).join("; ")}`;
  }, 1000);
}
