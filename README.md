# CHAOS CITY: THE LAST LAUGH

A neon-noir, top-down open-city action sandbox by OfficiallyTheJoker.

**Current focus:** explore the city, fight hostile patrols, survive, and discover hidden upgrades. The previous ten-contract, approximately one-hour showcase campaign was temporary prototype content and has been removed.

## Current features

- Procedurally composed 2,400 × 1,800 city with Downtown, Industrial Zone, Carnival District and Outskirts
- Neon-lit buildings, storefronts, clubs, street grid, crosswalks and environmental details
- Player movement, running, camera follow, building collision and world boundaries
- Original Jester / Wildcard player character art and distinct enemy designs
- Five hostile patrols with patrol, pursuit, search and attack states
- Directional melee combat, dodge burst, health, enemy health bars and defeat feedback
- Defeated patrols can return after a cooldown; the active city population is capped
- Periodic health pickups restore 10% health and expire if left uncollected
- Industrial Zone supply-drop discovery unlocks the Chattering Teeth ability
- Chattering Teeth seek detected hostiles, bite, then detonate with fire damage
- Chattering Teeth has a 20-minute cooldown
- Local minimap shows the player, city blocks, health drops and the undiscovered supply package
- Pause menu, game-over retry screen, local save, and a device-local wipe-save option
- Responsive desktop and mobile touch controls

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Move | WASD / Arrow keys | Virtual joystick |
| Run | Shift | RUN |
| Attack | Space / Q | ATTACK |
| Dodge | F | DODGE |
| Interact | E | INTERACT |
| Chattering Teeth | G (after unlock) | Unlockable on-screen button |
| Pause | Escape | Pause button |

## Save data

Progress is stored in browser LocalStorage on the current device. Existing saves retain player position and the Chattering Teeth unlock/cooldown. The old temporary mission counters are no longer used. Use WIPE SAVE & START OVER in the pause menu to erase the local save.

## Play

https://officiallythejoker.github.io/Chaos-City/

GitHub Pages deployment: Settings → Pages → Deploy from a branch → main → / (root).

## Development direction

The game is being built as a 2D single-player experience first. Systems should remain modular so the project can later grow toward a larger 3D single-player world. Multiplayer is a much later possibility, not part of the current build.

## Technology

- HTML
- CSS
- JavaScript
- HTML5 Canvas
- Browser LocalStorage
- GitHub Pages

All game-world art and mechanics are original to CHAOS CITY: THE LAST LAUGH.