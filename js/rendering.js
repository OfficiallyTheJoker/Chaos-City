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
  function drawMiniMap(data) {
    const { mini, mctx, WORLD, buildings, specialUnlocked, packageDrop, flagGunFound, flagGunDrop, safehouse, publicGarages, homeGarage, properties, houseEntrance, gasStations, gasStationPump, activeContract, contractContact, healthDrops, camera, width, height, vehicles, activeVehicle, policeUnits, encounter, tournament, raceStart, player } = data;

    const w=mini.width,h=mini.height;mctx.fillStyle="#0b1013";mctx.fillRect(0,0,w,h);
    // Keep the 4:3 world map at a true, undistorted scale.
    const sx=w/WORLD.w,sy=h/WORLD.h;
    mctx.fillStyle="#252630";
    for(let x=0;x<=WORLD.w;x+=WORLD.block)mctx.fillRect((x-WORLD.road/2)*sx,0,WORLD.road*sx,h);
    for(let y=0;y<=WORLD.h;y+=WORLD.block)mctx.fillRect(0,(y-WORLD.road/2)*sy,w,WORLD.road*sy);
    mctx.fillStyle="#6a4a79";buildings.forEach(b=>mctx.fillRect(b.x*sx,b.y*sy,b.w*sx,b.h*sy));
    if(!specialUnlocked){mctx.fillStyle="#ffcf5a";mctx.beginPath();mctx.arc(packageDrop.x*sx,packageDrop.y*sy,3.2,0,Math.PI*2);mctx.fill();}
    if(!flagGunFound){mctx.fillStyle="#ff4fa3";mctx.beginPath();mctx.arc(flagGunDrop.x*sx,flagGunDrop.y*sy,3.2,0,Math.PI*2);mctx.fill();}
    mctx.fillStyle="#39d353";mctx.fillRect(safehouse.x*sx-3,safehouse.y*sy-3,6,6);
    publicGarages.forEach(b=>{mctx.fillStyle="#e6b94b";mctx.fillRect((b.x+b.w/2)*sx-3,(b.y+b.h/2)*sy-3,6,6);});
    mctx.fillStyle="#b45aff";mctx.fillRect(homeGarage.x*sx-3,homeGarage.y*sy-3,6,6);
    properties.forEach(p=>{const d=houseEntrance(p);mctx.fillStyle=p.owned?"#39d353":"#e6b94b";mctx.fillRect(d.x*sx-2,d.y*sy-2,4,4);});
    gasStations.forEach(g=>{const p=gasStationPump(g);mctx.fillStyle="#e6b94b";mctx.fillRect(p.x*sx-2,p.y*sy-2,4,4);});
    if(activeContract){mctx.fillStyle="#39d353";mctx.beginPath();mctx.arc(activeContract.x*sx,activeContract.y*sy,4,0,Math.PI*2);mctx.fill();}
    else if(!activeContract){mctx.fillStyle="#d56cff";mctx.beginPath();mctx.arc(contractContact.x*sx,contractContact.y*sy,3,0,Math.PI*2);mctx.fill();}
    healthDrops.forEach(p=>{mctx.fillStyle="#55e8ff";mctx.fillRect(p.x*sx-2,p.y*sy-2,4,4);});
    mctx.strokeStyle="#39d353";mctx.lineWidth=1;mctx.strokeRect(camera.x*sx,camera.y*sy,Math.min(width,WORLD.w)*sx,Math.min(height,WORLD.h)*sy);
    vehicles.forEach(v=>{mctx.fillStyle=v===activeVehicle?"#39d353":v.owned?"#b45aff":v.health<35?"#f04444":"#f2c66d";mctx.fillRect(v.x*sx-2,v.y*sy-2,5,5);});
    policeUnits.forEach(cop=>{mctx.fillStyle="#4da6ff";mctx.fillRect(cop.x*sx-2,cop.y*sy-2,4,4);});
    if(encounter){mctx.fillStyle="#55e8ff";mctx.fillRect(encounter.x*sx-2,encounter.y*sy-2,4,4);}
    if(!tournament.active){mctx.fillStyle="#e6b94b";mctx.fillRect(raceStart.x*sx-3,raceStart.y*sy-3,6,6);}
    mctx.fillStyle="#fff";mctx.beginPath();mctx.arc(player.x*sx,player.y*sy,5,0,Math.PI*2);mctx.fill();
  
  }
  window.ChaosRendering = Object.freeze({
    CAMERA_PITCH,
    cameraOffsetY,
    projectCameraAngle,
    drawMiniMap,
    drawDepthQueue
  });
})();
