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
    const { mini, mctx, WORLD, buildings, specialUnlocked, packageDrop, flagGunFound, flagGunDrop, safehouse, publicGarages, homeGarage, properties, houseEntrance, gasStations, gasStationPump, activeContract, contractContact, healthDrops, camera, width, height, vehicles, activeVehicle, policeUnits, encounter, tournament, raceStart, player, missionCarrier, contractCarrierDrop, missionGuards, activeNaturalDisaster, cityIncidents, emergencyVehicles, policeVehicles, roadRageEvents, enemies } = data;

    const w=mini.width,h=mini.height;mctx.fillStyle="#0b1013";mctx.fillRect(0,0,w,h);
    // Keep the 4:3 world map at a true, undistorted scale.
    const sx=w/WORLD.w,sy=h/WORLD.h;
    mctx.fillStyle="#252630";
    for(let x=0;x<=WORLD.w;x+=WORLD.block)mctx.fillRect((x-WORLD.road/2)*sx,0,WORLD.road*sx,h);
    // Show the active disaster exclusion zone on the map so players can route
    // around the same radius that stops traffic and triggers civilian evacuation.
    if(activeNaturalDisaster){
      const radius=activeNaturalDisaster.type==="earthquake"?235:195;
      mctx.save();mctx.strokeStyle=activeNaturalDisaster.type==="earthquake"?"#f0b85d":"#79cfff";
      mctx.fillStyle=activeNaturalDisaster.type==="earthquake"?"#f0b85d12":"#79cfff12";
      mctx.lineWidth=2;mctx.setLineDash([5,4]);
      mctx.beginPath();mctx.ellipse(activeNaturalDisaster.x*sx,activeNaturalDisaster.y*sy,radius*sx,radius*sy,0,0,Math.PI*2);mctx.fill();mctx.stroke();
      mctx.setLineDash([]);mctx.fillStyle="#fff";mctx.beginPath();mctx.arc(activeNaturalDisaster.x*sx,activeNaturalDisaster.y*sy,3.5,0,Math.PI*2);mctx.fill();
      mctx.restore();
    }
    // Active street confrontations are separate from emergency-call markers.
    roadRageEvents?.forEach(event=>{
      const x=event.x*sx,y=event.y*sy,fighting=event.phase==="fight"||event.phase==="casualty";
      mctx.save();mctx.strokeStyle=fighting?"#ff4f9a":"#f2c66d";mctx.fillStyle=fighting?"#ff4f9a":"#f2c66d";mctx.lineWidth=1.6;
      mctx.beginPath();mctx.arc(x,y,fighting?6.5:5,0,Math.PI*2);mctx.stroke();
      if(fighting){mctx.beginPath();mctx.moveTo(x-3.5,y-3.5);mctx.lineTo(x+3.5,y+3.5);mctx.moveTo(x+3.5,y-3.5);mctx.lineTo(x-3.5,y+3.5);mctx.stroke();}
      else mctx.fillRect(x-1.2,y-1.2,2.4,2.4);
      mctx.restore();
    });
    // Gang skirmishes and police engagements get a compact conflict marker.
    enemies?.forEach(member=>{
      if(member.health<=0||!["gangCombat","policeCombat"].includes(member.state))return;
      if(member.state==="gangCombat"&&member.gangTargetId!=null&&member.id>member.gangTargetId)return;
      const x=member.x*sx,y=member.y*sy;
      mctx.save();mctx.strokeStyle=member.state==="policeCombat"?"#4da6ff":"#f2a93b";mctx.lineWidth=1.5;
      mctx.beginPath();mctx.moveTo(x,y-5);mctx.lineTo(x+5,y);mctx.lineTo(x,y+5);mctx.lineTo(x-5,y);mctx.closePath();mctx.stroke();mctx.restore();
    });
    // Active fire and medical calls remain visible until resolved.
    cityIncidents?.forEach(call=>{
      if(call.status==="resolved")return;
      const x=call.x*sx,y=call.y*sy,fire=call.type==="fire",color=fire?"#ff873d":"#55e8ff";
      mctx.save();mctx.strokeStyle=color;mctx.fillStyle=color;mctx.lineWidth=1.6;
      mctx.beginPath();mctx.arc(x,y,5.5,0,Math.PI*2);mctx.stroke();
      if(fire){mctx.beginPath();mctx.moveTo(x,y-4);mctx.lineTo(x-2.8,y+2.5);mctx.lineTo(x,y+1);mctx.lineTo(x+2.8,y+2.5);mctx.closePath();mctx.fill();}
      else{mctx.fillRect(x-1,y-3.5,2,7);mctx.fillRect(x-3.5,y-1,7,2);}
      mctx.restore();
    });
    for(let y=0;y<=WORLD.h;y+=WORLD.block)mctx.fillRect(0,(y-WORLD.road/2)*sy,w,WORLD.road*sy);
    mctx.fillStyle="#6a4a79";buildings.forEach(b=>mctx.fillRect(b.x*sx,b.y*sy,b.w*sx,b.h*sy));
    if(!specialUnlocked){mctx.fillStyle="#ffcf5a";mctx.beginPath();mctx.arc(packageDrop.x*sx,packageDrop.y*sy,3.2,0,Math.PI*2);mctx.fill();}
    if(!flagGunFound){mctx.fillStyle="#ff4fa3";mctx.beginPath();mctx.arc(flagGunDrop.x*sx,flagGunDrop.y*sy,3.2,0,Math.PI*2);mctx.fill();}
    mctx.fillStyle="#39d353";mctx.fillRect(safehouse.x*sx-3,safehouse.y*sy-3,6,6);
    publicGarages.forEach(b=>{mctx.fillStyle="#e6b94b";mctx.fillRect((b.x+b.w/2)*sx-3,(b.y+b.h/2)*sy-3,6,6);});
    mctx.fillStyle="#b45aff";mctx.fillRect(homeGarage.x*sx-3,homeGarage.y*sy-3,6,6);
    properties.forEach(p=>{const d=houseEntrance(p);mctx.fillStyle=p.owned?"#39d353":"#e6b94b";mctx.fillRect(d.x*sx-2,d.y*sy-2,4,4);});
    gasStations.forEach(g=>{const p=gasStationPump(g);mctx.fillStyle="#e6b94b";mctx.fillRect(p.x*sx-2,p.y*sy-2,4,4);});
    if(missionGuards?.length){missionGuards.forEach(guard=>{if(guard.health<=0)return;mctx.fillStyle="#ff9a3d";mctx.fillRect(guard.x*sx-2,guard.y*sy-2,4,4);});}
    if(missionCarrier&&missionCarrier.health>0){mctx.fillStyle="#ff3d56";mctx.beginPath();mctx.arc(missionCarrier.x*sx,missionCarrier.y*sy,5,0,Math.PI*2);mctx.fill();mctx.strokeStyle="#fff";mctx.lineWidth=1;mctx.stroke();}
    if(contractCarrierDrop){mctx.fillStyle="#55e8ff";mctx.beginPath();mctx.arc(contractCarrierDrop.x*sx,contractCarrierDrop.y*sy,5,0,Math.PI*2);mctx.fill();}
    if(activeContract){mctx.fillStyle="#39d353";mctx.beginPath();mctx.arc(activeContract.x*sx,activeContract.y*sy,4,0,Math.PI*2);mctx.fill();}
    else if(!activeContract){mctx.fillStyle="#d56cff";mctx.beginPath();mctx.arc(contractContact.x*sx,contractContact.y*sy,3,0,Math.PI*2);mctx.fill();}
    healthDrops.forEach(p=>{mctx.fillStyle="#55e8ff";mctx.fillRect(p.x*sx-2,p.y*sy-2,4,4);});
    mctx.strokeStyle="#39d353";mctx.lineWidth=1;mctx.strokeRect(camera.x*sx,camera.y*sy,Math.min(width,WORLD.w)*sx,Math.min(height,WORLD.h)*sy);
    vehicles.forEach(v=>{mctx.fillStyle=v===activeVehicle?"#39d353":v.owned?"#b45aff":v.health<35?"#f04444":"#f2c66d";mctx.fillRect(v.x*sx-2,v.y*sy-2,5,5);});
    policeUnits.forEach(cop=>{mctx.fillStyle="#4da6ff";mctx.fillRect(cop.x*sx-2,cop.y*sy-2,4,4);});
    // Responding units and their dispatch destinations are visible independently of the call marker.
    const drawDispatchTarget=(target,color)=>{
      if(!target)return;const x=target.x*sx,y=target.y*sy;
      mctx.save();mctx.strokeStyle=color;mctx.lineWidth=1.5;mctx.beginPath();mctx.arc(x,y,7,0,Math.PI*2);mctx.stroke();
      mctx.beginPath();mctx.moveTo(x-4,y);mctx.lineTo(x+4,y);mctx.moveTo(x,y-4);mctx.lineTo(x,y+4);mctx.stroke();mctx.restore();
    };
    policeUnits.forEach(unit=>{
      if(!unit.responding)return;
      if(unit.incidentTarget)drawDispatchTarget(unit.incidentTarget,"#4da6ff");
      mctx.fillStyle="#4da6ff";mctx.beginPath();mctx.arc(unit.x*sx,unit.y*sy,3.2,0,Math.PI*2);mctx.fill();
    });
    policeVehicles.forEach(unit=>{
      if(!unit.responding)return;
      if(unit.incidentTarget)drawDispatchTarget(unit.incidentTarget,"#4da6ff");
      mctx.fillStyle="#4da6ff";mctx.fillRect(unit.x*sx-3,unit.y*sy-3,6,6);
    });
    emergencyVehicles.forEach(unit=>{
      if(!unit.responding)return;
      const color=unit.type==="fire"?"#ff873d":"#55e8ff";
      const incident=cityIncidents.find(call=>call.id===unit.incidentId);
      if(incident)drawDispatchTarget(incident,color);
      mctx.fillStyle=color;mctx.beginPath();mctx.arc(unit.x*sx,unit.y*sy,3.5,0,Math.PI*2);mctx.fill();
    });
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
    visiblePropsInBounds(props,camera.x-100,camera.y-100,camera.x+width+100,camera.y+height+100).forEach(p=>{
      if(p.type!=="lamp")return;
      const flicker=.88+.12*Math.sin(now*3.1+(p.id%97));
      glow(p.x+7,p.y-18,78,42,"#f2d995",.15*flicker);
      glow(p.x+7,p.y-18,24,15,"#ffe7ad",.12*flicker);
    });
    visiblePropsInBounds(buildings,camera.x-100,camera.y-100,camera.x+width+100,camera.y+height+100).forEach(b=>{
      const pulse=.9+.1*Math.sin(now*1.7+b.id);
      glow(b.x+b.w*.5,b.y+b.h*.48,Math.min(105,b.w*.72),Math.min(58,b.h*.58),b.neon,.105*pulse);
      // A narrow neon spill at the street-facing edge grounds the building mass.
      glow(b.x+b.w*.5,b.y+b.h+8,Math.min(88,b.w*.62),18,b.neon,.12*pulse);
    });
    ctx.restore();
  
  }
  function drawBuildingOcclusion(data) {
    const { ctx, player, activeVehicle, enemies, policeUnits, policeVehicles, vehicles, pedestrians, cityTraffic, freewayTraffic, buildings, seeded, camera, width, height } = data;
    const left=camera.x-180,top=camera.y-180,right=camera.x+width+180,bottom=camera.y+height+180;

    const actors=[];
    const addActor=a=>{if(a.x>=left-40&&a.y>=top-40&&a.x<=right+40&&a.y<=bottom+40)actors.push(a);};
    if(!activeVehicle)addActor({x:player.x,y:player.y,r:18});
    else addActor({x:activeVehicle.x,y:activeVehicle.y,r:28});
    enemies.forEach(e=>{if(e.health>0)addActor({x:e.x,y:e.y,r:e.r||14});});
    policeUnits.forEach(c=>{if(c.health>0)addActor({x:c.x,y:c.y,r:c.r||13});});
    policeVehicles.forEach(v=>addActor({x:v.x,y:v.y,r:25}));
    vehicles.forEach(v=>{if(v.health>0&&v!==activeVehicle)addActor({x:v.x,y:v.y,r:25});});
    pedestrians.forEach(p=>addActor({x:p.x,y:p.y,r:7}));
    cityTraffic.forEach(v=>addActor({x:v.x,y:v.y,r:18}));
    freewayTraffic.forEach(v=>addActor({x:v.x,y:v.y,r:18}));
    buildings.forEach(b=>{
      if(b.x+b.w+180<left||b.y+b.h+80<top||b.x>right||b.y>bottom)return;
      const height=b.massHeight||(b.type==="tower"?44:b.type==="glass"?36:b.type==="industrial"?29:b.type==="club"||b.type==="stripClub"?33:25);
      const dx=Math.round(height*.62),dy=Math.round(height*.42);
      const frontY=b.y+b.h+dy;
      const occluded=actors.some(a=>
        a.y+a.r<frontY+1 && a.y+a.r>b.y-10 &&
        a.x+a.r>b.x-2 && a.x-a.r<b.x+b.w+dx+2
      );
      if(!occluded)return;
      // Rebuild only the two visible mass faces; the roof and signage remain
      // in the original pass, while these planes now correctly sit in front.
      ctx.fillStyle="#080b13";
      ctx.beginPath();ctx.moveTo(b.x,b.y+b.h);ctx.lineTo(b.x+b.w,b.y+b.h);
      ctx.lineTo(b.x+b.w+dx,b.y+b.h+dy);ctx.lineTo(b.x+dx,b.y+b.h+dy);ctx.closePath();ctx.fill();
      ctx.fillStyle="#0c111c";
      ctx.beginPath();ctx.moveTo(b.x+b.w,b.y);ctx.lineTo(b.x+b.w+dx,b.y+dy);
      ctx.lineTo(b.x+b.w+dx,b.y+b.h+dy);ctx.lineTo(b.x+b.w,b.y+b.h);ctx.closePath();ctx.fill();
      // Stronger 2.5D corner read: a dark return seam, narrow lit arris and
      // grounded plinth separate the front and side planes at street level.
      const cornerAccent=b.district==="downtown"?"#9aabbd":b.district==="industrial"?"#d39b37":"#65b98a";
      ctx.save();ctx.lineJoin="round";
      ctx.strokeStyle="#02050bd9";ctx.lineWidth=4;
      ctx.beginPath();ctx.moveTo(b.x+b.w+dx,b.y+dy+2);ctx.lineTo(b.x+b.w+dx,b.y+b.h+dy-1);ctx.stroke();
      ctx.strokeStyle="#c5d3e044";ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(b.x+b.w+dx-2,b.y+dy+4);ctx.lineTo(b.x+b.w+dx-2,b.y+b.h+dy-3);ctx.stroke();
      // The chamfer catches a small district-colored edge highlight without
      // changing the building footprint or its collision/navigation shape.
      ctx.strokeStyle=cornerAccent+"88";ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(b.x+b.w+dx-1,b.y+b.h*.62+dy*.62);ctx.lineTo(b.x+b.w+dx-1,b.y+b.h+dy-5);ctx.stroke();
      // Street-facing foundation seam ties the extruded wall into the sidewalk.
      ctx.strokeStyle="#020308cc";ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(b.x+dx+2,b.y+b.h+dy-2);ctx.lineTo(b.x+b.w+dx-2,b.y+b.h+dy-2);ctx.stroke();
      ctx.strokeStyle=cornerAccent+"55";ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(b.x+dx+5,b.y+b.h+dy-4);ctx.lineTo(b.x+b.w+dx-5,b.y+b.h+dy-4);ctx.stroke();
      ctx.restore();
      // Beveled silhouette catches cool ambient light on exposed roof and side edges.
      ctx.save();ctx.lineJoin="round";
      ctx.strokeStyle="#b8c7dc38";ctx.lineWidth=1.25;
      ctx.beginPath();ctx.moveTo(b.x,b.y+b.h);ctx.lineTo(b.x,b.y);ctx.lineTo(b.x+b.w,b.y);ctx.lineTo(b.x+b.w+dx,b.y+dy);ctx.stroke();
      ctx.strokeStyle="#02050b99";ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(b.x+1,b.y+b.h);ctx.lineTo(b.x+b.w,b.y+b.h);ctx.lineTo(b.x+b.w+dx,b.y+b.h+dy);ctx.stroke();
      ctx.strokeStyle=b.neon+"55";ctx.lineWidth=.8;
      ctx.beginPath();ctx.moveTo(b.x+b.w+dx-1,b.y+dy+5);ctx.lineTo(b.x+b.w+dx-1,b.y+b.h+dy-3);ctx.stroke();
      ctx.restore();
      ctx.strokeStyle=b.neon+"66";ctx.lineWidth=1;
      for(let f=1;f<=3;f++){
        const fy=b.y+b.h+dy*f/4;
        ctx.beginPath();ctx.moveTo(b.x+dx*f/4,fy);ctx.lineTo(b.x+b.w+dx*f/4,fy);ctx.stroke();
      }
      const rows=Math.max(2,Math.floor(height/8));
      for(let f=0;f<rows;f++){
        const fy=b.y+dy+(b.h/rows)*f+4;
        ctx.fillStyle=seeded(b.id*47+f)>.35?b.neon+"aa":"#344052";
        ctx.fillRect(b.x+b.w+dx*.28,fy,Math.max(3,dx*.48),3);
      }
    });
  
  }
  function drawWetRoadReflections(data) {
    const { ctx, camera, width, height, WORLD, cityClock, seeded } = data;

    const palette=["#55dfff","#b45aff","#f2d995","#ff63c8"];
    ctx.save();ctx.globalCompositeOperation="screen";
    const puddle=(x,y,rx,ry,color,rotation,phase)=>{
      const shimmer=.78+.22*Math.sin(cityClock*1.7+phase);
      ctx.save();ctx.translate(x,y);ctx.rotate(rotation);
      ctx.globalAlpha=.42*shimmer;
      const g=ctx.createRadialGradient(0,0,1,0,0,Math.max(rx,ry));
      g.addColorStop(0,color+"35");g.addColorStop(.48,color+"19");g.addColorStop(1,color+"00");
      ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=color+"25";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-rx*.55,0);ctx.lineTo(rx*.55,0);ctx.stroke();
      // Tiny, slow ripple rings make puddles feel like part of a living wet street.
      const ripple=(cityClock*.22+phase*.13)%1;
      ctx.globalAlpha=.10*(1-ripple);
      ctx.strokeStyle=color+"66";ctx.lineWidth=.7;
      ctx.beginPath();ctx.ellipse(0,0,rx*(.24+ripple*.7),ry*(.24+ripple*.7),0,0,Math.PI*2);ctx.stroke();
      // A narrow specular streak shifts gently across the reflected surface.
      ctx.globalAlpha=.13*shimmer;ctx.strokeStyle="#e8f7ff99";ctx.lineWidth=.65;
      const glint=Math.sin(cityClock*.65+phase)*rx*.24;
      ctx.beginPath();ctx.moveTo(glint-rx*.22,-ry*.12);ctx.lineTo(glint+rx*.18,-ry*.12);ctx.stroke();
      ctx.restore();
    };
    for(let gx=0;gx<=WORLD.w;gx+=WORLD.block){
      for(let gy=0;gy<=WORLD.h;gy+=WORLD.block){
        if(gx<camera.x-100||gx>camera.x+width+100||gy<camera.y-100||gy>camera.y+height+100)continue;
        const seed=seeded(gx*13+gy*29+71),color=palette[Math.floor(seed*palette.length)];
        if(seed>.16)puddle(gx+(seed-.5)*22,gy+104+seeded(gx+gy+8)*105,3+seed*3,13+seed*15,color,0,gx*.017+gy*.013);
        const hseed=seeded(gx*31+gy*7+19),hcolor=palette[Math.floor(hseed*palette.length)];
        if(hseed>.22)puddle(gx+92+hseed*105,gy+(hseed-.5)*18,15+hseed*18,3+hseed*3,hcolor,0,gx*.011+gy*.019+1.7);
      }
    }
    ctx.restore();
  
  }
