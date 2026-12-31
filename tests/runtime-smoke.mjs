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

  const roadProbe = await page.evaluate(() => {
    const api = window.ChaosRoadNetwork;
    const approach = api.createSegment({ id: "approach", p0: {x:0,y:0}, p1:{x:30,y:0}, p2:{x:70,y:0}, p3:{x:100,y:0}, width:80, lanes:2, z0:0, z1:0 });
    const ramp = api.createSegment({ id: "ramp", p0: {x:100,y:0}, p1:{x:130,y:0}, p2:{x:170,y:-40}, p3:{x:200,y:-40}, width:72, lanes:1, z0:0, z1:24 });
    const middle = ramp.sample(.5), projected = ramp.project(middle.x+middle.nx*12,middle.y+middle.ny*12);
    return {
      exported: typeof api.createSegment === "function",
      endpointConnected: api.connectedPosition(approach,ramp,0.01),
      tangentCheck: api.tangentContinuity(approach,ramp,0.08),
      width: ramp.width, lanes: ramp.lanes, length: ramp.length,
      elevationStart: ramp.sample(0).elevation, elevationEnd: ramp.sample(1).elevation,
      midpointElevation: middle.elevation, midpointGrade: middle.grade,
      projectionLateral: projected.lateral,
      containsCenter: ramp.contains(middle.x,middle.y),
      containsOutside: ramp.contains(middle.x+middle.nx*50,middle.y+middle.ny*50),
      laneCenter: ramp.laneCenter(.5,0)
    };
  });
  assert.equal(roadProbe.exported,true,"Shared road-network module did not initialize");
  assert.equal(roadProbe.endpointConnected,true,"Road endpoint continuity test failed");
  assert.equal(roadProbe.tangentCheck,true,"Road tangent continuity test failed");
  assert.ok(roadProbe.length>0,"Road arc-length table was not built");
  assert.equal(roadProbe.elevationStart,0,"Ramp elevation must begin at surface grade");
  assert.equal(roadProbe.elevationEnd,24,"Ramp elevation must reach deck grade");
  assert.ok(roadProbe.midpointElevation>0&&roadProbe.midpointElevation<24,"Ramp elevation profile must transition smoothly");
  assert.ok(Math.abs(roadProbe.projectionLateral-12)<5,"Road projection lateral offset was "+roadProbe.projectionLateral+" (expected approximately 12)");
  assert.equal(roadProbe.containsCenter,true,"Road surface containment rejected its centerline");
  assert.equal(roadProbe.containsOutside,false,"Road surface containment accepted a point outside the carriageway");
  const cityRoadProbe = await page.evaluate(() => {
    const city=window.ChaosCityRoads,segment=id=>city.segments[id];
    const sample=(id,t)=>segment(id).sample(t);
    return {
      count:city.ramps.length,
      eastOnStart:sample("eastbound-on",0),
      eastOnEnd:sample("eastbound-on",1),
      eastOffStart:sample("eastbound-off",0),
      eastOffEnd:sample("eastbound-off",1),
      westOnStart:sample("westbound-on",0),
      westOnEnd:sample("westbound-on",1),
      westOffStart:sample("westbound-off",0),
      westOffEnd:sample("westbound-off",1),
      elevations:["eastbound-on","westbound-on","eastbound-off","westbound-off"].map(id=>[segment(id).z0,segment(id).z1]),
      lengths:["eastbound-on","westbound-on","eastbound-off","westbound-off"].map(id=>segment(id).length),
      maxTurnPer10:["eastbound-on","westbound-on","eastbound-off","westbound-off"].map(id=>{
        const road=segment(id);let max=0;
        for(let d=5;d<road.length-5;d+=10){
          const a=road.sampleDistance(d-5),b=road.sampleDistance(d+5);
          const turn=Math.abs(Math.atan2(a.dx*b.dy-a.dy*b.dx,a.dx*b.dx+a.dy*b.dy));
          max=Math.max(max,turn);
        }
        return max;
      })
    };
  });
  assert.equal(cityRoadProbe.count,4,"The live interchange must contain four independent ramp paths");
  assert.ok(Math.abs(cityRoadProbe.eastOnStart.x-1217)<1&&Math.abs(cityRoadProbe.eastOnStart.y-1500)<1,"Eastbound entrance must meet its surface-road lane");
  assert.ok(cityRoadProbe.eastOnStart.dy<-.98&&cityRoadProbe.eastOnEnd.dx>.98,"Eastbound entrance must turn smoothly north-to-east");
  assert.ok(Math.abs(cityRoadProbe.eastOffStart.y-610)<1&&cityRoadProbe.eastOffStart.dx>.98,"Eastbound exit must leave the eastbound deck tangentially");
  assert.ok(Math.abs(cityRoadProbe.eastOffEnd.x-1483)<1&&cityRoadProbe.eastOffEnd.dy>.98,"Eastbound exit must rejoin the southbound surface lane");
  assert.ok(Math.abs(cityRoadProbe.westOnStart.x-1817)<1&&cityRoadProbe.westOnStart.dy<-.98,"Westbound entrance must meet its independent surface lane");
  assert.ok(cityRoadProbe.westOnEnd.dx<-.98&&Math.abs(cityRoadProbe.westOnEnd.y-630)<1,"Westbound entrance must merge westbound");
  assert.ok(cityRoadProbe.westOffStart.dx<-.98&&Math.abs(cityRoadProbe.westOffStart.y-630)<1,"Westbound exit must leave the westbound deck tangentially");
  assert.ok(Math.abs(cityRoadProbe.westOffEnd.x-1517)<1&&cityRoadProbe.westOffEnd.dy<-.98,"Westbound exit must rejoin the northbound surface lane");
  assert.deepEqual(cityRoadProbe.elevations,[[0,24],[0,24],[24,0],[24,0]],"Entrance ramps must climb and exit ramps must descend");
  assert.ok(cityRoadProbe.lengths.every(length=>length>250),"All four production ramps must have a gradual, usable length");
  assert.ok(cityRoadProbe.maxTurnPer10.every(turn=>turn<.18),"Every production ramp must keep curvature gradual enough for vehicle steering");

  
  const trafficProbe = await page.evaluate(() => {
    const api=window.ChaosRoadTraffic,network=window.ChaosRoadNetwork;
    const on=network.createSegment({id:"test-on",p0:{x:0,y:0},p1:{x:30,y:0},p2:{x:70,y:0},p3:{x:100,y:0},width:68,lanes:1,z0:0,z1:24});
    const off=network.createSegment({id:"test-off",p0:{x:200,y:0},p1:{x:230,y:0},p2:{x:270,y:50},p3:{x:300,y:50},width:68,lanes:1,z0:24,z1:0});
    const ramps=[{id:"test-on",role:"on",dir:1,x1:0,y1:0,x2:100,y2:0,laneY:610},{id:"test-off",role:"off",dir:1,x1:200,y1:0,x2:300,y2:50,laneY:610}];
    const segments=new Map([["test-on",on],["test-off",off]]);
    const car={x:90,y:0,dir:1,speed:100,laneOffset:-10,exitEnabled:true,rampId:"test-on",rampProgress:.9,hidden:false};
    api.advance(car,ramps,segments,1000,.1);
    const merged={rampId:car.rampId,x:car.x,angle:car.angle,elevation:car.elevation};
    car.x=150;api.advance(car,ramps,segments,1000,.5);
    const enteredExit=car.rampId==="test-off";
    api.advance(car,ramps,segments,1000,.25);
    const curved={x:car.x,y:car.y,angle:car.angle,progress:car.rampProgress,elevation:car.elevation};
    api.advance(car,ramps,segments,1000,2);
    const exited={hidden:car.hidden,respawnTimer:car.respawnTimer};
    api.advance(car,ramps,segments,1000,1);
    const heldOffscreen=car.hidden;
    api.advance(car,ramps,segments,1000,1.1);
    api.advance(car,ramps,segments,1000,.2);
    const respawned={hidden:car.hidden,rampId:car.rampId,progress:car.rampProgress};
    const through={x:150,y:0,dir:1,speed:100,laneOffset:-34,exitEnabled:false,hidden:false};
    api.advance(through,ramps,segments,1000,.5);
    return {exported:typeof api.advance==="function",merged,enteredExit,curved,exited,heldOffscreen,respawned,through:{x:through.x,rampId:through.rampId}};
  });
  assert.equal(trafficProbe.exported,true,"Freeway traffic state machine did not initialize");
  assert.equal(trafficProbe.merged.rampId,null,"Entrance traffic did not merge onto the freeway deck");
  assert.equal(trafficProbe.merged.x,100,"Entrance traffic did not finish at the deck connection");
  assert.equal(trafficProbe.merged.elevation,24,"Merged traffic did not rise to the elevated freeway deck");
  assert.equal(trafficProbe.enteredExit,true,"Ramp-connected traffic did not enter its matching exit");
  assert.ok(trafficProbe.curved.y>0&&trafficProbe.curved.progress>0,"Exit traffic did not follow the curved road geometry");
  assert.ok(trafficProbe.curved.elevation>0&&trafficProbe.curved.elevation<24,"Ramp traffic did not carry its sampled intermediate elevation");
  assert.equal(trafficProbe.exited.hidden,true,"Traffic did not leave the world at the end of the off-ramp");
  assert.equal(trafficProbe.heldOffscreen,true,"Offscreen traffic respawn timer did not hold");
  assert.equal(trafficProbe.respawned.hidden,false,"Traffic did not respawn after its off-ramp cycle");
  assert.equal(trafficProbe.respawned.rampId,"test-on","Respawned traffic did not return to the matching entrance");
  assert.equal(trafficProbe.through.x,200,"Through-lane traffic should continue along the deck");
  assert.equal(trafficProbe.through.rampId,undefined,"Through-lane traffic incorrectly took the exit");



  const rampEntryProbe = await page.evaluate(() => {
    const probe=window.ChaosFreewayDiagnostics?.rampEntryCandidate;
    if(typeof probe!=="function")return {available:false};
    const east=probe(1217,1500,{angle:-Math.PI/2,speed:55,onFreeway:false,onRamp:false});
    const west=probe(1817,1500,{angle:-Math.PI/2,speed:55,onFreeway:false,onRamp:false});
    const wrongWay=probe(1217,1500,{angle:Math.PI/2,speed:55,onFreeway:false,onRamp:false});
    const slow=probe(1217,1500,{angle:-Math.PI/2,speed:10,onFreeway:false,onRamp:false});
    const alreadyOnRamp=probe(1217,1500,{angle:-Math.PI/2,speed:55,onFreeway:false,onRamp:true});
    return {available:true,east:east?.id||null,west:west?.id||null,wrongWay,slow,alreadyOnRamp};
  });
  assert.equal(rampEntryProbe.available,true,"Debug freeway approach probe did not initialize");
  assert.equal(rampEntryProbe.east,"eastbound-on","Northbound surface traffic did not acquire the eastbound entrance");
  assert.equal(rampEntryProbe.west,"westbound-on","Northbound surface traffic did not acquire the westbound entrance");
  assert.equal(rampEntryProbe.wrongWay,null,"Wrong-way traffic must not acquire a freeway entrance");
  assert.equal(rampEntryProbe.slow,null,"Slow vehicles must not acquire a freeway entrance");
  assert.equal(rampEntryProbe.alreadyOnRamp,null,"Vehicles already on a ramp must not reacquire an entrance");
  const playerRoadTransitionProbe = await page.evaluate(() => {
    const api=window.ChaosFreewayDiagnostics,roads=window.ChaosCityRoads;
    if(!api||!roads)return {available:false};
    const sample=(id,t)=>roads.segments[id].sample(t);
    const transition=(id,t,state)=>{
      const p=sample(id,t),before={x:p.x,y:p.y};
      const result=api.resolvePlayerFreewayState({...state,x:p.x,y:p.y,angle:Math.atan2(p.dy,p.dx)});
      return {...result,positionDelta:Math.hypot(result.x-before.x,result.y-before.y)};
    };
    const merged=transition("eastbound-on",.985,{speed:90,onFreeway:false,onRamp:true,freewayApproach:true,rampId:"eastbound-on"});
    const exiting=transition("eastbound-off",.05,{speed:90,onFreeway:true,onRamp:false});
    const completed=transition("eastbound-off",.985,{speed:70,onFreeway:false,onRamp:true,rampId:"eastbound-off",freewayApproach:true});
    const wrongRamp=transition("westbound-off",.99,{speed:70,onFreeway:false,onRamp:true,rampId:"eastbound-off",freewayApproach:true});
    const westMerged=transition("westbound-on",.985,{speed:90,onFreeway:false,onRamp:true,freewayApproach:true,rampId:"westbound-on"});
    const westExiting=transition("westbound-off",.05,{speed:90,onFreeway:true,onRamp:false});
    const westCompleted=transition("westbound-off",.985,{speed:70,onFreeway:false,onRamp:true,rampId:"westbound-off",freewayApproach:true});
    return {available:true,merged,exiting,completed,wrongRamp,westMerged,westExiting,westCompleted};
  });
  assert.equal(playerRoadTransitionProbe.available,true,"Player road-state transition diagnostics did not initialize");
  assert.equal(playerRoadTransitionProbe.merged.event,"merged","Eastbound player did not merge from the entrance ramp");
  assert.equal(playerRoadTransitionProbe.merged.onFreeway,true,"Eastbound merge did not activate elevated-road state");
  assert.equal(playerRoadTransitionProbe.merged.onRamp,false,"Eastbound merge left ramp state active");
  assert.equal(playerRoadTransitionProbe.exiting.event,"exiting","Eastbound player did not acquire the matching exit");
  assert.equal(playerRoadTransitionProbe.exiting.rampId,"eastbound-off","Eastbound player selected the wrong exit");
  assert.equal(playerRoadTransitionProbe.completed.event,"surface","Eastbound player did not complete the assigned exit");
  assert.equal(playerRoadTransitionProbe.completed.onRamp,false,"Eastbound player remained elevated after completing the exit");
  assert.equal(playerRoadTransitionProbe.wrongRamp.event,null,"Player completed a different exit than the one assigned");
  assert.equal(playerRoadTransitionProbe.westMerged.event,"merged","Westbound player did not merge from the entrance ramp");
  assert.equal(playerRoadTransitionProbe.westMerged.onFreeway,true,"Westbound merge did not activate elevated-road state");
  assert.equal(playerRoadTransitionProbe.westExiting.event,"exiting","Westbound player did not acquire the matching exit");
  assert.equal(playerRoadTransitionProbe.westExiting.rampId,"westbound-off","Westbound player selected the wrong exit");
  assert.equal(playerRoadTransitionProbe.westCompleted.event,"surface","Westbound player did not complete the assigned exit");
  for(const transition of [playerRoadTransitionProbe.merged,playerRoadTransitionProbe.exiting,playerRoadTransitionProbe.completed,playerRoadTransitionProbe.westMerged,playerRoadTransitionProbe.westExiting,playerRoadTransitionProbe.westCompleted]){
    assert.equal(transition.positionDelta,0,"Player road transition snapped the vehicle instead of preserving its world position");
  }

  const rampElevationProbe = await page.evaluate(() => {
    const api=window.ChaosFreewayDiagnostics;
    const on=api?.rampSample("eastbound-on",.75),off=api?.rampSample("eastbound-off",.25);
    if(!api||!on||!off)return {available:false};
    return {available:true,ground:api.vehicleRoadElevation(1217,1500,{onRamp:false,onFreeway:false}),
      deck:api.vehicleRoadElevation(1090,610,{onRamp:false,onFreeway:true}),
      onRamp:api.vehicleRoadElevation(on.x,on.y,{onRamp:true,onFreeway:false,rampId:"eastbound-on"}),
      offRamp:api.vehicleRoadElevation(off.x,off.y,{onRamp:true,onFreeway:false,rampId:"eastbound-off"})};
  });
  assert.equal(rampElevationProbe.available,true,"Freeway elevation diagnostic did not initialize");
  assert.equal(rampElevationProbe.ground,0,"Street-level vehicles must remain at ground elevation");
  assert.equal(rampElevationProbe.deck,24,"Freeway deck vehicles must use elevated collision height");
  assert.ok(rampElevationProbe.onRamp>12&&rampElevationProbe.onRamp<24,"Ascending ramp collision height must rise above street traffic");
  assert.ok(rampElevationProbe.offRamp>12&&rampElevationProbe.offRamp<24,"Descending ramp collision height must fall toward street traffic");


  const playerRoadProbe = await page.evaluate(() => {
    const api=window.ChaosFreewayDiagnostics;
    const sample=(id,t)=>api.rampSample(id,t);
    const mergePoint=sample("eastbound-on",.96);
    const merge=api.resolvePlayerFreewayState({x:mergePoint.x,y:mergePoint.y,angle:Math.atan2(mergePoint.dy,mergePoint.dx),speed:80,onFreeway:false,onRamp:true,rampId:"eastbound-on"});
    const exitPoint=sample("eastbound-off",.05);
    const exit=api.resolvePlayerFreewayState({x:exitPoint.x,y:exitPoint.y,angle:Math.atan2(exitPoint.dy,exitPoint.dx),speed:80,onFreeway:true,onRamp:false});
    const surfacePoint=sample("eastbound-off",.98);
    const surface=api.resolvePlayerFreewayState({x:surfacePoint.x,y:surfacePoint.y,angle:Math.atan2(surfacePoint.dy,surfacePoint.dx),speed:80,onFreeway:false,onRamp:true,rampId:"eastbound-off"});
    const wrong=api.resolvePlayerFreewayState({x:mergePoint.x,y:mergePoint.y,angle:Math.atan2(mergePoint.dy,mergePoint.dx),speed:80,onFreeway:false,onRamp:true,rampId:"westbound-on"});
    return {merge,exit,surface,wrong,mergePoint,exitPoint,surfacePoint};
  });
  assert.equal(playerRoadProbe.merge.event,"merged","Player vehicle did not merge at the end of its assigned entrance");
  assert.equal(playerRoadProbe.merge.onFreeway,true,"Player vehicle did not enter freeway road state");
  assert.equal(playerRoadProbe.merge.rampId,null,"Merged player vehicle retained an obsolete ramp attachment");
  assert.ok(Math.hypot(playerRoadProbe.merge.x-playerRoadProbe.mergePoint.x,playerRoadProbe.merge.y-playerRoadProbe.mergePoint.y)<.001,"Freeway merge must not teleport the player vehicle");
  assert.equal(playerRoadProbe.exit.event,"exiting","Player vehicle did not attach to the matching exit ramp");
  assert.equal(playerRoadProbe.exit.rampId,"eastbound-off","Player exit state must retain the exact off-ramp ID");
  assert.ok(Math.hypot(playerRoadProbe.exit.x-playerRoadProbe.exitPoint.x,playerRoadProbe.exit.y-playerRoadProbe.exitPoint.y)<.001,"Off-ramp entry must not teleport the player vehicle");
  assert.equal(playerRoadProbe.surface.event,"surface","Player vehicle did not complete its assigned off-ramp");
  assert.equal(playerRoadProbe.surface.onRamp,false,"Player vehicle did not return to surface-road state");
  assert.equal(playerRoadProbe.surface.rampId,null,"Surface-road rejoin did not clear the ramp attachment");
  assert.ok(Math.hypot(playerRoadProbe.surface.x-playerRoadProbe.surfacePoint.x,playerRoadProbe.surface.y-playerRoadProbe.surfacePoint.y)<.001,"Off-ramp completion must not teleport the player vehicle");
  assert.equal(playerRoadProbe.wrong.event,null,"Player vehicle must not merge using a different ramp than its assigned segment");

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

  const result = await page.evaluate(() => {
    const canvas = document.getElementById("game");
    const checks = window.ChaosRuntimeChecks?.getState();
    const context = canvas?.getContext("2d");
    const sample = context?.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
    return {
      canvasWidth: canvas?.width || 0,
      canvasHeight: canvas?.height || 0,
      frameSamples: checks?.frames || 0,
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
  assert.deepEqual(pageErrors, [], "Mobile-landscape resize raised an uncaught JavaScript exception");
  console.log("PASS browser runtime smoke test:", JSON.stringify({
    frames: result.frameSamples,
    canvas: [result.canvasWidth, result.canvasHeight],
    mobileCanvas: [mobileCanvas.width, mobileCanvas.height],
    runtimeIssues: result.issues.length
  }));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
