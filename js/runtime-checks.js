/* CHAOS CITY — opt-in runtime diagnostics and world integrity checks. */
(() => {
  "use strict";
  const params = new URLSearchParams(window.location.search);
  let enabled = params.get("debug") === "1";
  try { enabled = enabled || localStorage.getItem("chaosCityDiagnostics") === "1"; } catch (_) {}
  const state = { enabled, frames: 0, lastSampleAt: 0, lastFrameMs: 0, frameAverageMs: 0, frameP95Ms: 0, frameMaxMs: 0, slowFrames: 0, sceneLoad: null, issues: [], events: [], fatal: null, worldChecked: false };
  const frameTimes = [];
  let panel = null;

  function ensurePanel() {
    if (!enabled || panel) return;
    panel = document.createElement("pre");
    panel.id = "chaos-runtime-diagnostics";
    panel.setAttribute("aria-live", "polite");
    Object.assign(panel.style, {
      position: "fixed", zIndex: "999999", left: "max(8px, env(safe-area-inset-left))", top: "max(8px, env(safe-area-inset-top))",
      maxWidth: "min(94vw, 520px)", maxHeight: "46vh", overflow: "auto",
      margin: "0", padding: "9px 11px", border: "1px solid #39d353",
      borderRadius: "6px", background: "rgba(5,9,13,.92)", color: "#d9f7df",
      font: "11px/1.4 ui-monospace,monospace", whiteSpace: "pre-wrap",
      pointerEvents: "auto", touchAction: "pan-y", userSelect: "text", WebkitUserSelect: "text"
    });
    document.body.appendChild(panel);
    refreshPanel();
  }

  function record(message, severity = "warning") {
    const issue = { message: String(message), severity, at: new Date().toISOString() };
    state.events.push(issue);
    if (state.events.length > 40) state.events.shift();
    if (severity !== "info") {
      state.issues.push(issue);
      if (state.issues.length > 30) state.issues.shift();
    }
    if (severity === "error" || severity === "fatal") console.error("[CHAOS CITY runtime]", issue.message);
    else if (severity === "warning" && enabled) console.warn("[CHAOS CITY runtime]", issue.message);
    else if (severity === "info" && enabled) console.info("[CHAOS CITY runtime]", issue.message);
    refreshPanel();
    return issue;
  }

  function refreshPanel() {
    if (!panel) return;
    const recent = state.events.slice(-10).map(item => item.severity.toUpperCase() + ": " + item.message);
    panel.textContent = [
      "CHAOS CITY · RUNTIME CHECKS",
      "Frames sampled: " + state.frames,
      "Last frame: " + state.lastFrameMs.toFixed(1) + " ms",
      "P95 / max: " + state.frameP95Ms.toFixed(1) + " / " + state.frameMaxMs.toFixed(1) + " ms",
      "Slow frames (>50 ms): " + state.slowFrames,
      "Issues: " + state.issues.length,
      state.fatal ? "HALTED: " + state.fatal : "STATUS: " + (state.issues.length ? "CHECK LOG" : "HEALTHY"),
      "RECENT LOG:",
      ...(recent.length ? recent : ["No warnings or errors recorded."])
    ].join("\n");
  }

  function finitePoint(item) {
    return item && Number.isFinite(item.x) && Number.isFinite(item.y);
  }

  function validateWorld(data) {
    const issues = [];
    const world = data.world;
    if (!world || !Number.isFinite(world.w) || !Number.isFinite(world.h) ||
        !Number.isFinite(world.block) || !Number.isFinite(world.road) ||
        !(world.w > 0) || !(world.h > 0) || !(world.block > 0) ||
        !(world.road > 0) || world.road >= world.block ||
        !Number.isFinite(world.sidewalk) || world.sidewalk < 0) {
      issues.push("World dimensions or grid values are invalid.");
    }
    if (world && Number.isFinite(world.w) && Number.isFinite(world.h) &&
        Number.isFinite(world.block) && world.block > 0) {
      if (world.w % world.block !== 0 || world.h % world.block !== 0) {
        issues.push("World dimensions do not align to the city block grid.");
      }
      if (Number.isFinite(world.road) && Number.isFinite(world.sidewalk) &&
          world.road + world.sidewalk * 2 >= world.block) {
        issues.push("Road and sidewalk widths leave no usable city parcel.");
      }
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
    const rectangles = [
      ["buildings", data.buildings],
      ["attraction zones", data.attractionZones]
    ];
    for (const [name, items] of rectangles) {
      if (!Array.isArray(items)) continue;
      items.forEach((item, index) => {
        if (!Number.isFinite(item.w) || !Number.isFinite(item.h) || item.w <= 0 || item.h <= 0) {
          issues.push(name + "[" + index + "] has invalid width or height.");
        } else if (world && (item.x < -2 || item.y < -2 ||
          item.x + item.w > world.w + 2 || item.y + item.h > world.h + 2)) {
          issues.push(name + "[" + index + "] extends beyond world bounds.");
        }
      });
    }
    if (Array.isArray(data.props)) {
      data.props.forEach((item, index) => {
        if ((item.w !== undefined && (!Number.isFinite(item.w) || item.w < 0)) ||
            (item.h !== undefined && (!Number.isFinite(item.h) || item.h < 0))) {
          issues.push("props[" + index + "] has invalid dimensions.");
        }
      });
    }
    if (Array.isArray(data.attractionZones)) {
      data.attractionZones.forEach((zone, index) => {
        if (!zone.id || !zone.type) issues.push("Attraction zone[" + index + "] is missing its identity or type.");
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

  function sampleFrame(dt, startedAt, canvas, sceneLoad = null) {
    state.frames++;
    state.lastFrameMs = Math.max(0, performance.now() - startedAt);
    frameTimes.push(state.lastFrameMs);
    if (frameTimes.length > 120) frameTimes.shift();
    if (state.lastFrameMs > 50) state.slowFrames++;
    if (sceneLoad) state.sceneLoad = sceneLoad;
    if (state.frames % 30 === 0 && frameTimes.length) {
      const ordered = frameTimes.slice().sort((a, b) => a - b);
      state.frameAverageMs = ordered.reduce((sum, value) => sum + value, 0) / ordered.length;
      state.frameP95Ms = ordered[Math.min(ordered.length - 1, Math.ceil(ordered.length * .95) - 1)];
      state.frameMaxMs = ordered[ordered.length - 1];
    }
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
    getState: () => ({ ...state, issues: state.issues.slice(), events: state.events.slice() })
  });
  if (enabled) {
    ensurePanel();
    record("Diagnostics enabled. Remove ?debug=1 to hide this panel.", "info");
  }
})();