function drawTrafficSignals(data) {
    const { ctx, WORLD, camera, width, height, cityClock, trafficSignalGreen } = data;
    const roadHalf=WORLD.road/2,corner=roadHalf+19,now=performance.now()/1000;
    for(let ix=0;ix<=WORLD.w;ix+=WORLD.block)for(let iy=0;iy<=WORLD.h;iy+=WORLD.block){
      if(ix<camera.x-110||iy<camera.y-110||ix>camera.x+width+110||iy>camera.y+height/CAMERA_PITCH+110)continue;
      const phase=((cityClock+(ix/WORLD.block)*2.3+(iy/WORLD.block)*3.1)%20+20)%20;
      const vertical=trafficSignalGreen(true,ix,iy),horizontal=trafficSignalGreen(false,ix,iy);
      const verticalAmber=phase>=8.8&&phase<10.2,horizontalAmber=phase>=19;
      const heads=[
        {x:ix-corner,y:iy-corner,green:vertical,amber:verticalAmber,angle:0},
        {x:ix+corner,y:iy+corner,green:vertical,amber:verticalAmber,angle:Math.PI},
        {x:ix+corner,y:iy-corner,green:horizontal,amber:horizontalAmber,angle:Math.PI/2},
        {x:ix-corner,y:iy+corner,green:horizontal,amber:horizontalAmber,angle:-Math.PI/2}
      ];
      heads.forEach((h,i)=>{
        ctx.save();ctx.translate(h.x,h.y);
        ctx.fillStyle="#02030888";ctx.beginPath();ctx.ellipse(5,7,8,4,.12,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="#18212b";ctx.lineWidth=4;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(0,4);ctx.lineTo(0,-30);ctx.stroke();
        ctx.strokeStyle="#83909e";ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(-1,2);ctx.lineTo(-1,-29);ctx.stroke();
        ctx.translate(0,-34); // Keep every signal housing and lamp stack vertically upright.
        ctx.fillStyle="#090e16";ctx.strokeStyle="#64717e";ctx.lineWidth=1;
        ctx.beginPath();ctx.roundRect(-6,-11,12,23,3);ctx.fill();ctx.stroke();
        const lamps=[{y:-6,color:"#f04444",on:!h.green&&!h.amber},{y:0,color:"#f0b94a",on:h.amber},{y:6,color:"#39d879",on:h.green}];
        lamps.forEach(l=>{
          ctx.fillStyle=l.on?l.color:"#26303a";ctx.beginPath();ctx.arc(0,l.y,2.15,0,Math.PI*2);ctx.fill();
          if(l.on){ctx.shadowColor=l.color;ctx.shadowBlur=7+Math.sin(now*5+i)*1.5;ctx.fillStyle=l.color;ctx.beginPath();ctx.arc(0,l.y,1.8,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
        });
        ctx.restore();
      });
    }
  }

  // Overhead utility runs add a restrained elevated layer above the street grid.
  // Cables follow the city blocks with shallow catenary sag; visual-only, no collision changes.

  function drawOverheadUtilityCables(data) {
    const { ctx, WORLD, camera, width, height } = data;
    const step=WORLD.block,half=WORLD.road/2,span=step-WORLD.road-38,supports=new Set();
    const drawSupport=(x,y)=>{
      const key=Math.round(x)+":"+Math.round(y);if(supports.has(key))return;supports.add(key);
      if(x<camera.x-110||x>camera.x+width+110||y<camera.y-150||y>camera.y+height/CAMERA_PITCH+100)return;
      const top=y-78;
      ctx.save();
      ctx.fillStyle="#02030888";ctx.beginPath();ctx.ellipse(x+3,y+3,8,4,0,0,Math.PI*2);ctx.fill();
      // Tapered timber/steel mast, with a lit edge so it reads against dark facades.
      ctx.strokeStyle="#080d14";ctx.lineWidth=6;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(x,y+1);ctx.lineTo(x+1.5,top);ctx.stroke();
      ctx.strokeStyle="#667586";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-1.5,y-2);ctx.lineTo(x,top+2);ctx.stroke();
      // Crossarm, ceramic insulators and a small transformer canister.
      ctx.strokeStyle="#263444";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(x-12,top+5);ctx.lineTo(x+13,top+5);ctx.stroke();
      ctx.strokeStyle="#9aa8b6";ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x-11,top+3);ctx.lineTo(x+12,top+3);ctx.stroke();
      for(const ox of [-9,0,9]){
        ctx.fillStyle="#182a37";ctx.fillRect(x+ox-2,top-1,4,7);
        ctx.fillStyle="#9ab4c3";ctx.fillRect(x+ox-1,top,2,4);
      }
      ctx.fillStyle="#263746";ctx.fillRect(x+4,top+13,8,15);
      ctx.fillStyle="#b2c0ca";ctx.fillRect(x+5,top+14,2,12);
      ctx.strokeStyle="#111b27";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x+1,top+8);ctx.lineTo(x+9,top+14);ctx.stroke();
      ctx.restore();
    };
    const drawRun=(x1,y1,x2,y2,seed)=>{
      const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy);
      if(len<20)return;
      const sag=Math.min(13,len*.025),lift=72+(seed%3)*5;
      drawSupport(x1,y1);drawSupport(x2,y2);
      ctx.save();
      ctx.strokeStyle="#050a11";ctx.lineWidth=3.2;ctx.globalAlpha=.78;
      ctx.beginPath();ctx.moveTo(x1,y1-lift);ctx.quadraticCurveTo((x1+x2)/2,(y1+y2)/2-lift+sag,x2,y2-lift);ctx.stroke();
      ctx.strokeStyle="#657383";ctx.lineWidth=1.15;ctx.globalAlpha=.72;
      ctx.beginPath();ctx.moveTo(x1,y1-lift-1);ctx.quadraticCurveTo((x1+x2)/2,(y1+y2)/2-lift+sag-1,x2,y2-lift-1);ctx.stroke();
      for(const u of [.08,.92]){
        const px=x1+dx*u,py=y1+dy*u-lift+sag*4*u*(1-u);
        ctx.fillStyle="#b0bdc9";ctx.fillRect(px-2,py-2,4,3);
      }
      ctx.restore();
    };
    for(let gx=0;gx<=WORLD.w;gx+=step*2){
      if(gx<camera.x-100||gx>camera.x+width+100)continue;
      for(let gy=0;gy<WORLD.h;gy+=step){
        if(gy<camera.y-120||gy>camera.y+height/CAMERA_PITCH+120)continue;
        const y=gy+half+19;
        drawRun(gx+half+19,y,gx+step-half-19,y,(gx+gy)/step);
      }
    }
    for(let gy=0;gy<=WORLD.h;gy+=step*2){
      if(gy<camera.y-120||gy>camera.y+height/CAMERA_PITCH+120)continue;
      for(let gx=0;gx<WORLD.w;gx+=step){
        if(gx<camera.x-100||gx>camera.x+width+100)continue;
        const x=gx+half+19;
        drawRun(x,gy+half+19,x,gy+step-half-19,(gx+gy)/step+1);
      }
    }
  }

  // Elevated freeway occupies its own raised plane above the y=900 street-level underpass.
  // Hand-inked non-photorealistic contours, using original city geometry and palette.

