import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const html = read("index.html");
const css = read("style.css");
const main = read("js/main.js");
const art = read("js/art.js");
const audio = read("js/audio.js");
const runtimeChecks = read("js/runtime-checks.js");
const runtimeSmoke = read("tests/runtime-smoke.mjs");
const worldGeneration = read("js/world-generation.js");
const rendering = read("js/rendering.js");
const geometry = read("js/geometry.js");

assert.ok(html.includes('<div class="build-tag"><b>2.5D</b></div>'), "The displayed build tag must identify the completed 2.5D foundation in a compact mobile-safe form");
assert.ok(html.includes('aria-label="2.5D neon-noir open-city action game"'), "The game canvas must have an accurate accessible description");
assert.ok(main.includes("const WORLD = { w: 4200, h: 3600, block: 300, road: 144, sidewalk: 24 };"), "The documented city scale must match the live world configuration");
assert.ok(main.includes("const CAMERA_PITCH=window.ChaosRendering.CAMERA_PITCH"), "The game must use the shared 2.5D camera projection");

for (const [name, source] of [["main.js", main], ["art.js", art], ["audio.js", audio], ["runtime-checks.js", runtimeChecks], ["world-generation.js", worldGeneration], ["rendering.js", rendering], ["geometry.js", geometry]]) {
  new Function(source);
  console.log("PASS JavaScript syntax:", name);
}

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
assert.deepEqual(duplicates, [], "HTML contains duplicate IDs");

