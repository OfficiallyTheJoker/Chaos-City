# Physical Freeway Interchange Rebuild

Status: active isolated-branch implementation; main remains unchanged. The current automated checks pass on the preceding geometry revision. The widened-curve revision is awaiting its own CI result.

## Current implementation

- A shared road-segment module supplies sampled cubic curves, arc-length progress, projection, surface containment, lane centers, and smooth elevation profiles.
- Four separate ramp paths now target actual directional surface-road lanes and the matching freeway deck lanes.
- The entrance ramps climb from street grade to deck grade; the exit ramps descend back to street grade.
- Player ramp acquisition is checked before collision resolution so the collision gate does not block the transition frame. Steering assistance follows the same sampled curve used by collision and rendering.
- Ambient freeway traffic uses a separate, tested state machine that follows entrance ramps, travels on the deck, takes direction-matched exits, leaves the visible world at street level, and respawns at the matching entrance.
- Ramp right-of-way cleanup removes buildings and props from the curve envelope. Bridge support plots are filtered so piers do not occupy ramp paths.
- Debug-only probes expose ramp-entry decisions; read-only production ramp geometry is also available for automated browser tests.
- Browser regression tests inspect the actual four production curves, their surface/deck tangents, elevation direction, path lengths, and maximum turn over short distances. A separate traffic test exercises the same traffic-routing module used by the live game.

## Remaining work before merge

1. Confirm the widened curves pass the new browser curvature and endpoint checks.
2. Replace remaining boolean-only player road attachment with explicit connected-segment state where it improves continuity and collision reliability.
3. Validate vehicle lane containment and barrier behavior across the full deck and all ramp transitions.
4. Improve the visual grade/elevation relationship between ramp surface, bridge deck, supports, and vehicle sprites.
5. Verify sidewalk/curb transitions and clear pedestrian crossings at each surface junction.
6. Perform manual iPhone Safari touch-driving checks after the branch is stable. Automated mobile viewport tests do not substitute for that confirmation.

## Known limitations

- The game remains a Canvas-based 2D/2.5D simulation, not a true 3D road physics system.
- Automated browser tests validate production geometry and the shared traffic state machine, but do not yet drive a player vehicle through the entire interchange.
- Do not merge the branch into main until the outstanding integration work and automated checks are complete.

## Regression constraints

Preserve the existing city road grid, vehicle handling outside the interchange, parked/owned vehicles, police and ambient traffic, carnival/circus exclusion zones, camera behavior, and mobile controls. Do not merge the rebuild into main until all automated checks pass. Do not add paid services or dependencies.