function drawRailCrossingSignals(data) {
    const { ctx, WORLD, cityClock, railCrossingActive } = data;
    const y=1500,flash=Math.sin(cityClock*9)>0;
    for(let road=1;road<WORLD.w/WORLD.block;road++){
      const x=road*WORLD.block,active=railCrossingActive(x);
      [-1,1].forEach(side=>{
        const stopY=y+side*62;
        // Heavy signal mast and striped crossing arm sit outside the travel lane.
        const postX=x-WORLD.road/2-8;
        ctx.save();ctx.translate(postX,stopY);
        ctx.fillStyle="#080d14";ctx.fillRect(-5,-5,10,10);
        ctx.fillStyle="#667482";ctx.fillRect(-3,-5,6,8);
        ctx.fillStyle="#aab6c2";ctx.fillRect(-1,-5,2,8);
        ctx.translate(0,-5);ctx.rotate(active?0:-Math.PI/2.7);
        ctx.fillStyle="#111923";ctx.fillRect(0,-3, WORLD.road+8,6);
        for(let stripe=7;stripe<WORLD.road+8;stripe+=18){
          ctx.fillStyle="#f0d27a";ctx.fillRect(stripe,-3,8,6);
        }
        ctx.fillStyle="#dce5ed";ctx.fillRect(0,-1,WORLD.road+8,1);
        ctx.restore();
        // Twin red warning lamps, crossbuck and a small green clear indication.
        ctx.save();ctx.translate(x+WORLD.road/2+8,stopY);
        ctx.fillStyle="#111923";ctx.fillRect(-5,-19,10,38);
        ctx.fillStyle="#e6b94b";ctx.fillRect(-3,-17,6,34);
        ctx.fillStyle="#f04444";ctx.shadowColor="#f04444";ctx.shadowBlur=active&&flash?14:0;
        ctx.beginPath();ctx.arc(0,-11,4,0,Math.PI*2);ctx.fill();
        ctx.beginPath();ctx.arc(0,1,4,0,Math.PI*2);ctx.fill();
        ctx.shadowBlur=0;ctx.fillStyle=active?"#29313b":"#39d353";
        ctx.beginPath();ctx.arc(0,13,3,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="#f3f5f7";ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(-10,-24);ctx.lineTo(10,-14);ctx.moveTo(-10,-14);ctx.lineTo(10,-24);ctx.stroke();
        ctx.restore();
      });
      if(active){
        ctx.save();ctx.fillStyle="#f04444";ctx.shadowColor="#f04444";ctx.shadowBlur=12;
        ctx.font="900 8px Inter";ctx.textAlign="center";
        ctx.fillText("TRAIN",x, y-79);ctx.restore();
      }
    }
  }

  function drawCityTrain(data) {
    const { ctx, cityTrain, WORLD, camera, height, CAMERA_PITCH, cityClock = 0 } = data;
    const t=cityTrain;
    if(t.x<-300||t.x>WORLD.w+300||t.y<camera.y-110||t.y>camera.y+height/CAMERA_PITCH+110)return;
    ctx.save();
    ctx.translate(t.x,t.y);
    ctx.scale(t.direction,1);
    ctx.scale(1,1/CAMERA_PITCH);
    const cars=[{x:0,engine:true},{x:-84,engine:false},{x:-168,engine:false}];
    // The train is built from separate top, side and underframe planes so it
    // reads as a solid rolling vehicle at the same low camera pitch as the city.
    ctx.strokeStyle="#111923";ctx.lineWidth=5;
    ctx.beginPath();ctx.moveTo(-40,5);ctx.lineTo(-44,5);ctx.moveTo(-124,5);ctx.lineTo(-128,5);ctx.stroke();
    ctx.strokeStyle="#9ba9b8";ctx.lineWidth=1.2;
    ctx.beginPath();ctx.moveTo(-42,2);ctx.lineTo(-44,2);ctx.moveTo(-126,2);ctx.lineTo(-128,2);ctx.stroke();
    cars.forEach((car,index)=>{
      const x=car.x;
      // Ground shadow and deep chassis are deliberately separate layers.
      ctx.fillStyle="#020308b8";ctx.beginPath();ctx.ellipse(x,22,49,13,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#101923";ctx.beginPath();ctx.moveTo(x-34,9);ctx.lineTo(x+34,9);ctx.lineTo(x+38,17);ctx.lineTo(x-38,17);ctx.closePath();ctx.fill();
      ctx.fillStyle="#536474";ctx.fillRect(x-29,12,58,3);
      // Two detailed bogies per carriage, with paired steel wheels and axle hubs.
      [-25,25].forEach(wx=>{
        ctx.fillStyle="#080d14";ctx.fillRect(x+wx-11,11,22,10);
        ctx.fillStyle="#273746";ctx.fillRect(x+wx-8,13,16,3);
        [-6,6].forEach(ox=>{
          ctx.fillStyle="#090d13";ctx.beginPath();ctx.arc(x+wx+ox,20,6.3,0,Math.PI*2);ctx.fill();
          ctx.strokeStyle="#9aa8b7";ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(x+wx+ox,20,3.8,0,Math.PI*2);ctx.stroke();
          ctx.fillStyle="#c4d0da";ctx.beginPath();ctx.arc(x+wx+ox,20,1.35,0,Math.PI*2);ctx.fill();
        });
      });
      // Lower side wall and end bevel create visible body thickness.
      ctx.fillStyle="#101c29";
      ctx.beginPath();ctx.moveTo(x-39,-15);ctx.lineTo(x+39,-15);ctx.lineTo(x+39,12);ctx.lineTo(x+34,17);ctx.lineTo(x-34,17);ctx.lineTo(x-39,12);ctx.closePath();ctx.fill();
      const body=ctx.createLinearGradient(0,-19,0,14);
      body.addColorStop(0,car.engine?"#e6edf2":"#c2ced8");
      body.addColorStop(.2,car.engine?"#aebdca":"#8297a9");
      body.addColorStop(.72,car.engine?"#344b61":"#35495d");
      body.addColorStop(1,"#172536");
      ctx.fillStyle=body;ctx.strokeStyle="#d6e2ec";ctx.lineWidth=1.35;
      ctx.beginPath();ctx.roundRect(x-39,-17,78,32,car.engine?9:5);ctx.fill();ctx.stroke();
      // Roof plane, raised roof lip and narrow reflected highlight.
      ctx.fillStyle=car.engine?"#d2dce5":"#a9bac8";
      ctx.beginPath();ctx.moveTo(x-31,-18);ctx.lineTo(x+25,-18);ctx.lineTo(x+34,-14);ctx.lineTo(x-36,-14);ctx.closePath();ctx.fill();
      ctx.strokeStyle="#f4f7fa88";ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(x-29,-17);ctx.lineTo(x+24,-17);ctx.stroke();
      // Recessed window band with individual panes, reflections and mullions.
      ctx.fillStyle="#071725";ctx.fillRect(x-29,-12,53,11);
      for(let w=0;w<5;w++){
        const wx=x-26+w*10.2;
        ctx.fillStyle=index===1?"#78d9f0":"#8fe6ff";
        ctx.globalAlpha=.7+.13*Math.sin(cityClock*1.5+w+index);ctx.fillRect(wx,-10,7.5,7);
        ctx.fillStyle="#e8fbff88";ctx.fillRect(wx,-10,7.5,1);
        ctx.fillStyle="#152b3b";ctx.fillRect(wx+7.6,-12,1.2,11);
        ctx.globalAlpha=.18;ctx.fillStyle="#ffffff";ctx.beginPath();ctx.moveTo(wx+1,-9);ctx.lineTo(wx+4,-9);ctx.lineTo(wx+2,-4);ctx.closePath();ctx.fill();
        ctx.globalAlpha=1;
      }
      // Doors, recessed handles, lower safety stripe and service panels.
      [-9,11].forEach(dx=>{
        ctx.strokeStyle="#d5e0e977";ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(x+dx,-12);ctx.lineTo(x+dx,8);ctx.stroke();
        ctx.fillStyle="#101923";ctx.fillRect(x+dx-2,-1,3,1);
      });
      ctx.fillStyle=car.engine?"#e6b94b":"#39a7c8";ctx.fillRect(x-36,8,70,3);
      ctx.fillStyle="#111c28";ctx.fillRect(x-32,12,64,2);
      ctx.fillStyle="#9cabb9";ctx.fillRect(x-33,13,66,1);
      if(car.engine){
        // Raised driving cab with a sloped nose, windscreen and paired lamps.
        ctx.fillStyle="#1a2b3c";ctx.beginPath();
        ctx.moveTo(x+13,-16);ctx.lineTo(x+35,-11);ctx.lineTo(x+40,-1);
        ctx.lineTo(x+35,13);ctx.lineTo(x+13,15);ctx.closePath();ctx.fill();
        ctx.fillStyle="#10283a";ctx.beginPath();ctx.moveTo(x+21,-12);ctx.lineTo(x+33,-9);ctx.lineTo(x+36,-2);ctx.lineTo(x+21,-2);ctx.closePath();ctx.fill();
        ctx.strokeStyle="#a9d8e9";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x+22,-11);ctx.lineTo(x+32,-8);ctx.stroke();
        ctx.fillStyle="#f6d995";ctx.shadowColor="#ffe5a1";ctx.shadowBlur=13;
        [-8,8].forEach(ly=>{ctx.beginPath();ctx.arc(x+37,ly,3.1,0,Math.PI*2);ctx.fill();});
        ctx.shadowBlur=0;
        ctx.fillStyle="#f04444";ctx.fillRect(x-39,-8,2.5,5);ctx.fillRect(x-39,4,2.5,5);
        ctx.fillStyle="#111a26";ctx.fillRect(x-4,-20,11,4);ctx.fillStyle="#aebbc8";ctx.fillRect(x-1,-23,5,4);
        // Destination board and roof equipment establish the locomotive silhouette.
        ctx.fillStyle="#07131d";ctx.fillRect(x-17,-22,25,4);
        ctx.fillStyle="#e6b94b";ctx.font="900 3.8px Inter";ctx.textAlign="center";ctx.fillText("CC EXPRESS",x-4,-19);
        ctx.fillStyle="#263b50";ctx.fillRect(x-29,-22,7,3);ctx.fillRect(x+12,-22,8,3);
      }else{
        ctx.fillStyle="#0a111a";ctx.fillRect(x-3,-19,6,3);
        ctx.fillStyle="#dbe8f1";ctx.fillRect(x-2,-21,4,2);
      }
      ctx.fillStyle="#e4edf5";ctx.font="900 5px Inter";ctx.textAlign="center";
      ctx.fillText(car.engine?"CC EXPRESS":"CHAOS CITY",x-7,6);
      // A thin roof seam and end cap make each carriage read as a distinct module.
      ctx.strokeStyle="#07111c";ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x-37,-15);ctx.lineTo(x-37,9);ctx.moveTo(x+37,-15);ctx.lineTo(x+37,9);ctx.stroke();
    });
    ctx.restore();
  }
  function drawFreewaySupportPlots(data) {
    const { ctx, freewayPierPlots, camera, width, height, CAMERA_PITCH } = data;
    freewayPierPlots.forEach(p=>{
      if(p.x+p.w<camera.x-80||p.y+p.h<camera.y-80||p.x>camera.x+width+80||p.y>camera.y+height/CAMERA_PITCH+80)return;
      ctx.fillStyle="#101a20";ctx.fillRect(p.x,p.y,p.w,p.h);ctx.fillStyle="#273a3b";ctx.fillRect(p.x+4,p.y+4,p.w-8,p.h-8);
      ctx.strokeStyle="#8a9a91";ctx.lineWidth=2;ctx.strokeRect(p.x+3,p.y+3,p.w-6,p.h-6);ctx.strokeStyle="#b7c6a855";ctx.lineWidth=1;ctx.setLineDash([5,5]);ctx.strokeRect(p.x+9,p.y+9,p.w-18,p.h-18);ctx.setLineDash([]);
      ctx.fillStyle="#d5c78a";ctx.font="900 7px Inter";ctx.textAlign="center";ctx.fillText("PIER RESERVE",p.x+p.w/2,p.y+p.h-7);
    });
  }