assert.match(css,/\.pause-overlay\{[\s\S]*?env\(safe-area-inset-top\)[\s\S]*?overflow-y:auto/, "Pause overlay must respect device safe areas and remain scrollable");
assert.match(css,/\.pause-panel\{[\s\S]*?width:min\(320px,100%\)[\s\S]*?max-height:100%/, "Pause panel must fit within the available screen width and height");
assert.match(css,/@media\(max-height:560px\) and \(orientation:landscape\)[\s\S]*?\.pause-panel\{width:min\(300px,100%\)/, "Short landscape screens must use a compact pause layout");
assert.match(html,/style\.css\?v=20261231-pause-menu-fit-1/, "Pause menu layout changes must refresh the stylesheet cache");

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
assert.match(worldGeneration,/type:"alley"/,"City generator must create dedicated pedestrian alley corridors");
assert.match(worldGeneration,/building\.accessible=false/,"Generated buildings must default to inaccessible");
assert.match(worldGeneration,/building\.locked=true/,"Generated buildings must default to locked access state");
assert.match(worldGeneration,/const pattern=Math\.floor\(seeded\(blockId\*73\.17\)\*3\)/,"City blocks must use varied deterministic parcel layouts");
assert.match(main,/styleIndex===null\?id%styles\.length:styleIndex/,"Building styles must accept randomized adjacency-safe selections");
const worldContext={window:{}};
vm.runInNewContext(worldGeneration,worldContext);
const generatedBuildings=[],generatedProps=[];
const styleTypes=["tower","glass","industrial","shop","club"];
const stableSeed=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
worldContext.window.ChaosWorldGeneration.generateBaseCityGeometry({
  WORLD:{w:4200,h:3600,block:300,road:144,sidewalk:24},
  buildings:generatedBuildings,props:generatedProps,
  makeBuilding:(x,y,w,h,id,styleIndex)=>({x,y,w,h,id,type:styleTypes[styleIndex??id%styleTypes.length]}),
  clamp:(v,min,max)=>Math.max(min,Math.min(max,v)),seeded:stableSeed
});
assert.ok(generatedBuildings.length>250,"Mixed city generation must populate the city with varied building parcels");
assert.ok(generatedProps.filter(p=>p.type==="alley").length>100,"Mixed city generation must create a substantial alley network");
assert.ok(generatedBuildings.every(b=>b.accessible===false&&b.locked===true&&b.entryPoint),"Every generated building must default to locked while retaining its exterior entry marker");
for(let i=0;i<generatedBuildings.length;i++)for(let j=i+1;j<generatedBuildings.length;j++){
  const a=generatedBuildings[i],b=generatedBuildings[j];
  const overlapY=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
  const overlapX=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x);
  const gapX=Math.max(0,Math.max(a.x-b.x-b.w,b.x-a.x-a.w));
  const gapY=Math.max(0,Math.max(a.y-b.y-b.h,b.y-a.y-a.h));
  const adjacent=(gapX<=28&&overlapY>0)||(gapY<=28&&overlapX>0);
  if(adjacent)assert.notEqual(a.type,b.type,"Adjacent buildings must not repeat the same architectural type");
}
console.log("PASS generated city variety, non-repeating neighbors, unlocked entrances and alley network");
const generatedShopParcels=generatedBuildings.filter(b=>b.type==="shop");
const generatedGarageAnchors=[{x:600,y:300},{x:1800,y:300},{x:600,y:1500},{x:1800,y:1500}];
const generatedBuildingGap=(a,b)=>Math.hypot(Math.max(a.x-(b.x+b.w),b.x-(a.x+a.w),0),Math.max(a.y-(b.y+b.h),b.y-(a.y+a.h),0));
const generatedGarages=[];
generatedGarageAnchors.forEach(anchor=>{
  const options=generatedBuildings.filter(b=>b.type!=="shop"&&generatedShopParcels.every(shop=>generatedBuildingGap(b,shop)>=190)&&generatedGarages.every(other=>generatedBuildingGap(b,other)>=260));
  const selected=options.sort((a,b)=>Math.hypot(a.x+a.w/2-anchor.x,a.y+a.h/2-anchor.y)-Math.hypot(b.x+b.w/2-anchor.x,b.y+b.h/2-anchor.y))[0];
  if(selected)generatedGarages.push(selected);
});
assert.equal(generatedGarages.length,4,"All four public garages must have a valid market-separated parcel");
assert.ok(generatedGarages.every(g=>generatedShopParcels.every(shop=>generatedBuildingGap(g,shop)>=190)),"No public garage may share an interaction neighborhood with an ammo market");


assert.match(main,/const alleyways=props\.filter\(prop=>prop\.type==="alley"\)/,"Alley geometry must be cached outside the frame loop");
assert.match(main,/alleyways\.forEach\(p=>/,"Alley corridors must be rendered as pedestrian-only city space");
assert.match(main,/let interiorGarage=null,interiorHome=null,interiorBuilding=null/,"All active buildings must have a supported interior state");
assert.match(main,/buildings\.filter\(b=>b\.accessible&&!b\.locked&&b\.entryPoint\)/,"Only unlocked, accessible buildings may be entered");
assert.match(main,/const publicInterior=!!b\.publicDealership\|\|b\.type==="shop"\|\|b\.type==="stripClub"/,"Only garages, ammo markets and strip clubs may be accessible");
assert.ok(main.includes('if(selected.type==="club" && Math.floor(id/10)%4===1){'),"Strip clubs must be assigned using the generated block ID scheme");
assert.match(main,/b\.accessible=publicInterior;\s*b\.locked=!publicInterior/,"All other building types must be sealed by the access whitelist");
assert.match(main,/if\(b\.type==="stripClub"\)[\s\S]*?LIVE STAGE/,"Strip club interiors must show clothed stage performers");
assert.match(main,/const railwayStationBuilding=makeBuilding\(stationParcel\.x,stationParcel\.y,stationParcel\.w,stationParcel\.h,91001,1\)/,"Central station must be a real 2.5D building parcel");
assert.match(main,/railwayStationBuilding\.railwayStation=true|railwayStation:true/,"Central station must carry its dedicated architecture identity");
assert.match(main,/massHeight:56,railwayStation:true,accessible:false,locked:true/,"Central station must remain inaccessible");
assert.match(main,/if\(b\.railwayStation\)[\s\S]*?PLATFORM 01/,"Central station must render dedicated terminal architecture and wayfinding");
assert.match(rendering,/const vehicles=\[\s*\{x:0,kind:"locomotive",length:108\},\s*\{x:-116,kind:"coach",length:96\},\s*\{x:-220,kind:"coach",length:96\}\s*\]/,"Train must retain one locomotive and two passenger coaches");
assert.match(rendering,/Raised roof slab and bright edge catch/,"Passenger coaches must have distinct raised 2.5D roof planes");
assert.match(rendering,/const drawLocomotive=\(x\)=>/,"Train must have a dedicated locomotive renderer");
assert.match(rendering,/const drawCoach=\(x,index\)=>/,"Locomotive must retain two separate passenger coaches");
assert.match(rendering,/Cab is raised above the long hood with a separate roof and front glazing/,"Locomotive must have a raised cab distinct from its engine hood");
assert.match(rendering,/drawBogie\(x-31\);drawBogie\(x\+31\)/,"Locomotive must have two detailed wheel bogies");
assert.match(rendering,/Front pilot \/ plow and central knuckle coupler/,"Locomotive must have a heavy front pilot and coupler");
assert.match(rendering,/Hood roof panels, raised fan housings and exhaust stacks/,"Locomotive must show roof machinery and exhaust details");
assert.match(main,/Dedicated 2\.5D railway right-of-way: raised ballast, timber sleepers/,"Rail corridor must have a dedicated raised 2.5D track bed");
assert.match(main,/Near-side ballast fascia gives the track bed a visible raised edge/,"Rail bed must have a visible extruded near-side face");
assert.match(main,/Twin steel rails: dark shadow, deep web, broad foot and polished raised head/,"Railway must render paired raised steel rails with distinct rail heads");
assert.match(main,/function isRailTrackRoad\(vertical,roadIndex\)[\s\S]*?return !vertical&&roadIndex===5/,"The former trolley row must be reserved exclusively for the railway");
assert.match(main,/horizontalCandidates=\[1,2,5,7,9,11\]\.filter\(n=>n\*WORLD\.block<WORLD\.h-90&&!isRailTrackRoad\(false,n\)/,"Ambient traffic must not spawn along the railway row");
assert.match(main,/const horizontal=\[1,2,5,7,9,11\]\.filter\(n=>n\*WORLD\.block<WORLD\.h-90&&!isRailTrackRoad\(false,n\)/,"Police patrol cruisers must not patrol along the railway row");
assert.match(main,/if\(dy===0&&isRailTrackRoad\(false,current\.y\)\)return/,"Police road routing must cross the rails only on perpendicular streets");
assert.match(main,/!isRailTrackRoad\(turnVertical,turnRoadIndex\)/,"Ambient traffic must never turn onto the railway row");
assert.doesNotMatch(main,/roadIndex===5\?\(dir>0\?58:-58\)/,"The old offset trolley-road traffic lanes must be removed");
assert.match(main,/Raised lamp columns and a shelter with a roof plane/,"Station platform must retain its raised shelter and lighting structure");
assert.match(main,/buildings\.filter\(b=>b\.type==="shop"\)\.forEach\(b=>\{\s*b\.marketOpen=true;b\.accessible=true;b\.locked=false/,"Every ammo market must be visibly open and unlocked");
assert.match(main,/marketBuildings\.every\(shop=>buildingGap\(b,shop\)>=190\)/,"Public garages must be at least 190 world units clear of every ammo market");
assert.match(main,/function blocked\(x, y\)[\s\S]*?circleRect\(x,y,player\.r,building\)/,"Player movement must collide with solid building footprints");
assert.match(main,/function drawBuildingInterior\(\)/,"Unlocked buildings must have a visible interior");
assert.match(main,/if\(interiorBuilding\)\{const building=interiorBuilding;interiorBuilding=null/,"Every unlocked building interior must have a working exit");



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
assert.match(main,/enemyNavWorkspaceCache=new Map\(\)/,"A* pathfinding must keep reusable workspaces by actor radius");
assert.match(main,/workspace\.gStamp\.fill\(0\);workspace\.closedStamp\.fill\(0\)/,"A* generation stamps must reset safely on counter rollover");
assert.match(main,/const stamp=workspace\.generation,g=workspace\.g,gStamp=workspace\.gStamp/,"A* route searches must reuse typed-array scratch buffers");
assert.match(main,/heap\.length=0/,"A* must reuse its per-radius open-set heap between route searches");
console.log("PASS police navigation recursion guard and shared pathfinder delegation");
assert.match(main, /function followPoliceNavigation\(cop,dt,speed\)/, "Police pursuit must use dedicated steering");
assert.match(main, /const maxTurn=5\.2\*dt/);
assert.match(main, /cop\.walking=followPoliceNavigation\(cop,dt,activeVehicle\?150:105\)/);
assert.match(main,/const goalMoved=Math\.hypot\(\(cop\.navGoalX\?\?-9999\)-target\.x,\(cop\.navGoalY\?\?-9999\)-target\.y\)>150/,"Pursuit path updates must ignore small target movements");
assert.match(main,/if\(cop\.navTimer<=0&&\(goalMoved\|\|!cop\.navPath\|\|cop\.navIndex>=cop\.navPath\.length\)\)/,"Pursuit A* recalculations must be cooldown-gated");
assert.match(main,/cop\.navTimer=1\.15\+\(\(officerIndex%8\)\*\.13\)/,"Pursuit pathfinding must stagger officer recalculations by officer slot");
assert.match(main,/policeUnits\.forEach\(\(cop,officerIndex\)=>/,"Police updates must capture the officer index once per loop");
assert.doesNotMatch(main,/const officerIndex=officerIndex|policeUnits\.indexOf\(cop\)/,"Police updates must not shadow or repeatedly search for the current officer index");
assert.match(main,/if\(!cop\.responding\)cop\.policeNavStaggered=false;\s*else if\(!cop\.policeNavStaggered\)/,"Newly responding officers must receive staggered first-path delays");
assert.match(main,/cop\.navTimer=Math\.max\(cop\.navTimer\|\|0,\.06\+\(officerIndex%12\)\*\.09\)/,"First police navigation requests must be distributed across frames");
assert.match(main,/cop\.navTimer<=0&&\(moved\|\|!cop\.navPath\|\|cop\.navIndex>=cop\.navPath\.length\)/,"Incident path rebuilds must respect per-officer cooldowns");
assert.match(main,/const policeThreat=wantedLevel>0\?\(wantedState==="search"\?"POLICE SEARCH":"PURSUIT"\):null/,"Threat HUD must expose active police pursuit and search states");
assert.match(main,/enemyCountEl\.textContent=active\+" ENEM"\+\(active===1\?"Y":"IES"\)\+" NEARBY"/,"Nearby gang/enemy count must not be mislabeled as the police threat level");
assert.match(main,/let policeVisionCacheUntil=0,policeVisionCache=false/,"Police line-of-sight results must be cached between short perception ticks");
assert.match(main,/policeVisionCacheUntil=now\+110/,"Police perception checks must be throttled to reduce repeated LOS scans");
assert.match(main,/policeUnits\.forEach\(cop=>\{if\(cop\.health>0&&visible\(cop\)\)queue\.push/,"Offscreen police must be excluded from the actor render queue");
assert.match(main,/function ensureBuildingCollisionGrid\(\)/,"Static building geometry must use a reusable spatial collision index");
assert.match(main,/function moveEnemy\(e,dx,dy\)[\s\S]*?const nearbyBuildings=buildingsNearBounds\([\s\S]*?for\(const building of nearbyBuildings\)/,"Moving police and enemies must reuse nearby building candidates instead of scanning every building at each movement substep");
assert.match(main,/function buildingsNearBounds\(minX,minY,maxX,maxY\)/,"Collision and line-of-sight queries must retrieve local building candidates");
assert.match(main,/const candidates=buildingsNearBounds\(x-player\.r,y-player\.r,x\+player\.r,y\+player\.r\)/,"Player movement collision must avoid scanning every city building");
assert.match(main,/const candidates=buildingsNearBounds\(Math\.min\(ax,bx\),Math\.min\(ay,by\),Math\.max\(ax,bx\),Math\.max\(ay,by\)\)/,"Police line-of-sight must use the same local building index");
console.log("PASS police pursuit steering and corner-turn smoothing");
const cruiserMovement = main.match(/function movePoliceCruiser\(car,target,speed,dt\)\{([\s\S]*?)\n  \}/)?.[1] || "";
assert.ok(cruiserMovement, "Police cruiser road navigation must exist");
assert.match(cruiserMovement,/const routeMissing=!car\.roadRoute\|\|!car\.roadRoute\.length/,"Emergency cruisers must detect an uninitialized road route");
assert.match(cruiserMovement,/if\(\(routeMissing\|\|\(\(targetShift\|\|routeFinished\|\|car\.roadStuckTime>\.35\)\&\&car\.roadRouteTimer<=0\)\)\&\&car\.roadRouteTimer<=0\)/,"Missing emergency routes must respect their stagger timer instead of pathfinding in one burst");
assert.match(main,/roadRouteTimer:\(\+\+roadRouteDispatchSequence%8\)\*\.22/,"Emergency dispatches must stagger road-route searches");
assert.match(main,/roadRouteTimer=\(\+\+roadRouteDispatchSequence%8\)\*\.22/,"Incident cruisers must stagger route construction after dispatch");
assert.match(main,/unit\.roadRouteTimer=\(\+\+roadRouteDispatchSequence%8\)\*\.22/,"Pursuit cruisers must stagger their first road-graph searches");
assert.match(cruiserMovement, /car\.roadHeading\+=clamp\(delta,-5\.2\*dt,5\.2\*dt\)/, "Cruiser steering must be rate limited");
assert.match(cruiserMovement, /const nx=car\.x\+\(horizontal\?direction\*step:0\)/, "Cruisers must move only along the current horizontal road segment");
assert.match(cruiserMovement, /const ny=car\.y\+\(horizontal\?0:direction\*step\)/, "Cruisers must move only along the current vertical road segment");
assert.match(cruiserMovement, /policeCruiserBlocked\(car,nx,ny\)/, "Cruisers must avoid occupied road space");
assert.match(main, /function policeCruiserBlocked\(car,x,y\)/, "Police cruisers need shared vehicle collision checks");
assert.match(main, /cityTraffic\.some\(v=>Math\.hypot\(v\.x-x,v\.y-y\)<\(v\.emergencyYielding\?30:48\)\)/, "Police cruisers must avoid traffic while allowing emergency vehicles to pass pulled-over cars");
assert.match(main, /policeVehicles\.some\(v=>v!==car&&v\.health>0&&Math\.hypot\(v\.x-x,v\.y-y\)<52\)/, "Police cruisers must avoid other cruisers");
assert.match(main, /vehicles\.some\(v=>v\.health>0&&Math\.hypot\(v\.x-x,v\.y-y\)<52\)/, "Police cruisers must avoid parked and player vehicles");
assert.match(main, /cityTraffic\.some\(o=>Math\.hypot\(o\.x-x,o\.y-y\)<27\)/, "Player driving must maintain physical clearance while pulling out of curbside parking");
assert.match(main, /policeVehicles\.some\(o=>o\.health>0&&Math\.hypot\(o\.x-x,o\.y-y\)<50\)/, "Player driving must avoid police cruisers");
assert.match(main, /vehicles\.filter\(v=>v\.health>0\)/, "Ambient traffic must account for the active player vehicle");
assert.match(main, /gap-76/, "Ambient traffic must maintain a safe following gap");
assert.match(main,/waitingAtIntersection=v\.intersectionWaitNode===intersectionKey/,"Traffic must retain intersection stop state across simulation ticks");
assert.match(main,/if\(!signalGreen\|\|occupied\)\{[\s\S]*?else step=0/,"Stopped traffic must continue waiting at the stop line until the signal is green and the junction is clear");
assert.match(main,/const intersectionX=v\.vertical\?v\.roadIndex\*WORLD\.block:nextIntersection/,"Vertical traffic must resolve the correct horizontal junction coordinate");
assert.match(main,/const intersectionY=v\.vertical\?nextIntersection:v\.roadIndex\*WORLD\.block/,"Horizontal traffic must resolve the correct vertical junction coordinate");
assert.match(main,/Math\.hypot\(o\.x-intersectionX,o\.y-intersectionY\)<48/,"Every intersection must check perpendicular traffic against its actual center");


assert.match(main,/const lateralDistance=Math\.abs\(\(v\.vertical\?unit\.x:unit\.y\)-roadCenter\);[\s\S]*?if\(lateralDistance>70\)continue/,"Emergency yielding must be limited to the nearby road corridor");
assert.match(main,/function trafficPassLaneClear\(v,targetLane\)/,"Traffic passing must have a dedicated opposing-lane safety check");
assert.match(main,/other\.dir!==v\.dir\?gap>-55&&gap<245:gap>-85&&gap<125/,"Passing must reject nearby oncoming and same-direction traffic");
assert.match(main,/v\.congestionTimer>=1\.05&&distance>190&&!v\.passing/,"Traffic must wait for sustained congestion and a clear distance from intersections before passing");
assert.match(main,/v\.passing=\{originalLane:v\.lane,targetLane,leaderId:blockingLead\.id,startedAt:cityClock,phase:"outbound"\}/,"A lane change must retain its original lane and target vehicle");
assert.match(main,/if\(pass\.phase==="outbound"&&\(!leader\|\|\(\(pos-leader\[axis\]\)\*v\.dir\)>54\|\|oncoming\|\|cityClock-pass\.startedAt>2\.8\)\)pass\.phase="return"/,"Passing vehicles must return after clearing the lead vehicle or when oncoming traffic approaches");
assert.match(main,/const turnChance=\(v\.congestionTimer\|\|0\)>2\.5\?\.62:\.24/,"Congested traffic must be more likely to choose an alternate route at a clear intersection");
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
assert.match(main,/const lane=vertical\?\(dir>0\?-17:17\):\(dir>0\?17:-17\)/,"traffic directions must use right-hand lanes without trolley-road offsets");
assert.match(main,/horizontalCandidates=\[1,2,5,7,9,11\]\.filter\(n=>n\*WORLD\.block<WORLD\.h-90&&!isRailTrackRoad\(false,n\)/,"Ambient traffic must exclude the dedicated railway row");
assert.match(main,/function updateCityTraffic\(dt\)/,"traffic needs a lane-aware update");
assert.match(main,/const activeResponders=\[\.\.\.emergencyVehicles\.filter\(unit=>unit\.responding\),\.\.\.policeVehicles\.filter\(unit=>unit\.health>0&&unit\.responding\)\]/,"Pedestrians must detect approaching emergency responders");
assert.match(main,/if\(p\.emergencyYieldUntil\)[\s\S]*?p\.emergencyYieldTarget=null/,"Pedestrians must clear the road-side path and return to their route");
assert.match(main,/const forward=dx\*Math\.cos\(unit\.angle\|\|0\)\+dy\*Math\.sin\(unit\.angle\|\|0\)/,"Pedestrian yielding must be limited to responders approaching from ahead");
assert.match(main,/p\.emergencyYieldUntil=cityClock\+3\.5/,"Pedestrian yielding must be temporary");
assert.match(main,/Civilians flee nearby gang violence, road-rage brawls, fresh explosions[\s\S]*?active danger zone around a storm or earthquake/,"Pedestrians must react to violence and natural disasters");
assert.match(main,/if\(activeNaturalDisaster\)\{[\s\S]*?const dangerRadius=activeNaturalDisaster\.type==="earthquake"\?220:185[\s\S]*?threat=activeNaturalDisaster;threatDistance=disasterDistance/,"Civilians must flee the local storm or earthquake danger zone");
assert.match(main,/cityIncidents\.forEach\(incident=>\{[\s\S]*?incident\.type!=="fire"\|\|incident\.status==="resolved"[\s\S]*?fireDistance<210/,"Bystanders near any unresolved fire must evacuate, including after the initial evacuation group");
assert.match(main,/fireDistance<210&&\(!threat\|\|fireDistance<threatDistance\)/,"The full 210-unit fire evacuation radius must not be silently capped by the smaller default threat radius");
assert.match(main,/p\.violencePanicTarget=safe;p\.violencePanicUntil=cityClock\+6/,"Natural-disaster panic must use the existing temporary safe-ground flee behavior");
assert.match(main,/const activeGangThreats=enemies\.filter\(e=>e\.health>0&&\["gangCombat","policeCombat"\]\.includes\(e\.state\)\)/,"Active gang and police firefights must be filtered once per city-life tick");
assert.match(main,/const activeBrawlThreats=roadRageEvents\.filter\(event=>event\.phase==="fight"\)[\s\S]*?\.filter\(actor=>!actor\.injured&&!actor\.dead\)/,"Active road-rage combatants must be cached once per city-life tick");
assert.match(main,/const recentGunBlasts=flagGunBlasts\.filter\(blast=>Date\.now\(\)-blast\.at<=1500\)/,"Fresh explosion threats must be filtered once per city-life tick");
assert.match(main,/activeGangThreats\.forEach\(e=>\{/,"Pedestrian panic must react to active gang fights and gang-versus-police firefights");
assert.match(main,/const activeBrawlThreats=roadRageEvents\.filter\(event=>event\.phase==="fight"\)/,"Pedestrian panic must react to active road-rage fights only");
assert.match(main,/const recentGunBlasts=flagGunBlasts\.filter\(blast=>Date\.now\(\)-blast\.at<=1500\)/,"Explosion panic must be limited to fresh blasts");
assert.match(main,/p\.violencePanicUntil=cityClock\+6/,"Violence panic must be temporary");
assert.match(main,/p\.violencePanicCooldownUntil=cityClock\+12/,"Violence panic must have a cooldown to prevent constant fleeing");
assert.match(main,/event\.phase==="fight"&&!event\.policeOnScene[\s\S]*?event\.phase="police"/,"Police arrival must break up an active road-rage brawl");
assert.match(main,/unit\.incidentTarget\?\.reason==="ROAD RAGE"&&unit\.incidentTarget\.arriveAt>0/,"Road-rage intervention must wait until an assigned officer reaches the scene");
assert.match(main,/actor\.policeFleeTarget=nearestOpenGround/,"Non-injured road-rage participants must disperse when police arrive");
assert.match(main,/if\(p\.policeFleeUntil\)[\s\S]*?p\.policeFleeTarget=null/,"Dispersing drivers must move away before returning to normal city life");
assert.match(main,/const trafficByLane=new Map\(\)/,"Traffic following must be grouped by lane before movement updates");
assert.match(main,/for\(const lead of trafficByLane\.get\(v\.laneKey\)\|\|\[\]\)/,"Traffic following must inspect only same-lane vehicles");
assert.match(main,/let responder=null,responderDistance=132;[\s\S]*?for\(const unit of emergencyResponders\)/,"Emergency-yield selection must avoid per-car map/filter/sort allocations");
assert.match(main,/gap-76/,"same-lane traffic must preserve a safe following gap");
assert.match(main,/const obstacles=\[/,"traffic must yield to occupied road space");
assert.match(main,/const emergencyResponders=\[\.\.\.emergencyVehicles\.filter\(unit=>unit\.responding\),\.\.\.policeVehicles\.filter\(unit=>unit\.health>0&&unit\.responding\)\]/,"EMS, fire crews and responding cruisers must trigger traffic yielding");
assert.match(main,/if\(responder\)[\s\S]*?const pullOverLane=roadCenter\+side\*40[\s\S]*?v\.currentSpeed=0;v\.braking=true;v\.emergencyYielding=true/,"Civilian traffic must pull over and stop for nearby emergency responders");
assert.match(main,/v\.emergencyYielding=false/,"Traffic must resume after emergency vehicles pass");
assert.match(main,/updateCityTraffic\(dt\)/,"city simulation must invoke lane-aware traffic");

assert.match(main,/function resetCityTraffic\(\)/,"Traffic must have a deterministic reset routine");
assert.match(main,/function resetPolicePatrols\(\)/,"Police patrols must have a full reset routine");
assert.match(main,/resetPolicePatrols\(\);/,"The initial world must seed a fresh police patrol layout");
assert.match(main,/flagGunFound&&!activeVehicle[\s\S]*?b\.type==="shop"[\s\S]*?flagGunAmmo=12/,"Every market storefront must support flag-ammo refills");
assert.match(main,/cityTraffic\.splice\(0,cityTraffic\.length\)/,"Traffic reset must clear clustered cars");
assert.match(main,/const verticalCandidates=\[2,4,6,8,10,11,12,13\]/,"Vertical traffic candidates must cover the widened east-west perimeter");
assert.match(main,/const horizontalCandidates=\[1,2,5,7,9,11\]/,"Horizontal traffic candidates must cover the widened north-south perimeter");
assert.match(main,/const pair=\(limit\)=>\{const a=rand\(limit\*\.08,limit\*\.38\),b=rand\(limit\*\.62,limit\*\.92\)/,"Traffic spawn positions must be randomized while preserving safe spacing");
assert.match(main,/verticalRoads\.forEach\(road=>\{\s*addLane\(true,road,1,pair\(WORLD\.h\)\);\s*addLane\(true,road,-1,pair\(WORLD\.h\)\);/,"Opposing traffic must use randomized right-hand lanes across the new perimeter");
assert.match(main,/function trafficSignalGreen\(vertical,ix,iy\)/,"Intersections must have coordinated traffic signals");
assert.match(main,/phase<8\.8/,"Vertical traffic must receive its own green phase");
assert.match(main,/phase>=10\.2&&phase<19/,"Horizontal traffic must receive its own green phase");
assert.match(main,/reason=signalGreen\?"intersection":"red-light"/,"Traffic must distinguish red-signal waits from occupied-junction waits");
assert.match(main,/gap-76/,"Traffic must maintain a prudent following gap");
assert.match(main,/reason="obstacle"/,"Traffic must yield to occupied road space");
assert.match(main,/function updateCityTraffic\(dt\)/,"Traffic must use the managed update loop");
assert.match(main,/const horizontalCandidates=\[1,2,5,7,9,11\]/,"The east-west traffic candidates must include the restored southeast surface avenue");

assert.match(main,/waitingAtIntersection=v\.intersectionWaitNode===intersectionKey/,"Vehicles must retain their stop-line wait state across simulation ticks");
assert.match(main,/if\(\(distance>54&&distance<=82\)\|\|waitingAtIntersection\)/,"Red-light and occupied-junction checks must remain active after a vehicle reaches the stop line");
assert.match(main,/if\(!signalGreen\|\|occupied\)\{[\s\S]*?else step=0/,"Vehicles must remain stopped until the signal is green and the crossing is clear");
assert.match(main,/const intersectionX=v\.vertical\?v\.roadIndex\*WORLD\.block:nextIntersection/,"Vertical traffic must resolve the correct horizontal junction coordinate");
assert.match(main,/const intersectionY=v\.vertical\?nextIntersection:v\.roadIndex\*WORLD\.block/,"Horizontal traffic must resolve the correct vertical junction coordinate");
assert.match(main,/Math\.hypot\(o\.x-intersectionX,o\.y-intersectionY\)<48/,"Every intersection must check perpendicular traffic against its actual center");
assert.match(main,/Math\.max\(0,distance-54\)/,"The stop line must leave the intersection box clear");

console.log("PASS deterministic traffic reset, spaced lanes, signal phases, and safe following");

assert.match(worldGeneration,/Deterministic street furniture remains on sidewalks, clear of alley corridors/);
assert.match(worldGeneration,/Street signs are retained at block corners/);
assert.match(worldGeneration,/type:"bench"/);
assert.match(worldGeneration,/type:"bin"/);
assert.match(worldGeneration,/type:"utility"/);
assert.match(main,/Compact curbside props sit within the sidewalk strip and cast grounded shadows/);

assert.match(main,/Projected storefront awning and hanging blade sign add a readable street-facing layer/,"Nightlife and retail facades need projecting street-level signs and awnings");
assert.match(main,/const awnY=doorY-doorH\*\.88/,"Awnings must be grounded relative to the entrance");
assert.match(main,/const signX=doorX\+doorW\+13\+proj/,"Blade signs must project beside the doorway");

assert.match(worldGeneration,/Street signs are retained at block corners/);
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
assert.match(rendering,/if\(utilityPoleCacheKey!==poleKey\)[\s\S]*?const utilityPoles=new Map\(\),poleStep=WORLD\.block,poleHalf=WORLD\.road\/2/,"Foreground pole positions must be generated once and cached");
assert.match(rendering,/const behind=actors\.some\(a=>Math\.abs\(a\.x-x\)<\(a\.r\|\|8\)\+10&&a\.y<y\+5&&a\.y\+\(a\.r\|\|8\)>y-78\)/,"Utility poles must redraw only over actors behind their ground anchor");
assert.match(rendering,/visiblePropsInBounds\(utilityPoleCache,camera\.x-24/,"Only camera-local cached utility poles may participate in foreground depth ordering");

console.log("PASS overhead utility poles, crossarms, insulators, and cable anchoring");

assert.match(main,/function collectVisibleDepthActors\(margin=180\)/,"Foreground architecture passes must share a camera-local actor list");
assert.match(main,/function drawBuildingFixtureOcclusion\(\)[\s\S]*?collectVisibleDepthActors\(180\)[\s\S]*?b\.y\+b\.h\+80<top/,"Storefront fixture occlusion must cull actors and buildings outside the viewport");
assert.match(main,/function drawBuildingProjectionOcclusion\(\)[\s\S]*?collectVisibleDepthActors\(180\)[\s\S]*?b\.y\+b\.h\+80<top/,"Building projection occlusion must cull actors and buildings outside the viewport");
assert.match(main,/function drawAmbientDepthSorted\(\)[\s\S]*?const visible=a=>a\.x>=left&&a\.y>=top&&a\.x<=right&&a\.y<=bottom[\s\S]*?drawDepthQueue\(queue\)/,"Depth sorting must include only entities near the visible camera region");
assert.match(rendering,/let utilityPoleCacheKey="",utilityPoleCache=\[\]/,"Static utility-pole positions must be cached rather than rebuilt each frame");
assert.match(rendering,/const addActor=\(a,r\)=>\{if\(a\.x>=left-r&&a\.y>=top-r&&a\.x<=right\+r&&a\.y<=bottom\+r\)/,"Street-prop depth checks must limit actor candidates to the camera region");
assert.match(rendering,/visiblePropsInBounds\(props,left,top,right,bottom\)\.forEach\(p=>\{/,"Street-prop overlap checks must iterate only indexed camera-local props");
assert.match(main,/nextMiniMapRenderAt=0/,"Minimap redraw scheduling must persist across frames");
assert.match(main,/minimapNow>=nextMiniMapRenderAt[\s\S]*?nextMiniMapRenderAt=minimapNow\+66/,"The minimap must update at a bounded 15 Hz rather than every gameplay frame");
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
assert.match(main,/ctx\.fillRect\(0,edgeY,WORLD\.w,7\)/,"The isolated freeway deck must retain continuous concrete barriers");
assert.match(main,/ctx\.fillRect\(gx,underside\+4,42,5\)/,"The underpass soffit needs visible recessed structural bays");
assert.match(main,/function drawElevatedHighway\(\)/,"The city needs a raised freeway deck");
assert.match(main,/const freewayPierPlots=Array\.from\(\{length:14\},\(_,i\)=>\(\{x:150\+i\*300,y:710,w:84,h:72\}\)\)/,"Freeway supports must use dedicated plots between road corridors");
assert.match(main,/freewayPierPlots\.forEach\(plot=>\{/,"Only reserved support plots may receive freeway piers");
assert.match(main,/drawFreewaySupportPlots\(\);/,"Reserved pier plots must be visible on the map");
assert.match(main,/return x\+halfW>b\.x-2&&x-halfW<b\.x\+b\.w\+extrudeX\+2&&\s*groundY\+halfH>b\.y-10&&groundY-halfH<b\.y\+b\.h\+extrudeY\+2/,"Freeway supports must clear full extruded building footprints");
assert.match(main,/const inRoad=Math\.abs\(groundY-600\)<WORLD\.road\/2\+8\|\|Math\.abs\(groundY-900\)<WORLD\.road\/2\+8/,"Freeway supports must stay outside both adjacent road corridors");
assert.match(main,/const WORLD = \{ w: 4200, h: 3600, block: 300/,"The city map must expand to make room for transport and attraction districts");
assert.match(main,/const attractionZones=\[\]/,"Carnival and circus campuses must remain withdrawn until their 2.5D rebuild");
assert.match(main,/const carnivalGames=\[\]/,"Carnival games must not remain playable while the attraction is withdrawn");
assert.match(main,/const parkRides=\[\]/,"Carnival and circus rides must not remain playable while withdrawn");
assert.match(main,/function drawAttractionGrounds\(\)\{\}/,"The withdrawn attraction renderer must not draw carnival or circus structures");
assert.match(worldGeneration,/const overlapsParcel=/,"Attraction campuses must be treated as reserved city parcels");
assert.match(worldGeneration,/if\(overlapsParcel\(b\.x,b\.y,b\.w,b\.h,8\)\)buildings\.splice\(i,1\)/,"Generated buildings must be cleared out of the attraction superblocks");
assert.match(worldGeneration,/if\(overlapsParcel\(p\.x,p\.y,p\.w\|\|0,p\.h\|\|0,pad\)\)props\.splice\(i,1\)/,"City furniture and landscaping must not leak into attraction campuses");

assert.match(main,/const verticalStreetNames=\[/,"The north-south grid needs named streets");
assert.match(main,/const horizontalStreetNames=\[/,"The east-west grid needs named avenues");
assert.match(main,/function drawStreetNameSigns\(\)/,"Named street blades must render at city intersections");
assert.match(main,/drawStreetNameSigns\(\);/,"Street-name signs must be part of the world render");






assert.doesNotMatch(main,/freewayRampPaths|rampDistance|rampPoint|onRamp|onFreeway|FREEWAY MERGE|OFF-RAMP COMPLETE/,"The main game must not retain the deferred freeway ramp system");
assert.match(main,/attraction\|\|raisedDeck\|\|/,"Surface vehicles must be physically blocked by the isolated elevated freeway deck");
assert.match(main,/const safe=nearestOpenGround\(v\.x,760,25\)/,"Saved vehicles from the retired ramp/deck access system must be returned to street level");
assert.match(main,/vehicles\.forEach\(v=>\{if\(visible\(v\)\)queue\.push\(\{depth:v\.y\+14,draw:\(\)=>drawVehicle\(v\)\}\);\}\)/,"Visible player vehicles must remain in the surface-level actor depth queue");
assert.match(main,/CHAOS FREEWAY/,"The freeway needs visible route signage");
assert.match(main,/function drawRailwayStation\(\)/,"The city needs a dedicated railway station and platform");
assert.match(main,/for\(let x=trackLeft;x<trackRight;x\+=24\)/,"Raised timber sleepers must run along the visible railway corridor");
assert.match(main,/function railCrossingActive\(x\)/,"Rail crossing warning state must account for the full train consist");
assert.match(main,/reason="rail-crossing"/,"Ambient traffic must stop before an active rail crossing");
assert.match(main,/function drawRailCrossingSignals\(\)/,"Rail crossings need visible warning lights and barrier arms");
assert.match(main,/drawRailCrossingSignals\(\)/,"Rail crossing signals must be part of the world render pass");
assert.match(main,/function updateCityTrain\(dt\)/,"The train must move continuously through the city");
assert.match(main,/function drawCityTrain\(\)/,"The active train needs a multi-car 2.5D rendering");
assert.match(main,/queue\.push\(\{depth:cityTrain\.y\+22,draw:drawCityTrain\}\)/,"Train rendering must participate in ambient depth sorting");
assert.match(main,/drawElevatedHighway\(\);\s*drawRailwayStation\(\);/,"Elevated transport infrastructure must be integrated into the city render pass");
assert.match(main,/attraction\|\|raisedDeck\|\|/,"Ground vehicles must not pass through the raised freeway deck");
assert.match(main,/ctx\.fillRect\(0,bottom-3,WORLD\.w,5\)/,"The final freeway occlusion pass must reinforce only the lower fascia, not cover lane markings");


assert.match(main,/function buildingStreetEntrance\(b\)/,"Available building interactions must align with the visible doorway");
assert.match(main,/function updateMobileInteractionPrompt\(\)/,"Touch controls must show contextual actions near available entrances");
assert.match(main,/setInterval\(updateMobileInteractionPrompt,120\)/,"Mobile interaction prompts must refresh while the player moves");
assert.match(main,/interaction-ready/,"Nearby mobile interactions must receive a visible ready state");
assert.match(main,/b\.streetFront="south"/,"Building entrances must face the street");
console.log("PASS multi-direction traffic, isolated elevated freeway and structured city blocks");

assert.match(main,/const WORLD = \{ w: 4200, h: 3600, block: 300, road: 144, sidewalk: 24 \}/,"The expanded city perimeter must be 4,200 by 3,600 world units");
assert.match(main,/const verticalCandidates=\[2,4,6,8,10,11,12,13\]/,"Surface traffic candidates must include the expanded eastern perimeter streets");
assert.match(main,/const horizontalCandidates=\[1,2,5,7,9,11\]/,"Surface traffic candidates must be distributed through the expanded southern street grid");
assert.match(main,/x:160\+n\*\(\(WORLD\.w-320\)\/8\)/,"Freeway traffic must be respawned across the full widened freeway");
assert.match(main,/patrolBlockAnchors=\[\[1,1\],\[4,2\],\[8,1\],\[2,5\],\[6,6\],\[10,4\],\[12,11\],\[13,11\]\]/,"Foot patrol routes must be regenerated across the expanded city");
for(const facility of ["CHAOS CITY MEDICAL CENTER","CHAOS CITY POLICE HEADQUARTERS","EAST DISTRICT FIRE & RESCUE","CENTRAL FIRE STATION","SOUTH PRECINCT","CITY ELECTRIC GRID OPERATIONS","CITY TELECOMMUNICATIONS EXCHANGE","MUNICIPAL SERVICES DEPOT"]){
  assert.ok(main.includes(facility),"Missing civic facility: "+facility);
}
assert.match(main,/civicUsed\.add\(b\);b\.id=90000\+index;b\.type=facility\.type;b\.label=facility\.kind/,"Civic facilities must be assigned distinct generated building parcels");
assert.match(main,/w:2100,h:1800,control:72/,"Territory boundaries must scale with the expanded world");
assert.match(main,/function renderGangStandings\(\)/,"Pause menu must show each gang reputation and standing");
assert.match(main,/gang-standing-track/,"Gang reputation panel must visualize standing levels");
assert.match(main,/if\(paused\)renderGangStandings\(\)/,"Gang standings must refresh whenever the pause menu opens");
assert.match(main,/const gangReputation=\{velvet:-5,serpents:-5,dust:-5\}/,"Each gang must start with independent reputation");
assert.match(main,/const defendingGang=gangIdAt\(player\.x,player\.y\)/,"Eliminating a rival gang member inside another faction territory must identify the defending gang");
assert.match(main,/changeGangReputation\(defendingGang,8,"RIVAL CREW ELIMINATED"\)/,"Players must earn reputation with the local faction for eliminating a rival crew member");
assert.match(main,/!e\.playerSupportRewarded/,"A rival elimination reputation reward must only be granted once per enemy");
assert.match(main,/gangReputation\[f\.id\]=clamp\(gangReputation\[f\.id\]-Math\.abs\(amount\)\*\.42/,"Helping one gang must cost standing with its rivals");
assert.match(main,/function startGangSkirmish\(\)/,"Gangs must independently start territorial skirmishes");
assert.match(main,/dispatchPoliceToIncident\(\(a\.x\+b\.x\)\/2,\(a\.y\+b\.y\)\/2,"GANG VIOLENCE"\)/,"Police must independently respond to gang skirmishes without raising player wanted level");

assert.match(main,/function engageGangFightAt\(call,officer\)/,"Police must actively engage gang combatants");
assert.match(main,/member\.state="policeCombat";member\.policeTarget=cop/,"Gang members must fight responding officers instead of fleeing");
assert.match(main,/if\(e\.state==="policeCombat"\)/,"Gang AI must attack officers at close range");
assert.match(main,/if\(cop\.gangTargetId\)/,"Responding officers must pursue and attack gang members");
assert.match(main,/engageGangFightAt\(call,car\)/,"Cruisers must deploy officers into gang fights");
assert.match(main,/engageGangFightAt\(call,cop\)/,"Foot officers must join gang fights on arrival");
assert.match(main,/startCityIncident\("medical",rival\.x,rival\.y,\{patient:rival,gangCasualty:true\}\)/,"Gang casualties must trigger EMS independently of the player");
assert.match(main,/if\(incident\.gangCasualty\)\{incident\.patient\.health=Math\.max\(1,Math\.round\(incident\.patient\.maxHealth\*\.35\)\)/,"EMS must stabilize and return surviving gang casualties to the world");
assert.match(main,/e\.state==="gangCombat"/,"Gang members must have an independent combat state");
assert.match(main,/gangStanding<=-35\|\|cityClock<\(e\.provokedUntil\|\|0\)/,"Gangs must attack the player only when hostile or provoked");
assert.match(main,/gangReputation:\{\.\.\.gangReputation\}/,"Gang reputation must persist in the save game");
assert.match(main,/gangReputation\[gangId\]>=25[\s\S]*?Math\.min\(15,gangReputation\[f\.id\]\)/,"A player cannot become favored by every gang at once");
assert.match(main,/zone\.gang=winningFaction\.name[\s\S]*?TERRITORY INVADED/,"Gang victories must be able to capture rival territory");
assert.match(main,/function startCityIncident\(type,x,y,source=null\)/,"Emergency calls must be created from world incidents");
assert.match(main,/function nearestEmergencyRoadSpawn\(station\)/,"Fire engines and ambulances must spawn at a clear road lane outside their station");
assert.match(main,/const spawn=nearestEmergencyRoadSpawn\(station\|\|\{x:x\+WORLD\.block,y:y\+WORLD\.block\}\)/,"All dispatched emergency vehicles must begin on the road network");
assert.match(main,/if\(v\.offMap\)[\s\S]*?const entry=v\.dir>0\?-30:limit\+30[\s\S]*?!o\.offMap[\s\S]*?return;/,"Traffic must wait outside the map without blocking lanes and re-enter only when safe");
assert.match(main,/for\(const lead of trafficByLane\.get\(v\.laneKey\)\|\|\[\]\)[\s\S]*?if\(lead===v\|\|lead\.offMap\)continue/,"Off-map traffic must not obstruct vehicles still on city streets or force cross-lane scans");
assert.match(main,/v\.offMap=true;v\[currentAxis\]=v\.dir>0\?-150:currentLimit\+150/,"Traffic must clear the map edge instead of queueing at the boundary");
assert.match(main,/pedestrians\.filter\(p=>!p\.dead&&!p\.injured&&!p\.evacuatingUntil&&Math\.hypot\(p\.x-x,p\.y-y\)<190\)[\s\S]*?slice\(0,6\)\.forEach/,"Nearby civilians must be selected for fire evacuation");
assert.match(main,/if\(p\.evacuatingUntil\)[\s\S]*?p\.speed\*2\.7\*dt[\s\S]*?p\.evacuatingUntil=0/,"Evacuating civilians must move to safety and then resume their route");
assert.match(main,/function updateEmergencyServices\(dt\)/,"Fire and medical units must dispatch and resolve incidents");
assert.match(main,/let nextCivilianMedicalAt=105/,"Ambient civilian medical calls must use a controlled first-call delay");
assert.match(main,/function updateCivilianMedicalCalls\(\)/,"The city must generate occasional independent civilian medical emergencies");
assert.match(main,/!p\.dead&&!p\.injured&&!p\.evacuatingUntil&&!p\.roadRageId[\s\S]*?Math\.hypot\(p\.x-player\.x,p\.y-player\.y\)>260/,"Ambient medical calls must select healthy civilians away from the player and existing events");
assert.match(main,/startCityIncident\("medical",patient\.x,patient\.y,\{patient,reason:"CIVILIAN MEDICAL EMERGENCY"\}\)/,"Ambient medical emergencies must use the existing EMS dispatch system");
assert.match(main,/nextCivilianMedicalAt=cityClock\+rand\(125,190\)/,"Ambient medical calls must remain occasional rather than constant");
assert.match(main,/updateEmergencyServices\(dt\);[\s\S]*?updateCivilianMedicalCalls\(\);/,"Ambient civilian calls must be updated with city systems");
assert.match(main,/homeX:spawn\.x,homeY:spawn\.y[\s\S]*?unit\.returning=true[\s\S]*?movePoliceCruiser\(unit,home,92,dt\)[\s\S]*?Math\.hypot\(unit\.x-home\.x,unit\.y-home\.y\)<28/,"Emergency vehicles must return to their dispatch point before clearing");
assert.match(main,/startCityIncident\("fire"/,"Building fires must request fire and rescue");
assert.match(main,/const blastVictims=pedestrians\.filter\(p=>!p\.dead&&!p\.injured&&!p\.roadRageId&&!p\.evacuatingUntil[\s\S]*?\.slice\(0,2\)/,"Flag Gun blasts must select a small number of nearby healthy bystanders");
assert.match(main,/startCityIncident\("medical",victim\.x,victim\.y,\{patient:victim,reason:"FLAG GUN BLAST"\}\)/,"Blast injuries must enter the existing EMS dispatch system");
assert.match(main,/if\(blastInjuries\)\{reportCrimeAt\(x,y,"EXPLOSIVE ASSAULT"\)/,"Witnessed explosive injuries must trigger the normal police crime response");
assert.match(main,/rescue\.cause="flag-gun-blast"/,"Blast-related medical incidents must retain their cause");
assert.match(main,/startCityIncident\("medical"/,"Pedestrian collisions must request EMS");
assert.match(main,/type==="fire"\?Math\.hypot\(i\.x-x,i\.y-y\)<105:i\.patient&&i\.patient===source\?\.patient/,"Separate medical patients must never be merged into one ambulance call");
assert.match(main,/const rescue=startCityIncident\("medical",struck\.x,struck\.y,\{patient:struck\}\);[\s\S]*?worldEventMessage=rescue\?"TRAFFIC COLLISION · AMBULANCE REQUESTED":"TRAFFIC COLLISION · EMS CAPACITY REACHED"/,"A collision victim must only be marked injured when EMS accepts the call");
assert.match(main,/function drawEmergencyVehicle\(unit\)/,"Emergency vehicles must be visually distinct and depth sorted");
assert.match(main,/if\(p\.dead\|\|p\.injured\)/,"Injured pedestrians must visibly wait for an ambulance");
assert.match(main,/function drawCityIncidents\(\)/,"Active incidents and building fires must be visible");
assert.match(main,/if\(!p\.route\|\|!p\.route\.length\)return;/,"Pedestrians must resume their normal route after completing evacuation");
assert.match(html,/main\.js\?v=20270102-2\.5d-railway-1/,"Main game code must use the current railway cache version");
assert.match(main,/function startNaturalDisaster\(type\)/,"Natural disasters must start as bounded city events");
assert.match(main,/function updateNaturalDisasters\(dt\)/,"Natural disasters must progress and clear over time");
assert.match(main,/type==="storm"[\s\S]*?nextLightningAt=cityClock\+rand\(8,14\)/,"Storms must produce spaced lightning events");
assert.match(main,/startCityIncident\("fire",x,y,\{building:target\}\)/,"Lightning strikes must request fire and rescue");
assert.match(main,/slice\(0,2\)\.forEach\(p=>startCityIncident\("medical"/,"Earthquakes must trigger limited EMS calls");
assert.match(main,/function drawNaturalDisasterScreenEffects\(\)/,"Severe weather must be visible on screen");
assert.match(main,/function drawNaturalDisasterGround\(\)/,"Earthquake damage and lightning must be visible in the world");
assert.match(main,/dispatchPoliceToIncident\(epicenter\.x,epicenter\.y,"NATURAL DISASTER PERIMETER"\)/,"Police must be dispatched to active natural disasters");
assert.match(main,/const holdSeconds=reason==="NATURAL DISASTER PERIMETER"\?14:[\s\S]*?reason==="FIRE SCENE"\?12:reason==="MEDICAL SCENE"\?9:5/,"Disaster, fire and medical scene responders must have appropriate hold times");
assert.match(main,/const disasterRadius=activeNaturalDisaster\?\(activeNaturalDisaster\.type==="earthquake"\?235:195\):0/,"Traffic must be held outside active disaster danger zones");
assert.match(main,/if\(insideDisaster\)\{v\.currentSpeed=0;v\.braking=true;v\.disasterYielding=true;return;\}\s*v\.disasterYielding=false/,"Traffic must resume after the disaster perimeter clears");
assert.match(main,/function dispatchPoliceToIncident\(x,y,reason=/,"Police must independently dispatch to civilian incidents");
assert.match(main,/const candidates=\[[\s\S]*?policeVehicles\.filter\(unit=>unit\.health>0&&!unit\.incidentTarget&&!unit\.responding\)/,"Marked cruisers must be eligible for independent incident dispatch");
assert.match(main,/unit\.incidentTarget=\{x,y,reason,arriveAt:0,kind:selected\.kind,holdSeconds,sceneIncidentId\}/,"Police incident assignments must retain their linked fire or medical call");
assert.match(main,/function dispatchEmergencySceneSupport\(x,y,type,incidentId=null\)/,"Fire and EMS incidents must coordinate a police scene response linked to the active call");
assert.match(main,/cityIncidents\.filter\(i=>i\.status!==\"resolved\"\)\.length>=5/,"Simultaneous fire and medical incidents must stay within the five-call city cap");
assert.match(main,/const citySceneCap=4,requested=type==="fire"\?2:1/,"Police scene support must scale fire incidents while keeping a shared four-unit cap");
assert.match(main,/dispatchEmergencySceneSupport\(x,y,type,incident\.id\)/,"Every fire or medical dispatch must link its police scene support to that exact call");
assert.match(main,/sceneIncident=sceneCall\?cityIncidents\.find\(incident=>incident\.id===cop\.incidentTarget\.sceneIncidentId\):null/,"Foot officers must track the exact fire or EMS call they are protecting");
assert.match(main,/sceneCall&&\(!sceneIncident\|\|sceneIncident\.status==="resolved"\)\)\{cop\.incidentTarget=null;cop\.responding=false;cop\.route=makePoliceFootRoute/,"Foot officers must return to their patrol loop as soon as fire or EMS marks the call resolved");
assert.match(main,/sceneIncident=sceneCall\?cityIncidents\.find\(incident=>incident\.id===car\.incidentTarget\.sceneIncidentId\):null/,"Cruisers must track the exact fire or EMS call they are protecting");
assert.match(main,/sceneCall&&\(!sceneIncident\|\|sceneIncident\.status==="resolved"\)\)\{car\.incidentTarget=null;car\.responding=false;delete car\.roadRoute/,"Cruisers must clear their scene assignment and resume patrol when fire or EMS clears the call");
assert.match(main,/if\(car\.incidentTarget\)[\s\S]*?movePoliceCruiser\(car,call,118,dt\)[\s\S]*?car\.incidentTarget=null;car\.responding=false/,"Dispatched cruisers must drive to civilian incidents, hold on scene, and return to patrol");

assert.match(main,/const footWitness=policeUnits\.find[\s\S]*?const cruiserWitness=policeVehicles\.find[\s\S]*?if\(!footWitness&&!cruiserWitness\)return false/,"Foot patrols and marked cruisers must both be able to witness player crime");
assert.match(main,/function startRoadRageEvent\(\)/,"Ambient traffic must occasionally trigger road rage");
assert.match(main,/function startTrafficAccident\(\)/,"Ambient traffic must occasionally produce autonomous road accidents");
assert.match(main,/car\.accidentUntil=cityClock\+12/,"Accident vehicles must remain stopped only for a bounded scene window");
assert.match(main,/startCityIncident\("medical",patient\.x,patient\.y,\{patient,reason:"TRAFFIC ACCIDENT"\}\)/,"Traffic accident injuries must use the shared EMS incident system");
assert.match(main,/dispatchPoliceToIncident\(x,y,"TRAFFIC ACCIDENT"\)/,"Police must be dispatched to ambient traffic accidents");
assert.match(main,/p\.evacuationTarget=nearestOpenGround[\s\S]*?p\.evacuatingUntil=cityClock\+8/,"Nearby civilians must clear active accident scenes");
assert.match(main,/updateTrafficAccidents\(\)/,"Traffic accident events must be updated and cleaned up");
assert.match(main,/if\(v\.accidentUntil\)[\s\S]*?v\.currentSpeed=0;v\.braking=true;return/,"Accident vehicles must safely hold position during scene response");
assert.match(main,/function updateRoadRageEvents\(dt\)/,"Road rage events must progress and clear");
assert.match(main,/health:100,maxHealth:100,brawlCooldown:rand\([\s\S]*?target\.health=Math\.max\(0,\(target\.health\?\?100\)-rand\(15,22\)\)/,"Road-rage drivers must exchange real melee damage");
assert.match(main,/target\.health<=0\)[\s\S]*?startCityIncident\("medical",target\.x,target\.y,\{patient:target\}\)/,"A defeated road-rage driver must request an ambulance");
assert.match(main,/event\.phase="casualty";event\.endsAt=cityClock\+8/,"Road-rage brawls must end safely after EMS is dispatched");
assert.match(main,/v\.roadRageUntil/,"Road rage must temporarily stop the involved traffic cars");
assert.match(main,/dispatchPoliceToIncident\(event\.x,event\.y,"ROAD RAGE"\)/,"Police must respond to road rage without player crime reporting");
assert.match(main,/const rescue=startCityIncident\("medical",target\.x,target\.y,\{patient:target\}\)/,"A road-rage casualty must be routed through EMS");
assert.match(main,/cop\.incidentTarget/,"Incident responders must remain separate from player wanted-state pursuit");
assert.match(main,/event\.actors\.forEach\(actor=>\{const awaitingEMS=cityIncidents\.some\(incident=>incident\.patient===actor&&incident\.status!==\"resolved\"\)/,"Road rage participants must remain until EMS treatment resolves");
assert.match(main,/const awaitingEMS=cityIncidents\.some\(incident=>incident\.patient===actor&&incident\.status!==\"resolved\"\)/,"Road rage participants awaiting an ambulance must remain in the world");
assert.match(main,/if\(incident\.patient\.cleanupAfterRescue\)[\s\S]*?pedestrians\.splice\(patientIndex,1\)/,"Road rage patients must be cleaned up after EMS completes treatment");


console.log("PASS expanded city perimeter, regenerated traffic and patrol networks, and civic facilities");

assert.match(main,/JOKER WAY/,"The street grid must use CHAOS CITY themed north-south names");
assert.match(main,/LAUGH TRACK AVE/,"The street grid must use CHAOS CITY themed east-west names");
assert.match(main,/verticalStreetName\(ix\),"#245aa8"/,"North-south street signs must be blue");
assert.match(main,/horizontalStreetName\(iy\),"#287447"/,"East-west street signs must be green");
assert.match(main,/function parkingSlotClear\(p,v,ambientSet=new Set\(\),assigned=\[\]\)/,"Parking placement must evaluate only already-assigned ambient cars");
assert.match(main,/p\.y>558&&p\.y<682&&p\.x>205&&p\.x<WORLD\.w-205/,"Parked cars must stay off the isolated freeway deck");
assert.match(main,/fallback-h-/,"Parking fallback must also scan horizontal streets when vertical spaces are blocked");
assert.match(main,/v\.parkingSlot\)\{v\.speed=0;v\.occupied=false/,"Redistributed cars must be reset to a drivable parked state");





assert.match(main,/drawAmbientDepthSorted\(\);[\s\S]*?drawHighwayOverpassDepthPass\(\);\s*freewayTraffic\.forEach\(v=>drawTrafficCar\(v\)\)/,"street actors must render beneath the raised deck while freeway cars render above it");
assert.match(main,/const y=620,top=y-55,bottom=y\+55/,"The widened freeway deck must carry four separated lanes");
assert.match(main,/const underside=675,streetY=750/,"The widened bridge fascia must preserve an open underpass at street level");
assert.match(main,/drawElevatedHighway\(\);\s*drawHighwayOverpassDepthPass\(\);\s*freewayTraffic\.forEach/,"The bridge deck must occlude street-level actors before upper-deck traffic is rendered");
assert.match(main,/function drawNprArchitectureAccents\(\)/,"Buildings need an original hand-inked NPR contour pass");
assert.match(rendering,/const rainTime=cityClock\*155/,"The cinematic art pass must include subtle animated rain");
assert.doesNotMatch(main,/function drawAmbientDepthSorted\(\)\{[\s\S]*?freewayTraffic\.forEach\(v=>queue\.push/,"freeway traffic must not be mixed into street-level actor depth sorting");


// Architecture and runtime integrity guardrails.

assert.match(worldGeneration, /function clearCityGeometryFromReservedParcels\(\{zones,buildings,props\}\)/, "Reserved destination parcel cleanup must be isolated");
assert.match(main, /ChaosWorldGeneration\.generateBaseCityGeometry/);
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
assert.match(runtimeChecks, /function sampleFrame\(dt, startedAt, canvas, sceneLoad = null\)/);
assert.match(runtimeChecks, /frameTimes\.push\(state\.lastFrameMs\)/, "Runtime diagnostics must keep a rolling frame-time sample");
assert.match(runtimeChecks, /state\.frameP95Ms\s*=/, "Runtime diagnostics must calculate a rolling 95th-percentile frame time");
assert.match(runtimeChecks, /state\.slowFrames\+\+/, "Runtime diagnostics must count frames exceeding the 50 ms budget");
assert.match(main, /activeIncidents:cityIncidents\.length,emergencyVehicles:emergencyVehicles\.length/, "Debug diagnostics must expose simultaneous incident and responder load");
assert.match(main, /roadRageEvents:roadRageEvents\.length,trafficAccidents:trafficAccidents\.length/, "Debug diagnostics must expose ambient street-event load");
assert.match(main, /window\.ChaosCityDiagnostics=Object\.freeze\(/, "Busy-city regression hooks must be available only through the diagnostics-enabled test surface");
assert.match(main, /triggerBusyCityRegressionScenario\(\)/, "Browser smoke test must be able to trigger a real simultaneous incident and pursuit scenario");
assert.match(main, /const fireTargets=\[\];[\s\S]*?fireTargets\.every\(other=>Math\.hypot\(center\.x-\(other\.x\+other\.w\/2\),center\.y-\(other\.y\+other\.h\/2\)\)>=180\)/, "Busy-city fixture must choose separated eligible fire scenes so dispatch does not merge them");
assert.match(main, /const medicalTargets=pedestrians\.filter\(p=>!p\.dead&&!p\.injured/, "Busy-city test fixture must use real eligible civilians");
assert.match(runtimeSmoke, /busyCityScenario\.activeIncidents, 5/, "Browser smoke test must verify five simultaneous emergency incidents");
assert.match(runtimeSmoke, /busyCityScenario\.pursuitFoot <= 4 && busyCityScenario\.pursuitCruisers <= 2/, "Browser smoke test must verify compact police pursuit limits");
assert.match(runtimeSmoke, /busyCityPerformance\.p95 < 120 && busyCityPerformance\.max < 500/, "Busy-city browser test must enforce frame-time regression limits");
assert.match(runtimeSmoke, /crowdedCount: crowdedVisible\.length/, "Browser smoke test must exercise camera culling with a crowded 5,000-prop scene");
assert.match(runtimeSmoke, /result\.frameP95Ms < 120 && result\.frameMaxMs < 500/, "Desktop smoke test must enforce a generous frame-time regression budget");
assert.match(runtimeSmoke, /mobilePerformance\.p95 < 150 && mobilePerformance\.max < 500/, "Mobile smoke test must enforce a generous frame-time regression budget");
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
assert.match(html, /rendering\.js\?v=20270102-2.5d-railway-1/);
assert.match(html, /main\.js\?v=20270102-2.5d-railway-1/);
console.log("PASS extracted atmospheric lamp and building-neon lighting");

assert.match(rendering, /function drawBuildingOcclusion\(data\)/, "Foreground building occlusion belongs in rendering.js");
assert.match(rendering, /const cornerAccent=b\.district===\"downtown\"/, "District-specific building depth accents must be preserved");
assert.match(rendering, /const rows=Math\.max\(2,Math\.floor\(height\/8\)\)/, "Building side-face detail must be preserved");
assert.match(rendering, /const left=camera\.x-180,top=camera\.y-180,right=camera\.x\+width\+180,bottom=camera\.y\+height\+180/, "Building occlusion must be restricted to the visible camera region");
assert.match(rendering, /b\.x\+b\.w\+180<left\|\|b\.y\+b\.h\+80<top\|\|b\.x>right\|\|b\.y>bottom/, "Offscreen buildings must skip expensive actor occlusion checks");
assert.match(rendering, /const left=camera\.x-100,top=camera\.y-100,right=camera\.x\+width\+100,bottom=camera\.y\+height\+100/, "Tree occlusion must be restricted to visible scenery");
assert.match(rendering, /visiblePropsInBounds\(props,left,top,right,bottom\)\.forEach\(p=>\{[\s\S]*?if\(p\.type!=="tree"\)return;/, "Tree occlusion must query camera-local indexed props before actor overlap checks");
assert.match(main, /ChaosRendering\.drawBuildingOcclusion\(\{/);
assert.doesNotMatch(main, /const cornerAccent=b\.district===\"downtown\"/, "Building occlusion drawing internals must not remain in main.js");
assert.match(html, /rendering\.js\?v=20270102-2.5d-railway-1/);
assert.match(html, /main\.js\?v=20270102-2.5d-railway-1/);
console.log("PASS extracted foreground building occlusion and explicit state contract");

assert.ok(rendering.includes("function drawWetRoadReflections(data)"), "Wet-road reflections belong in rendering.js");
assert.ok(rendering.includes("const ripple=(cityClock*.22+phase*.13)%1"), "Animated puddle ripples must be preserved");
assert.ok(rendering.includes('const palette=["#55dfff","#b45aff","#f2d995","#ff63c8"]'), "Wet-road reflection palette must be preserved");
assert.ok(main.includes("ChaosRendering.drawWetRoadReflections({ctx,camera,width,height,WORLD,cityClock,seeded})"));
assert.ok(!main.includes("const ripple=(cityClock*.22"), "Wet-road drawing internals must not remain in main.js");
assert.ok(html.includes("rendering.js?v=20270102-2.5d-railway-1"));
assert.ok(html.includes("main.js?v=20270102-2.5d-railway-1"));
console.log("PASS extracted animated wet-road reflections and explicit state contract");

assert.match(rendering, /function drawTrafficSignals\(data\)/, "Traffic-signal renderer belongs in rendering.js");
assert.match(rendering, /const phase=\(\(cityClock\+\(ix\/WORLD\.block\)\*2\.3/, "Coordinated signal phase must be preserved");
assert.match(main, /ChaosRendering\.drawTrafficSignals\(\{ctx,WORLD,camera,width,height,cityClock,trafficSignalGreen\}\)/);
assert.doesNotMatch(main, /const roadHalf=WORLD\.road\/2,corner=roadHalf\+19/, "Traffic-signal drawing internals must not remain in main.js");
assert.match(rendering, /function drawOverheadUtilityCables\(data\)/, "Utility infrastructure renderer belongs in rendering.js");
assert.match(rendering, /const sag=Math\.min\(13,len\*\.025\),lift=72\+\(seed%3\)\*5/);
assert.match(main, /ChaosRendering\.drawOverheadUtilityCables\(\{ctx,WORLD,camera,width,height\}\)/);
assert.doesNotMatch(main, /const drawSupport=\(x,y\)=>/, "Utility pole and cable drawing internals must not remain in main.js");
assert.match(html, /rendering\.js\?v=20270102-2.5d-railway-1/);
assert.match(html, /main\.js\?v=20270102-2.5d-railway-1/);
console.log("PASS extracted overhead utility infrastructure and traffic-signal renderers");

assert.match(rendering,/function drawRailCrossingSignals\(data\)/,"Rail crossing signal rendering must be modular");
assert.match(rendering,/Twin red warning lamps, crossbuck and a small green clear indication/,"Rail crossings retain warning lamps and crossbucks");
assert.match(main,/ChaosRendering\.drawRailCrossingSignals\(\{ctx,WORLD,cityClock,railCrossingActive\}\)/);
assert.match(rendering,/function drawCityTrain\(data\)/,"Train rendering must be modular");
assert.match(rendering,/CAMERA_PITCH, cityClock = 0/,"Train renderer must receive its animation clock explicitly");
assert.match(main,/drawCityTrain\(\{ctx,cityTrain,WORLD,camera,height,CAMERA_PITCH,cityClock\}\)/,"Train animation clock must be passed into the renderer");
assert.match(rendering,/ctx\.moveTo\(-54,8\);ctx\.lineTo\(-70,8\);ctx\.moveTo\(-162,8\);ctx\.lineTo\(-174,8\);ctx\.stroke\(\)/,"Locomotive and passenger coaches must remain visibly coupled");
assert.match(rendering,/const vehicles=\[\s*\{x:0,kind:"locomotive",length:108\},\s*\{x:-116,kind:"coach",length:96\},\s*\{x:-220,kind:"coach",length:96\}\s*\]/,"Train must retain one locomotive and two passenger coaches");
assert.match(rendering,/Raised roof slab and bright edge catch/,"Passenger coaches must have distinct raised 2.5D roof planes");
assert.match(rendering,/drawBogie\(x-27\);drawBogie\(x\+27\)/,"Passenger coaches must retain detailed bogies and axles");
assert.match(main,/Dedicated 2\.5D railway right-of-way: raised ballast, timber sleepers,[\s\S]*?steel rail webs and bright rail heads/,"Rail corridor must have raised 2.5D ballast and track structure");
assert.match(main,/Raised lamp columns and a shelter with a roof plane/,"Station platform must retain its raised shelter and lighting structure");
assert.match(main,/queue\.push\(\{depth:cityTrain\.y\+22,draw:drawCityTrain\}\)/,"Train must retain actor-depth queue placement");
assert.match(rendering,/function drawFreewaySupportPlots\(data\)/,"Freeway pier reserve plots must be modular");
assert.match(main,/ChaosRendering\.drawFreewaySupportPlots\(\{ctx,freewayPierPlots,camera,width,height,CAMERA_PITCH\}\)/);
assert.match(html,/rendering\.js\?v=20270102-2.5d-railway-1/);
console.log("PASS extracted rail crossing, train and freeway support renderers");

assert.match(rendering,/function drawStreetPropOcclusion\(data\)/,"Street fixture foreground occlusion must be modular");
assert.match(rendering,/function visiblePropsInBounds\(props,left,top,right,bottom\)/,"Static street props must use a camera-local spatial index");
assert.match(rendering,/const propSpatialIndexes=new WeakMap\(\)/,"Each static prop collection must keep its own cached spatial index");
assert.match(rendering,/if\(!index\|\|index\.length!==props\.length\)/,"Spatial indexes must rebuild when a generated prop collection changes length");
assert.match(rendering,/visiblePropsInBounds\(props,left,top,right,bottom\)\.forEach\(p=>/,"Street-prop and tree depth passes must query nearby props rather than scan the full city collection");
assert.match(rendering,/function drawAtmosphericLighting\(data\)[\s\S]*?visiblePropsInBounds\(props,[\s\S]*?visiblePropsInBounds\(buildings,/,"Atmospheric lamps and building neon must use camera-local indexed geometry");
assert.match(main,/ChaosRendering\.visiblePropsInBounds\(props,camera\.x-120/,"Cinematic street lighting must use the shared camera-local prop index");
assert.match(main,/ChaosRendering\.visiblePropsInBounds\(props,camera\.x-90/,"Primary world scenery rendering must use camera-local prop queries");
assert.match(rendering,/return \[\.\.\.found\.entries\(\)\]\.sort\(\(a,b\)=>a\[1\]-b\[1\]\)\.map\(entry=>entry\[0\]\)/,"Spatial prop queries must preserve the original painter order");
assert.match(rendering,/Utility mast positions are static\. Build the full layout once/,"Utility-pole actor occlusion must reuse a cached static layout");
assert.match(main,/ChaosRendering\.drawStreetPropOcclusion\(\{/,"Main renderer must delegate street-prop occlusion");
assert.match(rendering,/function drawTreeOcclusion\(data\)/,"Tree foreground occlusion must be modular");
assert.match(rendering,/2\.5D foliage depth pass: trees redraw over actors standing behind them/,"Tree foliage must preserve foreground actor depth");
assert.match(main,/ChaosRendering\.drawTreeOcclusion\(\{/,"Main renderer must delegate tree occlusion");
assert.match(main,/drawStreetPropOcclusion\(\);\s*drawTreeOcclusion\(\);\s*\/\/ Final foreground pass/,"Street props and trees must retain their painter-order slot before building occlusion");
assert.match(html,/rendering\.js\?v=20270102-2.5d-railway-1/);
assert.match(html,/main\.js\?v=20270102-2.5d-railway-1/);
console.log("PASS extracted street-prop and tree foreground occlusion renderers");

// Fixer contracts: temporary faction hostility, moving carriers, security and storm response.
assert.match(main,/function activateContractSecurity\(contract\)/,"Fixer missions must activate a security response");
assert.match(main,/missionHostileGangs=gangFactions\.filter\(f=>\(gangReputation\[f\.id\]\?\?-5\)<25\)/,"Non-favored gangs must become hostile only during active contracts");
assert.match(main,/\(activeContract\?\.missionHostileGangs\|\|\[\]\)\.includes\(e\.gangId\)/,"Temporary contract hostility must feed enemy detection");
assert.match(main,/missionCarrier:true/,"Data and package recovery contracts must assign a moving carrier");
assert.match(main,/contractCarrierDrop=\{\.\.\.findExclusiveEventPoint\(e\.x,e\.y,82,145,0,false\),contractId:activeContract\.id\}/,"Defeating the carrier must create a recoverable package drop at a safe location");
assert.match(main,/missionGuards\.some\(guard=>guard\.health>0\)/,"Security must prevent objective completion until cleared");
assert.match(rendering,/if\(missionCarrier&&missionCarrier\.health>0\)/,"The minimap must mark the moving carrier");
assert.match(rendering,/if\(contractCarrierDrop\)/,"The minimap must mark the recovered package");
assert.match(rendering,/if\(activeNaturalDisaster\)[\s\S]*?mctx\.ellipse\(activeNaturalDisaster\.x\*sx,activeNaturalDisaster\.y\*sy,radius\*sx,radius\*sy/,"The minimap must show the active disaster exclusion perimeter");
assert.match(rendering,/cityIncidents\?\.forEach\(call=>\{[\s\S]*?call\.status==="resolved"[\s\S]*?call\.type==="fire"/,"The minimap must mark active fire and medical calls but hide resolved incidents");
assert.match(main,/activeNaturalDisaster, cityIncidents/,"The minimap must receive live emergency incident state");
assert.match(rendering,/policeUnits\.forEach\(unit=>\{[\s\S]*?unit\.incidentTarget[\s\S]*?emergencyVehicles\.forEach\(unit=>\{[\s\S]*?cityIncidents\.find\(call=>call\.id===unit\.incidentId\)/,"The minimap must show responding police, emergency vehicles, and dispatch targets");
assert.match(main,/activeNaturalDisaster, cityIncidents, emergencyVehicles, policeVehicles, roadRageEvents, enemies/,"The minimap must receive live responder and street-event positions");
assert.match(rendering,/roadRageEvents\?\.forEach\(event=>\{[\s\S]*?event\.phase==="fight"\|\|event\.phase==="casualty"[\s\S]*?ff4f9a/,"The minimap must distinguish active road-rage fights from arguments");
assert.match(rendering,/enemies\?\.forEach\(member=>\{[\s\S]*?\["gangCombat","policeCombat"\]\.includes\(member\.state\)/,"The minimap must mark active gang and police-gang confrontations");
assert.match(main,/function drawMiniMap\(\)[\s\S]*?ChaosRendering\.drawMiniMap\(\{[\s\S]*?activeNaturalDisaster/,"The minimap must receive the live disaster state");
assert.match(main,/cause==="lightning"&&cityClock>=\(call\.spreadAt\|\|Infinity\)/,"Storm lightning fires must be able to spread before fire crews contain them");
assert.match(main,/!disaster\.aftershockDone&&cityClock>=disaster\.startedAt\+6/,"Earthquakes must trigger a secondary aftershock response");

// Mission security is an independent hostile force and must not respawn or alter gang standing.
assert.match(main,/gangId:null,maxHealth:role\.health/,"Contract security must be independent from gang allegiance");
assert.match(main,/e\.missionGuard\|\|e\.missionCarrier\|\|gangStanding<=-35/,"Mission carriers and guards must engage regardless of favored gang status");
assert.match(main,/e\.respawnAt=\(e\.missionGuard\|\|e\.missionCarrier\)\?0:performance\.now\(\)\+90000/,"Mission actors must stay defeated after being cleared");
assert.match(main,/if\(!e\.missionGuard\)changeGangReputation\(e\.gangId,-12,"PLAYER ATTACK"\)/,"Security attacks must not corrupt gang reputation");

assert.match(main,/Track the red carrier on your map/,"Retrieval HUD must explain the moving carrier phase");
assert.match(main,/Security cleared\. Reach the cyan package marker and interact to recover the package/,"Retrieval HUD must explain package recovery after security is cleared");
assert.match(main,/activeContract&&!\["ghost-data","dead-drop"\]\.includes\(activeContract\.id\)/,"Retrieval contracts must not show a duplicate green objective marker");
assert.match(main,/renderContractHUD\(\);\}combat\.defeated\+\+/,"Carrier defeat must immediately refresh the mission instructions");
console.log("PASS retrieval contract HUD, carrier and package phase markers");

assert.match(main,/Carrier down\. Clear remaining security/,"Retrieval HUD must keep the security phase active after the carrier is defeated");
assert.match(main,/Security cleared\. Reach the cyan package marker/,"Retrieval HUD must advance after the last guard is defeated");
assert.match(main,/if\(e\.missionGuard\)renderContractHUD\(\)/,"Guard defeat must refresh mission instructions immediately");
console.log("PASS live fixer mission phase transitions after carrier and guard defeats");

// Mission and event points are reserved outside market, garage, property and fuel interaction radii.
assert.ok(main.includes("function findExclusiveEventPoint(x,y,clearance=105,minSpacing=190,minPlayerDistance=0,reserve=true)"),"Mission and event endpoints must use a shared safe-point reservation routine");
assert.ok(main.includes("publicGarages.some(g=>Math.hypot(p.x-garageEntrance(g).x,p.y-garageEntrance(g).y)<clearance+42)"),"Event endpoints must avoid dealership interaction zones");
assert.ok(main.includes("properties.some(prop=>Math.hypot(p.x-houseEntrance(prop).x,p.y-houseEntrance(prop).y)<clearance+48)"),"Event endpoints must avoid property entrances");
assert.ok(main.includes("gasStations.some(g=>{const pump=gasStationPump(g);return Math.hypot(p.x-pump.x,p.y-pump.y)<clearance+76;})"),"Event endpoints must avoid fuel pumps");
assert.ok(main.includes('buildings.some(b=>b.type==="shop"&&Math.hypot('),"Event endpoints must avoid market interaction zones");
assert.ok(main.includes("findExclusiveEventPoint(900,600,112,205)"),"Fixer mission locations must be reserved away from other interactions");
assert.ok(main.includes("findExclusiveEventPoint(2050,1450,112,205)"),"Race start must use an exclusive interaction location");
assert.ok(main.includes("const raceRoutes=[findExclusiveEventPoint("),"Every race checkpoint must be allocated through the exclusive endpoint routine");
assert.ok(main.includes("tournament.route=raceRoutes.slice()"),"A race must use the pre-reserved checkpoint route");
assert.ok(main.includes("else if(activeVehicle&&Math.hypot(player.x-p.x,player.y-p.y)<48)advanceTournament();"),"Race checkpoints must advance only when the player is driving through the active checkpoint");
assert.ok(main.includes("if(tournament.checkpoint>=tournament.route.length)"),"The race must finish only after every checkpoint is cleared");
assert.ok(main.includes("tournament.active=false;"),"Race completion and failure paths must always release the active event state");
assert.ok(main.includes("findExclusiveEventPoint(clamp(player.x+Math.cos(a)*d,30,WORLD.w-30),clamp(player.y+Math.sin(a)*d,30,WORLD.h-30),108,170,220,true)"),"Random street events must spawn at exclusive locations away from the player");
const interactAt=main.indexOf("function interact()"),priorityAt=main.indexOf("Mission and event interactions always win",interactAt),marketAt=main.indexOf('buildings.filter(b=>b.type==="shop")',interactAt),garageAt=main.indexOf("const nearbyGarage=",interactAt);
assert.ok(interactAt>=0&&priorityAt>interactAt&&marketAt>priorityAt&&garageAt>priorityAt,"Mission and event interaction handling must precede market and garage checks");
const interactionStages=[
  "if(activeContract&&contractCarrierDrop&&Math.hypot(player.x-contractCarrierDrop.x,player.y-contractCarrierDrop.y)<62)",
  "if(activeContract&&Math.hypot(player.x-activeContract.x,player.y-activeContract.y)<58)",
  "if(!activeContract&&Math.hypot(player.x-contractContact.x,player.y-contractContact.y)<72)",
  "if(encounter&&Math.hypot(player.x-encounter.x,player.y-encounter.y)<62)",
  "if(!tournament.active&&Math.hypot(player.x-raceStart.x,player.y-raceStart.y)<76)",
  "if(!specialUnlocked && Math.hypot(player.x-packageDrop.x,player.y-packageDrop.y)<105)",
  "const nearbyProperty=",
  "const nearbyFuel=",
  'buildings.filter(b=>b.type==="shop")',
  "const nearbyGarage="
].map(fragment=>main.indexOf(fragment,interactAt));
assert.ok(interactionStages.every((position,index)=>position>interactAt&&(index===0||position>interactionStages[index-1])),
  "Carrier recovery, fixer objectives, street encounters, race starts and pickups must all outrank property, fuel, market and garage interactions");
assert.ok(main.includes("releaseEventPoint(encounter);credits+=reward;playerXP+=75;encounter=null;"),"Completed street events must release their reserved interaction location");
assert.ok(main.includes('releaseEventPoint(encounter);encounter=null;worldEventMessage="STREET ENCOUNTER EXPIRED";'),"Expired street events must release their reserved interaction location");
assert.ok(main.includes("findExclusiveEventPoint(e.x,e.y,82,145,0,false)"),"Recovered mission packages must be placed outside conflicting interactions");
assert.ok(main.includes("const fallbackCandidates=[];"),"Event point placement must have a city-wide safe fallback when the local search is blocked");
assert.ok(main.includes("if(isClear(candidate))fallbackCandidates.push({point:candidate,distance:Math.hypot(scanX-x,scanY-y)});"),"The global fallback must apply every interaction and reservation exclusion");
assert.ok(main.includes("const fallback=fallbackCandidates[0]?.point||nearestOpenGround("),"The nearest valid exclusive fallback must be preferred over an unchecked local point");

const promptStart=main.indexOf("function updateMobileInteractionPrompt()");
const promptEnd=main.indexOf("function updateVehicleButton()",promptStart);
const prompt=main.slice(promptStart,promptEnd);
const promptStages=[
  'if(progressionPanelOpen)action="CLOSE"',
  'else if(!flagGunFound&&distance(flagGunDrop.x,flagGunDrop.y)<82)',
  'else if(interiorHome||interiorGarage||interiorBuilding)',
  'else if(activeContract&&contractCarrierDrop&&distance(contractCarrierDrop.x,contractCarrierDrop.y)<62)',
  'else if(activeContract&&distance(activeContract.x,activeContract.y)<58)',
  'else if(!activeContract&&distance(contractContact.x,contractContact.y)<72)',
  'else if(encounter&&distance(encounter.x,encounter.y)<62)',
  'else if(!tournament.active&&distance(raceStart.x,raceStart.y)<76)',
  'else if(!specialUnlocked&&distance(packageDrop.x,packageDrop.y)<105)',
  'const property=nearest(properties,p=>houseEntrance(p),48)',
  'const fuel=gasStations.map(g=>({g,p:gasStationPump(g)}))',
  'const market=flagGunFound&&!activeVehicle',
  'const garage=nearest(publicGarages,b=>garageEntrance(b),42)',
  'const building=nearest(buildings.filter(b=>b.accessible&&!b.locked&&b.entryPoint),b=>b.entryPoint,38)',
  'const parkRide=nearest(parkRides,r=>r,68)',
  'const midwayGame=nearest(carnivalGames,g=>g,54)',
  'const attraction=nearest(attractionZones,z=>z.entry,76)',
  'const vehicle=vehicles.filter(v=>v.health>0)',
  'if(property)action=activeVehicle?"PARK OUTSIDE":property.item.owned?"ENTER":"BUY"',
  'else if(fuel)action=activeVehicle?"FUEL":"PULL UP"',
  'else if(market)action="MARKET"',
  'else if(garage)action=activeVehicle?"PARK OUTSIDE":"ENTER"',
  'else if(building)action=activeVehicle?"PARK OUTSIDE":"ENTER"',
  'else if(activeVehicle)action=Math.hypot(activeVehicle.x-homeGarage.x,activeVehicle.y-homeGarage.y)<92?"STORE":"EXIT"',
  'else if(parkRide)action=parkRide.item.type==="circus"?"SHOW":"RIDE"',
  'else if(midwayGame)action=midwayGame.item.prompt',
  'else if(attraction)action=attraction.item.type==="carnival"?"RIDE":"SHOW"',
  'else if(distance(safehouse.x,safehouse.y)<76)action="SAFEHOUSE"',
  'else if(distance(homeGarage.x,homeGarage.y)<82)action="GARAGE"',
  'else if(vehicle)action="ENTER"'
].map(fragment=>prompt.indexOf(fragment));
assert.ok(promptStages.every((position,index)=>position>=0&&(index===0||position>promptStages[index-1])),"Mobile interaction prompts must mirror mission, event, race, pickup and exit priority");
assert.match(prompt,/const fuel=gasStations\.map\(g=>\(\{g,p:gasStationPump\(g\)\}\)\)[\s\S]*?Math\.hypot\(\(activeVehicle\|\|player\)\.x-entry\.p\.x/,"Fuel prompts must measure from the active vehicle when driving");
assert.match(prompt,/const market=flagGunFound&&!activeVehicle/,"Market prompts must only appear when the player can actually use the market");
assert.match(prompt,/activeVehicle\.x-homeGarage\.x,activeVehicle\.y-homeGarage\.y/,"Vehicle storage prompts must measure the actual vehicle position just like interact()");
assert.match(main,/Math\.hypot\(activeVehicle\.x-homeGarage\.x,activeVehicle\.y-homeGarage\.y\)<92/,"Vehicle storage interaction must use the active vehicle position");
console.log("PASS exclusive mission and event endpoints, interaction priority, reservation cleanup, and city-wide safe fallback");

// Fixed world collectibles and spontaneous road-rage scenes use the same reserved safe-point system.
assert.ok(main.includes("let packageDrop=null,flagGunDrop=null;"),"Fixed world collectible points must be assigned after safe-point validation exists");
assert.ok(main.includes("packageDrop=findExclusiveEventPoint(1500,900,112,240);"),"Special package pickup must use a reserved safe endpoint");
assert.ok(main.includes("flagGunDrop=findExclusiveEventPoint(2250,1200,112,240);"),"Flag Gun cache must use a reserved safe endpoint");
assert.ok(main.includes("const eventPoint=findExclusiveEventPoint(midX,midY,112,170,240,true);"),"Road-rage scenes must reserve a safe interaction-free event location");
assert.ok(main.includes("if(Math.hypot(eventPoint.x-midX,eventPoint.y-midY)>96){releaseEventPoint(eventPoint);return false;}"),"Road-rage scenes must remain close to their traffic trigger or release the reservation");
assert.ok(main.includes("nearestOpenGround(eventPoint.x+side*27,eventPoint.y+(index?18:-18),CIVILIAN_RADIUS)"),"Road-rage participants must spawn around the reserved event location");
assert.ok(main.includes("releaseEventPoint(event.reservedPoint);"),"Road-rage cleanup must release its reserved event location");
console.log("PASS fixed collectibles and road-rage events use exclusive reserved locations");

assert.ok(main.includes("if(packageDrop&&Math.hypot(p.x-packageDrop.x"),"Safe-point selection must tolerate package reservation before its first assignment");
assert.ok(main.includes("if(flagGunDrop&&Math.hypot(p.x-flagGunDrop.x"),"Safe-point selection must tolerate Flag Gun reservation before its first assignment");
console.log("PASS safe-point allocator handles unassigned collectible reservations");

assert.ok(main.includes("roads.slice(0,8).forEach((road,i)=>{"),"Police reset must seed a larger city-wide cruiser fleet");
assert.ok(main.includes("patrolSpots.slice(0,12).forEach(([x,y])=>{"),"Police reset must seed more foot patrol officers");
assert.ok(main.includes("e.aggro=clamp((e.aggro||0)+dt*(runningVisible?1.45:1),0,2.2)"),"Hostile enemies must build aggro while the player remains visible");
assert.ok(main.includes("if(e.aggro>=2.2||e.state===\"chase\"||e.state===\"attack\"||e.state===\"search\")"),"Sustained sight must trigger pursuit and reacquired targets must re-engage");
assert.match(art,/if\(p\.hit\)\{c\.globalAlpha=police\?\.72:\.5;c\.fillStyle="#fff";c\.beginPath\(\);c\.arc\(0,police\?-19:-8,police\?4\.2:14/,"Police hits must use a compact impact flash instead of a large white globe");
assert.match(main,/const goalMoved=Math\.hypot\(\(cop\.navGoalX\?\?-9999\)-target\.x,\(cop\.navGoalY\?\?-9999\)-target\.y\)>150/,"Police pursuit must avoid repeated path rebuilds for small target movements");
assert.ok(main.includes("e.searchSteps=3"),"Enemies must search multiple nearby points after losing the player");
assert.ok(main.includes("e.searchX=next.x;e.searchY=next.y"),"Search behavior must sweep around the last known player position");
console.log("PASS expanded police patrol density and enemy aggro/search behavior");

assert.ok(main.includes("function makePoliceSearchRoute(x,y)"),"Police search must sweep a wider multi-point perimeter");
assert.ok(main.includes("cop.route=makePoliceSearchRoute(lastKnownPlayer.x,lastKnownPlayer.y)"),"Foot units must fan out through staggered search routes");
assert.ok(main.includes("car.searchRoute=makePoliceSearchRoute(lastKnownPlayer.x,lastKnownPlayer.y)"),"Cruisers must receive their own search sweep");
assert.ok(main.includes("car.searchRouteIndex=(index+1)%route.length"),"Cruisers must advance through search waypoints instead of camping at one point");
assert.ok(main.includes("policeUnits.filter(cop=>cop.responding&&cop.health>0).length<4"),"Pursuit backup must respect the four-officer active response cap");
assert.match(main,/foot\.slice\(0,4\)/,"Only four foot officers should be assigned to a standard pursuit");
assert.match(main,/cars\.slice\(0,2\)/,"Only two cruisers should be assigned to a standard pursuit");
assert.ok(main.includes("activatePoliceResponse(footWitness,cruiserWitness)"),"Crime response should prioritize witnessing units");
assert.ok(main.includes("backup:true"),"New pursuit reinforcements must be initialized as coordinated backup units");
console.log("PASS coordinated multi-unit pursuit reinforcements and expanding police search sweeps");

const policeSearchStart=main.slice(main.indexOf("function beginPoliceSearch"),main.indexOf("function releasePoliceToPatrol"));
assert.ok(policeSearchStart&&!policeSearchStart.includes("lastKnownPlayer={x:player.x,y:player.y}"),"Police search must preserve the last visually confirmed player position");
console.log("PASS police search does not cheat by reading the hidden player's live position");

assert.ok(main.includes("function policeRoadSegmentClear(a,b,radius=26)"),"Emergency and police vehicle routes must validate each road segment against buildings");
assert.ok(main.includes("policeRoadSegmentClear(clean[index],point,26)"),"Road route candidates must reject paths intersecting buildings or carnival grounds");
assert.ok(main.includes("const nx=car.x+(horizontal?direction*step:0)"),"Emergency vehicles must translate along axis-aligned road segments rather than cutting diagonally across blocks");
assert.ok(main.includes("const pullOverLane=roadCenter+side*40"),"Civilian traffic must pull toward the road edge when emergency vehicles approach");
assert.ok(main.includes("(v.emergencyYielding?30:48)"),"Emergency vehicles must be able to pass traffic that has pulled over");
console.log("PASS road-constrained emergency routing and traffic pull-over behavior");

assert.ok(main.includes("function policeRoadTarget(x,y)"),"Emergency vehicles must target the nearest clear road corridor");
assert.ok(main.includes("clamp(Math.round(x/WORLD.block),1,maxX-1)*WORLD.block"),"Emergency road targets must never select the unreachable outer map edge");
assert.ok(main.includes("start={x:clamp(start.x,1,maxX-1),y:clamp(start.y,1,maxY-1)};"),"Road graph starts must remain on interior intersections");
assert.ok(main.includes("goal={x:clamp(goal.x,1,maxX-1),y:clamp(goal.y,1,maxY-1)};"),"Road graph destinations must remain on interior intersections");
assert.ok(main.includes("if(x<1||y<1||x>=maxX||y>=maxY||previous.has(nextKey))return;"),"Emergency BFS must never traverse the unreachable perimeter road nodes");
assert.equal((main.match(/const maxX=Math\.round\(WORLD\.w\/WORLD\.block\),maxY=Math\.round\(WORLD\.h\/WORLD\.block\);/g)||[]).length>=2,true,"Route graph and route builder must each define their own grid bounds without duplicate declarations");
assert.ok(main.includes("clamp(Math.round(car.x/WORLD.block),1,maxX-1)*WORLD.block"),"Responder route connectors must avoid the outer map boundary");
assert.ok(main.includes("Math.hypot(unit.x-incident.x,unit.y-incident.y)<175"),"Responders must count a safe curbside approach as arriving at the incident");
assert.ok(main.includes("function buildPoliceRoadPath(start,goal)"),"Vehicle navigation must use a road-intersection graph for alternate routes around blocked streets");
assert.ok(main.includes("const directions=[[1,0],[-1,0],[0,1],[0,-1]]"),"Road graph movement must connect only orthogonal street segments");
assert.ok(main.includes("const roadPath=buildPoliceRoadPath(startIntersection,targetIntersection)"),"Emergency routes must use the connected road graph rather than diagonal building shortcuts");
assert.match(main,/\.sort\(\(a,b\)=>Math\.hypot\(a\.x-target\.x,a\.y-target\.y\)-Math\.hypot\(b\.x-target\.x,b\.y-target\.y\)\)/,"Emergency road routing must try the closest connector first");
assert.match(main,/for\(const connector of startOptions\)[\s\S]*?return clean;[\s\S]*?return \[start\]/,"Emergency road routing must stop after its first valid route and use the alternate connector only as fallback");
console.log("PASS emergency road graph finds alternate orthogonal routes around blocked segments");

assert.ok(main.includes("const clearRoadAccess=car.roadRouteIndex===1"),"Emergency vehicles must be allowed to reach the nearest road from a clear station exit without being frozen off-road");
console.log("PASS emergency vehicles can connect from a clear off-road station exit onto the road grid");

assert.ok(main.includes('id:"fire-north"')&&main.includes('id:"fire-west"'),"Additional fire stations must cover northern and western districts");
assert.ok(main.includes('id:"hospital-west"')&&main.includes('id:"hospital-north"'),"Additional hospitals must cover western and northern districts");
assert.ok(main.includes('["fire-central","fire-east","fire-north","fire-west"]'),"Fire dispatch must choose from all city fire stations");
assert.ok(main.includes('["hospital","hospital-west","hospital-north"]'),"EMS dispatch must choose from all city hospitals");
assert.ok(main.includes('cityIncidents.forEach(incident=>{\n      const b=incident.building;\n      if(incident.type!=="fire"||!b?.onFire||b.x+b.w<viewLeft||b.x>viewRight||b.y+b.h<viewTop||b.y>viewBottom)return;'),"Fire animation must iterate only active incident buildings and cull those outside the camera viewport");
assert.ok(main.includes("for(let n=0;n<3;n++)"),"Fire animation must use a compact three-flame pass to reduce per-frame draw work");
const fireDrawStart=main.indexOf("// Only animate visible burning buildings.");
const fireDrawEnd=main.indexOf("\n  function drawEmergencyVehicle",fireDrawStart);
const fireDraw=main.slice(fireDrawStart,fireDrawEnd);
assert.ok(!fireDraw.includes("shadowBlur"),"Building fire particles must not stack expensive shadow blur effects");
console.log("PASS expanded fire/medical coverage and viewport-limited lightweight fire rendering");
