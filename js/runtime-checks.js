/* CHAOS CITY — opt-in runtime diagnostics and world integrity checks. */
(() => {
  "use strict";
  const params = new URLSearchParams(window.location.search);
  let enabled = params.get("debug") === "1";
  try { enabled = enabled || localStorage.getItem("chaosCityDiagnostics") === "1"; } catch (_) {}
  const state = { enabled, frames: 0, lastSampleAt: 0, lastFrameMs: 0, issues: [], fatal: null, worldChecked: false };
  let panel = null;

  function ensurePanel() {
    if (!enabled || panel) return;
    panel = document.createElement("pre");
    panel.id = "chaos-runtime-diagnostics";
    panel.setAttribute("aria-live", "polite");
    Object.assign(panel.style, {
      position: "fixed", zIndex: "99999", left: "8px", bottom: "8px",
      maxWidth: "min(92vw, 460px)", maxHeight: "32vh", overflow: "auto",
      margin: "0", padding: "9px 11px", border: "1px solid #39d353",
      borderRadius: "6px", background: "rgba(5,9,13,.92)", color: "#d9f7df",
      font: "11px/1.4 ui-monospace,monospace", whiteSpace: "pre-wrap",
      pointerEvents: "none"
    });
    document.body.appendChild(panel);
    refreshPanel();
  }

  function record(message, severity = "warning") {
    const issue = { message: String(message), severity, at: new Date().toISOString() };
    state.issues.push(issue);
    if (state.issues.length > 30) state.issues.shift();
    if (severity === "error" || severity === "fatal") console.error("[CHAOS CITY runtime]", issue.message);
    else if (enabled) console.warn("[CHAOS CITY runtime]", issue.message);
    refreshPanel();
    return issue;
  }

  function refreshPanel() {
    if (!panel) return;
    const recent = state.issues.slice(-8).map(item => item.severity.toUpperCase() + ": " + item.message);
    panel.textContent = [
      "CHAOS CITY · RUNTIME CHECKS",
      "Frames sampled: " + state.frames,
      "Last frame: " + state.lastFrameMs.toFixed(1) + " ms",
      "Issues: " + state.issues.length,
      state.fatal ? "HALTED: " + state.fatal : "STATUS: " + (state.issues.length ? "CHECK LOG" : "HEALTHY"),
      ...recent
    ].join("\n");
  }

  function finitePoint(item) {
    return item && Number.isFinite(item.x) && Number.isFinite(item.y);
  }

  function validateWorld(data) {
    const issues = [];
    const world = data.world;
    if (!world || !(world.w > 0) || !(world.h > 0) || !(world.block > 0) || !(world.road > 0)) {
      issues.push("World dimensions or grid values are invalid.");
    }
    const collections = [
      ["buildings", data.buildings], ["props", data.props], ["vehicles", data.vehicles],
      ["pedestrians", data.pedestrians], ["city traffic", data.cityTraffic],
      ["freeway traffic", data.freewayTraffic], ["police units", data.policeUnits],
      ["enemies", data.enemies]
    ];
    for (const [name, items] of collections) {
      if (!Array.isArray(items)) { issues.push(name + " collection is missing."); continue; }
      items.forEach((item, index) => {
        if (!finitePoint(item)) issues.push(name + "[" + index + "] has non-finite coordinates.");
        else if (world && (item.x < -2 || item.y < -2 || item.x > world.w + 2 || item.y > world.h + 2)) {
          issues.push(name + "[" + index + "] is outside the world bounds.");
        }
      });
    }
    if (Array.isArray(data.buildings) && Array.isArray(data.attractionZones)) {
      for (const building of data.buildings) {
        if (data.attractionZones.some(zone =>
          building.x < zone.x + zone.w && building.x + building.w > zone.x &&
          building.y < zone.y + zone.h && building.y + building.h > zone.y
        )) {
          issues.push("Building " + (building.id ?? "?") + " overlaps a reserved attraction parcel.");
        }
      }
    }
    state.worldChecked = true;
    issues.slice(0, 40).forEach(message => record(message, "error"));
    if (enabled && !issues.length) record("World-generation integrity checks passed.", "info");
    return issues;
  }

  function sampleFrame(dt, startedAt, canvas) {
    state.frames++;
    state.lastFrameMs = Math.max(0, performance.now() - startedAt);
    const now = performance.now();
    if (!enabled && now - state.lastSampleAt < 5000) return;
    state.lastSampleAt = now;
    if (!Number.isFinite(dt) || dt < 0 || dt > 0.041) record("Frame delta outside the clamped simulation range.", "warning");
    if (!canvas || canvas.width <= 0 || canvas.height <= 0) record("Main canvas has invalid dimensions.", "error");
    else if (typeof canvas.getContext === "function") {
      const context = canvas.getContext("2d");
      if (!context) record("Main canvas 2D context is unavailable.", "fatal");
      else if (typeof context.isContextLost === "function" && context.isContextLost()) record("Main canvas context was lost.", "fatal");
    }
    refreshPanel();
  }

  function fatal(error, phase = "runtime") {
    const message = error && error.message ? error.message : String(error);
    state.fatal = phase + ": " + message;
    record(state.fatal, "fatal");
    return state.fatal;
  }

  window.addEventListener("error", event => record("Uncaught error: " + (event.message || "unknown error"), "error"));
  window.addEventListener("unhandledrejection", event => {
    const reason = event.reason && event.reason.message ? event.reason.message : event.reason;
    record("Unhandled rejection: " + (reason || "unknown rejection"), "error");
  });
  window.addEventListener("unload", () => { state.enabled = false; });

  window.ChaosRuntimeChecks = Object.freeze({
    enabled,
    record,
    validateWorld,
    sampleFrame,
    fatal,
    getState: () => ({ ...state, issues: state.issues.slice() })
  });
  if (enabled) {
    ensurePanel();
    record("Diagnostics enabled. Remove ?debug=1 to hide this panel.", "info");
  }
})();