// Props are generated once with the city. Index their static positions so
  // foreground depth passes visit only nearby props instead of every tree,
  // lamp, bench and sign on every animation frame.
  const PROP_SPATIAL_CELL=320;
  const propSpatialIndexes=new WeakMap();
  function visiblePropsInBounds(props,left,top,right,bottom){
    let index=propSpatialIndexes.get(props);
    if(!index||index.length!==props.length){
      const grid=new Map();
      props.forEach((prop,order)=>{
        const gx=Math.floor(prop.x/PROP_SPATIAL_CELL),gy=Math.floor(prop.y/PROP_SPATIAL_CELL);
        const key=gx+":"+gy;let bucket=grid.get(key);
        if(!bucket){bucket=[];grid.set(key,bucket);}
        bucket.push({prop,order});
      });
      index={length:props.length,grid};
      propSpatialIndexes.set(props,index);
    }
    const found=new Map(),grid=index.grid;
    const gx0=Math.floor(left/PROP_SPATIAL_CELL),gx1=Math.floor(right/PROP_SPATIAL_CELL);
    const gy0=Math.floor(top/PROP_SPATIAL_CELL),gy1=Math.floor(bottom/PROP_SPATIAL_CELL);
    for(let gx=gx0;gx<=gx1;gx++)for(let gy=gy0;gy<=gy1;gy++){
      const bucket=grid.get(gx+":"+gy);
      if(bucket)bucket.forEach(entry=>{
        const prop=entry.prop;
        if(prop.x+(prop.w||24)>=left&&prop.y+(prop.h||24)>=top&&prop.x<=right&&prop.y<=bottom)found.set(prop,entry.order);
      });
    }
    // Preserve the original scene-array painter order for overlapping props.
    return [...found.entries()].sort((a,b)=>a[1]-b[1]).map(entry=>entry[0]);
  }

