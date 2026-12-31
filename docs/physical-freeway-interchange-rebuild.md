# Physical Freeway Interchange Rebuild

Status: implementation plan; gameplay integration is not complete.

## Non-negotiable acceptance criteria

The interchange is a continuous, collidable, drivable road network. Decorative ramp polygons, proximity-based mode changes, and teleporting a vehicle to a freeway lane do not satisfy this requirement.

A vehicle must be able to:
1. Approach an entrance from a connected surface-road lane.
2. Follow the ramp centerline with steering input and remain within its drivable width.
3. Gain elevation continuously from street grade to deck grade.
4. Merge into the correct freeway carriageway and lane without a position snap.
5. Travel on the freeway while colliding with traffic and barriers.
6. Take a connected exit ramp, descend continuously, and rejoin the correct surface-road lane without a position snap.
7. Repeat the route in the opposite direction.

The same path must be driveable with keyboard and touch controls.

## Architecture to establish

- One authoritative freeway-road network owns road centerlines, widths, lane offsets, junction connectivity, elevation profiles, and collision queries.
- Ramp centerlines use smooth curves with tangent-continuous joins to surface-road approaches and freeway carriageways.
- Road sampling supplies centerline position, tangent, normal, curvature, lane position, and elevation at each point.
- Vehicle movement uses the same network data for lane containment, collision, ramp guidance, and grade transitions. Rendering must not define a separate approximation of the road.
- A vehicle's road attachment is a continuous state (road segment and progress), not a boolean inferred from proximity. Transitions between connected segments preserve world position, heading, and speed.
- Traffic uses connected lane routes through the interchange; it must not teleport or wrap through ramps.
- The render layer draws the road surface, shoulders, lane markings, barriers, retaining walls, bridge decks, underside, supports, and shadows from the same sampled geometry and elevation profile.
- Surface sidewalks and curbs terminate at designed curb returns and pedestrian crossings. They must not overlap the ramp deck or leave abrupt gaps.

## Rebuild sequence

1. Map the existing surface-road graph, freeway carriageways, ramp clearances, buildings, props, and attraction parcels. Select junctions that physically connect to existing road centerlines.
2. Define and validate the road graph and continuous 3D/elevation profiles before rendering.
3. Integrate vehicle collision, steering, lane containment, and segment transitions against that graph.
4. Route ambient traffic through the same graph and preserve existing city traffic behavior outside the interchange.
5. Replace the current slip-ramp drawing with geometry generated from the authoritative road network, including bridge structure and grade.
6. Add deterministic tests for path continuity, tangent continuity, lane bounds, collision surfaces, elevation monotonicity, and no position snaps.
7. Run browser smoke tests and mobile-landscape viewport tests. Manual iPhone Safari confirmation remains required for actual touch-driving behavior.

## Current implementation issues confirmed during inspection

- Ramp geometry, collision, vehicle transitions, and rendering are separate hand-authored approximations.
- Surface ramp endpoints are currently placed at y=1000, while nearby city road centerlines use a different grid; this is not a guaranteed road junction.
- Both off-ramp definitions currently converge on the same surface endpoint, creating overlapping/ambiguous exit geometry.
- The current vehicle transition changes freeway state and snaps the vehicle to the deck lane at merge; this violates continuous physical connection.
- Freeway traffic currently advances along the deck and wraps at world edges rather than following a connected interchange route.
- Ramp rendering duplicates its support/shadow drawing and does not derive elevation from a shared road profile.
- Collision relies on proximity to sampled ramp centerlines and boolean onRamp/onFreeway flags instead of road-surface containment and connected segment state.

## Regression constraints

Preserve the existing city road grid, vehicle handling outside the interchange, parked/owned vehicles, police and ambient traffic, carnival/circus exclusion zones, camera behavior, and mobile controls. Do not merge the rebuild into main until all automated checks pass. Do not add paid services or dependencies.
