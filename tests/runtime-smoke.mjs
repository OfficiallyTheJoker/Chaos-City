import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
const server = http.createServer((request, response) => {
  const requestedPath = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  const pathname = requestedPath === "/" ? "/index.html" : requestedPath;
  const file = path.resolve(root, "." + pathname);
  if (!file.startsWith(root + path.sep) && file !== path.join(root, "index.html")) {
    response.writeHead(403).end("Forbidden"); return;
  }
  fs.readFile(file, (error, data) => {
    if (error) { response.writeHead(404).end("Not found"); return; }
    response.writeHead(200, { "content-type": mime[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    response.end(data);
  });
});

await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("http://127.0.0.1:" + address.port + "/?debug=1", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.ChaosRuntimeChecks?.getState().worldChecked === true, { timeout: 15000 });
  await page.waitForTimeout(3500);

  const geometryProbe = await page.evaluate(() => ({
    circleHit: window.ChaosGeometry.circleRect(5, 5, 2, { x: 6, y: 4, w: 4, h: 4 }),
    circleMiss: window.ChaosGeometry.circleRect(0, 0, 2, { x: 6, y: 6, w: 2, h: 2 }),
    overlap: window.ChaosGeometry.rectanglesOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 9, y: 9, w: 5, h: 5 }),
    pointInside: window.ChaosGeometry.pointInRectangle(5, 5, { x: 0, y: 0, w: 10, h: 10 }),
    distanceSquared: window.ChaosGeometry.distanceSquared(0, 0, 3, 4)
  }));
  assert.equal(geometryProbe.circleHit, true, "Shared circle-rectangle collision missed a hit");
  assert.equal(geometryProbe.circleMiss, false, "Shared circle-rectangle collision produced a false hit");
  assert.equal(geometryProbe.overlap, true, "Shared rectangle overlap test failed");
  assert.equal(geometryProbe.pointInside, true, "Shared point-in-rectangle test failed");
  assert.equal(geometryProbe.distanceSquared, 25, "Shared squared-distance test failed");

  const projectionProbe = await page.evaluate(() => ({
    pitch: window.ChaosRendering.CAMERA_PITCH,
    offset: window.ChaosRendering.cameraOffsetY(600),
    angle: window.ChaosRendering.projectCameraAngle(Math.PI / 4),
    minimapRendererReady: typeof window.ChaosRendering.drawMiniMap === "function",
    screenGradeRendererReady: typeof window.ChaosRendering.drawCinematicScreenGrade === "function",
    atmosphericLightingReady: typeof window.ChaosRendering.drawAtmosphericLighting === "function",
    buildingOcclusionReady: typeof window.ChaosRendering.drawBuildingOcclusion === "function",
    wetRoadReflectionsReady: typeof window.ChaosRendering.drawWetRoadReflections === "function"
  }));
  assert.ok(projectionProbe.pitch > 0.92 && projectionProbe.pitch < 0.94, "Camera pitch should match the 22-degree projection");
  assert.ok(projectionProbe.offset > 20 && projectionProbe.offset < 23, "Camera vertical offset should match viewport height");
  assert.ok(projectionProbe.angle > 0.73 && projectionProbe.angle < 0.75, "Projected actor angle should preserve upright orientation");
  assert.equal(projectionProbe.minimapRendererReady, true, "Shared minimap renderer did not initialize");
  assert.equal(projectionProbe.screenGradeRendererReady, true, "Shared screen-grade renderer did not initialize");
  assert.equal(projectionProbe.atmosphericLightingReady, true, "Shared atmospheric lighting renderer did not initialize");
  assert.equal(projectionProbe.buildingOcclusionReady, true, "Shared building occlusion renderer did not initialize");
  assert.equal(projectionProbe.wetRoadReflectionsReady, true, "Shared wet-road reflection renderer did not initialize");

  const propIndexProbe = await page.evaluate(() => {
    const first = [{ id: "offscreen", x: 900, y: 900 }, { id: "near-a", x: 20, y: 20 }, { id: "near-b", x: 42, y: 38 }];
    const second = [{ id: "other-offscreen", x: 1200, y: 1200 }, { id: "other-near", x: 30, y: 30 }];
    const a = window.ChaosRendering.visiblePropsInBounds(first, 0, 0, 100, 100).map(item => item.id);
    const b = window.ChaosRendering.visiblePropsInBounds(second, 0, 0, 100, 100).map(item => item.id);
    const aAgain = window.ChaosRendering.visiblePropsInBounds(first, 0, 0, 100, 100).map(item => item.id);
    const crowded = Array.from({ length: 5000 }, (_, id) => ({
      id, x: 1200 + (id % 100) * 320, y: 1200 + Math.floor(id / 100) * 320
    }));
    crowded.push({ id: "camera-local", x: 20, y: 20 });
    const crowdedVisible = window.ChaosRendering.visiblePropsInBounds(crowded, 0, 0, 100, 100);
    return { a, b, aAgain, crowdedCount: crowdedVisible.length, crowdedIds: crowdedVisible.map(item => item.id) };
  });
  assert.deepEqual(propIndexProbe.a, ["near-a", "near-b"], "Camera-local prop index included offscreen objects or changed painter order");
  assert.deepEqual(propIndexProbe.b, ["other-near"], "Independent prop collections must keep separate spatial indexes");
  assert.deepEqual(propIndexProbe.aAgain, propIndexProbe.a, "Querying another collection must not invalidate the first spatial index");
  assert.equal(propIndexProbe.crowdedCount, 1, "Camera-local rendering must cull 5,000 offscreen props in a crowded city");
  assert.deepEqual(propIndexProbe.crowdedIds, ["camera-local"], "Crowded prop culling must preserve the one visible item");

  const depthProbe = await page.evaluate(() => {
    const render = window.ChaosRendering;
    const drawProbe = (actorX, actorY, draw) => {
      const canvas = document.createElement("canvas");
      canvas.width = 120; canvas.height = 100;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ff0000";
      ctx.fillRect(actorX - 6, actorY - 6, 12, 12);
      const before = Array.from(ctx.getImageData(actorX, actorY, 1, 1).data);
      draw(ctx);
      const after = Array.from(ctx.getImageData(actorX, actorY, 1, 1).data);
      return { before, after };
    };
    const buildingData = (ctx, actorY) => render.drawBuildingOcclusion({
      ctx, player: { x: 50, y: actorY }, activeVehicle: null, enemies: [],
      policeUnits: [], policeVehicles: [], vehicles: [], pedestrians: [],
      cityTraffic: [], freewayTraffic: [], camera: { x: 0, y: 0 }, width: 120, height: 100,
      buildings: [{ id: 1, x: 40, y: 10, w: 20, h: 20, type: "house",
        massHeight: 25, district: "residential", neon: "#39d353" }],
      seeded: () => .5
    });
    const buildingProbe = actorY => {
      const canvas = document.createElement("canvas");
      canvas.width = 120; canvas.height = 100;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ff0000"; ctx.fillRect(46, 31, 8, 8);
      const before = Array.from(ctx.getImageData(50, 35, 1, 1).data);
      buildingData(ctx, actorY);
      const after = Array.from(ctx.getImageData(50, 35, 1, 1).data);
      return { before, after };
    };
    const buildingBehind = buildingProbe(10);
    const buildingInFront = buildingProbe(60);
    const buildingVehicleBehind = (() => {
      const canvas = document.createElement("canvas");
      canvas.width = 120; canvas.height = 100;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ff0000"; ctx.fillRect(46, 31, 8, 8);
      const before = Array.from(ctx.getImageData(50, 35, 1, 1).data);
      render.drawBuildingOcclusion({
        ctx, player: { x: 0, y: 0 }, activeVehicle: { x: 50, y: 10 }, enemies: [],
        policeUnits: [], policeVehicles: [], vehicles: [], pedestrians: [],
        cityTraffic: [], freewayTraffic: [], camera: { x: 0, y: 0 }, width: 120, height: 100,
        buildings: [{ id: 1, x: 40, y: 10, w: 20, h: 20, type: "house",
          massHeight: 25, district: "residential", neon: "#39d353" }],
        seeded: () => .5
      });
      return { before, after: Array.from(ctx.getImageData(50, 35, 1, 1).data) };
    })();
    const buildingTrafficBehind = (() => {
      const canvas = document.createElement("canvas");
      canvas.width = 120; canvas.height = 100;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ff0000"; ctx.fillRect(46, 31, 8, 8);
      const before = Array.from(ctx.getImageData(50, 35, 1, 1).data);
      render.drawBuildingOcclusion({
        ctx, player: { x: 0, y: 0 }, activeVehicle: null, enemies: [],
        policeUnits: [], policeVehicles: [], vehicles: [], pedestrians: [],
        cityTraffic: [{ x: 50, y: 10 }], freewayTraffic: [], camera: { x: 0, y: 0 }, width: 120, height: 100,
        buildings: [{ id: 1, x: 40, y: 10, w: 20, h: 20, type: "house",
          massHeight: 25, district: "residential", neon: "#39d353" }],
        seeded: () => .5
      });
      return { before, after: Array.from(ctx.getImageData(50, 35, 1, 1).data) };
    })();
    const treeBehind = drawProbe(50, 30, ctx => render.drawTreeOcclusion({
      ctx, activeVehicle: null, player: { x: 50, y: 30 }, enemies: [], policeUnits: [],
      policeVehicles: [], vehicles: [], pedestrians: [], CIVILIAN_RADIUS: 7,
      cityTraffic: [], camera: { x: 0, y: 0 }, width: 120, height: 100, props: [{ type: "tree", x: 50, y: 35 }]
    }));
    const treeInFront = drawProbe(50, 60, ctx => render.drawTreeOcclusion({
      ctx, activeVehicle: null, player: { x: 50, y: 60 }, enemies: [], policeUnits: [],
      policeVehicles: [], vehicles: [], pedestrians: [], CIVILIAN_RADIUS: 7,
      cityTraffic: [], camera: { x: 0, y: 0 }, width: 120, height: 100, props: [{ type: "tree", x: 50, y: 35 }]
    }));
    const treeVehicleBehind = drawProbe(50, 30, ctx => render.drawTreeOcclusion({
      ctx, activeVehicle: { x: 50, y: 30 }, player: { x: 0, y: 0 }, enemies: [],
      policeUnits: [], policeVehicles: [], vehicles: [], pedestrians: [], CIVILIAN_RADIUS: 7,
      cityTraffic: [], camera: { x: 0, y: 0 }, width: 120, height: 100, props: [{ type: "tree", x: 50, y: 35 }]
    }));
    const treePedestrianBehind = drawProbe(50, 30, ctx => render.drawTreeOcclusion({
      ctx, activeVehicle: null, player: { x: 0, y: 0 }, enemies: [], policeUnits: [],
      policeVehicles: [], vehicles: [], pedestrians: [{ x: 50, y: 30 }], CIVILIAN_RADIUS: 7,
      cityTraffic: [], camera: { x: 0, y: 0 }, width: 120, height: 100, props: [{ type: "tree", x: 50, y: 35 }]
    }));
    const treeTrafficBehind = drawProbe(50, 30, ctx => render.drawTreeOcclusion({
      ctx, activeVehicle: null, player: { x: 0, y: 0 }, enemies: [], policeUnits: [],
      policeVehicles: [], vehicles: [], pedestrians: [], CIVILIAN_RADIUS: 7,
      cityTraffic: [{ x: 50, y: 30 }], camera: { x: 0, y: 0 }, width: 120, height: 100, props: [{ type: "tree", x: 50, y: 35 }]
    }));
    const streetLampBehind = drawProbe(45, 31, ctx => render.drawStreetPropOcclusion({
      ctx, activeVehicle: null, player: { x: 45, y: 31 }, ACTOR_RADIUS: 12,
      enemies: [], policeUnits: [], policeVehicles: [], vehicles: [], pedestrians: [],
      CIVILIAN_RADIUS: 7, cityTraffic: [], freewayTraffic: [],
      WORLD: { w: 200, h: 200, block: 100, road: 40 },
      camera: { x: 0, y: 0 }, width: 120, height: 100,
      props: [{ type: "lamp", x: 45, y: 40 }]
    }));
    const streetLampInFront = drawProbe(45, 55, ctx => render.drawStreetPropOcclusion({
      ctx, activeVehicle: null, player: { x: 45, y: 55 }, ACTOR_RADIUS: 12,
      enemies: [], policeUnits: [], policeVehicles: [], vehicles: [], pedestrians: [],
      CIVILIAN_RADIUS: 7, cityTraffic: [], freewayTraffic: [],
      WORLD: { w: 200, h: 200, block: 100, road: 40 },
      camera: { x: 0, y: 0 }, width: 120, height: 100,
      props: [{ type: "lamp", x: 45, y: 40 }]
    }));
    const utilityPoleBehind = drawProbe(39, 20, ctx => render.drawStreetPropOcclusion({
      ctx, activeVehicle: null, player: { x: 39, y: 20 }, ACTOR_RADIUS: 12,
      enemies: [], policeUnits: [], policeVehicles: [], vehicles: [], pedestrians: [],
      CIVILIAN_RADIUS: 7, cityTraffic: [], freewayTraffic: [],
      WORLD: { w: 200, h: 200, block: 100, road: 40 },
      camera: { x: 0, y: 0 }, width: 120, height: 100, props: []
    }));
    return { treeBehind, treeInFront, treeVehicleBehind, treePedestrianBehind,
      treeTrafficBehind, streetLampBehind, streetLampInFront, utilityPoleBehind,
      buildingBehind, buildingInFront, buildingVehicleBehind, buildingTrafficBehind };
  });
  assert.notDeepEqual(depthProbe.buildingBehind.after, depthProbe.buildingBehind.before,
    "Building front face must visually cover an actor behind its ground plane");
  assert.deepEqual(depthProbe.buildingInFront.after, depthProbe.buildingInFront.before,
    "Building front face must not cover an actor standing in front of its ground plane");
  assert.notDeepEqual(depthProbe.buildingVehicleBehind.after, depthProbe.buildingVehicleBehind.before,
    "Building front face must cover an active vehicle behind its ground plane");
  assert.notDeepEqual(depthProbe.buildingTrafficBehind.after, depthProbe.buildingTrafficBehind.before,
    "Building front face must cover ambient traffic behind its ground plane");
  assert.notDeepEqual(depthProbe.streetLampBehind.after, depthProbe.streetLampBehind.before,
    "Street lamp pole must visually cover an actor behind its ground anchor");
  assert.deepEqual(depthProbe.streetLampInFront.after, depthProbe.streetLampInFront.before,
    "Street lamp pole must not cover an actor standing in front of its ground anchor");
  assert.notDeepEqual(depthProbe.utilityPoleBehind.after, depthProbe.utilityPoleBehind.before,
    "Overhead utility pole must visually cover an actor behind its ground anchor");
  assert.notDeepEqual(depthProbe.treeBehind.after, depthProbe.treeBehind.before,
    "Foreground tree must visually cover an actor behind its ground anchor");
  assert.deepEqual(depthProbe.treeInFront.after, depthProbe.treeInFront.before,
    "Foreground tree must not cover an actor standing in front of its ground anchor");
  for (const [name, probe] of Object.entries({
    vehicle: depthProbe.treeVehicleBehind,
    pedestrian: depthProbe.treePedestrianBehind,
    ambientTraffic: depthProbe.treeTrafficBehind
  })) {
    assert.notDeepEqual(probe.after, probe.before,
      `Foreground tree must cover a ${name} behind its ground anchor`);
  }
  console.log("PASS foreground tree and building occlusion respect player, vehicle, pedestrian and traffic depth");

  const busyFramesBefore = await page.evaluate(() => window.ChaosRuntimeChecks?.getState().frames || 0);
  const busyCityScenario = await page.evaluate(() =>
    window.ChaosCityDiagnostics?.triggerBusyCityRegressionScenario() || null
  );
  assert.ok(busyCityScenario, "Debug-only busy-city scenario hook did not initialize");
  assert.equal(busyCityScenario.created, 5, "Busy-city fixture must create three fires and two medical calls");
  assert.equal(busyCityScenario.activeIncidents, 5, "Busy-city fixture must reach the five-incident dispatch cap");
  assert.ok(busyCityScenario.emergencyVehicles >= 5, "Simultaneous calls must dispatch fire and medical vehicles");
  assert.ok(busyCityScenario.sceneSupport <= 4, "Fire and medical calls must share the four-officer scene-support cap");
  assert.ok(busyCityScenario.pursuitFoot <= 4 && busyCityScenario.pursuitCruisers <= 2,
    "A simultaneous pursuit must remain within the four-officer/two-cruiser response cap");
  await page.waitForTimeout(2200);
  const busyCityPerformance = await page.evaluate(() => {
    const state = window.ChaosRuntimeChecks?.getState();
    return {
      frames: state?.frames || 0, p95: state?.frameP95Ms ?? null, max: state?.frameMaxMs ?? null,
      fatal: state?.fatal ?? null, issues: state?.issues?.length ?? 0,
      sceneLoad: state?.sceneLoad ?? null
    };
  });
  console.log("BUSY-CITY PERFORMANCE:", JSON.stringify({ before: busyFramesBefore, ...busyCityPerformance }));
  assert.ok(busyCityPerformance.frames >= busyFramesBefore + 30,
    "Busy-city scenario did not sustain at least 30 additional frames: " + JSON.stringify(busyCityPerformance));
  assert.equal(busyCityPerformance.fatal, null,
    "Busy-city scenario triggered a fatal game-loop error: " + JSON.stringify(busyCityPerformance));
  assert.ok(Number.isFinite(busyCityPerformance.p95) && Number.isFinite(busyCityPerformance.max),
    "Busy-city scenario did not produce frame-time metrics");
  assert.ok(busyCityPerformance.p95 < 120 && busyCityPerformance.max < 500,
    "Simultaneous incidents and pursuit exceeded the desktop frame-time regression budget");
  assert.ok(busyCityPerformance.sceneLoad?.activeIncidents >= 5 &&
    busyCityPerformance.sceneLoad?.emergencyVehicles >= 5,
    "Runtime load telemetry did not capture the simultaneous emergency scene");

  const result = await page.evaluate(() => {
    const canvas = document.getElementById("game");
    const checks = window.ChaosRuntimeChecks?.getState();
    const context = canvas?.getContext("2d");
    const sample = context?.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
    return {
      canvasWidth: canvas?.width || 0,
      canvasHeight: canvas?.height || 0,
      frameSamples: checks?.frames || 0,
      frameAverageMs: checks?.frameAverageMs ?? null,
      frameP95Ms: checks?.frameP95Ms ?? null,
      frameMaxMs: checks?.frameMaxMs ?? null,
      slowFrames: checks?.slowFrames ?? null,
      sceneLoad: checks?.sceneLoad ?? null,
      worldChecked: checks?.worldChecked || false,
      issues: checks?.issues || [],
      sampledPixel: sample ? Array.from(sample) : null,
      diagnosticsVisible: !!document.getElementById("chaos-runtime-diagnostics"),
      rendererExports: {
        trafficSignals: typeof window.ChaosRendering?.drawTrafficSignals,
        utilityCables: typeof window.ChaosRendering?.drawOverheadUtilityCables,
        railCrossings: typeof window.ChaosRendering?.drawRailCrossingSignals,
        cityTrain: typeof window.ChaosRendering?.drawCityTrain,
        freewaySupports: typeof window.ChaosRendering?.drawFreewaySupportPlots,
        streetPropOcclusion: typeof window.ChaosRendering?.drawStreetPropOcclusion,
        treeOcclusion: typeof window.ChaosRendering?.drawTreeOcclusion
      },
      guardProbe: window.ChaosRuntimeChecks.validateWorld({
        world: { w: 100, h: 100, block: 30, road: 40, sidewalk: 40 },
        buildings: [{ id: "bad-building", x: 90, y: 90, w: 20, h: 20 }],
        props: [{ x: 1, y: 1, w: -1, h: 2 }],
        vehicles: [], pedestrians: [], cityTraffic: [], freewayTraffic: [],
        policeUnits: [], enemies: [], attractionZones: [{ x: 0, y: 0, w: 20, h: 20 }]
      })
    };
  });

  assert.equal(result.worldChecked, true, "World integrity checks did not execute");
  assert.ok(result.canvasWidth > 0 && result.canvasHeight > 0, "Game canvas has no drawable size");
  assert.ok(result.frameSamples >= 30, "Game loop did not continue rendering for the smoke-test window");
  assert.ok(Number.isFinite(result.frameAverageMs) && Number.isFinite(result.frameP95Ms) &&
    Number.isFinite(result.frameMaxMs), "Rolling frame-time diagnostics did not produce usable metrics");
  assert.ok(result.frameP95Ms < 120 && result.frameMaxMs < 500,
    "Baseline desktop rendering exceeded the generous frame-time regression budget");
  assert.equal(result.diagnosticsVisible, true, "Debug diagnostics panel did not render");
  assert.ok(result.guardProbe.some(issue => issue.includes("city block grid")), "Runtime guard missed invalid block-grid geometry");
  assert.ok(result.guardProbe.some(issue => issue.includes("extends beyond world bounds")), "Runtime guard missed out-of-bounds building geometry");
  assert.ok(result.guardProbe.some(issue => issue.includes("invalid dimensions")), "Runtime guard missed invalid prop dimensions");
  assert.ok(result.sampledPixel && result.sampledPixel[3] > 0, "Canvas did not paint a frame");
  assert.equal(result.rendererExports.trafficSignals, "function", "Traffic-signal renderer did not initialize");
  assert.equal(result.rendererExports.utilityCables, "function", "Utility renderer did not initialize");
  assert.equal(result.rendererExports.railCrossings, "function", "Rail-crossing renderer did not initialize");
  assert.equal(result.rendererExports.cityTrain, "function", "City-train renderer did not initialize");
  assert.equal(result.rendererExports.freewaySupports, "function", "Freeway-support renderer did not initialize");
  assert.equal(result.rendererExports.streetPropOcclusion, "function", "Street-prop occlusion renderer did not initialize");
  assert.equal(result.rendererExports.treeOcclusion, "function", "Tree occlusion renderer did not initialize");
  assert.deepEqual(result.issues.filter(issue => issue.severity === "error" || issue.severity === "fatal"), [],
    "World integrity or runtime diagnostics reported an error");
  assert.deepEqual(pageErrors, [], "Browser raised uncaught JavaScript exceptions");

  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(700);
  const mobileCanvas = await page.locator("#game").evaluate(canvas => ({ width: canvas.width, height: canvas.height }));
  assert.ok(mobileCanvas.width > 0 && mobileCanvas.height > 0, "Canvas failed after a mobile-landscape resize");
  const mobilePage = await browser.newPage({
    viewport: { width: 844, height: 390 }, deviceScaleFactor: 1,
    isMobile: true, hasTouch: true
  });
  const mobilePageErrors = [];
  mobilePage.on("pageerror", error => mobilePageErrors.push(error.message));
  await mobilePage.goto("http://127.0.0.1:" + address.port + "/?debug=1", { waitUntil: "domcontentloaded" });
  await mobilePage.waitForTimeout(500);
  const inspectMobileLayout = async (width, height) => {
    await mobilePage.setViewportSize({ width, height });
    await mobilePage.waitForTimeout(150);
    return mobilePage.evaluate(() => {
      const rect = element => {
        if (!element) return null;
        const r = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          x: r.x, y: r.y, width: r.width, height: r.height,
          display: style.display, visibility: style.visibility,
          pointerEvents: style.pointerEvents
        };
      };
      return {
        viewport: { width: innerWidth, height: innerHeight },
        coarsePointer: matchMedia("(pointer: coarse)").matches,
        touchDevice: document.documentElement.classList.contains("touch-device"),
        controls: rect(document.getElementById("mobile-controls")),
        joystick: rect(document.getElementById("stick-zone")),
        actions: Object.fromEntries(["run-btn", "interact-btn", "attack-btn", "dodge-btn"]
          .map(id => [id, rect(document.getElementById(id))])),
        hudCards: Object.fromEntries([".location-card", ".combat-card", ".objective-card"]
          .map(selector => [selector, rect(document.querySelector(".hud " + selector))])),
        minimap: rect(document.querySelector(".map-frame")),
        canvas: rect(document.getElementById("game"))
      };
    });
  };
  const assertMobileLayout = (layout, orientation) => {
    assert.equal(layout.coarsePointer, true, "Mobile browser did not emulate a coarse pointer");
    assert.equal(layout.touchDevice, true, "Touch-device layout mode did not activate");
    assert.ok(layout.controls && layout.controls.width > 0 && layout.controls.height > 0,
      `Mobile controls are not laid out in ${orientation}`);
    const targets = [["joystick", layout.joystick], ...Object.entries(layout.actions)];
    for (const [name, box] of targets) {
      assert.ok(box && box.display !== "none" && box.visibility !== "hidden",
        `${name} is hidden in mobile ${orientation}`);
      assert.ok(box.width >= 32 && box.height >= 32,
        `${name} is too small to use as a touch target in mobile ${orientation}`);
      assert.ok(box.x >= -1 && box.y >= -1 &&
        box.x + box.width <= layout.viewport.width + 1 &&
        box.y + box.height <= layout.viewport.height + 1,
        `${name} extends beyond the screen in mobile ${orientation}`);
      assert.ok(box.pointerEvents !== "none",
        `${name} cannot receive touch input in mobile ${orientation}`);
    }
    assert.ok(layout.joystick.pointerEvents !== "none",
      `Joystick cannot receive touch input in mobile ${orientation}`);
    const overlaps = (a, b) => a && b && a.x < b.x + b.width && a.x + a.width > b.x &&
      a.y < b.y + b.height && a.y + a.height > b.y;
    for (const [name, target] of targets) {
      assert.equal(overlaps(target, layout.minimap), false,
        `${name} overlaps the minimap in mobile ${orientation}`);
      for (const [cardName, card] of Object.entries(layout.hudCards)) {
        assert.equal(overlaps(target, card), false,
          `${name} overlaps ${cardName} in mobile ${orientation}`);
      }
    }
    assert.ok(layout.canvas && layout.canvas.width > 0 && layout.canvas.height > 0,
      `Canvas is not drawable in mobile ${orientation}`);
  };
  const landscapeLayout = await inspectMobileLayout(844, 390);
  assertMobileLayout(landscapeLayout, "landscape");
  const portraitLayout = await inspectMobileLayout(390, 844);
  assertMobileLayout(portraitLayout, "portrait");
  // Orientation/layout inspection can finish before the mobile emulation has
  // produced a meaningful frame sample. Wait for the renderer itself rather
  // than relying on a fixed sleep that flakes on slower CI runners.
  const mobileBusyScenario = await mobilePage.evaluate(() =>
    window.ChaosCityDiagnostics?.triggerBusyCityRegressionScenario() || null
  );
  assert.ok(mobileBusyScenario, "Mobile busy-city scenario hook did not initialize");
  assert.equal(mobileBusyScenario.created, 5, "Mobile stress fixture must create three fires and two medical calls");
  assert.equal(mobileBusyScenario.activeIncidents, 5, "Mobile stress fixture must reach five simultaneous incidents");
  assert.ok(mobileBusyScenario.emergencyVehicles >= 5, "Mobile simultaneous calls must dispatch emergency vehicles");
  assert.ok(mobileBusyScenario.sceneSupport <= 4, "Mobile scene support exceeded the shared officer cap");
  assert.ok(mobileBusyScenario.pursuitFoot <= 4 && mobileBusyScenario.pursuitCruisers <= 2,
    "Mobile pursuit exceeded the police response cap");
  // Exercise the combined scene load on the emulated touch device, not just
  // an idle mobile canvas, so rendering regressions surface under real AI load.
  await mobilePage.waitForTimeout(2200);
  await mobilePage.waitForFunction(
    () => (window.ChaosRuntimeChecks?.getState().frames || 0) >= 45,
    { timeout: 10000 }
  );
  const mobilePerformance = await mobilePage.evaluate(() => {
    const state = window.ChaosRuntimeChecks?.getState();
    return {
      frames: state?.frames || 0, p95: state?.frameP95Ms ?? null, max: state?.frameMaxMs ?? null,
      fatal: state?.fatal ?? null, issues: state?.issues?.length ?? 0,
      sceneLoad: state?.sceneLoad ?? null
    };
  });
  assert.ok(mobilePerformance.frames >= 45, "Mobile busy-city scenario did not sustain enough rendered frames");
  assert.ok(Number.isFinite(mobilePerformance.p95) && Number.isFinite(mobilePerformance.max),
    "Mobile busy-city rendering did not expose rolling frame-time metrics");
  assert.ok(mobilePerformance.p95 < 150 && mobilePerformance.max < 500,
    "Emulated mobile busy-city rendering exceeded the frame-time regression budget: " + JSON.stringify(mobilePerformance));
  assert.equal(mobilePerformance.fatal, null, "Mobile busy-city scenario triggered a fatal game-loop error");
  assert.equal(mobilePerformance.issues, 0, "Mobile busy-city scenario recorded runtime issues");
  assert.ok(mobilePerformance.sceneLoad?.activeIncidents >= 5 &&
    mobilePerformance.sceneLoad?.emergencyVehicles >= 5,
    "Mobile runtime telemetry did not capture the simultaneous emergency scene");
  assert.deepEqual(pageErrors, [], "Desktop resize raised an uncaught JavaScript exception");
  assert.deepEqual(mobilePageErrors, [], "Touch-device orientation changes raised an uncaught JavaScript exception");
  console.log("PASS browser runtime smoke test:", JSON.stringify({
    frames: result.frameSamples,
    canvas: [result.canvasWidth, result.canvasHeight],
    mobileCanvas: [mobileCanvas.width, mobileCanvas.height],
    mobileTargets: ["landscape", "portrait"],
    desktopFrameP95Ms: Number(result.frameP95Ms.toFixed(1)),
    mobileFrameP95Ms: Number(mobilePerformance.p95.toFixed(1)),
    mobileBusyCityIncidents: mobileBusyScenario.activeIncidents,
    mobileBusyCityFrameP95Ms: Number(mobilePerformance.p95.toFixed(1)),
    crowdedPropsVisible: propIndexProbe.crowdedCount,
    busyCityIncidents: busyCityScenario.activeIncidents,
    busyCityPursuitUnits: [busyCityScenario.pursuitFoot, busyCityScenario.pursuitCruisers],
    busyCityFrameP95Ms: Number(busyCityPerformance.p95.toFixed(1)),
    runtimeIssues: result.issues.length
  }));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
