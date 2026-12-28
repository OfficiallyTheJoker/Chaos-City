(() => {
  "use strict";
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const mini = document.getElementById("minimap");
  const mctx = mini.getContext("2d");
  const viewport = document.getElementById("viewport");
  const districtEl = document.getElementById("district");
  const progressEl = document.getElementById("objective-progress");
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
  let joystick = { active: false, x: 0, y: 0, pointer: null };
  let runTouch = false;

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
    let dx = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
    let dy = (keys.has("s") || keys.has("arrowdown") ? 1 : 0) - (keys.has("w") || keys.has("arrowup") ? 1 : 0);
    dx += joystick.x; dy += joystick.y;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    player.moving = len > .08;
    const running = keys.has("shift") || runTouch;
    const velocity = player.speed * (running ? player.run : 1) * dt;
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
      objectiveDone = true; progressEl.style.width = "100%"; showToast("CONTACT FOUND — ALPHA OBJECTIVE COMPLETE"); saveGame();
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
      // rooftop vents
      ctx.fillStyle = "#353541"; ctx.fillRect(b.x + 15, b.y + 18, 24, 16); ctx.fillRect(b.x + b.w - 43, b.y + b.h - 34, 28, 18);
    });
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
    // Player shadow and character
    ctx.save(); ctx.translate(player.x, player.y); ctx.rotate(player.direction);
    ctx.fillStyle = "#0009"; ctx.beginPath(); ctx.ellipse(2, 5, 13, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#25202e"; ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#39d353"; ctx.shadowColor = "#39d353"; ctx.shadowBlur = 13; ctx.beginPath(); ctx.arc(3, -2, 7, -.9, .9); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = "#d8d5df"; ctx.fillRect(-5, -4, 7, 8);
    ctx.strokeStyle = "#c6c6ce"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(15, 0); ctx.stroke();
    ctx.restore();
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
      objectiveDone = true; progressEl.style.width = "100%"; showToast("CONTACT FOUND — ALPHA OBJECTIVE COMPLETE"); saveGame();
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
  document.getElementById("interact-btn").addEventListener("click", interact);
  document.getElementById("run-btn").addEventListener("pointerdown", e => { e.preventDefault(); runTouch = true; });
  ["pointerup", "pointercancel", "pointerleave"].forEach(ev => document.getElementById("run-btn").addEventListener(ev, () => runTouch = false));
  window.addEventListener("keydown", e => {
    const key = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) e.preventDefault();
    keys.add(key);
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
  showToast("WELCOME TO CHAOS CITY — FIND THE GREEN CONTACT");
  setInterval(saveGame, 15000);
  window.addEventListener("beforeunload", saveGame);
})();