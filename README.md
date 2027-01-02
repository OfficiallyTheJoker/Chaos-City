# CHAOS CITY: THE LAST LAUGH

An original neon-noir, single-player open-city action game by OfficiallyTheJoker.

**Play:** https://officiallythejoker.github.io/Chaos-City/

**Current milestone:** 2.5D foundation complete. The game remains a browser-based Canvas experience; the next major technical phase is preparation for a true 3D world.

## Current game

- A 4,200 × 3,600 world with a 300-unit city block grid and distinct city districts.
- A 22-degree 2.5D camera projection, camera-follow and optional over-the-shoulder-style chase camera.
- Layered building massing, facade depth, shadows, contact shading, atmospheric lighting, neon spill, wet-road reflections and depth-aware actor/prop rendering.
- Solid building collision and a controlled access policy: garages, ammo markets and strip clubs are enterable; other buildings remain locked.
- On-foot movement, melee combat, dodge movement, health, hostile patrols, line-of-sight detection, pursuit and search behavior.
- Drivable vehicles with arcade handling, vehicle condition, mounted weapons, ownership, storage and garage upgrades.
- Fixer contracts, street encounters, gang activity, territory pressure, races and progression rewards.
- A living city with 30 ambient pedestrians, moving road traffic and a separate elevated-road traffic layer.
- Police patrol and pursuit, traffic incidents, fire response, medical response, civilian evacuation and bounded natural-disaster events.
- A dedicated railway corridor with a diesel locomotive, passenger coaches, raised track bed, sleepers, steel rails and crossing controls. Public traffic does not use the railway as a road.
- Safehouse and garage progression, credits, XP, upgrades and device-local save data.
- Responsive touch controls, mobile HUD, minimap, pause/retry flow and optional original synthesized audio.

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Move | WASD / Arrow keys | Virtual joystick |
| Run | Shift | RUN |
| Attack | Space / Q | ATTACK |
| Dodge | F | DODGE |
| Interact | E | INTERACT |
| Chattering Teeth | G (after unlock) | On-screen ability button |
| Switch camera | V | Camera button |
| Pause | Escape | Pause button |

Some actions and prompts are contextual. Vehicle controls replace on-foot actions while driving.

## Technology and current limits

- HTML, CSS and modular JavaScript
- HTML5 Canvas 2D rendering
- Browser LocalStorage for local progress
- GitHub Pages static hosting
- No paid backend or hosted game service is required for the current single-player build

The 2.5D camera is a visual projection over a 2D world simulation. It is **not** a 3D engine, a 3D collision world or a fully navigable isometric map. The current game logic and rendering still share a large main game module, so a deliberate separation is required before a safe 3D conversion.

## 3D transition strategy

The target is a full 3D single-player open world, while retaining the current game as a playable baseline. Multiplayer remains a later phase and is not a prerequisite for starting 3D.

Recommended sequence:

1. **Protect the 2D/2.5D baseline.** Keep the current Pages build and save format stable; tag a known-good milestone and preserve the regression suite.
2. **Separate simulation from presentation.** Move player, vehicle, NPC, police, mission, incident, economy and save logic behind renderer-independent interfaces. World coordinates and gameplay rules should not depend on Canvas drawing calls.
3. **Choose the 3D runtime.** Evaluate a browser-friendly engine such as Three.js or Babylon.js against iPhone Safari performance, asset size, physics, animation, input and deployment constraints. Make this choice with a small vertical slice, not by converting the whole city at once.
4. **Build a 3D vertical slice.** One small street block, one player character, one drivable vehicle, one building with collision, one pedestrian, one camera and one interaction. Prove it works on desktop and iPhone Safari before expanding.
5. **Establish the asset pipeline.** Use optimized glTF/GLB models, texture atlases, reusable materials, level-of-detail variants, compressed textures, animation clips and a consistent scale/origin convention.
6. **Port systems in layers.** Start with movement, camera and collision; then vehicles and traffic; then pedestrians and navigation; then police/combat, missions, emergency systems and the wider city.
7. **Expand the world only after performance is proven.** Add streamed city chunks, occlusion, LOD, pooled actors, navigation data and mobile quality settings before rebuilding the full map.
8. **Preserve progression.** Version the save data and write an explicit migration path so existing player progress is not silently discarded.

### What we need before the first 3D build

- A separate 3D development branch or project folder; do not replace the current live build.
- A selected engine/runtime after the vertical-slice comparison.
- A renderer-independent game-state and gameplay interface.
- A small original 3D asset set: player, one vehicle, one building kit, road props and one pedestrian.
- A repeatable model/texture/animation export pipeline.
- Collision and physics conventions, navigation/AI approach, camera rules and a world-unit scale.
- A mobile performance budget and real-device test checklist.
- A way to run the existing gameplay regression checks alongside new 3D smoke tests.

**Do not start by modelling the entire city.** The correct first 3D deliverable is a compact, playable street-block prototype that proves movement, collision, camera, vehicle handling, animation and iPhone performance. Once that is stable, the city can grow around it.

## Development and verification

The project includes:
- `tests/static-audit.mjs` for source, markup, collision, world-system and regression assertions.
- `tests/runtime-smoke.mjs` for a headless browser boot, world-integrity checks, rendering initialization and interaction probes.
- `js/runtime-checks.js` for opt-in runtime diagnostics. Add `?debug=1` to the game URL to display diagnostic sampling.

GitHub Actions runs the regression audit and deploys the static site through GitHub Pages. Passing the automated browser smoke test does not replace hands-on testing on the target iPhone and Safari versions.

## Project principles

- Keep the current game playable while new technology is developed separately.
- Prefer original assets and modular systems.
- Preserve solid collision and intentional interaction spaces.
- Prioritize responsive mobile performance.
- Keep infrastructure free or low-cost unless a paid option is explicitly approved.
- Build single-player first; consider multiplayer only after the 3D foundation is established.
