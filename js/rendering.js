/* CHAOS CITY — shared painter-order primitives for the 2.5D renderer. */
(() => {
  "use strict";
  function drawDepthQueue(items) {
    items.sort((a,b)=>a.depth-b.depth);
    for (const item of items) item.draw();
  }
  window.ChaosRendering = Object.freeze({ drawDepthQueue });
})();