let utilityPoleCacheKey="",utilityPoleCache=[];
  function drawStreetPropOcclusion(data) {
    const { ctx, activeVehicle, player, ACTOR_RADIUS, enemies, policeUnits, policeVehicles, vehicles, pedestrians, CIVILIAN_RADIUS, cityTraffic, freewayTraffic, WORLD, camera, width, height, props } = data;
    const left=camera.x-100,top=camera.y-100,right=camera.x+width+100,bottom=camera.y+height/CAMERA_PITCH+100;
    const actors=[];
    const addActor=(a,r)=>{if(a.x>=left-r&&a.y>=top-r&&a.x<=right+r&&a.y<=bottom+r)actors.push({x:a.x,y:a.y,r});};
    if(!activeVehicle)addActor(player,ACTOR_RADIUS);else addActor(activeVehicle,25);
    enemies.forEach(e=>{if(e.health>0)addActor(e,e.r||13);});
    policeUnits.forEach(c=>{if(c.health>0)addActor(c,c.r||13);});
    policeVehicles.forEach(v=>{if(v.health>0)addActor(v,24);});
    vehicles.forEach(v=>{if(v.health>0&&v!==activeVehicle)addActor(v,22);});
    pedestrians.forEach(p=>addActor(p,CIVILIAN_RADIUS));
    cityTraffic.forEach(v=>addActor(v,17));
    freewayTraffic.forEach(v=>addActor(v,17));
    // Utility mast positions are static. Build the full layout once, then only
    // test poles near the camera instead of rebuilding a city-wide Map each frame.
    const poleKey=WORLD.w+":"+WORLD.h+":"+WORLD.block+":"+WORLD.road;
    if(utilityPoleCacheKey!==poleKey){
      const utilityPoles=new Map(),poleStep=WORLD.block,poleHalf=WORLD.road/2;
      const registerPole=(x,y)=>utilityPoles.set(Math.round(x)+":"+Math.round(y),{x,y});
      for(let gx=0;gx<=WORLD.w;gx+=poleStep*2)for(let gy=0;gy<WORLD.h;gy+=poleStep){
        const py=gy+poleHalf+19;
        registerPole(gx+poleHalf+19,py);registerPole(gx+poleStep-poleHalf-19,py);
      }
      for(let gy=0;gy<=WORLD.h;gy+=poleStep*2)for(let gx=0;gx<WORLD.w;gx+=poleStep){
        const px=gx+poleHalf+19;
        registerPole(px,gy+poleHalf+19);registerPole(px,gy+poleStep-poleHalf-19);
      }
      utilityPoleCache=[...utilityPoles.values()];utilityPoleCacheKey=poleKey;
    }
    visiblePropsInBounds(utilityPoleCache,camera.x-24,camera.y-100,camera.x+width+24,camera.y+height/CAMERA_PITCH+24).forEach(({x,y})=>{
      const behind=actors.some(a=>Math.abs(a.x-x)<(a.r||8)+10&&a.y<y+5&&a.y+(a.r||8)>y-78);
      if(!behind)return;
      const top=y-78;
      ctx.save();
      ctx.strokeStyle="#080d14";ctx.lineWidth=6;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(x,y+1);ctx.lineTo(x+1.5,top);ctx.stroke();
      ctx.strokeStyle="#667586";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-1.5,y-2);ctx.lineTo(x,top+2);ctx.stroke();
      ctx.strokeStyle="#263444";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(x-12,top+5);ctx.lineTo(x+13,top+5);ctx.stroke();
      ctx.strokeStyle="#9aa8b6";ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x-11,top+3);ctx.lineTo(x+12,top+3);ctx.stroke();
      for(const ox of [-9,0,9]){
        ctx.fillStyle="#182a37";ctx.fillRect(x+ox-2,top-1,4,7);
        ctx.fillStyle="#9ab4c3";ctx.fillRect(x+ox-1,top,2,4);
      }
      ctx.fillStyle="#263746";ctx.fillRect(x+4,top+13,8,15);
      ctx.fillStyle="#b2c0ca";ctx.fillRect(x+5,top+14,2,12);
      ctx.strokeStyle="#111b27";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x+1,top+8);ctx.lineTo(x+9,top+14);ctx.stroke();
      ctx.restore();
    });
    visiblePropsInBounds(props,left,top,right,bottom).forEach(p=>{
      if(p.type==="lamp"){
        const behind=actors.some(a=>Math.abs(a.x-p.x-5)<(a.r||8)+8&&a.y<p.y+5&&a.y+(a.r||8)>p.y-22);
        if(!behind)return;
        ctx.save();
        ctx.strokeStyle="#667182";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(p.x,p.y+3);ctx.lineTo(p.x,p.y-15);ctx.lineTo(p.x+5,p.y-18);ctx.stroke();
        ctx.fillStyle="#171e2a";ctx.fillRect(p.x+2,p.y-21,9,5);
        ctx.fillStyle="#f2d995";ctx.shadowColor="#f2d995";ctx.shadowBlur=12;ctx.beginPath();ctx.arc(p.x+7,p.y-18,2.5,0,Math.PI*2);ctx.fill();
        ctx.restore();
      }else if(p.type==="streetSign"){
        const behind=actors.some(a=>Math.abs(a.x-p.x-2)<(a.r||8)+8&&a.y<p.y+3&&a.y+(a.r||8)>p.y-25);
        if(!behind)return;
        ctx.save();ctx.strokeStyle="#202b38";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(p.x,p.y+2);ctx.lineTo(p.x,p.y-24);ctx.stroke();
        ctx.strokeStyle="#9ba9b8";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(p.x-1,p.y+1);ctx.lineTo(p.x-1,p.y-23);ctx.stroke();
        const signColor=["#164b42","#254a68","#55416d","#6a5128"][p.variant%4];
        ctx.fillStyle="#09121c";ctx.fillRect(p.x-10,p.y-25,25,9);ctx.fillStyle=signColor;ctx.fillRect(p.x-9,p.y-24,23,7);
        ctx.fillStyle="#dce9ef";ctx.fillRect(p.x-6,p.y-22,15,1);ctx.fillStyle="#b8d6dd";ctx.fillRect(p.x-6,p.y-19,10,1);ctx.restore();
      }else if(p.type==="bench"||p.type==="bin"||p.type==="utility"){
        const center=p.x+(p.type==="bench"?8.5:7);
        const behind=actors.some(a=>Math.abs(a.x-center)<(a.r||8)+8&&a.y<p.y+3&&a.y+(a.r||8)>p.y-14);
        if(!behind)return;
        ctx.save();
        if(p.type==="bench"){ctx.fillStyle="#111923";ctx.fillRect(p.x-1,p.y-7,19,5);ctx.fillStyle="#986b45";ctx.fillRect(p.x,p.y-6,17,2);ctx.fillStyle="#596675";ctx.fillRect(p.x+2,p.y-2,2,6);ctx.fillRect(p.x+14,p.y-2,2,6);}
        else if(p.type==="bin"){ctx.fillStyle="#172b32";ctx.fillRect(p.x+1,p.y-10,11,12);ctx.fillStyle="#354e57";ctx.fillRect(p.x,p.y-11,13,3);}
        else{ctx.fillStyle="#111923";ctx.fillRect(p.x,p.y-13,15,15);ctx.fillStyle="#263746";ctx.fillRect(p.x+2,p.y-11,11,11);}
        ctx.restore();
      }else if(p.type==="park"){
        const benches=[[p.x+p.w*.25,p.y+p.h*.43-7],[p.x+p.w*.75,p.y+p.h*.43+25],[p.x+p.w*.43-7,p.y+p.h*.25],[p.x+p.w*.43+25,p.y+p.h*.75]];
        benches.forEach(([bx,by])=>{
          const behind=actors.some(a=>Math.abs(a.x-(bx+8.5))<(a.r||8)+11&&a.y<by+8&&a.y+(a.r||8)>by-4);
          if(!behind)return;
          ctx.save();ctx.fillStyle="#111820";ctx.fillRect(bx,by,17,5);
          ctx.fillStyle="#8b6040";ctx.fillRect(bx+1,by+1,15,2);
          ctx.fillStyle="#58616b";ctx.fillRect(bx+2,by+4,2,3);ctx.fillRect(bx+13,by+4,2,3);ctx.restore();
        });
      }
    });
  }

  // 2.5D foliage depth pass: trees redraw over actors standing behind them,
  // while actors in front remain unobstructed. Visual-only; no collision changes.

  function drawTreeOcclusion(data) {
    const { ctx, activeVehicle, player, enemies, policeUnits, policeVehicles, vehicles, pedestrians, CIVILIAN_RADIUS, cityTraffic, props, camera, width, height } = data;
    const left=camera.x-100,top=camera.y-100,right=camera.x+width+100,bottom=camera.y+height+100;
    const actors=[];
    const addActor=a=>{if(a.x>=left-32&&a.y>=top-32&&a.x<=right+32&&a.y<=bottom+32)actors.push(a);};
    if(!activeVehicle)addActor({x:player.x,y:player.y,r:12});
    else addActor({x:activeVehicle.x,y:activeVehicle.y,r:25});
    enemies.forEach(e=>{if(e.health>0)addActor({x:e.x,y:e.y,r:e.r||13});});
    policeUnits.forEach(c=>{if(c.health>0)addActor({x:c.x,y:c.y,r:c.r||13});});
    policeVehicles.forEach(v=>addActor({x:v.x,y:v.y,r:24}));
    vehicles.forEach(v=>{if(v.health>0&&v!==activeVehicle)addActor({x:v.x,y:v.y,r:23});});
    pedestrians.forEach(p=>addActor({x:p.x,y:p.y,r:CIVILIAN_RADIUS}));
    cityTraffic.forEach(v=>addActor({x:v.x,y:v.y,r:17}));
    visiblePropsInBounds(props,left,top,right,bottom).forEach(p=>{
      if(p.type!=="tree")return;
      const overlapsBehind=actors.some(a=>Math.abs(a.x-p.x)<(a.r||8)+15&&a.y<p.y+2&&a.y+(a.r||8)>p.y-25);
      if(!overlapsBehind)return;
      ctx.save();
      ctx.fillStyle="#65442d";ctx.fillRect(p.x-2,p.y-5,5,13);
      ctx.fillStyle="#9b7048";ctx.fillRect(p.x-1,p.y-4,1.5,10);
      ctx.strokeStyle="#4c382b";ctx.lineWidth=2.2;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(p.x,p.y-2);ctx.lineTo(p.x-7,p.y-10);ctx.moveTo(p.x+1,p.y-1);ctx.lineTo(p.x+8,p.y-9);ctx.stroke();
      const canopy=ctx.createRadialGradient(p.x-5,p.y-15,2,p.x,p.y-8,20);
      canopy.addColorStop(0,"#67966a");canopy.addColorStop(.42,"#2f694b");canopy.addColorStop(.78,"#1c4937");canopy.addColorStop(1,"#10291f");
      ctx.fillStyle=canopy;ctx.beginPath();ctx.ellipse(p.x,p.y-11,15,13,0,0,Math.PI*2);ctx.fill();
      [[-8,-13,8,9],[7,-15,9,10],[0,-21,8,9]].forEach(([ox,oy,rx,ry],i)=>{
        ctx.fillStyle=i===2?"#477b55":i===1?"#285f43":"#356f4b";
        ctx.beginPath();ctx.ellipse(p.x+ox,p.y+oy,rx,ry,-.18,0,Math.PI*2);ctx.fill();
      });
      ctx.strokeStyle="#91c48b88";ctx.lineWidth=1.1;ctx.beginPath();ctx.arc(p.x-2,p.y-16,8,3.45,5.25);ctx.stroke();
      ctx.fillStyle="#b4d69a55";ctx.beginPath();ctx.ellipse(p.x-5,p.y-17,4,2.2,-.55,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#0e3025aa";ctx.beginPath();ctx.ellipse(p.x+5,p.y-5,7,3,0,0,Math.PI*2);ctx.fill();
      ctx.restore();
    });
  }

  // 2.5D depth pass: foreground building faces are redrawn over actors
  // that occupy the far side of a building's ground plane.

  window.ChaosRendering = Object.freeze({
    CAMERA_PITCH,
    cameraOffsetY,
    projectCameraAngle,
    drawMiniMap,
    drawBuildingOcclusion,
    drawWetRoadReflections,
    drawTrafficSignals,
    drawOverheadUtilityCables,
    drawRailCrossingSignals,
    drawCityTrain,
    drawFreewaySupportPlots,
    drawStreetPropOcclusion,
    drawTreeOcclusion,
    drawAtmosphericLighting,
    visiblePropsInBounds,
    drawCinematicScreenGrade,
    drawDepthQueue
  });
})();
