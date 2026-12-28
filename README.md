# CHAOS CITY: THE LAST LAUGH

**The Sound of Controlled Chaos doesn't belong here. This is a city of its own.**

A neon-noir top-down open-city action game by OfficiallyTheJoker.

## Alpha 0.1 — City Engine

The first playable prototype focuses on exploring a connected city neighborhood.

### Included
- Neon-noir top-down city rendered with HTML5 Canvas
- Player movement with keyboard and mobile virtual joystick
- Walk and run movement
- Camera follow
- Building and world-boundary collision
- District label that changes as you explore
- Local mini-map with player and mission marker
- First objective: find the green contact marker
- Local browser save using LocalStorage
- Pause and resume controls
- Responsive desktop and mobile layout

### Controls
| Action | Desktop | Mobile |
|---|---|---|
| Move | WASD / Arrow keys | Virtual joystick |
| Run | Shift | RUN button |
| Interact | E | INTERACT button |
| Pause | Escape | Pause button |

## Play

Enable GitHub Pages in **Settings → Pages**, choose **Deploy from a branch**, select **main** and **/ (root)**, then save.

Once Pages finishes deploying, the game will be available at:

https://officiallythejoker.github.io/Chaos-City/

## Project direction

The project is intentionally starting as a 2D single-player game. Its systems will be developed in modular stages with a future 3D transition and optional multiplayer as long-term goals. The early prototype does not require a backend, database, paid hosting, or online accounts.

## Development stages

1. Alpha 0.1 — City Engine
2. Alpha 0.2 — Combat and enemies
3. Alpha 0.3 — Vehicles
4. Alpha 0.4 — Missions and stealth
5. Alpha 0.5 — Progression and expanded city systems

## Technology

- HTML
- CSS
- JavaScript
- HTML5 Canvas
- Browser LocalStorage
- GitHub Pages

All game-world art and mechanics are original to CHAOS CITY: THE LAST LAUGH.


## Alpha 0.2 — Combat and Enemies

- Player health with live HUD and damage feedback
- Basic directional melee attack (Space / Q, or ATTACK on mobile)
- Dodge burst with brief invulnerability (F, or DODGE on mobile)
- Five enemy patrols with line-of-sight-style proximity detection
- Hostile pursuit and close-range attacks
- Enemy health bars, hit feedback, alert markers, and defeat count
- Game-over state when player health reaches zero

### Combat controls
| Action | Desktop | Mobile |
|---|---|---|
| Attack | Space or Q | ATTACK |
| Dodge | F | DODGE |
