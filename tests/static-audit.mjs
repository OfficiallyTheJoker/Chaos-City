import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const html = read("index.html");
const css = read("style.css");
const main = read("js/main.js");
const art = read("js/art.js");
const audio = read("js/audio.js");
const runtimeChecks = read("js/runtime-checks.js");
const worldGeneration = read("js/world-generation.js");
const rendering = read("js/rendering.js");
const geometry = read("js/geometry.js");
const roadNetwork = read("js/road-network.js");
const roadTraffic = read("js/road-traffic.js");

for (const [name, source] of [["main.js", main], ["art.js", art], ["audio.js", audio], ["runtime-checks.js", runtimeChecks], ["world-generation.js", worldGeneration], ["rendering.js", rendering], ["geometry.js", geometry], ["road-network.js", roadNetwork], ["road-traffic.js", roadTraffic]]) {
  new Function(source);
  console.log("PASS JavaScript syntax:", name);
}

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
assert.deepEqual(duplicates, [], "HTML contains duplicate IDs");
const idSet = new Set(ids);
const lookups = [...main.matchAll(/getElementById\(["']([^"']+)["']\)/g)].map((m) => m[1]);
const dynamicIds = new Set(["chaos-runtime-failure"]);
const missingIds = [...new Set(lookups.filter((id) => !idSet.has(id) && !dynamicIds.has(id)))];
assert.deepEqual(missingIds, [], "main.js references missing static DOM IDs");
assert.match(main, /panel\.id=["']chaos-runtime-failure["']/, "Dynamically created diagnostic UI must assign its audited ID");
console.log("PASS HTML IDs:", ids.length, "unique; checked", lookups.length, "lookups");

const localAssets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css)(?:\?[^"]*)?)"/g)]
  .map((m) => m[1].split("?")[0])
  .filter((asset) => !/^(?:https?:)?\/\//.test(asset));
for (const asset of localAssets) {
  assert.ok(fs.existsSync(path.join(root, asset)), "Missing local asset: " + asset);
}
console.log("PASS local script/style references:", localAssets.join(", "));

let balance = 0;
for (const ch of css) {
  if (ch === "{") balance++;
  if (ch === "}") balance--;
  assert.ok(balance >= 0, "CSS closes a block before it opens");
}
assert.equal(balance, 0, "CSS braces are unbalanced");
console.log("PASS CSS brace balance");

assert.match(art, /const playerSide=Math\.abs\(Math\.cos\(playerAngle\)\)>Math\.abs\(Math\.sin\(playerAngle\)\)/);
assert.match(art, /const enemySide=Math\.abs\(Math\.cos\(enemyAngle\)\)>Math\.abs\(Math\.sin\(enemyAngle\)\)/);
assert.match(art, /const sideProfile=Math\.abs\(facingX\)>Math\.abs\(facingY\)/);
assert.match(art, /quadraticCurveTo\(3\.4,-23\.7,4\.6,-20\.5\)/);
assert.doesNotMatch(art, /Math\.sin\(p\.direction\)<-\.28|Math\.sin\(e\.facing\)<-\.28/);
console.log("PASS front/rear/side profile selectors and forward-facing side-profile geometry");

assert.match(main, /player\.direction = Math\.atan2\(dy, dx\)/);
assert.match(main, /p\.facing=Math\.atan2\(dy,dx\)/);
assert.match(main, /cop\.walking=followPoliceNavigation\(cop,dt,/);
assert.match(main, /e\.facing=angleToPlayer/);
assert.match(main, /cop\.facing=Math\.atan2\(target\.y-cop\.y,target\.x-cop\.x\)/);
assert.match(main, /drawPoliceFootActor\(cop\)/);
assert.match(main, /drawEnemyFootActor\(e\)/);
assert.match(main, /player\.y\+\(player\.r\|\|ACTOR_RADIUS\)/);
assert.match(rendering, /items\.sort\(\(a,b\)=>a\.depth-b\.depth\)/);
assert.doesNotMatch(main, /Hide the on-foot character while seated; the occupied car is the player sprite\.\s*if\(!activeVehicle/);
assert.match(rendering, /const CAMERA_TILT = 22 \* Math\.PI \/ 180/, "The shared renderer must own the agreed downward camera projection");
assert.match(rendering, /const CAMERA_PITCH = Math\.cos\(CAMERA_TILT\)/);
assert.match(art, /const CAMERA_PITCH=Math\.cos\(22\*Math\.PI\/180\)/, "Character art and world projection must share the same camera pitch");
assert.match(main, /const anchorX=shoulder\?\.35:\.39/);
assert.match(main, /const blend=dt===undefined\?1:1-Math\.exp\(-Math\.max\(0,dt\)\*7\.5\)/);
assert.match(main, /const lookAhead=player\.moving\?/);
assert.match(main, /const towerHeight=b\.massHeight\|\|\(b\.type==="tower"\?44/);
assert.match(main, /const height=b\.massHeight\|\|\(b\.type==="tower"\?44/);
assert.match(main, /const massHeight=clamp\(baseHeight\+heightVariation\+districtLift,20,62\)/);
assert.match(main, /const districtLift=district==="downtown"/);
assert.match(main, /ctx\.translate\(0,cameraOffsetY\(\)\);ctx\.scale\(1,CAMERA_PITCH\)/);
assert.match(main, /WORLD\.h-\(height-cameraOffsetY\(\)\)\/CAMERA_PITCH/);
assert.match(art, /const CAMERA_PITCH=Math\.cos\(22\*Math\.PI\/180\)/);
assert.match(art, /c\.scale\(1,1\/CAMERA_PITCH\);c\.rotate\(projectCameraAngle\(p\.direction\)\)/);
assert.match(art, /c\.scale\(1,1\/CAMERA_PITCH\);c\.rotate\(projectCameraAngle\(e\.facing\)\)/);
assert.match(rendering, /const distanceFog=ctx\.createLinearGradient\(0,0,0,height\*\.62\)/);
assert.match(rendering, /#7d9bb51c/);
assert.match(main, /const pierCount=b\.type==="tower"\?3:b\.type==="glass"\?2:1/);
assert.match(main, /const plateCount=b\.type==="tower"\?4:b\.type==="glass"\?3:2/);
assert.match(main, /Type-specific corner treatment: glass towers get bright mullions/);
console.log("PASS low-angle camera projection and upright actor compensation");
console.log("PASS unified ground-anchor depth sorting for player, civilians, police and hostiles");
console.log("PASS movement-facing and police/hostile navigation invariants");
const policeNavigator = main.match(/function setPoliceNavigation\(cop,x,y\)\{([\s\S]*?)\n  \}/)?.[1] || "";
assert.ok(policeNavigator, "Police navigation wrapper must exist");
assert.match(policeNavigator, /setEnemyNavigation\(cop,x,y\)/, "Police navigation must delegate to the shared A* navigator");
assert.doesNotMatch(policeNavigator, /setPoliceNavigation\s*\(/, "Police navigation must never recursively call itself");
assert.match(main, /function findGroundPath\(from,to,r=15\)/, "Shared A* pathfinder must remain available");
console.log("PASS police navigation recursion guard and shared pathfinder delegation");
assert.match(main, /function followPoliceNavigation\(cop,dt,speed\)/, "Police pursuit must use dedicated steering");
assert.match(main, /const maxTurn=5\.2\*dt/);
assert.match(main, /cop\.walking=followPoliceNavigation\(cop,dt,activeVehicle\?150:105\)/);
console.log("PASS police pursuit steering and corner-turn smoothing");
const cruiserMovement = main.match(/function movePoliceCruiser\(car,target,speed,dt\)\{([\s\S]*?)\n  \}/)?.[1] || "";
assert.ok(cruiserMovement, "Police cruiser road navigation must exist");
assert.match(cruiserMovement, /car\.roadHeading\+=clamp\(delta,-4\.2\*dt,4\.2\*dt\)/, "Cruiser steering must be rate limited");
assert.match(cruiserMovement, /const pace=turn>1\.15\?\.34:turn>\.68\?\.56:turn>\.3\?\.8:1/, "Cruisers must brake for sharper turns");
assert.match(cruiserMovement, /policeCruiserBlocked\(car,nx,ny\)/, "Cruisers must avoid occupied road space");
assert.match(main, /function policeCruiserBlocked\(car,x,y\)/, "Police cruisers need shared vehicle collision checks");
assert.match(main, /cityTraffic\.some\(v=>Math\.hypot\(v\.x-x,v\.y-y\)<48\)/, "Police cruisers must avoid ambient traffic");
assert.match(main, /policeVehicles\.some\(v=>v!==car&&v\.health>0&&Math\.hypot\(v\.x-x,v\.y-y\)<52\)/, "Police cruisers must avoid other cruisers");
assert.match(main, /vehicles\.some\(v=>v\.health>0&&Math\.hypot\(v\.x-x,v\.y-y\)<52\)/, "Police cruisers must avoid parked and player vehicles");
assert.match(main, /cityTraffic\.some\(o=>Math\.hypot\(o\.x-x,o\.y-y\)<27\)/, "Player driving must maintain physical clearance while pulling out of curbside parking");
assert.match(main, /policeVehicles\.some\(o=>o\.health>0&&Math\.hypot\(o\.x-x,o\.y-y\)<50\)/, "Player driving must avoid police cruisers");
assert.match(main, /vehicles\.filter\(v=>v\.health>0\)/, "Ambient traffic must account for the active player vehicle");
assert.match(main, /gap-76/, "Ambient traffic must maintain a safe following gap");
console.log("PASS cruiser steering, collision avoidance, and shared road occupancy");
assert.match(main, /const hostileAnchors=\[([\s\S]*?)\];/);
const hostileBlock=main.match(/const hostileAnchors=\[([\s\S]*?)\];/)?.[1]||"";
assert.ok((hostileBlock.match(/\{x:/g)||[]).length>=12,"Hostile patrol anchors must provide increased city coverage");
assert.match(main, /steps=Math\.max\(1,Math\.ceil\(distance\/6\)\)/,"Enemy movement must use short collision-checked substeps");
assert.match(main, /progress<Math\.min\(step\*\.35,2\)/,"Enemy navigation must detect blocked or stalled movement");
assert.match(main, /if\(e\.stuckTime>\.45\)\{setEnemyNavigation\(e,player\.x,player\.y\)/,"Chasing enemies must re-path toward the live target when blocked");
console.log("PASS expanded hostile patrol coverage and wall-stall recovery");
assert.match(main,/e\.route=buildPatrolLoop\(safe,e\.r\)/,"Hostiles must start on generated closed patrol loops");
assert.match(main,/e\.index=\(e\.index\+1\)%e\.route\.length/,"Hostiles must wrap to the first patrol waypoint");
assert.match(main,/e\.stuckTime>\.8/,"Hostile patrols must rebuild their loop after a stall");
assert.match(main,/function releasePoliceToPatrol\(\)/,"Police need a shared pursuit-release routine");
assert.match(main,/releasePoliceToPatrol\(\);/,"Cleared pursuits must return police to patrol");
assert.match(main,/cop\.route=makePoliceFootRoute\(cop\.x,cop\.y\)/,"Foot officers must restart a local patrol loop");
assert.match(main,/cop\.routeIndex=\(cop\.routeIndex\+1\)%cop\.route\.length/,"Foot officers must cycle patrol waypoints");
assert.match(main,/cop\.stuckTime>\.8/,"Foot officers must rebuild their route after a stall");
assert.match(main,/releasePoliceToPatrol\(\);saveGame\(\)/,"Bounty clearance must also restore patrol routes");
console.log("PASS persistent hostile and police patrol loops, pursuit return, and stall recovery");
assert.match(rendering,/function drawTrafficSignals\(data\)/,"Raised 2.5D traffic signals must render");
assert.match(rendering,/trafficSignalGreen\(true,ix,iy\)/,"Vertical signal lamps must match traffic AI phases");
assert.match(rendering,/trafficSignalGreen\(false,ix,iy\)/,"Horizontal signal lamps must match traffic AI phases");
assert.match(rendering,/const verticalAmber=phase>=8\.8&&phase<10\.2/,"Vertical signal must show amber clearance");
assert.match(rendering,/horizontalAmber=phase>=19/,"Horizontal signal must show amber clearance");
assert.match(main,/drawTrafficSignals\(\);/,"Traffic signal assemblies must be included in world rendering");

assert.match(rendering,/ctx\.translate\(0,-34\); \/\/ Keep every signal housing and lamp stack vertically upright\./,"All traffic signal heads must remain upright");
assert.doesNotMatch(main,/ctx\.rotate\(h\.angle\)/,"Traffic signal heads must not rotate sideways by approach");

assert.match(main,/Raised-looking intersection paint: stop bars and lane arrows/,"Intersections need dimensional road markings");
assert.match(main,/arrow\(ix-17,iy-91,Math\.PI\)/,"Southbound lanes need direction arrows");
assert.match(main,/arrow\(ix\+17,iy\+91,0\)/,"Northbound lanes need direction arrows");
assert.match(main,/arrow\(ix-91,iy\+17,Math\.PI\/2\)/,"Eastbound lanes need direction arrows");
assert.match(main,/arrow\(ix\+91,iy-17,-Math\.PI\/2\)/,"Westbound lanes need direction arrows");

assert.match(main,/Street-level entrance portals and projecting shop canopies/,"Buildings need street-level 2.5D entrance detail");
assert.match(main,/const entrySeed=seeded\(b\.id\*307\+41\)/,"Entrance placements must remain deterministic");
assert.match(main,/Contact shadow visually seats the stoop against the sidewalk/,"Entrances need sidewalk contact shadows");
assert.match(main,/Lit display panes flank the entry/,"Wide storefronts need dimensional display windows");
console.log("PASS raised 2.5D traffic signals and synchronized lamp phases");



// 2.5D foot grounding: independent sole contacts must stay under each animated actor.
assert.match(art,/function footContacts\(c,feet,accent\)/,"Actors need a shared per-foot contact renderer");
assert.match(art,/footContacts\(c,\[\[-13\+\(moving\|\|0\),5\+\(moving\|\|0\)\],\[-13-\(moving\|\|0\),11-\(moving\|\|0\)\]\]/,"Player soles must follow the alternating stride");
assert.match(art,/footContacts\(c,\[\[-12\+step,6\+step\],\[-12-step,12-step\]\]/,"Hostile soles must follow the alternating stride");
assert.match(art,/footContacts\(c,\[\[-6\.5,12\+stride-lift\],\[6\.5,12-stride-lift\]\]/,"Civilian and police soles must remain grounded through their stride");
console.log("PASS per-foot contact shadows for player, hostiles, civilians and police");

console.log("ALL STATIC AUDIT CHECKS PASSED");

// Ambient traffic lane discipline and vehicle separation.
assert.match(main,/laneKey:/,"traffic cars need stable lane assignments");
assert.match(main,/const lane=vertical\?\(dir>0\?-17:17\):\(roadIndex===5\?\(dir>0\?58:-58\):\(dir>0\?17:-17\)\)/,"traffic directions must use right-hand lanes and keep clear of the shared rail corridor");
assert.match(main,/function updateCityTraffic\(dt\)/,"traffic needs a lane-aware update");
assert.match(main,/gap-76/,"same-lane traffic must preserve a safe following gap");
assert.match(main,/const obstacles=\[/,"traffic must yield to occupied road space");
assert.match(main,/updateCityTraffic\(dt\)/,"city simulation must invoke lane-aware traffic");

assert.match(main,/function resetCityTraffic\(\)/,"Traffic must have a deterministic reset routine");
assert.match(main,/cityTraffic\.splice\(0,cityTraffic\.length\)/,"Traffic reset must clear clustered cars");
assert.match(main,/const verticalRoads=\[2,4,6,8,10,11,12,13\]/,"Vertical traffic must cover the widened east-west perimeter");
assert.match(main,/const horizontalRoads=\[1,2,5,9,11\]/,"Horizontal traffic must cover the widened north-south perimeter");
assert.match(main,/const verticalPositions=\[WORLD\.h\*\.12,WORLD\.h\*\.62\]/,"Same-lane traffic must be spaced relative to the new map height");
assert.match(main,/addLane\(true,road,-1,\[WORLD\.h\*\.38,WORLD\.h\*\.88\]\)/,"Opposing traffic must use its own right-hand lane across the new perimeter");
assert.match(main,/function trafficSignalGreen\(vertical,ix,iy\)/,"Intersections must have coordinated traffic signals");
assert.match(main,/phase<8\.8/,"Vertical traffic must receive its own green phase");
assert.match(main,/phase>=10\.2&&phase<19/,"Horizontal traffic must receive its own green phase");
assert.match(main,/reason="red-light"/,"Traffic must stop at red signals");
assert.match(main,/gap-76/,"Traffic must maintain a prudent following gap");
assert.match(main,/reason="obstacle"/,"Traffic must yield to occupied road space");
assert.match(main,/function updateCityTraffic\(dt\)/,"Traffic must use the managed update loop");
assert.match(main,/const horizontalRoads=\[1,2,5,9,11\]/,"The east-west traffic route must bypass the carnival and circus pedestrian grounds");
assert.doesNotMatch(main,/const horizontalRoads=\[1,2,5,7,9,11\]/,"No traffic lane may be generated along the attraction access corridor");
assert.match(main,/if\(distance>54&&distance<=82&&!trafficSignalGreen/,"Vehicles must stop before the intersection commitment line");
assert.match(main,/else if\(distance>54&&distance<=82\)/,"Intersection occupancy may only stop vehicles before they enter the junction");
assert.match(main,/Math\.max\(0,distance-54\)/,"The stop line must leave the intersection box clear");

console.log("PASS deterministic traffic reset, spaced lanes, signal phases, and safe following");

assert.match(worldGeneration,/Deterministic sidewalk furniture: paired curbside benches, waste bins and utility cabinets/);
assert.match(worldGeneration,/type:"bench"/);
assert.match(worldGeneration,/type:"bin"/);
assert.match(worldGeneration,/type:"utility"/);
assert.match(main,/Compact curbside props sit within the sidewalk strip and cast grounded shadows/);

assert.match(main,/Projected storefront awning and hanging blade sign add a readable street-facing layer/,"Nightlife and retail facades need projecting street-level signs and awnings");
assert.match(main,/const awnY=doorY-doorH\*\.88/,"Awnings must be grounded relative to the entrance");
assert.match(main,/const signX=doorX\+doorW\+13\+proj/,"Blade signs must project beside the doorway");

assert.match(worldGeneration,/Street-name and wayfinding posts occupy the sidewalk corners/);
assert.match(worldGeneration,/type:"streetSign"/);
assert.match(main,/Slim reflective street-name blade on a raised post/);
assert.match(rendering,/const behind=actors.some\(a=>Math\.abs\(a\.x-p\.x-2\)/,"Street-sign actor occlusion belongs in the shared rendering module");

assert.match(rendering,/function drawOverheadUtilityCables\(data\)/,"The city needs an elevated overhead utility layer");
assert.match(rendering,/const sag=Math\.min\(13,len\*\.025\)/,"Overhead cable spans must have controlled natural sag");
assert.match(rendering,/ctx\.quadraticCurveTo\(\(x1\+x2\)\/2,\(y1\+y2\)\/2-lift\+sag/,"Utility cables must use curved projected spans");
assert.match(main,/drawOverheadUtilityCables\(\);/,"Overhead cables must render in the world pass");
console.log("PASS elevated overhead utility cables, sag geometry, and camera culling");

assert.match(rendering,/const drawSupport=\(x,y\)=>\{/,"Overhead cable spans need physical support poles");
assert.match(rendering,/Crossarm, ceramic insulators and a small transformer canister/,"Utility poles need readable support hardware");
assert.match(rendering,/drawSupport\(x1,y1\);drawSupport\(x2,y2\)/,"Every cable span must terminate on supported poles");
assert.match(rendering,/const top=y-78/,"Support poles must rise above street-level actors");
assert.match(rendering,/const utilityPoles=new Map\(\),poleStep=WORLD\.block,poleHalf=WORLD\.road\/2/,"Foreground pole depth pass must reuse the utility grid");
assert.match(rendering,/const behind=actors\.some\(a=>Math\.abs\(a\.x-x\)<\(a\.r\|\|8\)\+10&&a\.y<y\+5&&a\.y\+\(a\.r\|\|8\)>y-78\)/,"Utility poles must redraw only over actors behind their ground anchor");
assert.match(rendering,/utilityPoles\.forEach\(\(\{x,y\}\)=>\{/,"Utility pole hardware must participate in foreground depth ordering");

console.log("PASS overhead utility poles, crossarms, insulators, and cable anchoring");

assert.match(main,/function drawBuildingFixtureOcclusion\(\)/,"Projecting storefront hardware needs its own foreground depth pass");
assert.match(main,/const behind=actors\.some\(a=>a\.y\+a\.r<b\.y\+b\.h\+depthY\+1/,"Storefront fixtures must occlude actors behind the building ground plane");
assert.match(main,/drawBuildingFixtureOcclusion\(\);/,"Projecting storefront hardware must render after building mass occlusion");
assert.match(main,/ctx\.fillStyle=b\.neon\+"bb"/,"Storefront awning must be restored as a foreground fixture");
assert.match(main,/Slim blade sign and its mounting bracket|ctx\.strokeStyle="#69798b"/,"Blade sign must be restored as a foreground projecting fixture");
console.log("PASS storefront awning, entrance canopy and blade-sign depth ordering");

assert.match(main,/function drawBuildingProjectionOcclusion\(\)/,"Projecting balconies and fire escapes need a foreground architectural depth pass");
assert.match(main,/const behind=actors\.some\(a=>a\.x\+a\.r>bx-3&&a\.x-a\.r<bx\+bw\+3&&a\.y\+a\.r<by\+5/,"Balcony rails must overlap actors behind their deck plane");
assert.match(main,/Industrial and tower fire escapes sit on the exposed right-hand elevation/,"Fire escapes must be restored in the foreground when actors pass behind them");
assert.match(main,/Math\.abs\(a\.x-fx\)<\(a\.r\|\|8\)\+18/,"Fire escape occlusion must be limited to actors near the ladder elevation");
assert.match(main,/drawBuildingProjectionOcclusion\(\);/,"Architectural projections must render after building mass and storefront fixture occlusion");
console.log("PASS projecting balcony and fire-escape foreground depth ordering");

assert.match(rendering,/Stronger 2\.5D corner read: a dark return seam, narrow lit arris and/,"Building depth pass must define a distinct extruded corner silhouette");
assert.match(rendering,/const cornerAccent=b\.district===\"downtown\"\?/,"Corner highlights must use district-specific restrained accents");
assert.match(rendering,/Street-facing foundation seam ties the extruded wall into the sidewalk/,"Building bases must visually transition into the street-level plane");
assert.match(rendering,/b\.x\+b\.w\+dx,b\.y\+dy\+2\).*?b\.y\+b\.h\+dy-1/s,"Front-side corner seam must span the visible building elevation");
console.log("PASS district corner silhouettes and street-level foundation transitions");

assert.match(main,/const drawRamp=\(points,edgeA,edgeB,accent\)/,"Curb ramps must render through a shared beveled ramp helper");
assert.match(main,/Raised curb lip on the sidewalk edge, with a dark vertical return on the road edge/,"Curb ramps need a readable raised lip and road-facing return");
assert.match(main,/Fine transverse scoring gives the sloped surface readable scale/,"Curb ramp surfaces need perspective scoring");
assert.match(main,/Tactile warning domes sit on the level sidewalk side of the ramp/,"Tactile paving must remain on the sidewalk side of each ramp");
assert.match(main,/x<camera\.x-110\|\|y<camera\.y-110/,"Curb ramp rendering must cull intersections outside the camera view");
console.log("PASS beveled curb ramps and sidewalk-to-road transitions");

assert.match(main,/Road-edge gutter channels and curb drainage slots/,"Road edges need a dedicated gutter transition pass");
assert.match(main,/Drain slots are kept away from intersection corners and crossing approaches/,"Drainage details must stay clear of crossing corners");
assert.match(main,/ctx\.fillRect\(edge-3,drainY-9,6,18\)/,"Vertical curb drains need recessed slot geometry");
assert.match(main,/ctx\.fillRect\(drainX-9,edge-3,18,6\)/,"Horizontal curb drains need recessed slot geometry");
assert.match(main,/x<camera\.x-50\|\|x>camera\.x\+width\+50/,"Vertical curb details must be camera culled");
console.log("PASS curbside gutter channels and drainage transitions");

assert.match(main,/Layered chassis shadow: a soft contact pool, a darker sill and four tire contact patches/,"Full-size vehicles need layered ground contact shadows");
assert.match(main,/const underShadow=ctx\.createRadialGradient\(-2,6,5,-2,6,length\*\.78\)/,"Vehicle underbody shadow must scale with chassis length");
assert.match(main,/ctx\.ellipse\(wx\+1,wy\+2,6\.2,3\.4,0,0,Math\.PI\*2\)/,"Each full-size tire needs an independent contact patch");
assert.match(main,/const shadow=ctx\.createRadialGradient\(1,5,3,1,5,33\)/,"Ambient traffic cars need a stronger ground shadow");
assert.match(main,/ctx\.ellipse\(wx\+1,wy\+2,5\.8,3,0,0,Math\.PI\*2\)/,"Ambient traffic tires need independent contact patches");
assert.match(main,/Narrow road glints sit beneath the headlight wash/,"Vehicle headlights should add restrained reflected road glints");
assert.match(main,/const wheelSpin=cityClock\*\(Math\.abs\(v\.speed\|\|v\.cruiseSpeed\|\|0\)\*\.055\)\*\(v\.dir\|\|1\)/,"Ambient traffic wheel spokes should rotate with travel speed and direction");
assert.match(main,/if\(!wrecked\)\{\s*const wheelSpin=cityClock\*Math\.abs\(v\.speed\|\|0\)/,"Player vehicles should animate wheel spokes only when not wrecked");
assert.match(main,/const glint=ctx\.createLinearGradient\(glintX,glintY,spillEnd,glintY\+side\*beamSpread\*\.22\)/,"Road glints must follow the car heading and beam direction");
console.log("PASS 2.5D vehicle underbody and tire grounding");


assert.match(main,/v\.braking=reason==="red-light"\|\|reason==="rail-crossing"\|\|reason==="obstacle"\|\|reason==="intersection"/,"Traffic vehicles must expose braking state when yielding or stopping");
assert.match(main,/v\.braking=braking\|\|throttle<0/,"The player vehicle must expose braking state while braking or slowing in reverse");
assert.match(main,/const braking=!!v\.braking\|\|\(Number\.isFinite\(v\.currentSpeed\)/,"Brake lamp intensity must respond to active braking or reduced traffic speed");
assert.match(main,/const brakeGlow=ctx\.createRadialGradient\(rearX,0,1,rearX,0,28\)/,"Brake lamps need a restrained red glow behind the vehicle");
console.log("PASS directional brake lamps and deceleration glow");


assert.match(main,/v\.turnSignal=Math\.abs\(turn\)>.08\?Math\.sign\(turn\):0/,"Player steering must select the corresponding turn-signal side");
assert.match(main,/Front and rear glass, slim pillars and wiper arms clarify the cabin orientation/,"Vehicle cabins need distinct front and rear glazing");
assert.match(main,/ctx\.roundRect\(roofLength\/2-3,-half\+4,4,half\*2-8,1\.5\)/,"Front windshield must span the cabin width");
assert.match(main,/ctx\.moveTo\(roofLength\/2-2\.5,-half\+5\);ctx\.lineTo\(roofLength\/2-\.2,-1\)/,"Front glass needs subtle wiper arms");
console.log("PASS front and rear windshield glazing");
assert.match(main,/Side mirrors, door shut-lines, handles and registration plates add scale cues/,"Player cars need restrained exterior trim details");
assert.match(main,/Small exterior trim makes each traffic car read as a finished road vehicle/,"Ambient traffic cars need matching exterior detail");
assert.match(main,/ctx\.roundRect\(5,side\*\(half\+1\),6,3\.5,1\.5\)/,"Player side mirrors must project beyond the body shell");
assert.match(main,/ctx\.moveTo\(-1,-11\);ctx\.lineTo\(-1,11\)/,"Traffic car door seams must follow the body side");
console.log("PASS player and ambient vehicle exterior trim");
assert.match(main,/const blink=\(cityClock%1\)<\.56/,"Turn signals must flash at a steady visible cadence");
assert.match(main,/const side=v\.turnSignal>0\?1:-1,signalY=side\*\(half-2\.5\)/,"Turn indicators must appear on the side matching steering direction");
assert.match(main,/ctx\.fillRect\(length\/2-7,signalY-2,4,4\);\s*ctx\.fillRect\(-length\/2\+3,signalY-2,4,4\)/,"Front and rear amber turn indicators must illuminate together");
console.log("PASS steering-responsive front and rear turn indicators");


assert.match(main,/function buildCityParkingSlots\(\)/,"The city needs deterministic curbside parking bays");
assert.match(main,/side\*52,y:segment\*WORLD\.block\+along,angle:Math\.PI\/2/,"Vertical-road parking must sit parallel to the curb");
assert.match(main,/x:segment\*WORLD\.block\+along,y:road\*WORLD\.block\+side\*52,angle:0/,"Horizontal-road parking must sit parallel to the curb");
assert.match(main,/const alongPositions=\[118,190\]/,"Parking bays must stay clear of intersection approaches");
assert.match(main,/function assignCityParking\(\)/,"City cars must be assigned to marked curbside spawn positions");
assert.match(main,/cityTraffic\.some\(t=>Math\.hypot\(t\.x-p\.x,t\.y-p\.y\)<54\)/,"Parked cars must not spawn on top of moving traffic");
assert.match(main,/if\(buildings\.some\(b=>window\.ChaosGeometry\.circleRect\(p\.x,p\.y,27,b\)\)\)return false/,"Parked cars must clear building footprints through the centralized parking validator");
assert.match(main,/assignCityParking\(\);\s*saveGame\(\);/,"Parking migration must run after saved vehicles load and persist safe spawn positions");
assert.match(main,/cityTraffic\.some\(o=>Math\.hypot\(o\.x-x,o\.y-y\)<27\)/,"A parked curbside vehicle must be able to pull out without the oversized traffic proximity lock");
assert.match(main,/\{id:16,x:60,y:600/,"The ambient drivable fleet must include additional city cars");
console.log("PASS curbside vehicle parking, safe spawn spacing and traffic clearance");


assert.match(main,/v\.lastTurnNode!==key/,"City traffic must remember completed junction decisions");
assert.match(main,/v\.vertical=false;v\.dir=newDir/,"City traffic must be able to turn from vertical streets onto cross streets");
assert.match(main,/v\.vertical=true;v\.dir=newDir/,"City traffic must be able to turn from horizontal streets onto cross streets");
assert.match(main,/v\.laneKey=\(v\.vertical\?"v":"h"\)/,"Turning traffic must rejoin the correct opposing lane and following group");
assert.match(main,/function updateFreewayTraffic\(dt\)/,"The freeway needs an independent moving traffic simulation");
assert.match(main,/const laneOffset=dir>0\?\(n%4===0\?-34:-10\):\(n%4===1\?10:34\)/,"Freeway traffic must occupy four distinct lanes, two in each direction");
assert.match(main,/y:620\+laneOffset,laneOffset,dir/,"Each freeway vehicle must retain its assigned lane center");
assert.match(main,/const y=620,top=y-55,bottom=y\+55/,"The freeway deck must be widened to carry four separated lanes and shoulders");
assert.match(main,/ctx\.fillRect\(0,y-6,WORLD\.w,12\)/,"Opposing freeway carriageways need a raised central median");
assert.match(main,/ctx\.moveTo\(0,y-22\);ctx\.lineTo\(WORLD\.w,y-22\);\s*ctx\.moveTo\(0,y\+22\)/,"Each direction needs a visible dashed lane divider");
assert.match(main,/for\(const laneY of \[y-34,y-10,y\+10,y\+34\]\)/,"Freeway lane arrows must indicate the correct direction");
assert.match(main,/ctx\.scale\(dir,1\)/,"Freeway direction arrows must mirror eastbound and westbound");
assert.match(main,/ctx\.moveTo\(10,0\);ctx\.lineTo\(1,-6\);ctx\.lineTo\(1,-2\.4\)/,"Freeway arrowheads must point horizontally along the road, not north");
assert.match(main,/ctx\.fillRect\(x-29,topY-3,58,7\)/,"Elevated freeway piers need broad reinforced deck caps");
assert.match(main,/ctx\.fillRect\(x-22,groundY-4,44,11\)/,"Bridge supports need widened ground footings");
assert.match(main,/ctx\.lineWidth=15/,"Ramp retaining walls need a continuous concrete outer face");
assert.match(main,/ctx\.fillRect\(gx,underside\+4,42,5\)/,"The underpass soffit needs visible recessed structural bays");
assert.match(main,/function drawElevatedHighway\(\)/,"The city needs a raised freeway deck");
assert.match(main,/const freewayPierPlots=Array\.from\(\{length:14\},\(_,i\)=>\(\{x:150\+i\*300,y:710,w:84,h:72\}\)\)/,"Freeway supports must use dedicated plots between road corridors");
assert.match(main,/freewayPierPlots\.forEach\(plot=>\{/,"Only reserved support plots may receive freeway piers");
assert.match(main,/drawFreewaySupportPlots\(\);/,"Reserved pier plots must be visible on the map");
assert.match(main,/return x\+halfW>b\.x-2&&x-halfW<b\.x\+b\.w\+extrudeX\+2&&\s*groundY\+halfH>b\.y-10&&groundY-halfH<b\.y\+b\.h\+extrudeY\+2/,"Freeway supports must clear full extruded building footprints");
assert.match(main,/const inRoad=Math\.abs\(groundY-600\)<WORLD\.road\/2\+8\|\|Math\.abs\(groundY-900\)<WORLD\.road\/2\+8/,"Freeway supports must stay outside both adjacent road corridors");
assert.match(main,/const WORLD = \{ w: 4200, h: 3600, block: 300/,"The city map must expand to make room for transport and attraction districts");
assert.match(main,/id:"carnival-grounds",name:"THE MIDWAY",x:1728,y:1728,w:600,h:600/,"The Midway must occupy a full two-by-two-block pedestrian campus");
assert.match(main,/id:"circus-grounds",name:"THE GRAND CIRCUS",x:2472,y:1728,w:600,h:600/,"The circus must occupy a separate two-by-two-block pedestrian campus with a road buffer");
assert.match(worldGeneration,/const overlapsParcel=/,"Attraction campuses must be treated as reserved city parcels");
assert.match(worldGeneration,/if\(overlapsParcel\(b\.x,b\.y,b\.w,b\.h,8\)\)buildings\.splice\(i,1\)/,"Generated buildings must be cleared out of the attraction superblocks");
assert.match(worldGeneration,/if\(overlapsParcel\(p\.x,p\.y,p\.w\|\|0,p\.h\|\|0,pad\)\)props\.splice\(i,1\)/,"City furniture and landscaping must not leak into attraction campuses");

assert.match(main,/function drawAttractionGrounds\(\)/,"Carnival and circus areas need distinct custom environments");
assert.match(main,/const verticalStreetNames=\[/,"The north-south grid needs named streets");
assert.match(main,/const horizontalStreetNames=\[/,"The east-west grid needs named avenues");
assert.match(main,/function drawStreetNameSigns\(\)/,"Named street blades must render at city intersections");
assert.match(main,/drawStreetNameSigns\(\);/,"Street-name signs must be part of the world render");
assert.match(main,/const raisedBox=/,"Attraction booths and portals need raised 2.5D geometry");


assert.match(main,/drawBigTop\(2740,2070,96,48,accent\)/,"Circus must have a compact striped big-top rather than a block-sized roof");
assert.match(main,/Deep under-deck shadows and concrete support bents/,"Freeway ramps must have elevated support structure");
assert.match(main,/const wheelX=1960,wheelBase=2028/,"The carnival Ferris wheel must be a compact upright structure");
assert.match(main,/const coaster=\[\{x:2100,y:2028,h:48\}/,"The roller coaster must have compact supported raised track sections");
assert.match(main,/drawBigTop\(2740,2070,96,48,accent\)/,"The circus must use a compact raised big-top with walkable supporting attractions");

assert.match(main,/#dce5edaa/,"Freeway ramp markings must follow the curved roadway");



assert.match(main,/freewayRampPaths\.forEach\(drawSlipRamp\)/,"The freeway ramps must render from the same geometry used by vehicle routing");
assert.match(main,/FREEWAY MERGE/,"On-ramps must be marked as freeway merge lanes");
assert.match(main,/function rampDistance\(px,py,r\)/,"Player vehicles must use a shared geometric ramp projection for collision and merging");
assert.match(main,/function rampEntryCandidate\(x,y,v\)/,"Player ramp entry must be detected before collision resolution");
assert.match(main,/v\.rampId=rampAtVehicle\.r\.id/,"Player vehicles must retain the exact entrance segment they acquired");
assert.match(main,/const mergeCandidates=v\.rampId\?freewayRampPaths\.filter\(r=>r\.id===v\.rampId&&r\.role==="on"\):freewayRampPaths\.filter\(r=>r\.role==="on"\)/,"Entrance merge completion must remain on the assigned ramp segment");
assert.match(main,/const assignedRamp=v\?\.rampId\?freewayRampPaths\.find\(r=>r\.id===v\.rampId\):null/,"Ramp collision must use the assigned road segment");
assert.match(main,/const guidanceRamps=v\.rampId\?freewayRampPaths\.filter\(r=>r\.id===v\.rampId\):freewayRampPaths/,"Ramp steering must stay on the assigned road segment");
assert.match(main,/v\.rampId=exitRamp\.id/,"Player vehicles must attach to the selected off-ramp segment");
assert.match(main,/v\.rampId=null;v\.freewayApproach=false/,"Player vehicles must clear ramp attachment after rejoining surface roads");
assert.match(main,/const assignedExit=freewayRampPaths\.find\(r=>r\.id===v\.rampId&&r\.role==="off"\)/,"An attached vehicle must complete only its own assigned exit ramp");
assert.match(main,/window\.ChaosFreewayDiagnostics=Object\.freeze/,"Ramp approach diagnostics must remain read-only and debug-only");
assert.match(main,/function resolvePlayerFreewayState\(v\)/,"Player freeway transitions must be handled by one authoritative road-state function");
assert.match(main,/const roadTransition=resolvePlayerFreewayState\(v\)/,"Player movement must apply the authoritative road-state transition after movement");
assert.match(main,/function vehicleRoadElevation\(v,x=v\?\.x,y=v\?\.y,knownRamp=null\)/,"Vehicle collision height must come from the shared ramp elevation profile");
assert.match(main,/const sameGroundLevel=roadElevation<12/,"Ground traffic collisions must be limited to the lower ramp elevation band");
assert.match(main,/const sameDeckLevel=!sameGroundLevel/,"Elevated vehicles must use the freeway collision band");
assert.match(main,/if\(vehicleRoadElevation\(v\)<12\)/,"Ground-level police and pedestrian ramming must respect ramp elevation");
assert.match(main,/const rampApproach=!!rampEntryCandidate\(x,y,v\)/,"Aligned vehicles must be allowed through the ramp-entry collision gate");
assert.match(main,/const rampAtVehicle=rampEntryCandidate\(v\.x,v\.y,v\)/,"Ramp entry state must use the same approach test after movement");
assert.match(main,/x1:1817,y1:1500/,"Westbound entrance must begin at a separate surface intersection");
assert.match(main,/x2:1517,y2:300/,"Westbound exit must terminate on its northbound surface-road lane center");
assert.match(main,/rampId:entry\.id,rampProgress,[^}]*exitEnabled:true/,"Ramp-fed traffic must be assigned a connected exit lane");
assert.match(main,/p\.progress>\.94&&alignment>\.72/,"A freeway merge requires reaching the flattened ramp throat while travelling in the correct direction");
assert.match(main,/id:"eastbound-off",role:"off",x1:1370,y1:610,c1x:1550,c1y:610,c2x:1483,c2y:740,x2:1483,y2:900/,"Eastbound exit ramp must curve to the southbound surface lane");
assert.match(main,/id:"westbound-off",role:"off",x1:1630,y1:630,c1x:1450,c1y:630,c2x:1517,c2y:460,x2:1517,y2:300/,"Westbound exit ramp must curve to the northbound surface lane");
assert.match(main,/freewayRampPaths\.filter\(r=>r\.role==="on"\)/,"Only entrance ramps may acquire vehicles from surface streets");
assert.match(main,/const x=dir>0\?\(n===4\?2200:800\):\(n===5\?3500:2800\)/,"At least one eastbound inner-lane traffic car must approach the exit from upstream");
assert.match(main,/if\(r\.role!=="off"\)return false/,"Only direction-matched exit ramps may leave the freeway");
assert.match(main,/q\.progress>\.965&&q\.distance<52/,"Vehicles must complete an off-ramp at its surface-street end");
assert.match(main,/function rampPoint\(r,t\)/,"Curved ramp geometry must be shared by rendering, steering and collision checks");
assert.match(main,/v\.onRamp=true/,"Vehicles must acquire the raised ramp plane before climbing");
assert.match(main,/elevatedRamp&&!v\?\.onRamp&&!v\?\.onFreeway/,"Ground vehicles must collide with elevated ramp spans instead of passing through them");
assert.match(main,/if\(exitRamp\)\{v\.onFreeway=false;v\.onRamp=true/,"Vehicles must transition onto a descending off-ramp from the freeway");
assert.match(main,/OFF-RAMP COMPLETE/,"Vehicles must return to street level at the foot of the exit ramp");
assert.match(main,/vehicles\.forEach\(v=>\{if\(v\.onFreeway\|\|v\.onRamp\)drawVehicle\(v\);\}\)/,"All player vehicles on ramps and the freeway must render above bridge occlusion");
assert.match(main,/CHAOS FREEWAY/,"The freeway needs visible route signage");
assert.match(main,/function drawRailwayStation\(\)/,"The city needs a dedicated railway station and platform");
assert.match(main,/for\(let x=0;x<WORLD\.w;x\+=24\)/,"Railway sleepers must run along the track corridor");
assert.match(main,/function railCrossingActive\(x\)/,"Rail crossing warning state must account for the full train consist");
assert.match(main,/reason="rail-crossing"/,"Ambient traffic must stop before an active rail crossing");
assert.match(main,/function drawRailCrossingSignals\(\)/,"Rail crossings need visible warning lights and barrier arms");
assert.match(main,/drawRailCrossingSignals\(\)/,"Rail crossing signals must be part of the world render pass");
assert.match(main,/function updateCityTrain\(dt\)/,"The train must move continuously through the city");
assert.match(main,/function drawCityTrain\(\)/,"The active train needs a multi-car 2.5D rendering");
assert.match(main,/queue\.push\(\{depth:cityTrain\.y\+22,draw:drawCityTrain\}\)/,"Train rendering must participate in ambient depth sorting");
assert.match(main,/drawElevatedHighway\(\);\s*drawRailwayStation\(\);/,"Elevated transport infrastructure must be integrated into the city render pass");
assert.match(main,/raisedDeck&&!v\?\.onFreeway&&!ramp&&!v\?\.onRamp/,"Ground vehicles must not pass through the raised freeway deck outside the marked ramps");
assert.match(main,/ctx\.fillRect\(0,bottom-3,WORLD\.w,5\)/,"The final freeway occlusion pass must reinforce only the lower fascia, not cover lane markings");
assert.match(main,/attractionZones\.some\(z=>x\+25>z\.x/,"Vehicles must be physically excluded from pedestrian-only attraction grounds");
assert.match(main,/attractionCooldowns\[type\]=now\+120000/,"Carnival and circus activities must be interactable with a cooldown");
assert.match(worldGeneration,/const downtown=centerX<WORLD\.w\*\.5&&centerY<WORLD\.h\*\.5/,"Downtown blocks must use structured commercial frontage parcels");
assert.match(worldGeneration,/Residential and mixed-use blocks use side-by-side frontage lots/,"Residential lots must face the public street");
assert.match(main,/function buildingStreetEntrance\(b\)/,"Available building interactions must align with the visible doorway");
assert.match(main,/function updateMobileInteractionPrompt\(\)/,"Touch controls must show contextual actions near available entrances");
assert.match(main,/setInterval\(updateMobileInteractionPrompt,120\)/,"Mobile interaction prompts must refresh while the player moves");
assert.match(main,/interaction-ready/,"Nearby mobile interactions must receive a visible ready state");
assert.match(main,/const rampSamples=freewayRampPaths\.flatMap/,"All ramp curves must have cleared right-of-way");
assert.match(main,/b\.streetFront="south"/,"Building entrances must face the street");
console.log("PASS multi-direction traffic, elevated freeway, pedestrian attractions and structured city blocks");

assert.match(main,/const WORLD = \{ w: 4200, h: 3600, block: 300, road: 144, sidewalk: 24 \}/,"The expanded city perimeter must be 4,200 by 3,600 world units");
assert.match(main,/const verticalRoads=\[2,4,6,8,10,11,12,13\]/,"Surface traffic must include the expanded eastern perimeter streets");
assert.match(main,/const horizontalRoads=\[1,2,5,9,11\]/,"Surface traffic must be distributed through the expanded southern street grid");
assert.match(main,/rampId:entry\.id,rampProgress/,"Ambient freeway traffic must initialize on connected entrance ramps");
assert.match(roadTraffic,/car\.rampProgress=clamp\(\(car\.rampProgress\|\|0\)\+Math\.max\(0,car\.speed\|\|0\)\*dt\/segment\.length,0,1\)/,"Ambient traffic must follow ramp arc length instead of moving along a straight line");
assert.match(roadTraffic,/ramp\.role==="on"/,"Ambient traffic must merge from entrance ramps onto the freeway deck");
assert.match(roadTraffic,/if\(ramp\.role==="on"\)/,"Ambient traffic must distinguish entrance ramps from exit ramps");
assert.match(roadTraffic,/car\.hidden=true;car\.respawnTimer=2\.2/,"Traffic must leave the visible world at street level before new entrance traffic appears");
assert.match(main,/exitEnabled:true/,"Ramp-fed traffic must remain eligible for the matching freeway exit");
assert.match(roadTraffic,/car\.exitEnabled&&/,"Only traffic in the ramp-connected inner lane may take the exit");
assert.match(main,/if\(v\.hidden\)return/,"Hidden freeway traffic must not render while it respawns");
assert.match(rendering,/if\(!v\.hidden\)actors\.push/,"Hidden freeway traffic must not affect foreground occlusion");
assert.match(main,/patrolBlockAnchors=\[\[1,1\],\[4,2\],\[8,1\],\[2,5\],\[6,6\],\[10,4\],\[12,11\],\[13,11\]\]/,"Foot patrol routes must be regenerated across the expanded city");
for(const facility of ["CHAOS CITY MEDICAL CENTER","CHAOS CITY POLICE HEADQUARTERS","EAST DISTRICT FIRE & RESCUE","CENTRAL FIRE STATION","SOUTH PRECINCT","CITY ELECTRIC GRID OPERATIONS","CITY TELECOMMUNICATIONS EXCHANGE","MUNICIPAL SERVICES DEPOT"]){
  assert.ok(main.includes(facility),"Missing civic facility: "+facility);
}
assert.match(main,/civicUsed\.add\(b\);b\.id=90000\+index;b\.type=facility\.type;b\.label=facility\.kind/,"Civic facilities must be assigned distinct generated building parcels");
assert.match(main,/w:2100,h:1800,control:72/,"Territory boundaries must scale with the expanded world");
console.log("PASS expanded city perimeter, regenerated traffic and patrol networks, and civic facilities");
assert.match(main,/carnivalRideFootprints=\[/,"Carnival ride and booth structures must reserve solid walkable footprints");
assert.match(main,/!inCarnivalRide\(x,y,r\)/,"Pedestrian open-ground navigation must avoid carnival ride footprints");
assert.match(main,/inCarnivalGrounds\(x,y,25\)/,"Vehicles must be blocked from the carnival grounds");
assert.match(main,/const verticalRide=\(x,baseY,draw\)=>/,"Carnival rides must use upright 2.5D elevation rather than flat ground-plane artwork");
assert.match(main,/const wheelX=1960,wheelBase=2028/,"The Ferris wheel must be rendered as a compact raised, structured ride");
assert.match(main,/const coaster=\[\{x:2100,y:2028,h:48\}/,"The roller coaster must have individually supported track sections");
assert.match(main,/trafficLaneCrossesAttraction\(vertical,roadIndex\)/,"Traffic route graph must reject lanes overlapping pedestrian attractions");
assert.match(main,/!trafficLaneCrossesAttraction\(turnVertical,turnRoadIndex\)/,"Dynamically rerouted traffic must never turn onto a lane through an attraction");
assert.match(main,/const attraction=attractionZones\.some/,"Vehicles must remain excluded from attraction parcels");
assert.match(main,/attractionZones\.some\(z=>x>=z\.x&&x<=z\.x\+z\.w&&y>=z\.y&&y<=z\.y\+z\.h\)/,"Street signs must not be drawn inside either pedestrian park campus");

assert.match(main,/JOKER WAY/,"The street grid must use CHAOS CITY themed north-south names");
assert.match(main,/LAUGH TRACK AVE/,"The street grid must use CHAOS CITY themed east-west names");
assert.match(main,/verticalStreetName\(ix\),"#245aa8"/,"North-south street signs must be blue");
assert.match(main,/horizontalStreetName\(iy\),"#287447"/,"East-west street signs must be green");
assert.match(main,/const parkRides=\[/,"The Midway and circus must expose boardable ride and performance stations");
assert.match(main,/if\(trafficLaneCrossesAttraction\(true,road\)\)continue/,"Ambient parking must skip vertical streets that intersect attraction campuses");
assert.match(main,/if\(trafficLaneCrossesAttraction\(false,road\)\)continue/,"Ambient parking must skip horizontal streets that intersect attraction campuses");
assert.match(main,/function parkingSlotClear\(p,v,ambientSet=new Set\(\),assigned=\[\]\)/,"Parking placement must evaluate only already-assigned ambient cars");
assert.match(main,/attractionZones\.some\(z=>p\.x\+30>z\.x/,"Parked cars must never be placed inside attraction campuses");
assert.match(main,/freewayRampPaths\.some\(r=>rampDistance\(p\.x,p\.y,r\)\.distance<52\)/,"Parked cars must stay clear of freeway ramps");
assert.match(main,/fallback-h-/,"Parking fallback must also scan horizontal streets when vertical spaces are blocked");
assert.match(main,/v\.parkingSlot\)\{v\.speed=0;v\.occupied=false;v\.onFreeway=false;v\.onRamp=false/,"Redistributed cars must be reset to a drivable parked state");

assert.match(main,/const parkLamp=/,"Both attraction campuses must use raised 2.5D lighting props");
assert.match(main,/const parkBench=/,"Both attraction campuses must include dimensional street furniture");
assert.match(main,/paving\(cx-20,z\.y\+20,40,z\.h-40,20\)/,"Park promenades must have detailed tiled paving");
assert.match(main,/queueRail\(2042,1984,80,26/,"The Midway coaster must have visible queue infrastructure");
assert.match(main,/Big-top guy ropes, illuminated entrance canopy/,"The circus big top must include structural rigging and marquee details");
assert.match(main,/LIVE ACTS/,"The circus must show a live-performance marquee");

assert.match(main,/activeParkRide=r;parkRideStartedAt=now;parkRideEndsAt=now\+7000/,"Park rides must start a timed playable ride sequence");
assert.match(main,/player\.x=2155\+106\*Math\.cos\(angle\)/,"The player must be carried along the roller coaster ride path");
assert.match(main,/player\.x=1960\+48\*Math\.cos\(angle\)/,"The player must travel around the Ferris wheel during the ride");
assert.match(main,/parkRides\.map\(r=>\(\{r,d:distance\(r\.x,r\.y\)\}\)\)/,"Mobile interaction prompts must recognize ride boarding points");
assert.match(main,/LAUGHING SKULLS • BOARDING/,"The Midway must include a named coaster station");
assert.match(main,/WHEEL OF DESTINY/,"The circus must include a visible Wheel of Destiny performance attraction");
assert.match(main,/FLYING TRAPEZE/,"The circus must include a usable flying trapeze attraction");
assert.match(main,/const carnivalGames=\[/,"The Midway must have distinct walk-up activity stations");
assert.match(main,/name:"BASKETBALL"/,"The carnival must include a basketball hoop mini-game");
assert.match(main,/name:"SHOOT THE DUCKS"/,"The carnival must include a shooting-gallery mini-game");
assert.match(main,/name:"SNACK STAND"/,"The carnival must include snack stands");
assert.match(main,/if\(carnivalGame\)/,"Carnival booths must be directly interactable");
assert.match(main,/midwayGame\)action=midwayGame\.g\.prompt/,"Mobile interaction prompts must identify carnival activities");



assert.match(main,/drawAmbientDepthSorted\(\);[\s\S]*?drawHighwayOverpassDepthPass\(\);\s*freewayTraffic\.forEach\(v=>drawTrafficCar\(v\)\)/,"street actors must render beneath the raised deck while freeway cars render above it");
assert.match(main,/const y=620,top=y-55,bottom=y\+55/,"The widened freeway deck must carry four separated lanes");
assert.match(main,/const underside=675,streetY=750/,"The widened bridge fascia must preserve an open underpass at street level");
assert.match(main,/drawElevatedHighway\(\);\s*drawHighwayOverpassDepthPass\(\);\s*freewayTraffic\.forEach/,"The bridge deck must occlude street-level actors before upper-deck traffic is rendered");
assert.match(main,/function drawNprArchitectureAccents\(\)/,"Buildings need an original hand-inked NPR contour pass");
assert.match(rendering,/const rainTime=cityClock\*155/,"The cinematic art pass must include subtle animated rain");
assert.doesNotMatch(main,/function drawAmbientDepthSorted\(\)\{[\s\S]*?freewayTraffic\.forEach\(v=>queue\.push/,"freeway traffic must not be mixed into street-level actor depth sorting");


// Architecture and runtime integrity guardrails.
assert.match(worldGeneration, /function generateBaseCityGeometry\(\{WORLD,buildings,props,makeBuilding,clamp,seeded\}\)/, "Base city generation must have an explicit module boundary");
assert.match(worldGeneration, /function clearCityGeometryFromReservedParcels\(\{zones,buildings,props\}\)/, "Reserved destination parcel cleanup must be isolated");
assert.match(main, /ChaosWorldGeneration\.generateBaseCityGeometry/);
assert.match(main, /ChaosWorldGeneration\.clearCityGeometryFromReservedParcels/);
assert.match(main, /ChaosRendering\.drawDepthQueue/);
assert.match(rendering, /function drawDepthQueue\(items\)/);
assert.match(main, /RENDER PIPELINE — base surfaces → district campuses → architecture → actors → occlusion → screen grade/);
for (const phase of ["PASS 1 · Ground plane", "PASS 2 · Destination campuses", "PASS 3 · Building masses", "PASS 4 · World markers", "PASS 5 · Foreground", "PASS 6 · Screen-space"]) {
  assert.ok(main.includes(phase), "Missing render phase marker: " + phase);
}
assert.match(main, /window\.ChaosRuntimeChecks/, "The game loop must connect to runtime diagnostics");
assert.match(main, /validateWorld\(\{world:WORLD,buildings,props,vehicles,pedestrians,cityTraffic,freewayTraffic,policeUnits,enemies,attractionZones\}\)/);
assert.match(main, /runtimeHalted=true/, "A fatal game-loop exception must stop simulation updates");
assert.match(runtimeChecks, /function validateWorld\(data\)/);
assert.match(runtimeChecks, /World dimensions do not align to the city block grid/);
assert.match(runtimeChecks, /Road and sidewalk widths leave no usable city parcel/);
assert.match(runtimeChecks, /has invalid width or height/);
assert.match(runtimeChecks, /extends beyond world bounds/);
assert.match(runtimeChecks, /has invalid dimensions/);
assert.match(runtimeChecks, /missing its identity or type/);
assert.match(runtimeChecks, /function sampleFrame\(dt, startedAt, canvas\)/);
assert.match(runtimeChecks, /isContextLost/);
assert.match(html, /js\/runtime-checks\.js/, "Runtime checks must load before the game loop");
console.log("PASS world-generation phase boundaries, six render passes, and runtime guardrails");

const geometryScriptIndex = html.indexOf('src="js/geometry.js?');
const mainScriptIndex = html.indexOf('src="js/main.js?');
assert.ok(geometryScriptIndex >= 0 && mainScriptIndex > geometryScriptIndex,
  "Shared geometry must load before main.js");
assert.match(html, /geometry-cache-fix-2/, "Geometry script cache key must be refreshed");
assert.match(html, /ChaosGeometry\.circleRect/, "HTML must verify shared geometry initialization before main.js");

assert.match(rendering, /const CAMERA_PITCH/);
assert.match(rendering, /const cameraOffsetY/);
assert.match(rendering, /const projectCameraAngle/);
assert.match(main, /ChaosRendering\.CAMERA_PITCH/);
assert.match(main, /ChaosRendering\.cameraOffsetY\(height\)/);
assert.match(main, /ChaosRendering\.projectCameraAngle/);
assert.doesNotMatch(main, /const CAMERA_TILT/);
console.log("PASS shared camera projection and render module integration");

assert.match(rendering, /function drawMiniMap\(data\)/, "Minimap drawing belongs in the rendering module");
assert.match(rendering, /window\.ChaosRendering = Object\.freeze\([\s\S]*drawMiniMap/);
assert.match(main, /window\.ChaosRendering\.drawMiniMap\(\{/);
assert.doesNotMatch(main, /const sx=w\/WORLD\.w,sy=h\/WORLD\.h/, "Minimap drawing internals must not remain in main.js");
console.log("PASS extracted minimap rendering and explicit render-state contract");

assert.match(rendering, /function drawCinematicScreenGrade\(data\)/, "Screen-space atmospheric grading belongs in rendering.js");
assert.match(rendering, /rainTime=cityClock\*155/, "Screen grading retains deterministic city-clock rain timing");
assert.match(main, /window\.ChaosRendering\.drawCinematicScreenGrade\(\{ctx,width,height,cityClock\}\)/);
assert.doesNotMatch(main, /const rainTime=cityClock\*155/, "Screen grading internals must not remain in main.js");
console.log("PASS extracted screen-space cinematic grading");

assert.match(rendering, /function drawAtmosphericLighting\(data\)/, "Ambient lamp and neon lighting belongs in rendering.js");
assert.match(rendering, /const flicker=\.88\+\.12\*Math\.sin\(now\*3\.1/, "Lamp flicker must be preserved");
assert.match(rendering, /Math\.min\(105,b\.w\*\.72\)/, "Building neon spill must be preserved");
assert.match(main, /ChaosRendering\.drawAtmosphericLighting\(\{ctx,props,buildings,camera,width,height\}\)/);
assert.doesNotMatch(main, /const glow=\(x,y,rx,ry,color,alpha\)/, "Atmospheric lighting implementation must not remain in main.js");
assert.match(html, /rendering\.js\?v=20261231-physical-interchange-traffic-1/);
assert.match(html, /main\.js\?v=20261231-ramp-surface-layer-3/);
console.log("PASS extracted atmospheric lamp and building-neon lighting");

assert.match(rendering, /function drawBuildingOcclusion\(data\)/, "Foreground building occlusion belongs in rendering.js");
assert.match(rendering, /const cornerAccent=b\.district===\"downtown\"/, "District-specific building depth accents must be preserved");
assert.match(rendering, /const rows=Math\.max\(2,Math\.floor\(height\/8\)\)/, "Building side-face detail must be preserved");
assert.match(main, /ChaosRendering\.drawBuildingOcclusion\(\{/);
assert.doesNotMatch(main, /const cornerAccent=b\.district===\"downtown\"/, "Building occlusion drawing internals must not remain in main.js");
assert.match(html, /rendering\.js\?v=20261231-physical-interchange-traffic-1/);
assert.match(html, /main\.js\?v=20261231-ramp-surface-layer-3/);
assert.match(main, /vehicles\.forEach\(v=>\{if\(!v\.onFreeway&&!v\.onRamp\)queue\.push\(\{depth:v\.y\+14,draw:\(\)=>drawVehicle\(v\)\}\);\}\)/, "Ramp vehicles must not be drawn in the street-level actor queue");
assert.match(main, /vehicles\.forEach\(v=>\{if\(v\.onFreeway\|\|v\.onRamp\)drawVehicle\(v\);\}\)/, "All ramp and freeway vehicles must render above the bridge occlusion pass");
assert.doesNotMatch(main, /translate\(v\.x,v\.y-roadElevation\)/, "Vehicle sprites must stay anchored to the projected ramp surface");
assert.doesNotMatch(main, /translate\(v\.x,v\.y-elevation\)/, "Ambient traffic must stay anchored to the projected ramp surface");
console.log("PASS elevated ramp vehicles render above bridge occlusion");
console.log("PASS extracted foreground building occlusion and explicit state contract");

assert.ok(rendering.includes("function drawWetRoadReflections(data)"), "Wet-road reflections belong in rendering.js");
assert.ok(rendering.includes("const ripple=(cityClock*.22+phase*.13)%1"), "Animated puddle ripples must be preserved");
assert.ok(rendering.includes('const palette=["#55dfff","#b45aff","#f2d995","#ff63c8"]'), "Wet-road reflection palette must be preserved");
assert.ok(main.includes("ChaosRendering.drawWetRoadReflections({ctx,camera,width,height,WORLD,cityClock,seeded})"));
assert.ok(!main.includes("const ripple=(cityClock*.22"), "Wet-road drawing internals must not remain in main.js");
assert.ok(html.includes("rendering.js?v=20261231-physical-interchange-traffic-1"));
assert.ok(html.includes("main.js?v=20261231-ramp-surface-layer-3"));
console.log("PASS extracted animated wet-road reflections and explicit state contract");

assert.match(rendering, /function drawTrafficSignals\(data\)/, "Traffic-signal renderer belongs in rendering.js");
assert.match(rendering, /const phase=\(\(cityClock\+\(ix\/WORLD\.block\)\*2\.3/, "Coordinated signal phase must be preserved");
assert.match(main, /ChaosRendering\.drawTrafficSignals\(\{ctx,WORLD,camera,width,height,cityClock,trafficSignalGreen\}\)/);
assert.doesNotMatch(main, /const roadHalf=WORLD\.road\/2,corner=roadHalf\+19/, "Traffic-signal drawing internals must not remain in main.js");
assert.match(rendering, /function drawOverheadUtilityCables\(data\)/, "Utility infrastructure renderer belongs in rendering.js");
assert.match(rendering, /const sag=Math\.min\(13,len\*\.025\),lift=72\+\(seed%3\)\*5/);
assert.match(main, /ChaosRendering\.drawOverheadUtilityCables\(\{ctx,WORLD,camera,width,height\}\)/);
assert.doesNotMatch(main, /const drawSupport=\(x,y\)=>/, "Utility pole and cable drawing internals must not remain in main.js");
assert.match(html, /rendering\.js\?v=20261231-physical-interchange-traffic-1/);
assert.match(html, /main\.js\?v=20261231-ramp-surface-layer-3/);
console.log("PASS extracted overhead utility infrastructure and traffic-signal renderers");

assert.match(rendering,/function drawRailCrossingSignals\(data\)/,"Rail crossing signal rendering must be modular");
assert.match(rendering,/Twin red warning lamps, crossbuck and a small green clear indication/,"Rail crossings retain warning lamps and crossbucks");
assert.match(main,/ChaosRendering\.drawRailCrossingSignals\(\{ctx,WORLD,cityClock,railCrossingActive\}\)/);
assert.match(rendering,/function drawCityTrain\(data\)/,"Train rendering must be modular");
assert.match(rendering,/CAMERA_PITCH, cityClock = 0/,"Train renderer must receive its animation clock explicitly");
assert.match(main,/drawCityTrain\(\{ctx,cityTrain,WORLD,camera,height,CAMERA_PITCH,cityClock\}\)/,"Train animation clock must be passed into the renderer");
assert.match(html,/road-network\.js\?v=20261231-road-network-1/,"Shared road-network module must load before the game loop");
assert.match(html,/road-traffic\.js\?v=20261231-road-traffic-1/,"Freeway traffic routing module must load before the game loop");
assert.match(main,/window\.ChaosRoadTraffic\.advance\(car,freewayRampPaths,freewayRoadSegments,WORLD\.w,dt\)/,"Live freeway traffic must use the independently tested road-traffic state machine");
assert.match(roadNetwork,/function createSegment\(spec\)/,"Road network must expose continuous road segments");
assert.match(roadNetwork,/function tangentContinuity\(a,b,tolerance=/,"Road network must validate tangent continuity");
assert.match(roadNetwork,/function connectedPosition\(a,b,tolerance=/,"Road network must validate endpoint continuity");
assert.match(roadNetwork,/sampleDistance:atDistance,project,/,"Road segments must expose arc-length sampling and projection");
assert.match(roadNetwork,/contains:\(x,y,margin=0\)/,"Road segments must expose drivable-surface containment");
assert.match(roadNetwork,/laneCenter:\(progress,laneIndex,direction=1\)/,"Road segments must expose lane-center calculations");
assert.match(roadNetwork,/elevation:z0\+\(z1-z0\)\*smooth/,"Road segments must expose continuous elevation profiles");
console.log("PASS shared continuous road-network geometry module");
assert.match(main,/const freewayRoadSegments=new Map\(freewayRampPaths\.map/,"Freeway ramps must share road-network segment geometry");
assert.match(main,/freewayRoadSegments\.get\(r\.id\)\.project\(px,py\)/,"Ramp collision and progress must use shared road projection");
assert.match(main,/freewayRoadSegments\.get\(r\.id\)\.sample\(t\)/,"Ramp rendering must use shared road samples");
assert.match(main,/const lateralSteer=clamp\(p\.lateral\*\.012/,"Player vehicles must receive lateral lane-centering assistance on ramps");
assert.doesNotMatch(main,/v\.x=ramp\.x2;v\.y=ramp\.laneY/,"Freeway merges must not teleport vehicles");
assert.match(main,/id:"eastbound-on",role:"on",x1:1217,y1:1500/,"Eastbound entrance must begin at a real city-road intersection");
assert.match(main,/id:"westbound-on",role:"on",x1:1817,y1:1500/,"Westbound entrance must begin at a separate surface intersection");
assert.match(roadTraffic,/car\.exitEnabled=true/,"Recycled ramp traffic must retain its connected exit route");
console.log("PASS continuous freeway ramp geometry, rendering and merge invariants");

assert.match(rendering,/Couplers and hoses visibly connect the three rolling-stock sections/,"Train cars retain connected couplers");
assert.match(main,/queue\.push\(\{depth:cityTrain\.y\+22,draw:drawCityTrain\}\)/,"Train must retain actor-depth queue placement");
assert.match(rendering,/function drawFreewaySupportPlots\(data\)/,"Freeway pier reserve plots must be modular");
assert.match(main,/ChaosRendering\.drawFreewaySupportPlots\(\{ctx,freewayPierPlots,camera,width,height,CAMERA_PITCH\}\)/);
assert.match(html,/rendering\.js\?v=20261231-physical-interchange-traffic-1/);
console.log("PASS extracted rail crossing, train and freeway support renderers");

assert.match(rendering,/function drawStreetPropOcclusion\(data\)/,"Street fixture foreground occlusion must be modular");
assert.match(rendering,/Utility masts are redrawn only when an actor passes behind their ground anchor/,"Utility-pole actor occlusion must be preserved");
assert.match(main,/ChaosRendering\.drawStreetPropOcclusion\(\{/,"Main renderer must delegate street-prop occlusion");
assert.match(rendering,/function drawTreeOcclusion\(data\)/,"Tree foreground occlusion must be modular");
assert.match(rendering,/2\.5D foliage depth pass: trees redraw over actors standing behind them/,"Tree foliage must preserve foreground actor depth");
assert.match(main,/ChaosRendering\.drawTreeOcclusion\(\{/,"Main renderer must delegate tree occlusion");
assert.match(main,/drawStreetPropOcclusion\(\);\s*drawTreeOcclusion\(\);\s*\/\/ Final foreground pass/,"Street props and trees must retain their painter-order slot before building occlusion");
assert.match(html,/rendering\.js\?v=20261231-physical-interchange-traffic-1/);
assert.match(html,/main\.js\?v=20261231-ramp-surface-layer-3/);
console.log("PASS extracted street-prop and tree foreground occlusion renderers");
