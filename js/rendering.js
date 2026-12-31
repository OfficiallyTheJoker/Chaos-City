/* CHAOS CITY — shared painter-order primitives for the 2.5D renderer. */
(() => {
  "use strict";
  // Shared camera projection contract for the ground plane and upright actors.
  const CAMERA_TILT = 22 * Math.PI / 180;
  const CAMERA_PITCH = Math.cos(CAMERA_TILT);
  const cameraOffsetY = (viewportHeight) => viewportHeight * (1 - CAMERA_PITCH) / 2;
  const projectCameraAngle = (angle) => Math.atan2(Math.sin(angle) * CAMERA_PITCH, Math.cos(angle));

  function drawDepthQueue(items) {
    items.sort((a,b)=>a.depth-b.depth);
    for (const item of items) item.draw();
  }
  window.ChaosRendering = Object.freeze({
    CAMERA_PITCH,
    cameraOffsetY,
    projectCameraAngle,
    drawDepthQueue
  });
})();
