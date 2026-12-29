# CHAOS CITY: THE LAST LAUGH

A neon-noir, top-down open-city action sandbox by OfficiallyTheJoker.

**Current focus:** explore the city, fight hostile patrols, use stealth to avoid detection, and complete fixer contracts for cash and XP. The previous ten-contract, approximately one-hour showcase campaign was temporary prototype content and has been removed.

## Current features

- Stage 6 living-city ambience: 30 pedestrian NPCs walking sidewalk routes and 16 moving background traffic vehicles
- District streets stay active while the player explores; ambient traffic and pedestrians are decorative and do not interfere with combat, driving or mission collision


- Stage 5 progression: credits, XP-based reputation ranks, persistent character upgrades, and vehicle performance tuning
- Safehouse hub for health, movement-speed and melee-damage upgrades
- Vehicle garage hub with fleet-wide repair service and performance upgrades
- Safehouse, garage, upgrade levels, wallet, XP, contracts and vehicle condition persist in the device-local save

- Procedurally composed 2,400 × 1,800 city with Downtown, Industrial Zone, Carnival District and Outskirts
- Neon-lit buildings, storefronts, clubs, street grid, crosswalks and environmental details
- Player movement, running, camera follow, building collision and world boundaries
- Original Jester / Wildcard player character art and distinct enemy designs
- Five hostile patrols with patrol, vision-cone detection, building line-of-sight, pursuit, search and attack states
- Stage 4 fixer contracts with mission markers, minimap objectives, interact-to-complete tasks, cash and XP rewards
- Three starter contracts: recover encrypted data, disable a relay, and secure a drop site
- Contract progress, credits, XP and active contract persist in the local save
- Directional melee combat, dodge burst, health, enemy health bars and defeat feedback
- Defeated patrols can return after a cooldown; the active city population is capped
- Periodic health pickups restore 10% health and expire if left uncollected
- Industrial Zone supply-drop discovery unlocks the Chattering Teeth ability
- Chattering Teeth seek detected hostiles, bite, then detonate with fire damage
- Chattering Teeth has a 20-minute cooldown
- Local minimap shows the player, city blocks, health drops and the undiscovered supply package
- Pause menu, game-over retry screen, local save, and a device-local wipe-save option
- Responsive desktop and mobile touch controls

## Stage 6 living city

The city now simulates 30 ambient pedestrians and 16 moving traffic vehicles. Pedestrians follow sidewalk routes and traffic stays in dedicated road lanes. These are background city-life actors and do not participate in combat or collide with the player. The simulation pauses with the game and resumes with the world.

## Stage 5 progression

Visit the green SAFEHOUSE marker to buy character upgrades. Visit the gold GARAGE marker to tune vehicle performance or repair the fleet. Contracts award credits and XP; reputation rank rises as XP accumulates. Upgrades cost credits and have three levels. Saving remains local to the current browser/device.

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Move | WASD / Arrow keys | Virtual joystick |
| Run | Shift | RUN |
| Attack | Space / Q | ATTACK |
| Dodge | F | DODGE |
| Interact | E | INTERACT |
| Chattering Teeth | G (after unlock) | Unlockable on-screen button |
| Accept / complete contracts | E (near fixer / objective) | INTERACT (near fixer / objective) |
| Open safehouse / garage | E (near marker) | INTERACT (near marker) |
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
## Stage 6.2 — Chaos City comes alive

- Four gang territories: Velvet Jackals, Iron Serpents, Dust Devils and Laughing Skulls, each with a visible control boundary and influence percentage.
- Territory trespass can trigger police attention.
- Random timed street encounters appear around the player and pay cash/XP when answered.
- Police pursuit escalates through five wanted levels, spawns pursuing officers and pressures the player on foot or in a vehicle. Heat cools after surviving and breaking contact.
- NIGHT RUN vehicle tournament begins at its marked start point and routes through sequential checkpoints for timed cash/XP rewards.
- Gang influence, wanted level and best race time are stored in the device-local save.


## Stage 7 — District activities and vehicle ownership

- Police cruiser light bars alternate red/blue strobes while actively responding; neutral patrol lights remain subdued.
- Fixer contracts cycle indefinitely through the starter job templates and continue awarding cash and XP after the first rotation.
- The district activity pool rotates through six event types, with more frequent street activity and limited response windows.
- City auto dealership offers four purchasable vehicle classes; purchases persist in the local save.
- A personal garage is attached to the home base. Drive an unowned vehicle into its marked bay and interact to store/claim it; owned cars appear on the minimap and in the personal garage roster.
- Full-city minimap backing resolution and player/vehicle markers are enlarged for improved scale readability.

All progression and vehicle ownership remain device-local; no paid service or server is required.


## Stage 7.2 — Polish and launch

- Added an original procedural neon-noir soundtrack composed in-browser with synthesized bass, pads, percussion and a repeating melodic motif. No copyrighted recordings or external audio files are used.
- Added reactive original sound effects for melee attacks, impacts, dodges, vehicle weapons, police response and completed activities.
- Added a soundtrack toggle in the top bar. Audio begins after the player’s first touch or key press to comply with browser autoplay rules.
- Refined mobile safe-area spacing, touch-target minimums, HUD readability, scrollable upgrade panels and reduced-motion preferences.
- Added canvas containment to limit unnecessary layout/paint work and checked JavaScript syntax and stylesheet structure before release.

### Release validation

The game is published through GitHub Pages from `main`. Static checks cover JavaScript parsing, script references and CSS structure. Actual frame-rate, memory, audio playback and device-specific Safari behavior require real-device testing; these are not claimed as lab-benchmarked here.


## Alpha 0.7.3 — scale and diagnostic pass

- Corrected the minimap to preserve the 4:3 city aspect ratio instead of stretching the 2,400 × 1,800 world into a square.
- Added the hidden BOOM! Flag Gun cache to the minimap.
- Aligned district HUD names with the four actual 1,200 × 900 territory quadrants.
- Rescaled player and hostile character artwork to a consistent on-foot scale relative to cars and street geometry.
- Prevented combat abilities and flag-gun firing while the progression panel or garage interior is active.
- Added flag-gun firing and impact sound effects and updated the desktop control hint.
- Static checks cover JavaScript parsing, HTML element references, CSS structure, and asset references. A mocked browser smoke test successfully booted the game and rendered 240 consecutive frames, including a saved Flag Gun load, firing, projectile update, and save write. Real-device FPS, touch behavior, and visual QA still require browser testing.


## Phase 2 — 2.5D foundation

- Added dimensional building massing with deeper east/south facade planes, floor bands, lit side windows, and longer directional cast shadows.
- Added a subtle cool rim light to exposed building sides so rooftops and vertical planes separate more clearly.
- Anchored character contact shadows to the pavement while adding small stride-linked body lift for more dimensional movement.
- Preserved the existing world-coordinate collision, driving, missions, and minimap so this visual transition does not invalidate gameplay or saved positions.
- Added a camera-culled additive lighting pass: warm pools beneath street lamps and subtle district-colored neon spill around building facades. Lighting is decorative and does not alter collision, AI, driving or saved world coordinates.

- This is the first 2.5D visual foundation, not a full isometric camera conversion. A true diamond-grid projection would require a coordinated rewrite of world rendering, camera, input, collision, vehicles, and map navigation.
