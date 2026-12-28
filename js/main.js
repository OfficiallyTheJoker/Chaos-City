(() => {
  "use strict";
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const mini = document.getElementById("minimap");
  const mctx = mini.getContext("2d");
  const viewport = document.getElementById("viewport");
  const districtEl = document.getElementById("district");
  const progressEl = document.getElementById("objective-progress");
  const objectiveCard = document.querySelector(".objective-card");
  const toastEl = document.getElementById("toast");
  const pauseOverlay = document.getElementById("pause-overlay");
  const saveState = document.getElementById("save-state");

  const WORLD = { w: 2400, h: 1800, block: 300, road: 92, sidewalk: 18 };
  const keys = new Set();
  const player = { x: 260, y: 260, r: 12, speed: 190, run: 1.65, direction: 0, moving: false, steps: 0 };
  const camera = { x: 0, y: 0 };
  const contact = { x: 2040, y: 1430, r: 28 };
  const buildings = [];
  const props = [];
  let width = 800, height = 600, dpr = 1, last = 0, paused = false, toastTimer = 0;
  let objectiveDone = false;
  let missionIndex = 0;
  let missionKills = 0;
  let waveNumber = 0;
  let waveRespawnAt = 0;
  let resumeWaveRegroup = false;
  let specialUnlocked = false;
  let specialReadyAt = 0;
  const chatteringTeeth = [];
  const toothBursts = [];
  const healthDrops = [];
  let nextHealthSpawnAt = 0;
  const missionTitle = document.querySelector(".objective-card strong");
  const missionDetail = document.querySelector(".objective-card>span:last-of-type");
  const missionList = [
    {title:"MAKE YOUR MARK",detail:"Meet the contact in the Carnival District.",kind:"reach",x:2040,y:1430},
    {title:"WAREHOUSE SWEEP",detail:"Clear the warehouse patrol. Neutralize 5 hostiles.",kind:"kills",goal:5,x:1200,y:780},
    {title:"RECOVER THE DROP",detail:"Recover the marked package at the Industrial Zone drop point. It unlocks Chattering Teeth.",kind:"reach",x:1500,y:900},
    {title:"HOLD THE BLOCK",detail:"Survive and clear 3 enemy waves. Each wave regroups before reinforcements arrive.",kind:"waves",goal:3,x:1140,y:780},
    {title:"DISABLE THE RELAY",detail:"Reach the relay site in Downtown.",kind:"reach",x:660,y:540},
    {title:"NIGHT SHIFT",detail:"Break the nearby patrol network. Neutralize 6 hostiles.",kind:"kills",goal:6,x:1740,y:1160},
    {title:"SAFEHOUSE RUN",detail:"Reach the marked safehouse in the Outskirts.",kind:"reach",x:360,y:1440},
    {title:"BACK ALLEY AMBUSH",detail:"Clear 2 controlled enemy waves without letting the district overwhelm you.",kind:"waves",goal:2,x:480,y:1080},
    {title:"CLEAN THE ROUTE",detail:"Neutralize 5 remaining hostiles along the extraction route.",kind:"kills",goal:5,x:1500,y:360},
    {title:"FINAL EXTRACTION",detail:"Reach the extraction point in the Outskirts to finish the operation.",kind:"reach",x:300,y:1500}
  ];
  const missionMarkers = [];
  let resettingSave = false;
  let joystick = { active: false, x: 0, y: 0, pointer: null };
  let runTouch = false;
  // Alpha 0.2 — combat and enemy AI
  const combat = {
    health: 100, maxHealth: 100, invulnerable: 0, dodgeTime: 0, dodgeCooldown: 0,
    attackCooldown: 0, attackFlash: 0, defeated: 0, gameOver: false
  };
  const enemies = [];
  const patrolPoints = [
    [{x:560,y:240},{x:760,y:240},{x:760,y:420},{x:560,y:420}],
    [{x:1120,y:680},{x:1320,y:680},{x:1320,y:860},{x:1120,y:860}],
    [{x:1740,y:1160},{x:1940,y:1160},{x:1940,y:1360},{x:1740,y:1360}],
    [{x:430,y:1050},{x:620,y:1050},{x:620,y:1240},{x:430,y:1240}],
    [{x:1460,y:300},{x:1660,y:300},{x:1660,y:470},{x:1460,y:470}]
  ];
  patrolPoints.forEach((route,i)=>enemies.push({
    x:route[0].x,y:route[0].y,r:13,health:60,maxHealth:60,route,index:1,
    state:"patrol",facing:0,speed:68,alert:0,attackCooldown:0,hitFlash:0,id:i,
    homeX:route[0].x,homeY:route[0].y,respawnAt:0
  }));
  const healthFill=document.getElementById("health-fill");
  const healthValue=document.getElementById("health-value");
  const threatEl=document.getElementById("threat-level");
  const enemyCountEl=document.getElementById("enemy-count");
  const combatCard=document.querySelector(".combat-card");
  function updateHealthUI(){
    healthFill.style.width=(combat.health/combat.maxHealth*100)+"%";
    healthFill.style.background=combat.health<30?"#f04444":combat.health<60?"#e6b94b":"#39d353";
    healthValue.textContent=Math.ceil(combat.health);
    threatEl.textContent=combat.gameOver?"DOWN":enemies.some(e=>e.state==="chase"||e.state==="attack")?"HOSTILE":enemies.some(e=>e.state==="search")?"SEARCHING":"CLEAR";
    const active=enemies.filter(e=>e.health>0 && Math.hypot(e.x-player.x,e.y-player.y)<520).length;
    enemyCountEl.textContent=active+" HOSTILE"+(active===1?"":"S")+" IN RANGE";
    combatCard.classList.toggle("alert",threatEl.textContent!=="CLEAR");
  }
  function damagePlayer(amount){
    if(combat.invulnerable>0||combat.dodgeTime>0||combat.gameOver)return;
    combat.health=Math.max(0,combat.health-amount);
    combat.invulnerable=.75;
    showToast("HIT TAKEN — "+Math.ceil(combat.health)+" HEALTH");
    if(combat.health<=0){combat.gameOver=true;showToast("YOU'RE DOWN — RELOAD TO RESTART FROM YOUR LAST SAVE");}
    updateHealthUI();
  }
  function damageEnemy(e,amount){
    if(!e||e.health<=0)return;
    e.health=Math.max(0,e.health-amount);e.hitFlash=.18;
    if(e.health<=0){combat.defeated++;e.respawnAt=performance.now()+90000;missionKill();}
  }
  function attack(){
    if(paused||combat.gameOver||combat.attackCooldown>0)return;
    combat.attackCooldown=.42;combat.attackFlash=.18;
    const reach=74,arc=.82;
    let hits=0;
    enemies.forEach(e=>{
      if(e.health<=0)return;
      const dx=e.x-player.x,dy=e.y-player.y,dist=Math.hypot(dx,dy);
      const angle=Math.atan2(dy,dx);
      let diff=Math.atan2(Math.sin(angle-player.direction),Math.cos(angle-player.direction));
      if(dist<reach+e.r&&Math.abs(diff)<arc){
        damageEnemy(e,35);e.state="chase";e.alert=5;
        const push=18/(dist||1);e.x+=dx*push;e.y+=dy*push;hits++;
        if(e.health<=0)showToast("HOSTILE NEUTRALIZED");
      }
    });
    if(!hits)showToast("SWING — NO TARGET IN RANGE");
    updateHealthUI();
  }
  function dodge(){
    if(paused||combat.gameOver||combat.dodgeCooldown>0)return;
    combat.dodgeTime=.28;combat.dodgeCooldown=1.15;combat.invulnerable=Math.max(combat.invulnerable,.34);
    showToast("DODGE!");
  }
  function updateCombat(dt){
    if(combat.gameOver)return;
    combat.invulnerable=Math.max(0,combat.invulnerable-dt);
    combat.dodgeTime=Math.max(0,combat.dodgeTime-dt);
    combat.dodgeCooldown=Math.max(0,combat.dodgeCooldown-dt);
    combat.attackCooldown=Math.max(0,combat.attackCooldown-dt);
    combat.attackFlash=Math.max(0,combat.attackFlash-dt);
    enemies.forEach(e=>{
      if(e.health<=0){
        const controlledWave=missionList[missionIndex] && missionList[missionIndex].kind==="waves";
        if(!controlledWave && e.respawnAt && performance.now()>=e.respawnAt && enemies.filter(v=>v.health>0).length<5){
          const angle=rand(0,Math.PI*2),dist=rand(360,520);
          const safe=nearestOpenGround(clamp(player.x+Math.cos(angle)*dist,20,WORLD.w-20),clamp(player.y+Math.sin(angle)*dist,20,WORLD.h-20),e.r);
          e.x=safe.x;e.y=safe.y;e.health=e.maxHealth;e.state="patrol";e.alert=0;e.attackCooldown=0;e.respawnAt=0;
          showToast("PATROL REINFORCEMENTS ENTERED THE DISTRICT");
        }
        return;
      }
      e.attackCooldown=Math.max(0,e.attackCooldown-dt);
      e.hitFlash=Math.max(0,e.hitFlash-dt);
      if(e.burnUntil && performance.now()<e.burnUntil && performance.now()>=e.burnNextAt){
        e.burnNextAt=performance.now()+500;damageEnemy(e,5);
      }
      const dist=Math.hypot(player.x-e.x,player.y-e.y);
      if(dist<245){e.state="chase";e.alert=4.5;}
      else if(e.state==="chase"||e.state==="attack"){
        e.alert-=dt;if(e.alert<=0)e.state="search";
      }
      if(e.state==="patrol"){
        const p=e.route[e.index],dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy);
        if(d<8)e.index=(e.index+1)%e.route.length;
        else{e.facing=Math.atan2(dy,dx);moveEnemy(e,dx/d*e.speed*dt,dy/d*e.speed*dt);}
      }else if(e.state==="chase"||e.state==="attack"){
        if(dist>30){e.facing=Math.atan2(player.y-e.y,player.x-e.x);moveEnemy(e,Math.cos(e.facing)*112*dt,Math.sin(e.facing)*112*dt);e.state="chase";}
        else{e.state="attack";if(e.attackCooldown<=0){e.attackCooldown=1.05;damagePlayer(9);}}
      }else if(e.state==="search"){
        e.alert-=dt;if(e.alert<=0)e.state="patrol";
      }
    });
    updateHealthUI();
  }
  function moveEnemy(e,dx,dy){
    const nx=e.x+dx,ny=e.y+dy;
    const blockedByBuilding=(x,y)=>buildings.some(b=>circleRect(x,y,e.r,b));
    if(!blockedByBuilding(nx,e.y))e.x=clamp(nx,10,WORLD.w-10);
    if(!blockedByBuilding(e.x,ny))e.y=clamp(ny,10,WORLD.h-10);
  }
  function drawCombat(ctx){
    enemies.forEach(e=>{
      if(e.health<=0)return;
      if(window.ChaosArt) window.ChaosArt.drawEnemy(ctx,e,performance.now());
      if(e.health<e.maxHealth||e.state==="chase"||e.state==="attack"){
        ctx.fillStyle="#1b1118";ctx.fillRect(e.x-17,e.y-29,34,4);
        ctx.fillStyle="#f04444";ctx.fillRect(e.x-17,e.y-29,34*(e.health/e.maxHealth),4);
      }
      if(e.state==="chase"||e.state==="attack"){
        ctx.fillStyle="#f04444";ctx.font="bold 10px Inter";ctx.textAlign="center";ctx.fillText("!",e.x,e.y-36);
      }
    });
    if(combat.attackFlash>0){
      ctx.save();ctx.translate(player.x,player.y);ctx.rotate(player.direction);
      ctx.strokeStyle="#39d353";ctx.shadowColor="#39d353";ctx.shadowBlur=15;ctx.lineWidth=4;
      ctx.beginPath();ctx.arc(0,0,57,-.72,.72);ctx.stroke();ctx.restore();
    }
  }


  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const seeded = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  function buildCity() {
    let id = 0;
    for (let y = 0; y < WORLD.h; y += WORLD.block) {
      for (let x = 0; x < WORLD.w; x += WORLD.block) {
        const inset = WORLD.road / 2 + WORLD.sidewalk + 10;
        const bx = x + inset, by = y + inset;
        const bw = WORLD.block - inset * 2, bh = WORLD.block - inset * 2;
        if (seeded(++id) > .12) {
          const split = seeded(id + 22) > .55;
          if (split) {
            buildings.push(makeBuilding(bx, by, bw * .47, bh, id));
            buildings.push(makeBuilding(bx + bw * .53, by, bw * .47, bh, id + 80));
          } else buildings.push(makeBuilding(bx, by, bw, bh, id));
        } else {
          props.push({ x: bx + bw / 2, y: by + bh / 2, type: "lot", w: bw, h: bh });
          for (let i = 0; i < 5; i++) props.push({ x: bx + rand(15, bw - 15), y: by + rand(15, bh - 15), type: "tree" });
        }
      }
    }
  }
  function makeBuilding(x, y, w, h, id) {
    const styles = [
      { color:"#21192a", roof:"#383044", neon:"#8529cf", label:"HOTEL", type:"tower" },
      { color:"#1b2029", roof:"#343d4b", neon:"#39d353", label:"ARCADE", type:"glass" },
      { color:"#251b30", roof:"#40304b", neon:"#f04444", label:"GARAGE", type:"industrial" },
      { color:"#1a2427", roof:"#30423e", neon:"#39d353", label:"MARKET", type:"shop" },
      { color:"#211b29", roof:"#3d2d4b", neon:"#d56cff", label:"CLUB", type:"club" }
    ];
    const selected={...styles[id%styles.length]};
    // Some nightlife venues are adult-only strip clubs; the rest remain regular clubs.
    if(selected.type==="club" && id%10===4){
      selected.label="STRIP CLUB";
      selected.neon="#ff4fa3";
      selected.roof="#48243c";
      selected.type="stripClub";
    }
    return { x,y,w,h,id,...selected };
  }
  buildCity();

  // Buildings stay sealed during this alpha. Enemy spawns and patrol nodes
  // are snapped to open streets/sidewalks after the city geometry is generated.
  function openGround(x,y,r=15) {
    return x>=r && y>=r && x<=WORLD.w-r && y<=WORLD.h-r &&
      !buildings.some(b=>circleRect(x,y,r,b));
  }
  function nearestOpenGround(x,y,r=15) {
    if(openGround(x,y,r)) return {x,y};
    for(let radius=18;radius<=260;radius+=12){
      for(let a=0;a<Math.PI*2;a+=Math.PI/12){
        const px=clamp(x+Math.cos(a)*radius,r,WORLD.w-r);
        const py=clamp(y+Math.sin(a)*radius,r,WORLD.h-r);
        if(openGround(px,py,r)) return {x:px,y:py};
      }
    }
    return {x:WORLD.road/2+12,y:WORLD.road/2+12};
  }
  const industrialDrop = nearestOpenGround(1500, 900, player.r);
  missionList[2].x = industrialDrop.x;
  missionList[2].y = industrialDrop.y;
  missionList.forEach(m=>{
    if(Number.isFinite(m.x)&&Number.isFinite(m.y)){
      const safe=nearestOpenGround(m.x,m.y,player.r);m.x=safe.x;m.y=safe.y;
    }
  });
  patrolPoints.forEach(route=>route.forEach((p,i)=>{
    const safe=nearestOpenGround(p.x,p.y,15);
    route[i]={x:safe.x,y:safe.y};
  }));
  enemies.forEach(e=>{
    const safe=nearestOpenGround(e.route[0].x,e.route[0].y,e.r);
    e.x=safe.x;e.y=safe.y;e.index=1;
  });

  function resize() {
    const rect = viewport.getBoundingClientRect();
    width = Math.max(320, rect.width);
    height = Math.max(320, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2300);
  }
  function saveGame() {
    try {
      const snapshot = { version:3, x:player.x, y:player.y, objectiveDone, missionIndex, missionKills, waveNumber, waveRespawnPending:waveRespawnAt>0, specialUnlocked, specialReadyAt };
      localStorage.setItem("chaosCityAlpha01", JSON.stringify(snapshot));
      saveState.innerHTML = "<i></i> PROGRESS SAVED";
    } catch (_) { saveState.textContent = "LOCAL SAVE UNAVAILABLE"; }
  }
  function loadGame() {
    try {
      const data = JSON.parse(localStorage.getItem("chaosCityAlpha01") || "null");
      if (!data || typeof data !== "object") return;
      if (Number.isFinite(data.x)) player.x = clamp(data.x, 20, WORLD.w - 20);
      if (Number.isFinite(data.y)) player.y = clamp(data.y, 20, WORLD.h - 20);
      objectiveDone = !!data.objectiveDone;
      // Older saves only stored objectiveDone. Preserve players who had already
      // completed the opening contact objective before missionIndex was added.
      missionIndex = Number.isInteger(data.missionIndex)
        ? clamp(data.missionIndex, 0, missionList.length)
        : (objectiveDone ? 1 : 0);
      missionKills = Number.isFinite(data.missionKills) ? Math.max(0, data.missionKills) : 0;
      waveNumber = Number.isFinite(data.waveNumber) ? Math.max(0, data.waveNumber) : 0;
      resumeWaveRegroup = !!data.waveRespawnPending;
      specialUnlocked = !!data.specialUnlocked;
      specialReadyAt = Number.isFinite(data.specialReadyAt)?data.specialReadyAt:0;
    } catch (_) {}
  }
  loadGame();
  if (resumeWaveRegroup) waveRespawnAt = performance.now() + 25000;
  function renderMission(){
    const m=missionList[missionIndex];
    if(!m){missionTitle.textContent="OPERATION COMPLETE";missionDetail.textContent="The city is quiet. More contracts coming soon.";objectiveCard.classList.remove("objective-complete-hidden");progressEl.style.width="100%";return;}
    objectiveCard.classList.remove("objective-complete-hidden");
    missionTitle.textContent=m.title;
    missionDetail.textContent=m.kind==="kills" ? m.detail+" ("+missionKills+"/"+m.goal+")" : m.kind==="waves" ? m.detail+" ("+waveNumber+"/"+m.goal+")" : m.detail;
    progressEl.style.width=(m.kind==="kills"?missionKills/m.goal:m.kind==="waves"?waveNumber/m.goal:0)*100+"%";
    updateSpecialButton();
  }
  function completeMission(){
    const finished=missionList[missionIndex];
    if(!finished)return;
    showToast(finished.title+" — CONTRACT COMPLETE");
    if(missionIndex===2 && !specialUnlocked){specialUnlocked=true;specialReadyAt=0;showToast("PACKAGE RECOVERED — CHATTERING TEETH UNLOCKED");}
    missionIndex++;missionKills=0;waveNumber=0;waveRespawnAt=0;objectiveDone=missionIndex>0;
    renderMission();saveGame();
  }
  function missionKill(){
    const m=missionList[missionIndex];if(!m)return;
    if(m.kind==="kills"){missionKills++;renderMission();if(missionKills>=m.goal)completeMission();else saveGame();}
    if(m.kind==="waves"){
      missionKills++;
      if(enemies.every(e=>e.health<=0)){
        waveNumber++;
        if(waveNumber>=m.goal)completeMission();
        else{waveRespawnAt=performance.now()+25000;showToast("WAVE "+waveNumber+" CLEARED — REGROUP 25 SECONDS");renderMission();saveGame();}
      }
    }
  }
  renderMission();

  function circleRect(cx, cy, r, b) {
    const nx = clamp(cx, b.x, b.x + b.w), ny = clamp(cy, b.y, b.y + b.h);
    return (cx - nx) ** 2 + (cy - ny) ** 2 < r ** 2;
  }
  function blocked(x, y) {
    if (x < player.r || y < player.r || x > WORLD.w - player.r || y > WORLD.h - player.r) return true;
    return buildings.some(b => circleRect(x, y, player.r, b));
  }
  // If a saved position overlaps a newly sealed building, relocate to the nearest street.
  if (blocked(player.x,player.y)) {
    const safe=nearestOpenGround(player.x,player.y,player.r);
    player.x=safe.x;player.y=safe.y;
  }
  function update(dt) {
    if (paused) return;
    updateCombat(dt);
    if (combat.gameOver) return;
    updateChatteringTeeth(dt);
    updateHealthDrops();
    let dx = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
    let dy = (keys.has("s") || keys.has("arrowdown") ? 1 : 0) - (keys.has("w") || keys.has("arrowup") ? 1 : 0);
    dx += joystick.x; dy += joystick.y;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    player.moving = len > .08;
    const running = keys.has("shift") || runTouch;
    const velocity = player.speed * (running ? player.run : 1) * (combat.dodgeTime>0?2.5:1) * dt;
    if (player.moving) {
      player.direction = Math.atan2(dy, dx);
      const nx = player.x + dx * velocity;
      const ny = player.y + dy * velocity;
      if (!blocked(nx, player.y)) player.x = nx;
      if (!blocked(player.x, ny)) player.y = ny;
      player.steps += dt * (running ? 14 : 9);
    }
    camera.x = clamp(player.x - width / 2, 0, WORLD.w - width);
    camera.y = clamp(player.y - height / 2, 0, WORLD.h - height);
    const activeMission=missionList[missionIndex];
    if(activeMission && activeMission.kind==="reach" && Math.hypot(player.x-activeMission.x,player.y-activeMission.y)<68){
      if(missionIndex===0)showToast("CONTACT FOUND — CONTRACT ACCEPTED");
      completeMission();
    }
    if(activeMission && activeMission.kind==="waves" && waveRespawnAt>0 && performance.now()>=waveRespawnAt){
      const dead=enemies.filter(e=>e.health<=0);
      dead.slice(0,3).forEach((e,i)=>{const safe=nearestOpenGround(clamp(player.x+360+i*65,20,WORLD.w-20),clamp(player.y+220,20,WORLD.h-20),e.r);e.x=safe.x;e.y=safe.y;e.health=e.maxHealth;e.state="patrol";e.alert=0;e.respawnAt=0;});
      waveRespawnAt=0;showToast("WAVE "+(waveNumber+1)+" — HOSTILES INBOUND");saveGame();
    }
    districtEl.textContent = player.x > 1500 && player.y > 1100 ? "CARNIVAL DISTRICT" : player.x > 1200 ? "INDUSTRIAL ZONE" : player.y < 650 ? "DOWNTOWN" : "THE OUTSKIRTS";
  }

  function drawWorld() {
    ctx.fillStyle = "#101319"; ctx.fillRect(0, 0, width, height);
    ctx.save(); ctx.translate(-camera.x, -camera.y);
    // Roads and city grid
    for (let x = 0; x <= WORLD.w; x += WORLD.block) {
      ctx.fillStyle = "#20212a"; ctx.fillRect(x - WORLD.road / 2, 0, WORLD.road, WORLD.h);
      ctx.fillStyle = "#161820"; ctx.fillRect(x - WORLD.road / 2 - 18, 0, 18, WORLD.h); ctx.fillRect(x + WORLD.road / 2, 0, 18, WORLD.h);
      ctx.strokeStyle = "#b78a382c"; ctx.lineWidth = 2; ctx.setLineDash([18, 22]); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD.h); ctx.stroke(); ctx.setLineDash([]);
    }
    for (let y = 0; y <= WORLD.h; y += WORLD.block) {
      ctx.fillStyle = "#20212a"; ctx.fillRect(0, y - WORLD.road / 2, WORLD.w, WORLD.road);
      ctx.fillStyle = "#161820"; ctx.fillRect(0, y - WORLD.road / 2 - 18, WORLD.w, 18); ctx.fillRect(0, y + WORLD.road / 2, WORLD.w, 18);
      ctx.strokeStyle = "#b78a382c"; ctx.lineWidth = 2; ctx.setLineDash([18, 22]); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD.w, y); ctx.stroke(); ctx.setLineDash([]);
    }
    // Crosswalks
    ctx.fillStyle = "#9a9aa522";
    for (let x = 0; x <= WORLD.w; x += WORLD.block) for (let y = 0; y <= WORLD.h; y += WORLD.block) {
      for (let i = -3; i <= 3; i++) { ctx.fillRect(x + i * 7 - 2, y - 48, 4, 18); ctx.fillRect(x + i * 7 - 2, y + 30, 4, 18); }
    }
    // Lots, buildings and street props
    props.forEach(p => {
      if (p.type === "lot") { ctx.fillStyle = "#151b1b"; ctx.fillRect(p.x, p.y, p.w, p.h); ctx.strokeStyle = "#39d35333"; ctx.strokeRect(p.x + 5, p.y + 5, p.w - 10, p.h - 10); }
      else { ctx.fillStyle = "#153326"; ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = "#39d35355"; ctx.stroke(); }
    });
    buildings.forEach(b => {
      // Raised footprint, roof deck and detailed facade.
      ctx.fillStyle="#05060a99";ctx.fillRect(b.x+12,b.y+14,b.w,b.h);
      ctx.fillStyle="#0b0c12";ctx.fillRect(b.x-4,b.y-4,b.w+8,b.h+8);
      ctx.fillStyle=b.roof;ctx.fillRect(b.x-1,b.y-1,b.w+2,b.h+2);
      ctx.fillStyle=b.color;ctx.fillRect(b.x+5,b.y+5,b.w-10,b.h-10);
      ctx.strokeStyle=b.neon+"99";ctx.lineWidth=2;ctx.strokeRect(b.x+2,b.y+2,b.w-4,b.h-4);
      // Rooftop machinery and service hatches.
      ctx.fillStyle="#10131c";ctx.fillRect(b.x+13,b.y+14,Math.max(24,b.w*.28),18);
      ctx.strokeStyle="#77809488";ctx.lineWidth=1;ctx.strokeRect(b.x+13,b.y+14,Math.max(24,b.w*.28),18);
      ctx.fillStyle="#596273";ctx.fillRect(b.x+18,b.y+19,Math.max(14,b.w*.28-10),3);
      ctx.fillStyle="#151923";ctx.fillRect(b.x+b.w-38,b.y+b.h-34,25,19);
      ctx.strokeStyle="#a9b3c555";ctx.strokeRect(b.x+b.w-38,b.y+b.h-34,25,19);
      // Repeating illuminated windows and structural ribs.
      for(let wx=b.x+12;wx<b.x+b.w-10;wx+=20){
        ctx.fillStyle="#090d16";ctx.fillRect(wx,b.y+43,11,b.h-58);
        for(let wy=b.y+48;wy<b.y+b.h-18;wy+=23){
          ctx.fillStyle=seeded(Math.floor(wx*3+wy+b.id))>.38?b.neon:"#647080";
          ctx.globalAlpha=seeded(Math.floor(wx+wy))>.5?.82:.28;
          ctx.fillRect(wx+2,wy,7,7);
        }
        ctx.globalAlpha=1;
        ctx.strokeStyle="#ffffff18";ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(wx-2,b.y+38);ctx.lineTo(wx-2,b.y+b.h-9);ctx.stroke();
      }
      // Large rooftop sign and sealed entrance.
      const signWidth=b.type==="stripClub"?Math.min(b.w-12,Math.max(54,b.w*.82)):b.w*.64;
      const signX=b.x+(b.w-signWidth)/2;
      ctx.fillStyle="#080910";ctx.fillRect(signX,b.y+b.h*.42,signWidth,22);
      ctx.strokeStyle=b.neon;ctx.lineWidth=1.5;ctx.strokeRect(signX,b.y+b.h*.42,signWidth,22);
      ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=10;
      ctx.font=b.type==="stripClub"?"900 7px Inter":"900 10px Inter";
      ctx.textAlign="center";ctx.fillText(b.label,b.x+b.w/2,b.y+b.h*.42+15);ctx.shadowBlur=0;
      ctx.fillStyle="#090a10";ctx.fillRect(b.x+b.w*.39,b.y+b.h-17,b.w*.22,12);
      ctx.fillStyle="#f04444";ctx.fillRect(b.x+b.w*.39,b.y+b.h-18,b.w*.22,2);
      ctx.fillStyle="#f7a0a5";ctx.font="bold 6px Inter";ctx.fillText("LOCKED",b.x+b.w/2,b.y+b.h-22);
      // Four glowing corner beacons.
      [[b.x+5,b.y+5],[b.x+b.w-5,b.y+5],[b.x+5,b.y+b.h-5],[b.x+b.w-5,b.y+b.h-5]].forEach(([px,py])=>{
        ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=7;ctx.fillRect(px-2,py-2,4,4);
      });
      ctx.shadowBlur=0;
    });
    // Enemies and combat effects
    drawCombat(ctx);
    // The Industrial Zone package is a visible pickup inside its objective marker.
    if(missionIndex===2){
      const p=missionList[2];ctx.save();ctx.translate(p.x,p.y);ctx.shadowColor="#ffcf5a";ctx.shadowBlur=18;
      ctx.fillStyle="#4b3215";ctx.strokeStyle="#ffcf5a";ctx.lineWidth=2;ctx.fillRect(-11,-9,22,18);ctx.strokeRect(-11,-9,22,18);
      ctx.fillStyle="#ffcf5a";ctx.fillRect(-2,-9,4,18);ctx.fillRect(-11,-2,22,4);ctx.restore();
    }
    // Active mission destination marker for both travel and combat contracts.
    const activeMission=missionList[missionIndex];
    if(activeMission && Number.isFinite(activeMission.x)){
      const pulse=1+Math.sin(performance.now()/250)*.16;
      ctx.save();ctx.translate(activeMission.x,activeMission.y);
      ctx.strokeStyle="#39d353";ctx.shadowColor="#39d353";ctx.shadowBlur=20;ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(0,0,22*pulse,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.moveTo(-34,0);ctx.lineTo(34,0);ctx.moveTo(0,-34);ctx.lineTo(0,34);ctx.stroke();
      ctx.fillStyle="#39d353";ctx.font="bold 10px Inter";ctx.textAlign="center";
      ctx.fillText(missionIndex===0?"CONTACT":missionIndex===2?"DROP":activeMission.kind==="reach"?"OBJECTIVE":"MISSION AREA",0,-43);
      ctx.restore();
    }
    healthDrops.forEach(p=>{
      ctx.save();ctx.translate(p.x,p.y);ctx.shadowColor="#39dfff";ctx.shadowBlur=15;
      ctx.fillStyle="#123a48";ctx.strokeStyle="#55e8ff";ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(0,0,10+Math.sin(performance.now()/180)*1.5,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.fillStyle="#d8fbff";ctx.font="bold 12px Inter";ctx.textAlign="center";ctx.fillText("+",0,4);ctx.restore();
    });
    chatteringTeeth.forEach(t=>{
      ctx.save();ctx.translate(t.x,t.y);ctx.rotate(performance.now()/90);
      ctx.shadowColor="#ff4fa3";ctx.shadowBlur=14;ctx.fillStyle="#f5e8d8";ctx.strokeStyle="#ff4fa3";ctx.lineWidth=2;
      for(let i=0;i<8;i++){const a=i*Math.PI/4;ctx.beginPath();ctx.moveTo(Math.cos(a)*13,Math.sin(a)*13);ctx.lineTo(Math.cos(a+.22)*5,Math.sin(a+.22)*5);ctx.lineTo(Math.cos(a+.44)*13,Math.sin(a+.44)*13);ctx.closePath();ctx.fill();ctx.stroke();}
      ctx.restore();
    });
    toothBursts.forEach(b=>{
      const age=(performance.now()-b.at)/350;ctx.save();ctx.globalAlpha=1-age;ctx.strokeStyle="#ff7b28";ctx.shadowColor="#ff3b18";ctx.shadowBlur=25;ctx.lineWidth=5;
      ctx.beginPath();ctx.arc(b.x,b.y,18+age*75,0,Math.PI*2);ctx.stroke();ctx.restore();
    });
    // Animated original player sprite, isolated from game logic.
    if(window.ChaosArt) window.ChaosArt.drawPlayer(ctx,player,performance.now());
    ctx.restore();
  }

  function drawMiniMap() {
    const w=mini.width,h=mini.height;mctx.fillStyle="#0b1013";mctx.fillRect(0,0,w,h);
    const sx=w/WORLD.w,sy=h/WORLD.h;
    mctx.fillStyle="#252630";
    for(let x=0;x<=WORLD.w;x+=WORLD.block)mctx.fillRect((x-WORLD.road/2)*sx,0,WORLD.road*sx,h);
    for(let y=0;y<=WORLD.h;y+=WORLD.block)mctx.fillRect(0,(y-WORLD.road/2)*sy,w,WORLD.road*sy);
    mctx.fillStyle="#6a4a79";buildings.forEach(b=>mctx.fillRect(b.x*sx,b.y*sy,b.w*sx,b.h*sy));
    const m=missionList[missionIndex];
    if(m&&Number.isFinite(m.x)){
      const mx=m.x*sx,my=m.y*sy;
      mctx.save();mctx.strokeStyle="#39d353";mctx.fillStyle="#39d353";mctx.lineWidth=2;
      mctx.beginPath();mctx.arc(mx,my,5,0,Math.PI*2);mctx.fill();
      mctx.beginPath();mctx.moveTo(mx,my-9);mctx.lineTo(mx-5,my-3);mctx.lineTo(mx+5,my-3);mctx.closePath();mctx.fill();
      mctx.restore();
    }
    healthDrops.forEach(p=>{mctx.fillStyle="#55e8ff";mctx.fillRect(p.x*sx-2,p.y*sy-2,4,4);});
    mctx.strokeStyle="#39d353";mctx.lineWidth=1;mctx.strokeRect(camera.x*sx,camera.y*sy,width*sx,height*sy);
    mctx.fillStyle="#fff";mctx.beginPath();mctx.arc(player.x*sx,player.y*sy,3,0,Math.PI*2);mctx.fill();
  }

  function frame(time) {
    const dt = Math.min((time - last) / 1000 || 0, .04); last = time;
    update(dt); drawWorld(); drawMiniMap(); requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function updateSpecialButton(){
    const btn=document.getElementById("special-btn");if(!btn)return;
    if(!specialUnlocked){btn.textContent="TEETH LOCKED";btn.disabled=true;btn.title="Recover the Industrial Zone package to unlock";return;}
    const left=Math.max(0,specialReadyAt-Date.now());
    btn.disabled=left>0;
    btn.textContent=left>0?"TEETH "+Math.ceil(left/60000)+"M":"DROP TEETH [G]";
    btn.title=left>0?"Chattering Teeth cooldown":"Deploy chattering teeth";
  }
  function useSpecialAbility(){
    if(paused||combat.gameOver)return;
    if(!specialUnlocked){showToast("RECOVER THE INDUSTRIAL PACKAGE TO UNLOCK THIS ABILITY");return;}
    if(Date.now()<specialReadyAt){updateSpecialButton();showToast("CHATTERING TEETH RECHARGING");return;}
    const targets=enemies.filter(e=>e.health>0&&(e.state==="chase"||e.state==="attack"||Math.hypot(e.x-player.x,e.y-player.y)<245));
    if(!targets.length){showToast("NO DETECTED HOSTILES — TEETH NOT DEPLOYED");return;}
    chatteringTeeth.push({x:player.x,y:player.y,createdAt:performance.now(),expiresAt:performance.now()+4200,biteAt:0,targetId:null});
    specialReadyAt=Date.now()+20*60*1000;saveGame();updateSpecialButton();
    showToast("CHATTERING TEETH DEPLOYED — TARGET ACQUIRED");
  }
  function updateChatteringTeeth(dt){
    const now=performance.now();
    for(let i=chatteringTeeth.length-1;i>=0;i--){
      const t=chatteringTeeth[i];
      const candidates=enemies.filter(e=>e.health>0&&(e.state==="chase"||e.state==="attack"||Math.hypot(e.x-player.x,e.y-player.y)<245));
      let target=candidates.find(e=>e.id===t.targetId)||candidates.sort((a,b)=>Math.hypot(a.x-t.x,a.y-t.y)-Math.hypot(b.x-t.x,b.y-t.y))[0];
      if(target){
        t.targetId=target.id;const dx=target.x-t.x,dy=target.y-t.y,d=Math.hypot(dx,dy)||1;
        if(d>18){t.x+=dx/d*230*dt;t.y+=dy/d*230*dt;}
        else if(now>=t.biteAt){damageEnemy(target,5);target.state="chase";target.alert=4;t.biteAt=now+450;}
      }
      if(now>=t.expiresAt){
        toothBursts.push({x:t.x,y:t.y,at:now});
        enemies.forEach(e=>{if(e.health>0&&Math.hypot(e.x-t.x,e.y-t.y)<=105){damageEnemy(e,28);if(e.health>0){e.burnUntil=now+2500;e.burnNextAt=now+500;}}});
        chatteringTeeth.splice(i,1);showToast("TEETH DETONATED — FIRE DAMAGE");
      }
    }
    for(let i=toothBursts.length-1;i>=0;i--)if(now-toothBursts[i].at>350)toothBursts.splice(i,1);
  }
  function spawnHealthDrop(){
    if(healthDrops.length>=4)return;
    for(let tries=0;tries<18;tries++){
      const a=rand(0,Math.PI*2),d=rand(260,620);
      const p=nearestOpenGround(clamp(player.x+Math.cos(a)*d,25,WORLD.w-25),clamp(player.y+Math.sin(a)*d,25,WORLD.h-25),10);
      if(Math.hypot(p.x-player.x,p.y-player.y)>180&&!healthDrops.some(h=>Math.hypot(h.x-p.x,h.y-p.y)<90)){
        healthDrops.push({x:p.x,y:p.y,expiresAt:performance.now()+90000});return;
      }
    }
  }
  function updateHealthDrops(){
    const now=performance.now();
    if(!nextHealthSpawnAt)nextHealthSpawnAt=now+12000;
    if(now>=nextHealthSpawnAt){spawnHealthDrop();nextHealthSpawnAt=now+45000;}
    for(let i=healthDrops.length-1;i>=0;i--){
      const p=healthDrops[i];
      if(Math.hypot(player.x-p.x,player.y-p.y)<24){
        if(combat.health<combat.maxHealth){combat.health=Math.min(combat.maxHealth,combat.health+combat.maxHealth*.10);showToast("HEALTH PICKUP +10%");updateHealthUI();healthDrops.splice(i,1);}
      }else if(now>=p.expiresAt)healthDrops.splice(i,1);
    }
  }
  function interact() {
    const m=missionList[missionIndex];
    if(m && m.kind==="reach" && Math.hypot(player.x-m.x,player.y-m.y)<105){completeMission();}
    else if(m)showToast(m.kind==="kills"?"CONTRACT: NEUTRALIZE "+m.goal+" HOSTILES":m.kind==="waves"?"CONTRACT: CLEAR "+m.goal+" ENEMY WAVES":"NO OBJECTIVE IN RANGE — FOLLOW THE GREEN MARKER");
    else showToast("OPERATION COMPLETE — MORE CONTRACTS COMING SOON");
  }
  function togglePause(force) {
    paused = typeof force === "boolean" ? force : !paused;
    pauseOverlay.classList.toggle("hidden", !paused);
    document.getElementById("pause-btn").textContent = paused ? "▶" : "Ⅱ";
    if (paused) saveGame();
  }
  document.getElementById("pause-btn").addEventListener("click", () => togglePause());
  document.getElementById("resume-btn").addEventListener("click", () => togglePause(false));
  document.getElementById("reset-save-btn").addEventListener("click", () => {
    const confirmed = window.confirm("Wipe all CHAOS CITY save data on this device and start a completely new game? This cannot be undone.");
    if (!confirmed) return;
    resettingSave = true;
    try { localStorage.removeItem("chaosCityAlpha01"); } catch (_) {}
    window.location.reload();
  });
  document.getElementById("interact-btn").addEventListener("click", interact);
  document.getElementById("attack-btn").addEventListener("pointerdown", e=>{e.preventDefault();attack();});
  document.getElementById("dodge-btn").addEventListener("pointerdown", e=>{e.preventDefault();dodge();});
  document.getElementById("special-btn").addEventListener("click", useSpecialAbility);
  document.getElementById("run-btn").addEventListener("pointerdown", e => { e.preventDefault(); runTouch = true; });
  ["pointerup", "pointercancel", "pointerleave"].forEach(ev => document.getElementById("run-btn").addEventListener(ev, () => runTouch = false));
  window.addEventListener("keydown", e => {
    const key = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) e.preventDefault();
    keys.add(key);
    if ((key === " " || key === "q") && !e.repeat) attack();
    if (key === "f" && !e.repeat) dodge();
    if (key === "g" && !e.repeat) useSpecialAbility();
    if (key === "e" && !e.repeat) interact();
    if (key === "escape" && !e.repeat) togglePause();
  });
  window.addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => { keys.clear(); runTouch = false; });

  const zone = document.getElementById("stick-zone"), stick = document.getElementById("stick");
  function moveStick(e) {
    const r = zone.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let x = e.clientX - cx, y = e.clientY - cy; const max = r.width * .34, len = Math.hypot(x, y);
    if (len > max) { x = x / len * max; y = y / len * max; }
    joystick.x = x / max; joystick.y = y / max;
    stick.style.transform = `translate(${x}px,${y}px)`;
  }
  zone.addEventListener("pointerdown", e => { e.preventDefault(); joystick.active = true; joystick.pointer = e.pointerId; zone.setPointerCapture(e.pointerId); moveStick(e); });
  zone.addEventListener("pointermove", e => { if (joystick.active && e.pointerId === joystick.pointer) moveStick(e); });
  function releaseStick() { joystick.active = false; joystick.pointer = null; joystick.x = 0; joystick.y = 0; stick.style.transform = "translate(0,0)"; }
  zone.addEventListener("pointerup", releaseStick); zone.addEventListener("pointercancel", releaseStick);

  renderMission();
  updateHealthUI();
  updateSpecialButton();
  showToast("WELCOME TO CHAOS CITY — YOUR FIRST CONTRACT IS LIVE");
  setInterval(() => { if (!resettingSave) saveGame(); }, 15000);
  setInterval(updateSpecialButton,1000);
  window.addEventListener("beforeunload", () => { if (!resettingSave) saveGame(); });
})();