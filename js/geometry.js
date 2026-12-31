/* CHAOS CITY — shared, deterministic 2D collision and spatial primitives. */
(() => {
  "use strict";

  function circleRect(cx, cy, radius, rect) {
    if (!rect || ![cx, cy, radius, rect.x, rect.y, rect.w, rect.h].every(Number.isFinite) ||
        radius < 0 || rect.w < 0 || rect.h < 0) return false;
    const nearestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    const nearestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    return (cx - nearestX) ** 2 + (cy - nearestY) ** 2 < radius ** 2;
  }

  function rectanglesOverlap(a, b, padding = 0) {
    if (!a || !b || ![a.x,a.y,a.w,a.h,b.x,b.y,b.w,b.h,padding].every(Number.isFinite)) return false;
    return a.x - padding < b.x + b.w && a.x + a.w + padding > b.x &&
      a.y - padding < b.y + b.h && a.y + a.h + padding > b.y;
  }

  function pointInRectangle(x, y, rect) {
    return !!rect && [x,y,rect.x,rect.y,rect.w,rect.h].every(Number.isFinite) &&
      x >= rect.x && y >= rect.y && x <= rect.x + rect.w && y <= rect.y + rect.h;
  }

  function distanceSquared(ax, ay, bx, by) {
    return (bx - ax) ** 2 + (by - ay) ** 2;
  }

  window.ChaosGeometry = Object.freeze({
    circleRect,
    rectanglesOverlap,
    pointInRectangle,
    distanceSquared
  });
})();
