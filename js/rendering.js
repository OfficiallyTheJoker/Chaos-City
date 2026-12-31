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
  function drawCinematicScreenGrade(data) {
    const { ctx, width, height, cityClock } = data;

    const focus=ctx.createRadialGradient(width*.5,height*.48,Math.min(width,height)*.18,width*.5,height*.48,Math.max(width,height)*.78);
    focus.addColorStop(0,"#07101b00");focus.addColorStop(.68,"#07101b08");focus.addColorStop(1,"#07101b36");
    ctx.fillStyle=focus;ctx.fillRect(0,0,width,height);
    const haze=ctx.createLinearGradient(0,0,0,height);
    haze.addColorStop(0,"#26394f2b");haze.addColorStop(.18,"#1a2b4015");
    haze.addColorStop(.42,"#111b2a00");haze.addColorStop(.78,"#111b2a00");
    haze.addColorStop(1,"#080d181b");
    ctx.fillStyle=haze;ctx.fillRect(0,0,width,height);
    // Atmospheric perspective: distant streets lose a little contrast and pick up
    // cool city haze; the fade stays in screen space so camera motion remains stable.
    const distanceFog=ctx.createLinearGradient(0,0,0,height*.62);
    distanceFog.addColorStop(0,"#7d9bb51c");
    distanceFog.addColorStop(.38,"#59718a0b");
    distanceFog.addColorStop(1,"#59718a00");
    ctx.fillStyle=distanceFog;ctx.fillRect(0,0,width,height*.62);
    // Original toon-cyberpunk atmosphere: hand-inked silhouettes, painted haze and fine rain.
    const rainTime=cityClock*155;
    ctx.save();ctx.globalAlpha=.14;ctx.strokeStyle="#b8d5e8";ctx.lineWidth=.8;
    for(let i=0;i<28;i++){
      const x=((i*83.7+rainTime*.72)%(width+40))-20;
      const y=((i*47.3+rainTime*1.18)%(height+34))-17;
      const len=7+(i%5)*2;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-3,y+len);ctx.stroke();
    }
    ctx.restore();
    const warmPractical=ctx.createLinearGradient(0,height*.18,width,height*.82);
    warmPractical.addColorStop(0,"#f1b66a08");warmPractical.addColorStop(.48,"#f1b66a00");warmPractical.addColorStop(1,"#e77b4c08");
    ctx.fillStyle=warmPractical;ctx.fillRect(0,0,width,height);
  
  }
  function drawAtmosphericLighting(data) {
    const { ctx, props, buildings, camera, width, height } = data;

    ctx.save();
    ctx.globalCompositeOperation="screen";
    const now=performance.now()/1000;
    const glow=(x,y,rx,ry,color,alpha)=>{
      ctx.save();ctx.translate(x,y);ctx.scale(1,ry/rx);
      const g=ctx.createRadialGradient(0,0,2,0,0,rx);
      g.addColorStop(0,color+Math.round(alpha*255).toString(16).padStart(2,"0"));
      g.addColorStop(.38,color+Math.round(alpha*105).toString(16).padStart(2,"0"));
      g.addColorStop(1,color+"00");
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,rx,0,Math.PI*2);ctx.fill();ctx.restore();
    };
    props.forEach(p=>{
      if(p.type!=="lamp"||p.x<camera.x-100||p.y<camera.y-100||p.x>camera.x+width+100||p.y>camera.y+height+100)return;
      const flicker=.88+.12*Math.sin(now*3.1+(p.id%97));
      glow(p.x+7,p.y-18,78,42,"#f2d995",.15*flicker);
      glow(p.x+7,p.y-18,24,15,"#ffe7ad",.12*flicker);
    });
    buildings.forEach(b=>{
      if(b.x+b.w<camera.x-100||b.y+b.h<camera.y-100||b.x>camera.x+width+100||b.y>camera.y+height+100)return;
      const pulse=.9+.1*Math.sin(now*1.7+b.id);
      glow(b.x+b.w*.5,b.y+b.h*.48,Math.min(105,b.w*.72),Math.min(58,b.h*.58),b.neon,.105*pulse);
      // A narrow neon spill at the street-facing edge grounds the building mass.
      glow(b.x+b.w*.5,b.y+b.h+8,Math.min(88,b.w*.62),18,b.neon,.12*pulse);
    });
    ctx.restore();
  
  }
  window.ChaosRendering = Object.freeze({
    CAMERA_PITCH,
    cameraOffsetY,
    projectCameraAngle,
    drawMiniMap,
    drawAtmosphericLighting,
    drawCinematicScreenGrade,
    drawDepthQueue
  });
})();
