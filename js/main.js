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
    state:"patrol",facing:0,speed:68,alert:0,attackCooldown:0,hitFlash:0,id:i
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
        e.health=Math.max(0,e.health-35);e.hitFlash=.18;e.state="chase";e.alert=5;
        const push=18/(dist||1);e.x+=dx*push;e.y+=dy*push;hits++;
        if(e.health<=0){combat.defeated++;showToast("HOSTILE NEUTRALIZED");}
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
      if(e.health<=0)return;
      e.attackCooldown=Math.max(0,e.attackCooldown-dt);
      e.hitFlash=Math.max(0,e.hitFlash-dt);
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
    const colors = ["#21192a", "#1b2029", "#251b30", "#1a2427"];
    return { x, y, w, h, color: colors[id % colors.length], neon: id % 3 ? "#8529cf" : "#39d353", label: ["HOTEL", "ARCADE", "GARAGE", "MARKET", "CLUB"][id % 5] };
  }
  buildCity();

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
      localStorage.setItem("chaosCityAlpha01", JSON.stringify({ x: player.x, y: player.y, objectiveDone }));
      saveState.innerHTML = "<i></i> PROGRESS SAVED";
    } catch (_) { saveState.textContent = "LOCAL SAVE UNAVAILABLE"; }
  }
  function loadGame() {
    try {
      const data = JSON.parse(localStorage.getItem("chaosCityAlpha01") || "null");
      if (data && Number.isFinite(data.x) && Number.isFinite(data.y)) {
        player.x = clamp(data.x, 20, WORLD.w - 20);
        player.y = clamp(data.y, 20, WORLD.h - 20);
        objectiveDone = !!data.objectiveDone;
      }
    } catch (_) {}
  }
  loadGame();
  // Completed directives stay cleared after reload because objectiveDone is saved locally.
  if (objectiveDone) objectiveCard.classList.add("objective-complete-hidden");

  function circleRect(cx, cy, r, b) {
    const nx = clamp(cx, b.x, b.x + b.w), ny = clamp(cy, b.y, b.y + b.h);
    return (cx - nx) ** 2 + (cy - ny) ** 2 < r ** 2;
  }
  function blocked(x, y) {
    if (x < player.r || y < player.r || x > WORLD.w - player.r || y > WORLD.h - player.r) return true;
    return buildings.some(b => circleRect(x, y, player.r, b));
  }
  function update(dt) {
    if (paused) return;
    updateCombat(dt);
    if (combat.gameOver) return;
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
    if (!objectiveDone && Math.hypot(player.x - contact.x, player.y - contact.y) < 65) {
      objectiveDone = true; progressEl.style.width = "100%"; objectiveCard.classList.add("objective-complete-hidden"); showToast("CONTACT FOUND — OBJECTIVE COMPLETE"); saveGame();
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
      ctx.fillStyle = "#07080b66"; ctx.fillRect(b.x + 9, b.y + 10, b.w, b.h);
      ctx.fillStyle = b.color; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = "#a45bd066"; ctx.lineWidth = 2; ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = "#ffffff08"; ctx.fillRect(b.x + 8, b.y + 8, b.w - 16, b.h - 16);
      ctx.fillStyle = b.neon; ctx.shadowColor = b.neon; ctx.shadowBlur = 12; ctx.fillRect(b.x + b.w * .2, b.y + 5, b.w * .6, 3); ctx.shadowBlur = 0;
      ctx.fillStyle = "#d6c8df"; ctx.font = "bold 10px Inter"; ctx.textAlign = "center"; ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
      // rooftop vents, skylights and illuminated window rows
      ctx.fillStyle = "#353541"; ctx.fillRect(b.x + 15, b.y + 18, 24, 16); ctx.fillRect(b.x + b.w - 43, b.y + b.h - 34, 28, 18);
      ctx.fillStyle = "#8b78a0"; ctx.globalAlpha=.55;
      for(let wx=b.x+12;wx<b.x+b.w-10;wx+=22){
        for(let wy=b.y+42;wy<b.y+b.h-12;wy+=24){
          ctx.fillStyle=seeded(Math.floor(wx+wy))>.42?b.neon:"#687080";
          ctx.fillRect(wx,wy,8,5);
        }
      }
      ctx.globalAlpha=1;
      ctx.fillStyle="#090a10";ctx.fillRect(b.x+b.w*.42,b.y+b.h-15,b.w*.16,10);
      ctx.fillStyle=b.neon;ctx.globalAlpha=.7;ctx.fillRect(b.x+b.w*.42,b.y+b.h-16,b.w*.16,2);ctx.globalAlpha=1;
    });
    // Enemies and combat effects
    drawCombat(ctx);
    // Contact marker
    if (!objectiveDone) {
      const pulse = 1 + Math.sin(performance.now() / 250) * .16;
      ctx.save(); ctx.translate(contact.x, contact.y);
      ctx.strokeStyle = "#39d353"; ctx.shadowColor = "#39d353"; ctx.shadowBlur = 20; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 22 * pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(34, 0); ctx.moveTo(0, -34); ctx.lineTo(0, 34); ctx.stroke();
      ctx.fillStyle = "#39d353"; ctx.font = "bold 10px Inter"; ctx.textAlign = "center"; ctx.fillText("CONTACT", 0, -43);
      ctx.restore();
    }
    // Animated original player sprite, isolated from game logic.
    if(window.ChaosArt) window.ChaosArt.drawPlayer(ctx,player,performance.now());
    ctx.restore();
  }

  function drawMiniMap() {
    const w = mini.width, h = mini.height; mctx.fillStyle = "#0b1013"; mctx.fillRect(0, 0, w, h);
    const sx = w / WORLD.w, sy = h / WORLD.h;
    mctx.fillStyle = "#252630";
    for (let x = 0; x <= WORLD.w; x += WORLD.block) mctx.fillRect((x - WORLD.road / 2) * sx, 0, WORLD.road * sx, h);
    for (let y = 0; y <= WORLD.h; y += WORLD.block) mctx.fillRect(0, (y - WORLD.road / 2) * sy, w, WORLD.road * sy);
    mctx.fillStyle = "#6a4a79";
    buildings.forEach(b => mctx.fillRect(b.x * sx, b.y * sy, b.w * sx, b.h * sy));
    if (!objectiveDone) { mctx.fillStyle = "#39d353"; mctx.beginPath(); mctx.arc(contact.x * sx, contact.y * sy, 3, 0, Math.PI * 2); mctx.fill(); }
    mctx.strokeStyle = "#39d353"; mctx.lineWidth = 1; mctx.strokeRect(camera.x * sx, camera.y * sy, width * sx, height * sy);
    mctx.fillStyle = "#fff"; mctx.beginPath(); mctx.arc(player.x * sx, player.y * sy, 3, 0, Math.PI * 2); mctx.fill();
  }

  function frame(time) {
    const dt = Math.min((time - last) / 1000 || 0, .04); last = time;
    update(dt); drawWorld(); drawMiniMap(); requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function interact() {
    if (!objectiveDone && Math.hypot(player.x - contact.x, player.y - contact.y) < 105) {
      objectiveDone = true; progressEl.style.width = "100%"; objectiveCard.classList.add("objective-complete-hidden"); showToast("CONTACT FOUND — OBJECTIVE COMPLETE"); saveGame();
    } else if (!objectiveDone) showToast("NO CONTACT IN RANGE — FOLLOW THE GREEN MARKER");
    else showToast("OBJECTIVE COMPLETE — MORE CHAOS COMING SOON");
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
  document.getElementById("run-btn").addEventListener("pointerdown", e => { e.preventDefault(); runTouch = true; });
  ["pointerup", "pointercancel", "pointerleave"].forEach(ev => document.getElementById("run-btn").addEventListener(ev, () => runTouch = false));
  window.addEventListener("keydown", e => {
    const key = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) e.preventDefault();
    keys.add(key);
    if ((key === " " || key === "q") && !e.repeat) attack();
    if (key === "f" && !e.repeat) dodge();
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

  if (objectiveDone) progressEl.style.width = "100%";
  updateHealthUI();
  showToast("WELCOME TO CHAOS CITY — FIND THE GREEN CONTACT");
  setInterval(() => { if (!resettingSave) saveGame(); }, 15000);
  window.addEventListener("beforeunload", () => { if (!resettingSave) saveGame(); });
})();