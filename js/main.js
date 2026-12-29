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
  const gameOverOverlay = document.getElementById("game-over-overlay");
  const saveState = document.getElementById("save-state");

  const WORLD = { w: 2400, h: 1800, block: 300, road: 92, sidewalk: 18 };
  const keys = new Set();
  const player = { x: 260, y: 260, r: 12, speed: 190, run: 1.65, direction: 0, moving: false, steps: 0 };
  const camera = { x: 0, y: 0 };
  const contact = { x: 2040, y: 1430, r: 28 };
  const buildings = [];
  const props = [];
  let width = 800, height = 600, dpr = 1, last = 0, paused = false, toastTimer = 0;
  let specialUnlocked = false;
  let specialReadyAt = 0;
  const chatteringTeeth = [];
  const toothBursts = [];
  const healthDrops = [];
  let nextHealthSpawnAt = 0;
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
    if(combat.health<=0){combat.gameOver=true;gameOverOverlay.classList.remove("hidden");}
    updateHealthUI();
  }
  function damageEnemy(e,amount){
    if(!e||e.health<=0)return;
    e.health=Math.max(0,e.health-amount);e.hitFlash=.18;
    if(e.health<=0){combat.defeated++;e.respawnAt=performance.now()+90000;}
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
        if(e.respawnAt && performance.now()>=e.respawnAt && enemies.filter(v=>v.health>0).length<5){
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
          // Dedicated park parcel; keep landscaping inside its own block.
          props.push({ x: bx, y: by, type: "park", w: bw, h: bh });
          const parkTrees = [[28,28],[bw-28,28],[28,bh-28],[bw-28,bh-28],[bw*.25,28],[bw*.75,bh-28],[28,bh*.72],[bw-28,bh*.28]];
          parkTrees.forEach(([tx,ty],i)=>props.push({x:bx+clamp(tx,25,bw-25),y:by+clamp(ty,25,bh-25),type:"tree",parkTree:true,id:id*20+i}));
        }
      }
    }
    // Street lamps sit on the curb corners and break up long, empty road runs.
    for(let y=0;y<WORLD.h;y+=WORLD.block)for(let x=0;x<WORLD.w;x+=WORLD.block){
      props.push({x:x+WORLD.road/2+10,y:y+WORLD.road/2+10,type:"lamp",id:y*WORLD.w+x});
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
  const packageDrop = nearestOpenGround(1500, 900, player.r);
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
      const snapshot = { version:4, x:player.x, y:player.y, specialUnlocked, specialReadyAt };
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
      // Preserve the unlock for players who completed the old Industrial drop contract.
      specialUnlocked = !!data.specialUnlocked || (Number.isInteger(data.missionIndex) && data.missionIndex >= 3);
      specialReadyAt = Number.isFinite(data.specialReadyAt)?data.specialReadyAt:0;
    } catch (_) {}
  }
  loadGame();
  const missionTitle = document.querySelector(".objective-card strong");
  const missionDetail = document.querySelector(".objective-card>span:last-of-type");
  function renderObjective(){
    missionTitle.textContent=specialUnlocked?"CITY IS YOURS":"OPEN CITY";
    missionDetail.textContent=specialUnlocked?"Explore the districts, take on nearby hostiles, and stay alive.":"Explore freely. Find the glowing package in the Industrial Zone to unlock Chattering Teeth.";
    progressEl.style.width=specialUnlocked?"100%":"0%";updateSpecialButton();
  }
  function unlockPackage(){
    if(specialUnlocked)return;
    specialUnlocked=true;specialReadyAt=0;renderObjective();saveGame();
    showToast("PACKAGE RECOVERED — CHATTERING TEETH UNLOCKED");
  }
  renderObjective();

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
    if(!specialUnlocked && Math.hypot(player.x-packageDrop.x,player.y-packageDrop.y)<30)unlockPackage();
    districtEl.textContent = player.x > 1500 && player.y > 1100 ? "CARNIVAL DISTRICT" : player.x > 1200 ? "INDUSTRIAL ZONE" : player.y < 650 ? "DOWNTOWN" : "THE OUTSKIRTS";
  }

  function drawWorld() {
    ctx.fillStyle = "#101319"; ctx.fillRect(0, 0, width, height);
    ctx.save(); ctx.translate(-camera.x, -camera.y);
    // Asphalt, sidewalks, curb seams and detailed lane markings.
    ctx.fillStyle="#11161b";ctx.fillRect(0,0,WORLD.w,WORLD.h);
    for(let x=0;x<=WORLD.w;x+=WORLD.block){
      const left=x-WORLD.road/2;
      ctx.fillStyle="#242832";ctx.fillRect(left,0,WORLD.road,WORLD.h);
      ctx.fillStyle="#343640";ctx.fillRect(left-18,0,18,WORLD.h);ctx.fillRect(left+WORLD.road,0,18,WORLD.h);
      ctx.fillStyle="#0c1015";ctx.fillRect(left-2,0,2,WORLD.h);ctx.fillRect(left+WORLD.road,0,2,WORLD.h);
      ctx.strokeStyle="#e0b96a38";ctx.lineWidth=2;ctx.setLineDash([22,24]);for(let seg=0;seg<WORLD.h;seg+=WORLD.block){ctx.beginPath();ctx.moveTo(x,seg+54);ctx.lineTo(x,Math.min(WORLD.h,seg+WORLD.block-54));ctx.stroke();}ctx.setLineDash([]);
      ctx.strokeStyle="#e7e5d51d";ctx.lineWidth=1;ctx.setLineDash([8,22]);
      ctx.beginPath();ctx.moveTo(left+13,0);ctx.lineTo(left+13,WORLD.h);ctx.moveTo(left+WORLD.road-13,0);ctx.lineTo(left+WORLD.road-13,WORLD.h);ctx.stroke();ctx.setLineDash([]);
      for(let y=0;y<WORLD.h;y+=52){ctx.fillStyle="#d6d8df12";ctx.fillRect(left+6,y,3,20);ctx.fillRect(left+WORLD.road-9,y,3,20);}
    }
    for(let y=0;y<=WORLD.h;y+=WORLD.block){
      const top=y-WORLD.road/2;
      ctx.fillStyle="#242832";ctx.fillRect(0,top,WORLD.w,WORLD.road);
      ctx.fillStyle="#343640";ctx.fillRect(0,top-18,WORLD.w,18);ctx.fillRect(0,top+WORLD.road,WORLD.w,18);
      ctx.fillStyle="#0c1015";ctx.fillRect(0,top-2,WORLD.w,2);ctx.fillRect(0,top+WORLD.road,WORLD.w,2);
      ctx.strokeStyle="#e0b96a38";ctx.lineWidth=2;ctx.setLineDash([22,24]);for(let seg=0;seg<WORLD.w;seg+=WORLD.block){ctx.beginPath();ctx.moveTo(seg+54,y);ctx.lineTo(Math.min(WORLD.w,seg+WORLD.block-54),y);ctx.stroke();}ctx.setLineDash([]);
      ctx.strokeStyle="#e7e5d51d";ctx.lineWidth=1;ctx.setLineDash([8,22]);
      ctx.beginPath();ctx.moveTo(0,top+13);ctx.lineTo(WORLD.w,top+13);ctx.moveTo(0,top+WORLD.road-13);ctx.lineTo(WORLD.w,top+WORLD.road-13);ctx.stroke();ctx.setLineDash([]);
      for(let x=0;x<WORLD.w;x+=52){ctx.fillStyle="#d6d8df12";ctx.fillRect(x,top+6,20,3);ctx.fillRect(x,top+WORLD.road-9,20,3);}
    }
    // Crosswalk bars and corner tactile paving.
    for(let x=0;x<=WORLD.w;x+=WORLD.block)for(let y=0;y<=WORLD.h;y+=WORLD.block){
      ctx.fillStyle="#d7d9e02b";
      for(let i=-4;i<=4;i++){ctx.fillRect(x+i*8-2,y-47,4,17);ctx.fillRect(x+i*8-2,y+30,4,17);ctx.fillRect(x-47,y+i*8-2,17,4);ctx.fillRect(x+30,y+i*8-2,17,4);}
      ctx.fillStyle="#e0b96a44";ctx.fillRect(x-48,y-48,9,9);ctx.fillRect(x+39,y-48,9,9);ctx.fillRect(x-48,y+39,9,9);ctx.fillRect(x+39,y+39,9,9);
    }
    // Environmental detail pass: pavement joints, manholes, road arrows and ground decals.
    for(let gy=0;gy<WORLD.h;gy+=WORLD.block)for(let gx=0;gx<WORLD.w;gx+=WORLD.block){
      const bx=gx+WORLD.road/2+WORLD.sidewalk+10,by=gy+WORLD.road/2+WORLD.sidewalk+10;
      const bw=WORLD.block-WORLD.road-2*(WORLD.sidewalk+10),bh=bw;
      if(bx>camera.x+width+20||by>camera.y+height+20||bx+bw<camera.x-20||by+bh<camera.y-20)continue;
      const n=seeded(gx*3+gy*7);
      // Concrete sidewalk slab joints and subtle drainage grates.
      ctx.strokeStyle="#aeb5c00b";ctx.lineWidth=1;
      for(let q=0;q<4;q++){const px=gx+q*74+22,py=gy+q*68+19;ctx.beginPath();ctx.moveTo(px,gy-WORLD.road/2+3);ctx.lineTo(px,gy+WORLD.road/2-3);ctx.stroke();ctx.beginPath();ctx.moveTo(gx-WORLD.road/2+3,py);ctx.lineTo(gx+WORLD.road/2-3,py);ctx.stroke();}
      // Small manhole and storm drain details stay on the asphalt, away from crossings.
      ctx.fillStyle="#090d12";ctx.beginPath();ctx.ellipse(gx+WORLD.road*.25,gy+WORLD.road*.22,7,4,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#77818d55";ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(gx+WORLD.road*.25,gy+WORLD.road*.22,7,4,0,0,Math.PI*2);ctx.stroke();
      for(let k=0;k<4;k++){ctx.beginPath();ctx.moveTo(gx+WORLD.road*.25-4+k*2.5,gy+WORLD.road*.22-2);ctx.lineTo(gx+WORLD.road*.25-4+k*2.5,gy+WORLD.road*.22+2);ctx.stroke();}
      // Sparse worn asphalt patches, fixed to the world grid (not frame-random).
      if(n>.48){ctx.fillStyle="#080c12";ctx.globalAlpha=.22;ctx.beginPath();ctx.ellipse(gx+WORLD.road*.72,gy+WORLD.road*.72,8+n*8,3+n*3,n*2,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}
    }
    // Directional arrows on the approach lanes, kept clear of crosswalk bars.
    for(let gx=0;gx<=WORLD.w;gx+=WORLD.block)for(let gy=0;gy<=WORLD.h;gy+=WORLD.block){
      ctx.save();ctx.translate(gx+WORLD.road*.25,gy+WORLD.road*.72);ctx.globalAlpha=.22;ctx.strokeStyle="#c7ccd5";ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(-5,-9);ctx.lineTo(0,-15);ctx.lineTo(5,-9);ctx.moveTo(0,-15);ctx.lineTo(0,4);ctx.stroke();ctx.restore();
    }
    // Empty lots, planted trees and fully layered building rooftops.
    props.forEach(p=>{
      if(p.x<camera.x-90||p.y<camera.y-90||p.x>camera.x+width+90||p.y>camera.y+height+90)return;
      if(p.type==="park"){
        ctx.fillStyle="#101c19";ctx.fillRect(p.x,p.y,p.w,p.h);
        ctx.fillStyle="#172923";ctx.fillRect(p.x+5,p.y+5,p.w-10,p.h-10);
        // Inset intersecting footpaths and a central plaza leave clear tree beds.
        ctx.fillStyle="#354039";ctx.fillRect(p.x+12,p.y+p.h*.43,p.w-24,18);ctx.fillRect(p.x+p.w*.43,p.y+12,18,p.h-24);
        ctx.fillStyle="#596052";ctx.fillRect(p.x+12,p.y+p.h*.43,p.w-24,2);ctx.fillRect(p.x+p.w*.43,p.y+12,2,p.h-24);
        ctx.fillStyle="#253a30";ctx.fillRect(p.x+p.w*.43-8,p.y+p.h*.43-8,34,34);
        ctx.strokeStyle="#6c987055";ctx.lineWidth=1;ctx.strokeRect(p.x+8,p.y+8,p.w-16,p.h-16);
        ctx.fillStyle="#203d2c";[[p.x+18,p.y+18],[p.x+p.w-42,p.y+18],[p.x+18,p.y+p.h-38],[p.x+p.w-42,p.y+p.h-38]].forEach(([gx,gy])=>ctx.fillRect(gx,gy,24,20));
        // Park fixtures: four benches, warm bollard lights and a planted central feature.
        const benches=[[p.x+p.w*.25,p.y+p.h*.43-7],[p.x+p.w*.75,p.y+p.h*.43+25],[p.x+p.w*.43-7,p.y+p.h*.25],[p.x+p.w*.43+25,p.y+p.h*.75]];
        benches.forEach(([bx,by],i)=>{ctx.fillStyle="#111820";ctx.fillRect(bx,by,17,5);ctx.fillStyle="#8b6040";ctx.fillRect(bx+1,by+1,15,2);ctx.fillStyle="#58616b";ctx.fillRect(bx+2,by+4,2,3);ctx.fillRect(bx+13,by+4,2,3);});
        const fx=p.x+p.w*.43+1,fy=p.y+p.h*.43+1;
        ctx.fillStyle="#0c1c24";ctx.beginPath();ctx.arc(fx,fy,8,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="#55dfff";ctx.lineWidth=1.5;ctx.shadowColor="#55dfff";ctx.shadowBlur=8;ctx.beginPath();ctx.arc(fx,fy,6,0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;
        ctx.fillStyle="#b5e9e1";ctx.beginPath();ctx.arc(fx,fy,2,0,Math.PI*2);ctx.fill();
        [[p.x+10,p.y+10],[p.x+p.w-10,p.y+10],[p.x+10,p.y+p.h-10],[p.x+p.w-10,p.y+p.h-10]].forEach(([lx,ly])=>{ctx.fillStyle="#f1d995";ctx.shadowColor="#f1d995";ctx.shadowBlur=7;ctx.beginPath();ctx.arc(lx,ly,2,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;});
      }else if(p.type==="lamp"){
        ctx.fillStyle="#02030888";ctx.beginPath();ctx.ellipse(p.x+2,p.y+5,7,4,0,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="#667182";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(p.x,p.y+3);ctx.lineTo(p.x,p.y-15);ctx.lineTo(p.x+5,p.y-18);ctx.stroke();
        ctx.fillStyle="#171e2a";ctx.fillRect(p.x+2,p.y-21,9,5);
        ctx.fillStyle="#f2d995";ctx.shadowColor="#f2d995";ctx.shadowBlur=12;ctx.beginPath();ctx.arc(p.x+7,p.y-18,2.5,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
        ctx.strokeStyle="#9ba9b855";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(p.x-3,p.y+3);ctx.lineTo(p.x+3,p.y+3);ctx.stroke();
      }else{
        ctx.fillStyle="#02050899";ctx.beginPath();ctx.ellipse(p.x+2,p.y+5,11,7,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle="#5a3b27";ctx.fillRect(p.x-1.5,p.y-2,3,7);
        const g=ctx.createRadialGradient(p.x-3,p.y-5,1,p.x,p.y,12);
        g.addColorStop(0,"#477b56");g.addColorStop(.68,"#1d4b37");g.addColorStop(1,"#102b24");
        ctx.fillStyle=g;ctx.beginPath();ctx.arc(p.x,p.y-3,10.5,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="#6eaa7b88";ctx.lineWidth=1;ctx.stroke();
        ctx.fillStyle="#8acb8c55";ctx.beginPath();ctx.arc(p.x-3,p.y-6,3,0,Math.PI*2);ctx.fill();
      }
    });
    // Premium building pass: layered architecture, material gradients, rooftop detail and neon signage.
    buildings.forEach(b=>{
      if(b.x+b.w<camera.x-110||b.y+b.h<camera.y-110||b.x>camera.x+width+110||b.y>camera.y+height+110)return;
      const x=b.x,y=b.y,w=b.w,h=b.h,n=b.id;
      const compact=w<105||h<105;
      const inset=Math.max(5,Math.min(10,w*.045,h*.045));
      // Broad cast shadow, plinth and dimensional side faces.
      ctx.save();
      ctx.shadowColor="#000";ctx.shadowBlur=18;ctx.shadowOffsetX=8;ctx.shadowOffsetY=12;
      ctx.fillStyle="#080a10";ctx.fillRect(x-3,y-3,w+6,h+6);
      ctx.restore();
      ctx.fillStyle="#070a11";ctx.beginPath();ctx.moveTo(x,y+h-2);ctx.lineTo(x+w,y+h-2);ctx.lineTo(x+w+11,y+h+10);ctx.lineTo(x+10,y+h+10);ctx.closePath();ctx.fill();
      ctx.fillStyle="#111521";ctx.beginPath();ctx.moveTo(x+w-2,y);ctx.lineTo(x+w+10,y+10);ctx.lineTo(x+w+10,y+h+10);ctx.lineTo(x+w-2,y+h-2);ctx.closePath();ctx.fill();
      ctx.fillStyle="#05070c";ctx.fillRect(x-2,y-2,w+4,h+4);
      // Roof surface uses a directional gradient and a subtle inset coping.
      const roof=ctx.createLinearGradient(x,y,x+w,y+h);
      roof.addColorStop(0,b.roof);roof.addColorStop(.52,b.color);roof.addColorStop(1,"#090d15");
      ctx.fillStyle=roof;ctx.fillRect(x,y,w,h);
      ctx.fillStyle="#ffffff08";ctx.fillRect(x+inset,y+inset,w-inset*2,h-inset*2);
      ctx.strokeStyle=b.neon+"bb";ctx.lineWidth=2;ctx.strokeRect(x+1,y+1,w-2,h-2);
      ctx.strokeStyle="#dbe4f01c";ctx.lineWidth=1;ctx.strokeRect(x+5,y+5,w-10,h-10);
      // Rooftop structural grid and drainage channels.
      ctx.strokeStyle="#d5dce51b";ctx.lineWidth=1;
      for(let yy=y+15;yy<y+h-9;yy+=compact?20:27){ctx.beginPath();ctx.moveTo(x+8,yy);ctx.lineTo(x+w-8,yy);ctx.stroke();}
      for(let xx=x+18;xx<x+w-10;xx+=compact?28:38){ctx.beginPath();ctx.moveTo(xx,y+8);ctx.lineTo(xx,y+h-8);ctx.stroke();}
      ctx.strokeStyle="#05070b99";ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(x+8,y+h-11);ctx.lineTo(x+w-8,y+h-11);ctx.stroke();
      // Building-specific rooftop equipment.
      const unitW=Math.max(19,Math.min(42,w*.25)),unitH=Math.max(13,Math.min(22,h*.12));
      const units=[[x+12,y+12],[x+w-unitW-12,y+h-unitH-12]];
      units.forEach(([ux,uy],i)=>{
        ctx.fillStyle="#070b12";ctx.fillRect(ux+2,uy+3,unitW,unitH);
        const metal=ctx.createLinearGradient(ux,uy,ux,uy+unitH);
        metal.addColorStop(0,"#687486");metal.addColorStop(.18,"#293342");metal.addColorStop(1,"#111722");
        ctx.fillStyle=metal;ctx.fillRect(ux,uy,unitW,unitH);
        ctx.strokeStyle="#a9b7c866";ctx.lineWidth=1;ctx.strokeRect(ux+.5,uy+.5,unitW-1,unitH-1);
        ctx.fillStyle="#111824";ctx.fillRect(ux+4,uy+4,unitW-8,3);
        for(let k=0;k<4;k++){ctx.strokeStyle="#9eabba66";ctx.beginPath();ctx.moveTo(ux+5+k*4,uy+unitH-5);ctx.lineTo(ux+5+k*4,uy+6);ctx.stroke();}
        ctx.fillStyle=i===0?b.neon:"#8d9aaa";ctx.globalAlpha=.75;ctx.fillRect(ux+unitW-7,uy+4,3,3);ctx.globalAlpha=1;
      });
      // Solar panels on modern properties; service ducts on industrial properties.
      if(b.type==="glass"||b.type==="tower"){
        const px=x+w*.37,py=y+h*.18,pw=Math.max(25,w*.34),ph=Math.max(13,h*.16);
        ctx.fillStyle="#07121d";ctx.fillRect(px,py,pw,ph);ctx.strokeStyle="#6c9dbb99";ctx.strokeRect(px,py,pw,ph);
        ctx.strokeStyle="#64b9d755";ctx.lineWidth=1;
        for(let k=1;k<4;k++){ctx.beginPath();ctx.moveTo(px+pw*k/4,py);ctx.lineTo(px+pw*k/4,py+ph);ctx.stroke();}
        ctx.beginPath();ctx.moveTo(px,py+ph/2);ctx.lineTo(px+pw,py+ph/2);ctx.stroke();
      }else if(b.type==="industrial"){
        ctx.fillStyle="#151a22";ctx.fillRect(x+w*.36,y+h*.16,w*.28,h*.12);
        ctx.strokeStyle="#b0a6a055";ctx.strokeRect(x+w*.36,y+h*.16,w*.28,h*.12);
        for(let k=0;k<5;k++){ctx.strokeStyle="#87909b66";ctx.beginPath();ctx.moveTo(x+w*.38+k*w*.05,y+h*.18);ctx.lineTo(x+w*.38+k*w*.05,y+h*.26);ctx.stroke();}
      }else{
        // Small roof garden / service terrace detail for public venues.
        const gx=x+w*.37,gy=y+h*.17,gw=w*.28,gh=h*.13;
        ctx.fillStyle="#0b1715";ctx.fillRect(gx,gy,gw,gh);ctx.strokeStyle="#527b5d88";ctx.strokeRect(gx,gy,gw,gh);
        for(let k=0;k<3;k++){ctx.fillStyle="#315b3d";ctx.beginPath();ctx.arc(gx+7+k*(gw-14)/2,gy+gh/2,3,0,Math.PI*2);ctx.fill();}
      }
      // Roof access enclosure and striped hazard marker.
      const hx=x+w*.53,hy=y+h*.58,hw=Math.max(17,Math.min(30,w*.22));
      ctx.fillStyle="#080c14";ctx.fillRect(hx+2,hy+2,hw,Math.max(13,unitH));
      const hatch=ctx.createLinearGradient(hx,hy,hx,hy+unitH);hatch.addColorStop(0,"#505c6c");hatch.addColorStop(1,"#151c28");
      ctx.fillStyle=hatch;ctx.fillRect(hx,hy,hw,Math.max(13,unitH));
      ctx.strokeStyle="#aab8c577";ctx.strokeRect(hx,hy,hw,Math.max(13,unitH));
      ctx.strokeStyle="#e6b94b";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(hx+4,hy+4);ctx.lineTo(hx+hw-4,hy+4);ctx.stroke();
      // Window banks: dark recessed frames, varied warm/cool lit panes and mullions.
      const windowCount=Math.max(2,Math.floor((w-20)/18));
      for(let i=0;i<windowCount;i++){
        const wx=x+10+i*((w-20)/windowCount),lit=seeded(n*31+i)>.24;
        const pane=lit?(seeded(n*71+i)>.5?"#f4c979":b.neon):"#121b28";
        for(const wy of [y+5,y+h-10]){
          ctx.fillStyle="#05080e";ctx.fillRect(wx-1,wy-1,9,6);
          ctx.fillStyle=pane;ctx.globalAlpha=lit?.82:.42;ctx.fillRect(wx+1,wy+1,5,2);ctx.globalAlpha=1;
          if(lit){ctx.fillStyle=pane+"33";ctx.fillRect(wx,wy+5,7,2);}
        }
      }
      // Large animated strip-club display windows with clearly readable, fully clothed adult performers.
      if(b.type==="stripClub"){
        const panels=Math.max(2,Math.floor((w-16)/23));
        const sway=Math.sin(performance.now()/360+n)*2.4;
        for(let i=0;i<panels;i++){
          const px=x+8+i*((w-16)/panels),pw=Math.min(19,(w-22)/panels),ph=27;
          for(const py of [y+9,y+h-36]){
            ctx.save();ctx.shadowColor="#ff4fa3";ctx.shadowBlur=12;
            ctx.fillStyle="#080711";ctx.fillRect(px-2,py-2,pw+4,ph+4);
            const glass=ctx.createLinearGradient(px,py,px+pw,py+ph);
            glass.addColorStop(0,"#542044");glass.addColorStop(.48,"#21102b");glass.addColorStop(1,"#090d18");
            ctx.fillStyle=glass;ctx.fillRect(px,py,pw,ph);
            ctx.shadowBlur=0;ctx.strokeStyle="#ff70c8";ctx.lineWidth=1.5;ctx.strokeRect(px+.5,py+.5,pw-1,ph-1);
            ctx.fillStyle="#fff0fa";ctx.globalAlpha=.8;ctx.fillRect(px+2,py+2,2,ph-4);ctx.globalAlpha=1;
            const cx=px+pw/2,cy=py+7,pose=(i+Math.floor(performance.now()/650))%3;
            ctx.save();ctx.translate(cx,cy);
            ctx.fillStyle="#f6c5ad";ctx.shadowColor="#ff75ce";ctx.shadowBlur=7;
            ctx.beginPath();ctx.arc(0,0,2.8,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
            ctx.strokeStyle=i%2?"#a9eaff":"#ff78d2";ctx.lineWidth=2.8;ctx.lineCap="round";
            ctx.beginPath();ctx.moveTo(0,4);ctx.lineTo(sway*.4,14);ctx.stroke();
            ctx.lineWidth=2.2;ctx.beginPath();
            if(pose===0){ctx.moveTo(0,5);ctx.lineTo(-6,1);ctx.moveTo(0,5);ctx.lineTo(6,-2);}
            else if(pose===1){ctx.moveTo(0,5);ctx.lineTo(-6,-2);ctx.moveTo(0,5);ctx.lineTo(6,3);}
            else{ctx.moveTo(0,5);ctx.lineTo(-6,4);ctx.moveTo(0,5);ctx.lineTo(5,-3);}
            ctx.stroke();ctx.strokeStyle="#f0c5df";ctx.lineWidth=2;ctx.beginPath();
            ctx.moveTo(sway*.4,14);ctx.lineTo(-3,20);ctx.moveTo(sway*.4,14);ctx.lineTo(3,20);ctx.stroke();
            ctx.fillStyle="#ffb5df";ctx.fillRect(-4,9,8,3);ctx.restore();
            ctx.fillStyle="#ff8bd5";ctx.shadowColor="#ff8bd5";ctx.shadowBlur=9;ctx.fillRect(px+2,py+ph-3,pw-4,2);
            ctx.restore();
          }
        }
        ctx.fillStyle="#250d24";ctx.fillRect(x+4,y+h-5,w-8,3);
        ctx.fillStyle="#ff4fa3";ctx.shadowColor="#ff4fa3";ctx.shadowBlur=14;ctx.fillRect(x+6,y+h-5,w-12,2);ctx.shadowBlur=0;
      }
      const sideCount=Math.max(2,Math.floor((h-22)/21));
      for(let i=0;i<sideCount;i++){
        const wy=y+11+i*((h-22)/sideCount),lit=seeded(n*19+i)>.31;
        for(const wx of [x+5,x+w-10]){
          ctx.fillStyle="#05080e";ctx.fillRect(wx-1,wy-1,6,9);
          ctx.fillStyle=lit?(seeded(n*91+i)>.5?"#f4c979":b.neon):"#17202b";
          ctx.globalAlpha=lit?.8:.38;ctx.fillRect(wx+1,wy+1,2,5);ctx.globalAlpha=1;
        }
      }
      // Deep entrance recess, metallic double doors, steps and illuminated canopy.
      const doorW=Math.max(22,Math.min(43,w*.34)),doorX=x+(w-doorW)/2,doorY=y+h-25;
      ctx.fillStyle="#03060b";ctx.fillRect(doorX-4,doorY-4,doorW+8,23);
      ctx.fillStyle="#202b39";ctx.fillRect(doorX,doorY,doorW,17);
      ctx.strokeStyle="#9ba8b777";ctx.lineWidth=1;ctx.strokeRect(doorX,doorY,doorW,17);
      ctx.strokeStyle="#aeb9c777";ctx.beginPath();ctx.moveTo(doorX+doorW/2,doorY+1);ctx.lineTo(doorX+doorW/2,doorY+16);ctx.stroke();
      ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=12;ctx.fillRect(doorX-5,doorY-5,doorW+10,2);ctx.shadowBlur=0;
      ctx.fillStyle="#6b7481";ctx.fillRect(doorX-5,doorY+18,doorW+10,2);
      // Branded sign has a lit border, inner glass and crisp lettering.
      const signWidth=Math.min(w-12,b.type==="stripClub"?Math.max(54,w*.86):Math.max(43,w*.7));
      const signX=x+(w-signWidth)/2,signY=y+h*.43,signH=compact?18:23;
      ctx.fillStyle="#02040a";ctx.fillRect(signX-2,signY-2,signWidth+4,signH+4);
      ctx.fillStyle="#111927";ctx.fillRect(signX,signY,signWidth,signH);
      ctx.strokeStyle=b.neon;ctx.lineWidth=1.5;ctx.shadowColor=b.neon;ctx.shadowBlur=10;ctx.strokeRect(signX,signY,signWidth,signH);ctx.shadowBlur=0;
      ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=12;
      ctx.font=b.type==="stripClub"?"900 7px Inter":compact?"900 7px Inter":"900 9px Inter";
      ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(b.label,x+w/2,signY+signH/2,signWidth-5);ctx.shadowBlur=0;
      // Vertical neon blade signs and corner architectural uplights.
      if(!compact){
        ctx.fillStyle="#080d15";ctx.fillRect(x+7,y+h*.28,4,h*.23);
        ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=9;ctx.fillRect(x+8,y+h*.29,2,h*.21);ctx.shadowBlur=0;
        ctx.fillStyle="#080d15";ctx.fillRect(x+w-11,y+h*.28,4,h*.23);
        ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=9;ctx.fillRect(x+w-10,y+h*.29,2,h*.21);ctx.shadowBlur=0;
      }
      [[x+6,y+6],[x+w-6,y+6],[x+6,y+h-6],[x+w-6,y+h-6]].forEach(([px,py],i)=>{
        ctx.fillStyle="#080b12";ctx.fillRect(px-3,py-3,6,6);
        ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=11;ctx.fillRect(px-1.5,py-1.5,3,3);
      });
      // Small rooftop exhaust plume vents and a warm service indicator.
      ctx.fillStyle="#0b1018";ctx.fillRect(x+w*.12,y+h*.72,Math.max(12,w*.17),5);
      ctx.strokeStyle="#8793a255";ctx.strokeRect(x+w*.12,y+h*.72,Math.max(12,w*.17),5);
      ctx.fillStyle="#f4c979";ctx.shadowColor="#f4c979";ctx.shadowBlur=8;ctx.fillRect(x+w*.82,y+h*.76,3,3);ctx.shadowBlur=0;
      ctx.restore();
    });
    // Enemies and combat effects
    drawCombat(ctx);
    // The Industrial package is a one-time world discovery, not a campaign mission.
    if(!specialUnlocked){
      const p=packageDrop,pulse=1+Math.sin(performance.now()/220)*.08;
      ctx.save();ctx.translate(p.x,p.y);ctx.scale(pulse,pulse);
      ctx.fillStyle="#0009";ctx.beginPath();ctx.ellipse(2,13,19,8,0,0,Math.PI*2);ctx.fill();
      ctx.shadowColor="#ffcf5a";ctx.shadowBlur=24;
      ctx.fillStyle="#382712";ctx.strokeStyle="#ffcf5a";ctx.lineWidth=2;
      ctx.fillRect(-15,-11,30,23);ctx.strokeRect(-15,-11,30,23);
      ctx.fillStyle="#61431d";ctx.fillRect(-12,-8,24,17);
      ctx.strokeStyle="#d79b3e";ctx.lineWidth=1;ctx.strokeRect(-10,-6,20,13);
      ctx.fillStyle="#e8b85a";ctx.fillRect(-3,-11,6,23);ctx.fillRect(-15,-2,30,5);
      ctx.fillStyle="#120e0a";ctx.fillRect(-5,-5,10,7);
      ctx.fillStyle="#ffcf5a";ctx.fillRect(-2,-4,4,5);
      ctx.fillStyle="#ffcf5a";ctx.shadowBlur=9;ctx.beginPath();ctx.arc(-12,-8,1.5,0,Math.PI*2);ctx.arc(12,9,1.5,0,Math.PI*2);ctx.fill();
      ctx.shadowBlur=0;ctx.fillStyle="#ffcf5a";ctx.font="900 8px Inter";ctx.textAlign="center";ctx.fillText("OTJ",0,24);
      ctx.font="bold 8px Inter";ctx.fillText("SUPPLY DROP",0,-22);ctx.restore();
    }
    healthDrops.forEach(p=>{
      const pulse=1+Math.sin(performance.now()/180)*.1;
      ctx.save();ctx.translate(p.x,p.y);ctx.scale(pulse,pulse);
      ctx.fillStyle="#0008";ctx.beginPath();ctx.ellipse(0,9,13,5,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#55e8ff55";ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,16,0,Math.PI*2);ctx.stroke();
      ctx.shadowColor="#39dfff";ctx.shadowBlur=18;ctx.fillStyle="#123a48";ctx.strokeStyle="#8bf2ff";ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(0,0,9,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.fillStyle="#d8fbff";ctx.fillRect(-2,-6,4,12);ctx.fillRect(-6,-2,12,4);
      ctx.restore();
    });
    chatteringTeeth.forEach(t=>{
      const chomp=Math.sin(performance.now()*.025)*2;
      ctx.save();ctx.translate(t.x,t.y);ctx.rotate(performance.now()/150);
      ctx.fillStyle="#02030899";ctx.beginPath();ctx.ellipse(0,3,16,12,0,0,Math.PI*2);ctx.fill();
      ctx.shadowColor="#ff4fa3";ctx.shadowBlur=16;ctx.strokeStyle="#ff4fa3";ctx.lineWidth=2;
      ctx.fillStyle="#302034";ctx.beginPath();ctx.ellipse(0,0,14,12,0,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.fillStyle="#f6e9d8";ctx.strokeStyle="#fff4e6";ctx.lineWidth=.7;
      for(let i=0;i<6;i++){
        const x=-10+i*4;
        ctx.beginPath();ctx.moveTo(x,-8);ctx.lineTo(x+2,-8+chomp+6);ctx.lineTo(x+4,-8);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.moveTo(x,-7);ctx.lineTo(x+2,7-chomp);ctx.lineTo(x+4,-7);ctx.closePath();ctx.fill();ctx.stroke();
      }
      ctx.fillStyle="#ff4fa3";ctx.beginPath();ctx.arc(-5,0,1.8,0,Math.PI*2);ctx.arc(5,0,1.8,0,Math.PI*2);ctx.fill();
      ctx.restore();
    });
    toothBursts.forEach(b=>{
      const age=Math.min(1,(performance.now()-b.at)/350),radius=18+age*82;
      ctx.save();ctx.globalAlpha=1-age;ctx.fillStyle="#ff7b2820";ctx.beginPath();ctx.arc(b.x,b.y,radius*.55,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#ff7b28";ctx.shadowColor="#ff3b18";ctx.shadowBlur=28;ctx.lineWidth=5;
      ctx.beginPath();ctx.arc(b.x,b.y,radius,0,Math.PI*2);ctx.stroke();
      ctx.strokeStyle="#ffd36a";ctx.lineWidth=2;ctx.beginPath();ctx.arc(b.x,b.y,radius*.68,0,Math.PI*2);ctx.stroke();ctx.restore();
    });
    // Animated original player sprite, isolated from game logic.
    if(window.ChaosArt) window.ChaosArt.drawPlayer(ctx,player,performance.now());
    ctx.restore();
    // Screen-space vignette and restrained neon atmosphere frame the play area.
    const vignette=ctx.createRadialGradient(width*.5,height*.48,Math.min(width,height)*.22,width*.5,height*.48,Math.max(width,height)*.72);
    vignette.addColorStop(0,"#00000000");vignette.addColorStop(1,"#03040a88");
    ctx.fillStyle=vignette;ctx.fillRect(0,0,width,height);
  }

  function drawMiniMap() {
    const w=mini.width,h=mini.height;mctx.fillStyle="#0b1013";mctx.fillRect(0,0,w,h);
    const sx=w/WORLD.w,sy=h/WORLD.h;
    mctx.fillStyle="#252630";
    for(let x=0;x<=WORLD.w;x+=WORLD.block)mctx.fillRect((x-WORLD.road/2)*sx,0,WORLD.road*sx,h);
    for(let y=0;y<=WORLD.h;y+=WORLD.block)mctx.fillRect(0,(y-WORLD.road/2)*sy,w,WORLD.road*sy);
    mctx.fillStyle="#6a4a79";buildings.forEach(b=>mctx.fillRect(b.x*sx,b.y*sy,b.w*sx,b.h*sy));
    if(!specialUnlocked){mctx.fillStyle="#ffcf5a";mctx.beginPath();mctx.arc(packageDrop.x*sx,packageDrop.y*sy,4,0,Math.PI*2);mctx.fill();}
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
    btn.style.display=specialUnlocked?"":"none";
    if(!specialUnlocked){btn.disabled=true;return;}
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
      if(Math.hypot(player.x-p.x,player.y-p.y)<24 && combat.health<combat.maxHealth){
        combat.health=Math.min(combat.maxHealth,combat.health+combat.maxHealth*.10);
        showToast("HEALTH PICKUP +10%");updateHealthUI();healthDrops.splice(i,1);
      }else if(now>=p.expiresAt)healthDrops.splice(i,1);
    }
  }
  function interact() {
    if(!specialUnlocked && Math.hypot(player.x-packageDrop.x,player.y-packageDrop.y)<105){unlockPackage();return;}
    showToast(specialUnlocked?"NO INTERACTION HERE — KEEP EXPLORING":"EXPLORE THE INDUSTRIAL ZONE — THE GOLD PACKAGE IS MARKED ON YOUR MAP");
  }
  function togglePause(force) {
    paused = typeof force === "boolean" ? force : !paused;
    pauseOverlay.classList.toggle("hidden", !paused);
    document.getElementById("pause-btn").textContent = paused ? "▶" : "Ⅱ";
    if (paused) saveGame();
  }
  document.getElementById("restart-run-btn").addEventListener("click", () => window.location.reload());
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

  renderObjective();
  updateHealthUI();
  updateSpecialButton();
  showToast("WELCOME TO CHAOS CITY — EXPLORE FREELY");
  setInterval(() => { if (!resettingSave) saveGame(); }, 15000);
  setInterval(updateSpecialButton,1000);
  window.addEventListener("beforeunload", () => { if (!resettingSave) saveGame(); });
})();