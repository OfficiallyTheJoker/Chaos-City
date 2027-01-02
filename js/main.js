(() => {
  "use strict";
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const mini = document.getElementById("minimap");
  const mctx = mini.getContext("2d");
  const viewport = document.getElementById("viewport");
  const districtEl = document.getElementById("district");
  const progressEl = document.getElementById("objective-progress");
  const objectiveCard = document.querySelector(".objective-card");
  const objectiveToggle = document.getElementById("objective-toggle");
  let objectivesMinimized = false;
  try{objectivesMinimized=localStorage.getItem("chaosCityObjectivesMinimized")==="1";}catch(_){}
  function setObjectivesMinimized(minimized){
    objectivesMinimized=!!minimized;
    objectiveCard?.classList.toggle("collapsed",objectivesMinimized);
    document.documentElement.classList.toggle("objectives-collapsed",objectivesMinimized);
    if(objectiveToggle){objectiveToggle.textContent=objectivesMinimized?"+":"−";objectiveToggle.setAttribute("aria-expanded",String(!objectivesMinimized));objectiveToggle.setAttribute("aria-label",objectivesMinimized?"Show active objectives":"Minimize active objectives");}
    try{localStorage.setItem("chaosCityObjectivesMinimized",objectivesMinimized?"1":"0");}catch(_){}
  }
  objectiveToggle?.addEventListener("click",()=>setObjectivesMinimized(!objectivesMinimized));
  setObjectivesMinimized(objectivesMinimized);
  const toastEl = document.getElementById("toast");
  const pauseOverlay = document.getElementById("pause-overlay");
  const gameOverOverlay = document.getElementById("game-over-overlay");
  const saveState = document.getElementById("save-state");

  const WORLD = { w: 4200, h: 3600, block: 300, road: 144, sidewalk: 24 };
  const keys = new Set();
  const ACTOR_RADIUS=13, CIVILIAN_RADIUS=9;
  // A clearly readable 22-degree downward 2.5D projection; actor art counter-scales upright.
  const CAMERA_PITCH=window.ChaosRendering.CAMERA_PITCH;
  const cameraOffsetY=()=>window.ChaosRendering.cameraOffsetY(height);
  const projectCameraAngle=window.ChaosRendering.projectCameraAngle;
  const player = { x: 260, y: 260, r: ACTOR_RADIUS, speed: 190, run: 1.65, direction: 0, moving: false, steps: 0 };
  const camera = { x: 0, y: 0 };
  let cameraMode="city";
  try{cameraMode=localStorage.getItem("chaosCityCameraMode")==="shoulder"?"shoulder":"city";}catch(_){}
  const contact = { x: 1740, y: 1260, r: 28 };
  const buildings = [];
  const props = [];
  let width = 800, height = 600, dpr = 1, last = 0, paused = false, toastTimer = 0;
  let specialUnlocked = false;
  let specialReadyAt = 0;
  const chatteringTeeth = [];
  const toothBursts = [];
  let flagGunFound=false,flagGunAmmo=0,flagGunCooldown=0;
  const flagGunShots=[],flagGunBlasts=[];
  const healthDrops = [];
  let nextHealthSpawnAt = 0;
  // Stage 6 ambient city simulation: background pedestrians and non-combat traffic.
  const pedestrians=[];
  const cityIncidents=[];
  const emergencyVehicles=[];
  const roadRageEvents=[];
  let nextRoadRageAt=95,nextRoadRageId=1;
  let nextTrafficAccidentAt=205,nextTrafficAccidentId=1;
  const trafficAccidents=[];
  let nextCivilianMedicalAt=105;
  let nextCityIncidentId=1,nextEmergencyVehicleId=1;
  let activeNaturalDisaster=null,nextNaturalDisasterAt=150;
  let nextLightningAt=0;
  const cityTraffic=[];
  const freewayTraffic=[];
  const cityTrain={x:-170,previousX:-170,previousDirection:1,y:1500,direction:1,speed:118,length:3};
  let cityClock=0;
  const territories=[
    {id:"downtown",gang:"THE VELVET JACKALS",color:"#b45aff",x:0,y:0,w:2100,h:1800,control:72},
    {id:"industrial",gang:"IRON SERPENTS",color:"#e6b94b",x:2100,y:0,w:2100,h:1800,control:78},
    {id:"outskirts",gang:"DUST DEVILS",color:"#39d353",x:0,y:1800,w:2100,h:1800,control:66},
    {id:"southeast",gang:"DUST DEVILS",color:"#39d353",x:2100,y:1800,w:2100,h:1800,control:66}
  ];
  const gangFactions=[
    {id:"velvet",name:"THE VELVET JACKALS"},
    {id:"serpents",name:"IRON SERPENTS"},
    {id:"dust",name:"DUST DEVILS"}
  ];
  const gangReputation={velvet:-5,serpents:-5,dust:-5};
  let nextGangConflictAt=38;
  const gangIdAt=(x,y)=>{
    const zone=territories.find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h);
    return zone?.gang==="THE VELVET JACKALS"?"velvet":zone?.gang==="IRON SERPENTS"?"serpents":"dust";
  };
  function changeGangReputation(gangId,amount,reason=""){
    if(!gangId||!Object.prototype.hasOwnProperty.call(gangReputation,gangId)||!amount)return;
    const before=gangReputation[gangId];
    gangReputation[gangId]=clamp(before+amount,-100,100);
    // Rival factions never all become allies: helping one crew costs standing with its rivals.
    gangFactions.forEach(f=>{if(f.id!==gangId)gangReputation[f.id]=clamp(gangReputation[f.id]-Math.abs(amount)*.42,-100,100);});
    if(gangReputation[gangId]>=25)gangFactions.forEach(f=>{if(f.id!==gangId)gangReputation[f.id]=Math.min(15,gangReputation[f.id]);});
    const faction=gangFactions.find(f=>f.id===gangId);
    const level=gangReputation[gangId];
    const standing=level>=60?"RESPECTED":level>=25?"KNOWN":level<=-60?"KOS":level<=-25?"HOSTILE":"NEUTRAL";
    showToast(faction.name+" · "+standing+" ("+(level>0?"+":"")+Math.round(level)+")");
    if(reason)worldEventMessage=faction.name+" REPUTATION · "+reason;
    saveGame();
  }
  let wantedLevel=0,policeHeat=0,lastCrimeReportAt=0,policeUnits=[],policeVehicles=[],encounter=null,nextEncounterAt=0;
  let wantedState="pursuit",lostSightTimer=0,lastKnownPlayer={x:260,y:260};
  let tournament={active:false,checkpoint:0,startedAt:0,route:[],best:0};
  let worldEventMessage="NO ACTIVE STREET EVENT";
  // Alpha 0.3 vehicle system: persistent world cars, arcade handling and mounted weapons.
  const vehicles = [
    {id:1,x:300,y:145,angle:Math.PI/2,color:"#a82f55",style:"sedan",health:100,maxHealth:100,speed:0,occupied:false},
    {id:2,x:900,y:145,angle:Math.PI/2,color:"#247d91",style:"muscle",health:100,maxHealth:100,speed:0,occupied:false},
    {id:3,x:1500,y:145,angle:Math.PI/2,color:"#8b6a2b",style:"sport",health:100,maxHealth:100,speed:0,occupied:false},
    {id:4,x:2100,y:145,angle:Math.PI/2,color:"#51418d",style:"hatch",health:100,maxHealth:100,speed:0,occupied:false},
    {id:5,x:450,y:900,angle:0,color:"#39794e",style:"sedan",health:100,maxHealth:100,speed:0,occupied:false},
    {id:6,x:1050,y:900,angle:0,color:"#8a3e31",style:"muscle",health:100,maxHealth:100,speed:0,occupied:false},
    {id:7,x:1650,y:900,angle:0,color:"#526579",style:"sport",health:100,maxHealth:100,speed:0,occupied:false},
    {id:8,x:60,y:120,angle:0,color:"#477f91",style:"hatch",health:100,maxHealth:100,speed:0,occupied:false},
    {id:9,x:60,y:180,angle:0,color:"#9b3f54",style:"muscle",health:100,maxHealth:100,speed:0,occupied:false},
    {id:10,x:60,y:240,angle:0,color:"#7a5bb2",style:"sport",health:100,maxHealth:100,speed:0,occupied:false},
    {id:11,x:60,y:300,angle:0,color:"#8a7b45",style:"hatch",health:100,maxHealth:100,speed:0,occupied:false},
    {id:12,x:60,y:360,angle:0,color:"#326e80",style:"sedan",health:100,maxHealth:100,speed:0,occupied:false},
    {id:13,x:60,y:420,angle:0,color:"#b18a4b",style:"muscle",health:100,maxHealth:100,speed:0,occupied:false},
    {id:14,x:60,y:480,angle:0,color:"#51418d",style:"sport",health:100,maxHealth:100,speed:0,occupied:false},
    {id:15,x:60,y:540,angle:0,color:"#557c68",style:"sedan",health:100,maxHealth:100,speed:0,occupied:false},
    {id:16,x:60,y:600,angle:0,color:"#8d557e",style:"hatch",health:100,maxHealth:100,speed:0,occupied:false}
  ];
  const vehicleShots=[];
  let activeVehicle=null;
  function updateCameraFollow(dt){
    const shoulder=cameraMode==="shoulder";
    const anchorX=shoulder?.35:.39;
    const anchorRatio=shoulder?(activeVehicle?.56:.53):.5;
    const lookAhead=player.moving?(shoulder?(activeVehicle?112:82):(activeVehicle?76:48)):0;
    const lookX=Math.cos(player.direction||0)*lookAhead;
    const lookY=Math.sin(player.direction||0)*lookAhead;
    const desiredX=clamp(player.x+lookX-width*anchorX,0,WORLD.w-width);
    const anchorY=height*anchorRatio;
    const desiredY=clamp(player.y+lookY-(anchorY-cameraOffsetY())/CAMERA_PITCH,0,WORLD.h-(height-cameraOffsetY())/CAMERA_PITCH);
    const blend=dt===undefined?1:1-Math.exp(-Math.max(0,dt)*7.5);
    camera.x+=(desiredX-camera.x)*blend;
    camera.y+=(desiredY-camera.y)*blend;
  }
  function setCameraMode(mode,notify=true){
    cameraMode=mode==="shoulder"?"shoulder":"city";
    try{localStorage.setItem("chaosCityCameraMode",cameraMode);}catch(_){}
    const button=document.getElementById("camera-btn");
    if(button){button.textContent=cameraMode==="shoulder"?"CHASE CAM":"CITY CAM";button.setAttribute("aria-pressed",String(cameraMode==="shoulder"));button.setAttribute("aria-label",cameraMode==="shoulder"?"Switch to city camera":"Switch to over-the-shoulder camera");}
    updateCameraFollow();
    if(notify)showToast(cameraMode==="shoulder"?"OVER-THE-SHOULDER CAMERA":"CITY CAMERA");
  }
  let interiorGarage=null,interiorHome=null,interiorBuilding=null,selectedProperty=null,selectedGasStation=null,homePropertyId=null;
  let nextVehicleId=20;
  const carCatalog=[{name:"CITY SEDAN",style:"sedan",color:"#477f91",price:650,health:110},{name:"NIGHT MUSCLE",style:"muscle",color:"#9b3f54",price:1400,health:135},{name:"VIPER SPORT",style:"sport",color:"#7a5bb2",price:2400,health:105},{name:"STREET HATCH",style:"hatch",color:"#8a7b45",price:900,health:115}];
  let vehicleFireCooldown=0;
  let resettingSave = false;
  let progressionPanelOpen=false;
  let progressionPanelMode="safehouse";
  let equipment={health:0,speed:0,damage:0,vehicle:0};
  let combatDamage=35;
  let safehouse;
  let joystick = { active: false, x: 0, y: 0, pointer: null };
  let runTouch = false;
  // Alpha 0.2 — combat and enemy AI
  const combat = {
    health: 100, maxHealth: 100, invulnerable: 0, dodgeTime: 0, dodgeCooldown: 0,
    attackCooldown: 0, attackFlash: 0, defeated: 0, gameOver: false
  };
  const enemies = [];
  // Patrol loops are distributed across the expanded city grid, not the former map bounds.
  const patrolBlockAnchors=[[1,1],[4,2],[8,1],[2,5],[6,6],[10,4],[12,11],[13,11]];
  const patrolPoints=patrolBlockAnchors.map(([gx,gy])=>{
    const x=gx*WORLD.block,y=gy*WORLD.block,pad=58;
    return [{x:x+pad,y:y+pad},{x:x+WORLD.block-pad,y:y+pad},
      {x:x+WORLD.block-pad,y:y+WORLD.block-pad},{x:x+pad,y:y+WORLD.block-pad}];
  });
  patrolPoints.forEach((route,i)=>enemies.push({
    x:route[0].x,y:route[0].y,r:ACTOR_RADIUS,health:60,maxHealth:60,route,index:1,
    state:"patrol",facing:0,speed:68,alert:0,attackCooldown:0,hitFlash:0,id:i,
    homeX:route[0].x,homeY:route[0].y,respawnAt:0
  }));
  const healthFill=document.getElementById("health-fill");
  const healthValue=document.getElementById("health-value");
  const threatEl=document.getElementById("threat-level");
  const enemyCountEl=document.getElementById("enemy-count");
  const combatCard=document.querySelector(".combat-card");
  function updateHealthUI(){
    healthFill.style.width=(combat.health/combat.maxHealth*100)+"%";
    healthFill.style.background=combat.health<30?"#f04444":combat.health<60?"#e6b94b":"#39d353";
    healthValue.textContent=Math.ceil(combat.health);
    const policeThreat=wantedLevel>0?(wantedState==="search"?"POLICE SEARCH":"PURSUIT"):null;
    threatEl.textContent=combat.gameOver?"DOWN":policeThreat||(enemies.some(e=>e.state==="chase"||e.state==="attack")?"HOSTILE":enemies.some(e=>e.state==="search")?"SEARCHING":"CLEAR");
    const active=enemies.filter(e=>e.health>0 && Math.hypot(e.x-player.x,e.y-player.y)<520).length;
    enemyCountEl.textContent=active+" ENEM"+(active===1?"Y":"IES")+" NEARBY";
    combatCard.classList.toggle("alert",threatEl.textContent!=="CLEAR");
  }
  function damagePlayer(amount){
    if(activeVehicle){damageVehicle(activeVehicle,amount*1.6);showToast("VEHICLE UNDER FIRE — "+Math.ceil(activeVehicle?activeVehicle.health:0)+" HULL");return;}
    if(combat.invulnerable>0||combat.dodgeTime>0||combat.gameOver)return;
    combat.health=Math.max(0,combat.health-amount);
    combat.invulnerable=.75;
    showToast("HIT TAKEN — "+Math.ceil(combat.health)+" HEALTH");
    if(combat.health<=0){combat.gameOver=true;gameOverOverlay.classList.remove("hidden");}
    updateHealthUI();
  }
  function activatePoliceResponse(priorityFoot=null,priorityCar=null){
    // Keep a compact tactical response instead of sending every city patrol
    // directly into the player's position. Other units remain on their beats.
    const foot=policeUnits.filter(unit=>unit.health>0&&!unit.incidentTarget)
      .sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y));
    const cars=policeVehicles.filter(unit=>unit.health>0&&!unit.incidentTarget)
      .sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y));
    const selectedFoot=foot.slice(0,4);
    const selectedCars=cars.slice(0,2);
    if(priorityFoot&&priorityFoot.health>0&&!priorityFoot.incidentTarget&&!selectedFoot.includes(priorityFoot)){
      selectedFoot.pop();selectedFoot.push(priorityFoot);
    }
    if(priorityCar&&priorityCar.health>0&&!priorityCar.incidentTarget&&!selectedCars.includes(priorityCar)){
      selectedCars.pop();selectedCars.push(priorityCar);
    }
    policeUnits.forEach(unit=>{
      if(unit.incidentTarget)return;
      unit.responding=selectedFoot.includes(unit);
      if(unit.responding){unit.lastKnownX=player.x;unit.lastKnownY=player.y;}
    });
    policeVehicles.forEach(unit=>{
      if(unit.incidentTarget)return;
      unit.responding=selectedCars.includes(unit);
      if(unit.responding){
        unit.lastKnownX=player.x;unit.lastKnownY=player.y;
        const responseIndex=selectedCars.indexOf(unit);
        unit.roadRoute=null;unit.roadRouteIndex=0;unit.roadRouteTimer=(++roadRouteDispatchSequence%8)*.22;
      }
    });
  }
  function damagePoliceVehicle(car,amount){
    if(!car||car.health<=0)return;
    car.health=Math.max(0,car.health-amount);car.hitFlash=.14;
    if(wantedLevel===0){wantedLevel=1;showToast("CRUISER ASSAULT — POLICE RESPONSE");}
    policeHeat=0;lostSightTimer=0;wantedState="pursuit";lastKnownPlayer={x:player.x,y:player.y};lastCrimeReportAt=Date.now();
    activatePoliceResponse(null,car);
    worldEventMessage="CRUISER UNDER ATTACK · POLICE RESPONSE";
    if(car.health<=0){car.wreckedAt=Date.now();car.speed=0;car.responding=false;car.attack=0;showToast("POLICE CRUISER DISABLED — WRECKED");}
    else if(car.health<car.maxHealth*.35)showToast("CRUISER CRITICAL — "+Math.ceil(car.health)+" HULL");
  }
  function damageCop(cop,amount){
    if(window.ChaosAudio)window.ChaosAudio.sfx("police");
    if(!cop||cop.health<=0)return;
    cop.health=Math.max(0,cop.health-amount);cop.hitFlash=.16;
    if(wantedLevel===0){wantedLevel=1;showToast("OFFICER ASSAULT — POLICE RESPONSE");}
    policeHeat=0;lostSightTimer=0;wantedState="pursuit";lastKnownPlayer={x:player.x,y:player.y};lastCrimeReportAt=Date.now();
    activatePoliceResponse(cop,null);
    worldEventMessage="POLICE ASSAULT · OFFICERS RESPONDING";
    if(cop.health<=0){showToast("ARMORED OFFICER DOWN");}
  }
  function damageEnemy(e,amount){
    if(window.ChaosAudio)window.ChaosAudio.sfx("hit");
    if(!e||e.health<=0)return;
    e.health=Math.max(0,e.health-amount);e.hitFlash=.18;
    if(!e.playerProvoked){
      e.playerProvoked=true;e.provokedUntil=cityClock+24;
      if(!e.missionGuard)changeGangReputation(e.gangId,-12,"PLAYER ATTACK");
    }else e.provokedUntil=cityClock+24;
    reportCrimeAt(e.x,e.y,"ASSAULT");
    if(e.health<=0){if(e.missionCarrier&&activeContract&&e.missionContractId===activeContract.id){contractCarrierDrop={...findExclusiveEventPoint(e.x,e.y,82,145,0,false),contractId:activeContract.id};activeContract.carrierDown=true;worldEventMessage="CARRIER DOWN · PACKAGE READY FOR RECOVERY";showToast("TARGET DOWN · RECOVER THE MARKED PACKAGE");renderContractHUD();}combat.defeated++;e.respawnAt=(e.missionGuard||e.missionCarrier)?0:performance.now()+90000;if(!e.missionGuard){const zone=territories.find(t=>e.x>=t.x&&e.x<t.x+t.w&&e.y>=t.y&&e.y<t.y+t.h);if(zone){zone.control=Math.max(0,zone.control-4);showToast(zone.gang+" CONTROL DOWN "+Math.round(zone.control)+"%");}if(e.playerProvoked){changeGangReputation(e.gangId,-6,"CREW MEMBER ELIMINATED");const defendingGang=gangIdAt(player.x,player.y);if(defendingGang!==e.gangId&&!e.playerSupportRewarded){e.playerSupportRewarded=true;changeGangReputation(defendingGang,8,"RIVAL CREW ELIMINATED");}}}showToast("HOSTILE NEUTRALIZED");if(e.missionGuard)renderContractHUD();}
  }
  function attack(){
    if(window.ChaosAudio)window.ChaosAudio.sfx("attack");
    if(activeVehicle){fireVehicleWeapon();return;}
    if(paused||progressionPanelOpen||interiorGarage||combat.gameOver||combat.attackCooldown>0)return;
    combat.attackCooldown=.42;combat.attackFlash=.18;player.caneSwing=.34;
    const reach=44,arc=.96;
    let hits=0;
    enemies.forEach(e=>{
      if(e.health<=0)return;
      const dx=e.x-player.x,dy=e.y-player.y,dist=Math.hypot(dx,dy);
      const angle=Math.atan2(dy,dx);
      let diff=Math.atan2(Math.sin(angle-player.direction),Math.cos(angle-player.direction));
      if(dist<=reach+(e.r||ACTOR_RADIUS)&&Math.abs(diff)<arc){
        damageEnemy(e,combatDamage);e.state="chase";e.alert=5;
        const push=18/(dist||1);e.x+=dx*push;e.y+=dy*push;hits++;
        if(e.health<=0)showToast("HOSTILE NEUTRALIZED");
      }
    });
    policeUnits.forEach(cop=>{
      if(cop.health<=0)return;
      const dx=cop.x-player.x,dy=cop.y-player.y,dist=Math.hypot(dx,dy);
      const angle=Math.atan2(dy,dx);
      const diff=Math.atan2(Math.sin(angle-player.direction),Math.cos(angle-player.direction));
      if(dist<=reach+(cop.r||ACTOR_RADIUS)&&Math.abs(diff)<arc){damageCop(cop,combatDamage);hits++;}
    });
    if(!hits)showToast("SWING — NO TARGET IN RANGE");
    updateHealthUI();
  }
  function dodge(){
    if(window.ChaosAudio)window.ChaosAudio.sfx("dodge");
    if(paused||progressionPanelOpen||interiorGarage||combat.gameOver||combat.dodgeCooldown>0)return;
    combat.dodgeTime=.28;combat.dodgeCooldown=1.15;combat.invulnerable=Math.max(combat.invulnerable,.34);
    showToast("DODGE!");
  }
  function updateCombat(dt){
    if(combat.gameOver)return;
    combat.invulnerable=Math.max(0,combat.invulnerable-dt);
    combat.dodgeTime=Math.max(0,combat.dodgeTime-dt);
    combat.dodgeCooldown=Math.max(0,combat.dodgeCooldown-dt);
    combat.attackCooldown=Math.max(0,combat.attackCooldown-dt);
    combat.attackFlash=Math.max(0,combat.attackFlash-dt);
    player.caneSwing=Math.max(0,(player.caneSwing||0)-dt);
    enemies.forEach(e=>{
      if(e.health<=0){
        if(e.respawnAt && performance.now()>=e.respawnAt && enemies.filter(v=>v.health>0).length<20){
          const angle=rand(0,Math.PI*2),dist=rand(360,520);
          const safe=nearestOpenGround(clamp(player.x+Math.cos(angle)*dist,20,WORLD.w-20),clamp(player.y+Math.sin(angle)*dist,20,WORLD.h-20),e.r);
          e.x=safe.x;e.y=safe.y;e.health=e.maxHealth;e.state="patrol";e.alert=0;e.attackCooldown=0;e.respawnAt=0;
          e.route=buildPatrolLoop(safe,e.r);e.index=0;e.navPath=[];e.navIndex=0;e.navTimer=0;e.stuckTime=0;
          showToast("PATROL REINFORCEMENTS ENTERED THE DISTRICT");
        }
        return;
      }
      e.attackCooldown=Math.max(0,e.attackCooldown-dt);
      e.hitFlash=Math.max(0,e.hitFlash-dt);
      if(e.burnUntil && performance.now()<e.burnUntil && performance.now()>=e.burnNextAt){
        e.burnNextAt=performance.now()+500;damageEnemy(e,5);
      }
      if(e.policeFleeUntil){
        if(cityClock<e.policeFleeUntil&&e.policeFleeTarget){
          const dx=e.policeFleeTarget.x-e.x,dy=e.policeFleeTarget.y-e.y,d=Math.hypot(dx,dy);
          if(d>7){
            e.navTimer=(e.navTimer||0)-dt;
            if(e.navTimer<=0||!e.navPath||e.navIndex>=e.navPath.length)setEnemyNavigation(e,e.policeFleeTarget.x,e.policeFleeTarget.y);
            followEnemyNavigation(e,dt,(e.chaseSpeed||96)*1.35);
          }else{e.policeFleeUntil=0;e.policeFleeTarget=null;e.state="patrol";e.gangTargetId=null;}
          return;
        }
        e.policeFleeUntil=0;e.policeFleeTarget=null;
        if(e.state==="policeFlee"){e.state="patrol";e.gangTargetId=null;e.navPath=[];e.navIndex=0;}
      }
      if(e.state==="policeCombat"){
        const cop=e.policeTarget;
        if(!cop||cop.health<=0){e.policeTarget=null;e.state="gangCombat";e.navPath=[];e.navIndex=0;return;}
        const d=Math.hypot(cop.x-e.x,cop.y-e.y);e.facing=Math.atan2(cop.y-e.y,cop.x-e.x);
        if(d>27){e.navTimer=(e.navTimer||0)-dt;if(e.navTimer<=0||!e.navPath||e.navIndex>=e.navPath.length)setEnemyNavigation(e,cop.x,cop.y);followEnemyNavigation(e,dt,e.chaseSpeed||96);}
        else if(e.attackCooldown<=0){e.attackCooldown=1.2;cop.health=Math.max(0,cop.health-(e.damage||10)*.8);cop.hitFlash=.16;if(cop.health<=0){cop.gangTargetId=null;e.policeTarget=null;e.state="gangCombat";}}
        return;
      }
      if(e.state==="gangCombat"){
        const rival=enemies.find(other=>other.id===e.gangTargetId&&other.health>0&&other.gangId!==e.gangId);
        if(!rival){e.state="patrol";e.gangTargetId=null;e.navPath=[];e.navIndex=0;return;}
        const rivalDistance=Math.hypot(rival.x-e.x,rival.y-e.y);
        e.facing=Math.atan2(rival.y-e.y,rival.x-e.x);
        if(rivalDistance>26){
          e.navTimer=(e.navTimer||0)-dt;
          if(e.navTimer<=0||!e.navPath||e.navIndex>=e.navPath.length)setEnemyNavigation(e,rival.x,rival.y);
          followEnemyNavigation(e,dt,e.chaseSpeed||96);
        }else if(e.attackCooldown<=0){
          e.attackCooldown=1.15;rival.health=Math.max(0,rival.health-(e.damage||10)*.72);rival.hitFlash=.16;
          if(rival.health<=0){
            const rescue=startCityIncident("medical",rival.x,rival.y,{patient:rival,gangCasualty:true});rival.respawnAt=rescue?0:performance.now()+90000;rival.state="down";rival.gangTargetId=null;
            const zone=territories.find(t=>rival.x>=t.x&&rival.x<t.x+t.w&&rival.y>=t.y&&rival.y<t.y+t.h);
            const winningFaction=gangFactions.find(f=>f.id===e.gangId);
            if(zone&&winningFaction){
              if(zone.gang===winningFaction.name)zone.control=clamp(zone.control+4,0,100);
              else{
                zone.control=clamp(zone.control-9,0,100);
                if(zone.control<=0){
                  zone.gang=winningFaction.name;
                  zone.color=e.gangId==="velvet"?"#b45aff":e.gangId==="serpents"?"#e6b94b":"#39d353";
                  zone.control=35;
                  worldEventMessage=winningFaction.name+" CAPTURED "+zone.id.toUpperCase()+" TERRITORY";
                  showToast("TERRITORY INVADED — "+winningFaction.name+" TAKE CONTROL");
                }else worldEventMessage=winningFaction.name+" PUSHING INTO "+zone.id.toUpperCase()+" · "+Math.round(zone.control)+"% CONTROL";
              }
            }
            e.state="patrol";e.gangTargetId=null;e.navPath=[];e.navIndex=0;
          }
        }
        return;
      }
      const dist=Math.hypot(player.x-e.x,player.y-e.y);
      const angleToPlayer=Math.atan2(player.y-e.y,e.x===player.x?1:player.x-e.x);
      const angleDiff=Math.atan2(Math.sin(angleToPlayer-e.facing),Math.cos(angleToPlayer-e.facing));
      const runningVisible=(keys.has("shift")||runTouch);
      const detectionRange=(e.detect||165)*(runningVisible?1.35:1);
      const gangStanding=gangReputation[e.gangId]??-5;
      const hostileIntent=e.missionGuard||e.missionCarrier||gangStanding<=-35||cityClock<(e.provokedUntil||0)||(activeContract?.missionHostileGangs||[]).includes(e.gangId);
      const seesPlayer=dist<detectionRange&&Math.abs(angleDiff)<.82&&lineOfSight(e.x,e.y,player.x,player.y)&&hostileIntent;
      if(seesPlayer){
        e.aggro=clamp((e.aggro||0)+dt*(runningVisible?1.45:1),0,2.2);
        e.lastSeenX=player.x;e.lastSeenY=player.y;
        if(e.aggro>=2.2||e.state==="chase"||e.state==="attack"||e.state==="search"){e.state="chase";e.alert=5;}
      }else if(e.state==="chase"||e.state==="attack"){
        e.aggro=0;e.alert-=dt;
        if(e.alert<=0){e.state="search";e.searchX=e.lastSeenX??player.x;e.searchY=e.lastSeenY??player.y;e.alert=5.5;e.searchSteps=3;e.navPath=[];e.navIndex=0;e.navTimer=0;}
      }
      if(e.state==="patrol"){
        if(!e.route||e.route.length<4)e.route=buildPatrolLoop({x:e.homeX??e.x,y:e.homeY??e.y},e.r);
        e.index=((e.index||0)%e.route.length+e.route.length)%e.route.length;
        const p=e.route[e.index];
        if(Math.hypot(p.x-e.x,p.y-e.y)<12){e.index=(e.index+1)%e.route.length;e.navPath=[];e.navIndex=0;e.navTimer=0;e.stuckTime=0;}
        else{
          e.navTimer=(e.navTimer||0)-dt;
          if(!e.navPath||!e.navPath.length||e.navTimer<=0||e.navIndex>=e.navPath.length)setEnemyNavigation(e,p.x,p.y);
          if(!followEnemyNavigation(e,dt,e.speed)){
            e.navTimer=0;
            if(e.stuckTime>.8){e.route=buildPatrolLoop({x:e.x,y:e.y},e.r);e.index=0;e.navPath=[];e.navIndex=0;e.stuckTime=0;}
          }
        }
      }else if(e.state==="chase"||e.state==="attack"){
        if(dist>(player.r||ACTOR_RADIUS)+(e.r||ACTOR_RADIUS)+8){
          e.state="chase";e.navTimer=(e.navTimer||0)-dt;
          const goalMoved=Math.hypot((e.navGoalX??-9999)-player.x,(e.navGoalY??-9999)-player.y)>54;
          if(e.navTimer<=0||goalMoved||!e.navPath||e.navIndex>=e.navPath.length)setEnemyNavigation(e,player.x,player.y);
          if(!followEnemyNavigation(e,dt,e.chaseSpeed||112)){
            if(e.stuckTime>.45){setEnemyNavigation(e,player.x,player.y);e.stuckTime=0;}
          }
        }else{e.state="attack";e.navPath=[];e.facing=angleToPlayer;if(e.attackCooldown<=0){e.attackCooldown=1.05;damagePlayer(9);}}
      }else if(e.state==="search"){
        const sx=e.searchX??e.x,sy=e.searchY??e.y;
        e.navTimer=(e.navTimer||0)-dt;
        if(e.navTimer<=0||!e.navPath||e.navIndex>=e.navPath.length)setEnemyNavigation(e,sx,sy);
        if(!followEnemyNavigation(e,dt,e.speed*.8)){
          if(e.stuckTime>.45){setEnemyNavigation(e,sx,sy);e.stuckTime=0;}
        }
        if(Math.hypot(sx-e.x,sy-e.y)<22&&(e.searchSteps||0)>0){
          e.searchSteps--;const a=rand(0,Math.PI*2),r=rand(38,92);
          const next=nearestOpenGround(clamp((e.lastSeenX??sx)+Math.cos(a)*r,24,WORLD.w-24),clamp((e.lastSeenY??sy)+Math.sin(a)*r,24,WORLD.h-24),e.r);
          e.searchX=next.x;e.searchY=next.y;e.navPath=[];e.navIndex=0;e.navTimer=0;e.alert=Math.max(e.alert,1.4);
        }
        e.alert-=dt;if(e.alert<=0){e.state="patrol";e.aggro=0;e.searchSteps=0;e.route=buildPatrolLoop({x:e.homeX??e.x,y:e.homeY??e.y},e.r);e.index=0;e.navPath=[];e.navIndex=0;e.navTimer=0;e.stuckTime=0;}
      }
    });
    updateHealthUI();
  }
  // Initialized before enemy movement can reference it; populated with ride parcels below.
  let carnivalRideFootprints=[];
  const inCarnivalRide=(x,y,r=0)=>carnivalRideFootprints.some(b=>window.ChaosGeometry.circleRect(x,y,r,b));
  function moveEnemy(e,dx,dy){
    // One spatial lookup covers the actor's entire short movement segment.
    // Pursuing officers move farther/faster than searching officers, so a full
    // city-wide building scan at every 6-unit collision sample caused pursuit
    // cost to rise sharply as more officers joined.
    const nearbyBuildings=buildingsNearBounds(
      Math.min(e.x,e.x+dx)-e.r,Math.min(e.y,e.y+dy)-e.r,
      Math.max(e.x,e.x+dx)+e.r,Math.max(e.y,e.y+dy)+e.r
    );
    const blockedByBuilding=(x,y)=>{
      if(x<e.r||y<e.r||x>WORLD.w-e.r||y>WORLD.h-e.r)return true;
      for(const building of nearbyBuildings)if(window.ChaosGeometry.circleRect(x,y,e.r,building))return true;
      return inCarnivalRide(x,y,e.r);
    };
    const distance=Math.hypot(dx,dy),steps=Math.max(1,Math.ceil(distance/6));
    const sx=dx/steps,sy=dy/steps;let moved=false;
    for(let i=0;i<steps;i++){
      const nx=e.x+sx,ny=e.y+sy;
      if(!blockedByBuilding(nx,ny)){e.x=nx;e.y=ny;moved=true;continue;}
      // Slide along a wall only when the alternate axis is independently clear.
      if(Math.abs(sx)>Math.abs(sy)&&!blockedByBuilding(nx,e.y)){e.x=nx;moved=true;continue;}
      if(!blockedByBuilding(e.x,ny)){e.y=ny;moved=true;continue;}
      if(!blockedByBuilding(nx,e.y)){e.x=nx;moved=true;continue;}
      return false;
    }
    return moved;
  }
  function drawEnemyFootActor(e){
    if(e.health<=0)return;
    if(window.ChaosArt)window.ChaosArt.drawEnemy(ctx,e,performance.now());
    if(e.health<e.maxHealth||e.state==="chase"||e.state==="attack"){
      ctx.fillStyle="#1b1118";ctx.fillRect(e.x-17,e.y-29,34,4);
      ctx.fillStyle="#f04444";ctx.fillRect(e.x-17,e.y-29,34*(e.health/e.maxHealth),4);
    }
    if(e.state==="chase"||e.state==="attack"){
      ctx.fillStyle="#f04444";ctx.font="bold 10px Inter";ctx.textAlign="center";ctx.fillText("!",e.x,e.y-36);
    }
  }
  function drawCombat(ctx){
    enemies.forEach(e=>{
      if(e.health<=0||!(e.state==="patrol"||e.state==="search"))return;
      ctx.save();ctx.translate(e.x,e.y);ctx.rotate(e.facing);
      ctx.fillStyle=e.state==="search"?"#e6b94b12":"#f0444410";
      ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,190,-.82,.82);ctx.closePath();ctx.fill();ctx.restore();
    });
    if(combat.attackFlash>0){
      ctx.save();ctx.translate(player.x,player.y);ctx.rotate(player.direction);
      ctx.strokeStyle="#39d353";ctx.shadowColor="#39d353";ctx.shadowBlur=15;ctx.lineWidth=4;
      ctx.beginPath();ctx.arc(0,0,57,-.72,.72);ctx.stroke();ctx.restore();
    }
  }


  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Faction reinforcements: initialize only after clamp and navigation helpers exist.
  const hostileTypes=[
    {type:"enforcer",health:105,speed:54,chaseSpeed:88,damage:15,detect:175,color:"#e6b94b"},
    {type:"runner",health:42,speed:104,chaseSpeed:154,damage:7,detect:205,color:"#39d353"},
    {type:"scout",health:58,speed:82,chaseSpeed:118,damage:9,detect:275,color:"#42d6c5"},
    {type:"bruiser",health:145,speed:43,chaseSpeed:78,damage:19,detect:155,color:"#f04444"}
  ];
  const hostileAnchors=[
    {x:850,y:500},{x:1500,y:700},{x:2100,y:500},{x:800,y:1300},
    {x:1600,y:1300},{x:2200,y:1600},{x:350,y:700},{x:1100,y:1600},
    {x:550,y:500},{x:1150,y:350},{x:1850,y:850},{x:350,y:1500}
  ];
  const ENEMY_NAV_CELL=28,enemyNavGridCache=new Map(),enemyNavWorkspaceCache=new Map();
  const ENEMY_NAV_DIRECTIONS=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
  hostileAnchors.forEach((anchor,i)=>{
    const role=hostileTypes[i%hostileTypes.length];
    const radius=role.type==="bruiser"||role.type==="enforcer"?15:12;
    const center=nearestOpenGround(anchor.x,anchor.y,radius);
    const route=buildPatrolLoop(center,radius);
    enemies.push({
      ...role,x:center.x,y:center.y,r:radius,gangId:gangIdAt(center.x,center.y),
      maxHealth:role.health,route,index:0,state:"patrol",facing:0,alert:0,
      attackCooldown:0,hitFlash:0,id:5+i,homeX:center.x,homeY:center.y,respawnAt:0,
      navPath:[],navIndex:0,navTimer:0,stuckTime:0,lastNavX:center.x,lastNavY:center.y
    });
  });

  const rand = (a, b) => a + Math.random() * (b - a);
  const seeded = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  function makeBuilding(x, y, w, h, id, styleIndex=null) {
    const styles = [
      { color:"#21192a", roof:"#383044", neon:"#8529cf", label:"HOTEL", type:"tower" },
      { color:"#1b2029", roof:"#343d4b", neon:"#39d353", label:"ARCADE", type:"glass" },
      { color:"#251b30", roof:"#40304b", neon:"#f04444", label:"GARAGE", type:"industrial" },
      { color:"#1a2427", roof:"#30423e", neon:"#39d353", label:"MARKET", type:"shop" },
      { color:"#211b29", roof:"#3d2d4b", neon:"#d56cff", label:"CLUB", type:"club" }
    ];
    const selected={...styles[styleIndex===null?id%styles.length:styleIndex]};
    // Some nightlife venues are adult-only strip clubs; the rest remain regular clubs.
    if(selected.type==="club" && Math.floor(id/10)%4===1){
      selected.label="STRIP CLUB";
      selected.neon="#ff4fa3";
      selected.roof="#48243c";
      selected.type="stripClub";
    }
    const district=x+w*.5>=WORLD.w/2
      ? (y+h*.5>=WORLD.h/2?"outskirts":"industrial")
      : (y+h*.5>=WORLD.h/2?"outskirts":"downtown");
    const districtLooks={
      downtown:{neon:"#a45cff",wall:"#241d2c",roof:"#393246"},
      industrial:{neon:"#e6b94b",wall:"#29232a",roof:"#443a34"},
      outskirts:{neon:"#54b987",wall:"#202a27",roof:"#35423c"},
    };
    const look=districtLooks[district];
    selected.color=look.wall;
    selected.roof=look.roof;
    // Keep venue identity readable while letting the neighborhood own its light.
    if(selected.type!=="stripClub")selected.neon=look.neon;
    const architecture=Math.floor(seeded(id*19+Math.round(x)+Math.round(y))*4);
    const baseHeight=selected.type==="tower"?44:selected.type==="glass"?36:selected.type==="industrial"?29:selected.type==="club"||selected.type==="stripClub"?33:25;
    const heightVariation=Math.round((seeded(id*41+Math.round(x*.11)+Math.round(y*.17))-.35)*22);
    const districtLift=district==="downtown"&&selected.type==="tower"?8:district==="outskirts"&&(selected.type==="club"||selected.type==="stripClub")?5:district==="industrial"&&selected.type==="industrial"?4:0;
    const massHeight=clamp(baseHeight+heightVariation+districtLift,20,62);
    return { x,y,w,h,id,...selected,district,architecture,massHeight,wear:seeded(id*31+Math.round(x*.3)+Math.round(y*.7)) };
  }
  window.ChaosWorldGeneration.generateBaseCityGeometry({WORLD,buildings,props,makeBuilding,clamp,seeded});
  const alleyways=props.filter(prop=>prop.type==="alley");

  // Carnival and circus campuses are temporarily withdrawn for a future 2.5D rebuild.
  // Their parcels return to the normal city generator; no attractions, rides or footprints
  // remain active in the playable world. The detailed art routine is retained as dormant work.
  const attractionZones=[];
  const attractionCooldowns={};
  const carnivalGames=[];
  const carnivalGameCooldowns={};
  const parkRides=[];
  const parkRideCooldowns={};
  let activeParkRide=null,parkRideEndsAt=0,parkRideStartedAt=0;
  carnivalRideFootprints=[];
  const inCarnivalGrounds=()=>false;
  const verticalStreetNames=["JOKER WAY","CHAOS AVE","LAST LAUGH BLVD","MAYHEM ST","MISCHIEF ST","RINGLEADER RD","IRONWOOD WAY","NEON ALLEY","AFTERHOURS AVE","WILDCARD ST","DEAD MANS CURVE","BACKSTAGE BLVD","MAD HATTER WAY","FABLE ST","OUTLAW AVE"];
  const horizontalStreetNames=["LAUGH TRACK AVE","FIRECRACKER BLVD","PANDEMONIUM ST","RIOT ROW","BEDLAM AVE","SILVERLINE WAY","SPOTLIGHT ST","NOISEMAKER AVE","JESTER ROW","GAMBIT BLVD","HOUSE OF CARDS ST","MAYHEM MILE","FINAL ACT AVE"];
  const verticalStreetName=i=>verticalStreetNames[clamp(i,0,verticalStreetNames.length-1)];
  const horizontalStreetName=i=>horizontalStreetNames[clamp(i,0,horizontalStreetNames.length-1)];
  const overlaps=(a,b,pad=0)=>a.x-pad<b.x+b.w&&a.x+a.w+pad>b.x&&a.y-pad<b.y+b.h&&a.y+a.h+pad>b.y;
  attractionZones.forEach(zone=>{
    for(let i=buildings.length-1;i>=0;i--)if(overlaps(buildings[i],zone,12))buildings.splice(i,1);
    for(let i=props.length-1;i>=0;i--){const p=props[i],r=p.type==="tree"||p.parkTree?24:p.type==="lamp"?18:10;if(p.x>=zone.x-r&&p.x<=zone.x+zone.w+r&&p.y>=zone.y-r&&p.y<=zone.y+zone.h+r)props.splice(i,1);}
  });
  const freewayPierPlots=Array.from({length:14},(_,i)=>({x:150+i*300,y:710,w:84,h:72})).filter(p=>p.x<WORLD.w-80);
  freewayPierPlots.forEach(plot=>{
    for(let i=buildings.length-1;i>=0;i--)if(overlaps(buildings[i],plot,8))buildings.splice(i,1);
    for(let i=props.length-1;i>=0;i--){const p=props[i],r=p.type==="tree"||p.parkTree?22:p.type==="lamp"?18:10;if(p.x>=plot.x-r&&p.x<=plot.x+plot.w+r&&p.y>=plot.y-r&&p.y<=plot.y+plot.h+r)props.splice(i,1);}
  });

  // Municipal and critical-infrastructure campus across the newly added southeast blocks.
  // Facilities reuse real generated parcels, preserving sidewalks, setbacks and collisions.
  const civicFacilities=[
    {id:"hospital",name:"CHAOS CITY MEDICAL CENTER",x:3660,y:3060,kind:"HOSPITAL",color:"#65d9e8",type:"glass"},
    {id:"police-hq",name:"CHAOS CITY POLICE HEADQUARTERS",x:3960,y:3060,kind:"POLICE HQ",color:"#4da6ff",type:"tower"},
    {id:"fire-east",name:"EAST DISTRICT FIRE & RESCUE",x:3660,y:3360,kind:"FIRE DEPARTMENT",color:"#f06b4f",type:"industrial"},
    {id:"fire-central",name:"CENTRAL FIRE STATION",x:3960,y:3360,kind:"FIRE DEPARTMENT",color:"#f06b4f",type:"industrial"},
    {id:"police-south",name:"SOUTH PRECINCT",x:3660,y:2760,kind:"POLICE STATION",color:"#4da6ff",type:"glass"},
    {id:"grid-utility",name:"CITY ELECTRIC GRID OPERATIONS",x:3960,y:2760,kind:"ELECTRIC COMPANY",color:"#e6b94b",type:"industrial"},
    {id:"telecom",name:"CITY TELECOMMUNICATIONS EXCHANGE",x:3660,y:2460,kind:"PHONE COMPANY",color:"#b18aff",type:"glass"},
    {id:"water-works",name:"MUNICIPAL SERVICES DEPOT",x:3960,y:2460,kind:"PUBLIC WORKS",color:"#54b987",type:"industrial"},
    {id:"fire-north",name:"NORTHSIDE FIRE & RESCUE",x:660,y:360,kind:"FIRE DEPARTMENT",color:"#f06b4f",type:"industrial"},
    {id:"fire-west",name:"WEST DISTRICT FIRE & RESCUE",x:660,y:2460,kind:"FIRE DEPARTMENT",color:"#f06b4f",type:"industrial"},
    {id:"hospital-west",name:"WESTSIDE GENERAL HOSPITAL",x:1260,y:3060,kind:"HOSPITAL",color:"#65d9e8",type:"glass"},
    {id:"hospital-north",name:"NORTH DISTRICT MEDICAL CENTER",x:2460,y:360,kind:"HOSPITAL",color:"#65d9e8",type:"glass"}
  ];
  const civicUsed=new Set();
  civicFacilities.forEach((facility,index)=>{
    const candidates=buildings.filter(b=>!civicUsed.has(b)&&b.x>=facility.x-130&&b.x<=facility.x+130&&b.y>=facility.y-130&&b.y<=facility.y+130);
    const b=candidates.sort((a,b)=>Math.hypot(a.x+a.w/2-facility.x,a.y+a.h/2-facility.y)-Math.hypot(b.x+b.w/2-facility.x,b.y+b.h/2-facility.y))[0];
    if(!b)return;
    civicUsed.add(b);b.id=90000+index;b.type=facility.type;b.label=facility.kind;b.facilityId=facility.id;
    b.facilityName=facility.name;b.neon=facility.color;b.color=facility.type==="industrial"?"#252b35":"#1d2937";
    b.roof=facility.type==="industrial"?"#3a414a":"#35475a";b.massHeight=facility.kind==="HOSPITAL"?42:facility.id==="police-hq"?48:32;
    b.civicFacility=true;
  });

  // The central railway terminal is a real solid building parcel, not a flat sign.
  // Clear its footprint first so the station has an unobstructed platform and a reliable collision hull.
  const stationParcel={x:1080,y:1348,w:240,h:102};
  for(let i=buildings.length-1;i>=0;i--)if(
    buildings[i].x<stationParcel.x+stationParcel.w+10&&buildings[i].x+buildings[i].w>stationParcel.x-10&&
    buildings[i].y<stationParcel.y+stationParcel.h+10&&buildings[i].y+buildings[i].h>stationParcel.y-10
  )buildings.splice(i,1);
  for(let i=props.length-1;i>=0;i--){const p=props[i],pw=p.w||0,ph=p.h||0;
    if(p.x<stationParcel.x+stationParcel.w+14&&p.x+pw>stationParcel.x-14&&p.y<stationParcel.y+stationParcel.h+14&&p.y+ph>stationParcel.y-14)props.splice(i,1);
  }
  const railwayStationBuilding=makeBuilding(stationParcel.x,stationParcel.y,stationParcel.w,stationParcel.h,91001,1);
  Object.assign(railwayStationBuilding,{
    type:"glass",label:"CENTRAL STATION",neon:"#e6b94b",color:"#1c2a38",roof:"#526579",
    massHeight:56,railwayStation:true,accessible:false,locked:true,
    entryPoint:{x:1200,y:1476},alleyAccess:false
  });
  buildings.push(railwayStationBuilding);

  // Every ammo market is visibly open and remains an unlocked public storefront.
  buildings.filter(b=>b.type==="shop").forEach(b=>{
    b.marketOpen=true;b.accessible=true;b.locked=false;
    b.label="MARKET";
    if(!b.entryPoint)b.entryPoint={x:b.x+b.w*.5,y:b.y+b.h+22};
  });

  // Buildings stay sealed during this alpha. Enemy spawns and patrol nodes
  // are snapped to open streets/sidewalks after the city geometry is generated.
  function openGround(x,y,r=15) {
    return x>=r && y>=r && x<=WORLD.w-r && y<=WORLD.h-r &&
      !buildings.some(b=>window.ChaosGeometry.circleRect(x,y,r,b)) && !inCarnivalRide(x,y,r);
  }
  function nearestOpenGround(x,y,r=15) {
    if(openGround(x,y,r)) return {x,y};
    for(let radius=18;radius<=260;radius+=12){
      for(let a=0;a<Math.PI*2;a+=Math.PI/12){
        const px=clamp(x+Math.cos(a)*radius,r,WORLD.w-r);
        const py=clamp(y+Math.sin(a)*radius,r,WORLD.h-r);
        if(openGround(px,py,r)) return {x:px,y:py};
      }
    }
    return {x:WORLD.road/2+12,y:WORLD.road/2+12};
  }

  // Legal curbside parking bays are generated only beside real city streets.
  // Cars sit in the outer parking strip, aligned with the road and outside junction boxes.
  function buildCityParkingSlots(){
    const slots=[];let id=0;
    const alongPositions=[118,190];
    for(let road=1;road<Math.ceil(WORLD.w/WORLD.block);road++){
      if(trafficLaneCrossesAttraction(true,road))continue;
      for(let segment=0;segment<Math.ceil(WORLD.h/WORLD.block);segment++){
        for(const along of alongPositions)for(const side of [-1,1]){
          slots.push({id:id++,x:road*WORLD.block+side*52,y:segment*WORLD.block+along,angle:Math.PI/2,road,segment,vertical:true});
        }
      }
    }
    for(let road=1;road<Math.ceil(WORLD.h/WORLD.block);road++){
      if(trafficLaneCrossesAttraction(false,road))continue;
      for(let segment=0;segment<Math.ceil(WORLD.w/WORLD.block);segment++){
        for(const along of alongPositions)for(const side of [-1,1]){
          slots.push({id:id++,x:segment*WORLD.block+along,y:road*WORLD.block+side*52,angle:0,road,segment,vertical:false});
        }
      }
    }
    return slots;
  }
  const cityParkingSlots=buildCityParkingSlots();
  // Deterministic spread across the whole map, rather than clustering at the start.
  const cityParkingOrder=cityParkingSlots.slice().sort((a,b)=>{
    const ha=seeded((a.id+1)*7919.37),hb=seeded((b.id+1)*7919.37);
    return ha-hb||a.id-b.id;
  });
  function parkingSlotClear(p,v,ambientSet=new Set(),assigned=[]){
    if(p.x<55||p.y<55||p.x>WORLD.w-55||p.y>WORLD.h-55)return false;
    // A parked vehicle must remain outside attraction parcels and the freeway deck.
    if(attractionZones.some(z=>p.x+30>z.x&&p.x-30<z.x+z.w&&p.y+30>z.y&&p.y-30<z.y+z.h))return false;
    if(p.y>558&&p.y<682&&p.x>205&&p.x<WORLD.w-205)return false;
    if(buildings.some(b=>window.ChaosGeometry.circleRect(p.x,p.y,27,b)))return false;
    if(props.some(o=>{
      if(o.type==="park")return p.x+27>o.x&&p.x-27<o.x+o.w&&p.y+27>o.y&&p.y-27<o.y+o.h;
      const radius=o.type==="tree"||o.parkTree?25:o.type==="lamp"?23:o.type==="streetSign"?18:19;
      return Math.hypot(p.x-o.x,p.y-o.y)<27+radius;
    }))return false;

    // Only already seated cars and non-ambient vehicles reserve space. Old ambient
    // positions are ignored during the rebuild so they cannot block their own relocation.
    if(assigned.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<64))return false;
    if(vehicles.some(o=>o!==v&&!ambientSet.has(o)&&o.health>0&&Math.hypot(o.x-p.x,o.y-p.y)<62))return false;
    if(cityTraffic.some(t=>Math.hypot(t.x-p.x,t.y-p.y)<54))return false;
    if(policeVehicles.some(c=>c.health>0&&Math.hypot(c.x-p.x,c.y-p.y)<54))return false;
    return true;
  }
  function assignCityParking(){
    const ambient=vehicles.filter(v=>!v.owned&&!v.parkedAtHome&&v.health>0&&!v.occupied);
    const ambientSet=new Set(ambient),assigned=[];
    // Clear legacy slot claims first, then deterministically redistribute every
    // drivable ambient car. No vehicle is left behind at an invalid saved position.
    ambient.forEach(v=>{delete v.parkingSlot;});
    ambient.forEach(v=>{
      const slot=cityParkingOrder.find(p=>parkingSlotClear(p,v,ambientSet,assigned));
      if(!slot){
        // Last-resort full-grid scan checks both street orientations before retaining
        // any old location. It still enforces park, building, prop and traffic clearance.
        for(let road=1;road<Math.ceil(WORLD.w/WORLD.block)&&!v.parkingSlot;road++){
          if(trafficLaneCrossesAttraction(true,road))continue;
          for(let segment=0;segment<Math.ceil(WORLD.h/WORLD.block)&&!v.parkingSlot;segment++){
            for(const side of [-1,1]){
              const candidate={x:road*WORLD.block+side*52,y:segment*WORLD.block+150,angle:Math.PI/2};
              if(parkingSlotClear(candidate,v,ambientSet,assigned)){Object.assign(v,candidate);v.parkingSlot="fallback-v-"+road+"-"+segment+"-"+side;assigned.push({x:v.x,y:v.y});break;}
            }
          }
        }
        for(let road=1;road<Math.ceil(WORLD.h/WORLD.block)&&!v.parkingSlot;road++){
          if(trafficLaneCrossesAttraction(false,road))continue;
          for(let segment=0;segment<Math.ceil(WORLD.w/WORLD.block)&&!v.parkingSlot;segment++){
            for(const side of [-1,1]){
              const candidate={x:segment*WORLD.block+150,y:road*WORLD.block+side*52,angle:0};
              if(parkingSlotClear(candidate,v,ambientSet,assigned)){Object.assign(v,candidate);v.parkingSlot="fallback-h-"+road+"-"+segment+"-"+side;assigned.push({x:v.x,y:v.y});break;}
            }
          }
        }
      }else{
        v.x=slot.x;v.y=slot.y;v.angle=slot.angle;v.parkingSlot=slot.id;assigned.push({x:v.x,y:v.y});
      }
      if(v.parkingSlot){v.speed=0;v.occupied=false;v._loadedPosition=true;}
    });
  }
  // Grid-based A*: every waypoint is walkable and diagonal steps cannot cut corners.
  function findGroundPath(from,to,r=15){
    const cell=ENEMY_NAV_CELL,cols=Math.floor((WORLD.w-2*r)/cell)+1,rows=Math.floor((WORLD.h-2*r)/cell)+1,total=cols*rows;
    const px=i=>r+(i%cols)*cell,py=i=>r+Math.floor(i/cols)*cell;
    let valid=enemyNavGridCache.get(r);
    if(!valid){
      valid=new Uint8Array(total);
      for(let i=0;i<total;i++)if(openGround(px(i),py(i),r))valid[i]=1;
      enemyNavGridCache.set(r,valid);
    }
    // A* is synchronous, so each actor-radius workspace can be safely reused.
    // Generation stamps replace full-array fills on every route recalculation.
    let workspace=enemyNavWorkspaceCache.get(r);
    if(!workspace||workspace.total!==total){
      workspace={
        total,g:new Float32Array(total),gStamp:new Uint32Array(total),
        parent:new Int32Array(total),closedStamp:new Uint32Array(total),
        generation:0,heap:[]
      };
      enemyNavWorkspaceCache.set(r,workspace);
    }
    workspace.generation=(workspace.generation+1)>>>0;
    if(workspace.generation===0){
      workspace.gStamp.fill(0);workspace.closedStamp.fill(0);workspace.generation=1;
    }
    const stamp=workspace.generation,g=workspace.g,gStamp=workspace.gStamp;
    const parent=workspace.parent,closedStamp=workspace.closedStamp,heap=workspace.heap;
    heap.length=0;
    const nearest=(x,y)=>{
      const cx=clamp(Math.round((x-r)/cell),0,cols-1),cy=clamp(Math.round((y-r)/cell),0,rows-1);
      let best=-1,bestD=Infinity;
      for(let ring=0;ring<=9&&best<0;ring++){
        for(let oy=-ring;oy<=ring;oy++)for(let ox=-ring;ox<=ring;ox++){
          if(Math.max(Math.abs(ox),Math.abs(oy))!==ring)continue;
          const xx=cx+ox,yy=cy+oy;if(xx<0||yy<0||xx>=cols||yy>=rows)continue;
          const id=yy*cols+xx;if(!valid[id])continue;
          const d=(px(id)-x)**2+(py(id)-y)**2;if(d<bestD){best=id;bestD=d;}
        }
      }
      return best;
    };
    const start=nearest(from.x,from.y),goal=nearest(to.x,to.y);
    if(start<0||goal<0)return [];
    if(start===goal)return [{x:px(goal),y:py(goal)}];
    const currentG=id=>gStamp[id]===stamp?g[id]:Infinity;
    const score=id=>currentG(id)+Math.hypot(px(id)-px(goal),py(id)-py(goal));
    const push=(id,f)=>{
      let i=heap.length;heap.push({id,f});
      while(i>0){const p=(i-1)>>1;if(heap[p].f<=f)break;heap[i]=heap[p];i=p;}
      heap[i]={id,f};
    };
    const pop=()=>{
      const top=heap[0],last=heap.pop();
      if(heap.length){
        let i=0;
        while(true){
          let c=i*2+1;if(c>=heap.length)break;
          if(c+1<heap.length&&heap[c+1].f<heap[c].f)c++;
          if(heap[c].f>=last.f)break;
          heap[i]=heap[c];i=c;
        }
        heap[i]=last;
      }
      return top;
    };
    g[start]=0;gStamp[start]=stamp;push(start,score(start));
    let found=false,guard=0;
    while(heap.length&&guard++<total*3){
      const cur=pop(),id=cur.id;
      if(closedStamp[id]===stamp)continue;
      if(id===goal){found=true;break;}
      closedStamp[id]=stamp;
      const x=id%cols,y=Math.floor(id/cols);
      for(const [dx,dy] of ENEMY_NAV_DIRECTIONS){
        const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=cols||ny>=rows)continue;
        const ni=ny*cols+nx;
        if(!valid[ni]||closedStamp[ni]===stamp)continue;
        if(dx&&dy&&(!valid[y*cols+nx]||!valid[ny*cols+x]))continue;
        const ng=currentG(id)+(dx&&dy?cell*Math.SQRT2:cell);
        if(ng<currentG(ni)){
          g[ni]=ng;gStamp[ni]=stamp;parent[ni]=id;
          push(ni,ng+Math.hypot(px(ni)-px(goal),py(ni)-py(goal)));
        }
      }
    }
    if(!found)return [];
    const path=[];let at=goal,pathGuard=0;
    while(at!==start&&at>=0&&pathGuard++<total){
      path.push({x:px(at),y:py(at)});at=parent[at];
    }
    if(at!==start)return [];
    path.reverse();return path;
  }
  function buildPatrolLoop(center,r=15){
    const radius=96,targets=[
      nearestOpenGround(center.x-radius,center.y-radius,r),
      nearestOpenGround(center.x+radius,center.y-radius,r),
      nearestOpenGround(center.x+radius,center.y+radius,r),
      nearestOpenGround(center.x-radius,center.y+radius,r)
    ];
    const route=[];let cursor={x:center.x,y:center.y};
    for(const target of [...targets,targets[0]]){
      const leg=findGroundPath(cursor,target,r);
      if(leg.length)route.push(...leg);
      cursor=target;
    }
    return route.length?route:[{x:center.x,y:center.y}];
  }
  function setEnemyNavigation(e,x,y){
    const goal=nearestOpenGround(x,y,e.r);
    const path=findGroundPath({x:e.x,y:e.y},goal,e.r);
    e.navPath=path;e.navIndex=0;e.navGoalX=goal.x;e.navGoalY=goal.y;e.navTimer=.9;
    return path.length>0;
  }
  function followEnemyNavigation(e,dt,speed){
    if(!e.navPath||e.navIndex>=e.navPath.length)return false;
    let p=e.navPath[e.navIndex],dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy);
    while(d<11&&e.navIndex<e.navPath.length-1){p=e.navPath[++e.navIndex];dx=p.x-e.x;dy=p.y-e.y;d=Math.hypot(dx,dy);}
    if(d<11){e.navPath=[];return false;}
    e.facing=Math.atan2(dy,dx);
    const step=Math.min(d,speed*dt),mx=dx/d*step,my=dy/d*step;
    const beforeX=e.x,beforeY=e.y,moved=moveEnemy(e,mx,my);
    const progress=Math.hypot(e.x-beforeX,e.y-beforeY);
    if(!moved||progress<Math.min(step*.35,2)){
      e.navPath=[];e.navTimer=0;e.stuckTime=(e.stuckTime||0)+dt;
      return false;
    }
    e.stuckTime=0;
    if(Math.hypot(p.x-e.x,p.y-e.y)<11)e.navIndex++;
    return true;
  }
  function followPoliceNavigation(cop,dt,speed){
    if(!cop.navPath||cop.navIndex>=cop.navPath.length)return false;
    let p=cop.navPath[cop.navIndex],dx=p.x-cop.x,dy=p.y-cop.y,d=Math.hypot(dx,dy);
    while(d<11&&cop.navIndex<cop.navPath.length-1){
      p=cop.navPath[++cop.navIndex];dx=p.x-cop.x;dy=p.y-cop.y;d=Math.hypot(dx,dy);
    }
    if(d<11){cop.navPath=[];return false;}
    const desired=Math.atan2(dy,dx);
    if(!Number.isFinite(cop.navHeading))cop.navHeading=Number.isFinite(cop.facing)?cop.facing:desired;
    const delta=Math.atan2(Math.sin(desired-cop.navHeading),Math.cos(desired-cop.navHeading));
    const maxTurn=5.2*dt;
    cop.navHeading+=clamp(delta,-maxTurn,maxTurn);
    cop.facing=cop.navHeading;
    const turnLoad=Math.abs(delta);
    const pace=clamp(1-turnLoad*.34,.58,1);
    const step=Math.min(d,speed*pace*dt);
    const moved=moveEnemy(cop,Math.cos(cop.navHeading)*step,Math.sin(cop.navHeading)*step);
    if(Math.hypot(p.x-cop.x,p.y-cop.y)<11)cop.navIndex++;
    return moved;
  }

  // Pedestrians stay on the widened sidewalk strips. Their only road
  // transitions are straight, marked crosswalks at block intersections.
  // Sidewalk centre lines are 55 units from each road centre.
  function makePedestrianRoute(vertical,laneIndex,side){
    const lane=laneIndex*WORLD.block+side*(WORLD.road/2+WORLD.sidewalk/2),points=[];
    const max=vertical?WORLD.h:WORLD.w;
    for(let center=WORLD.block;center<max;center+=WORLD.block){
      if(vertical){
        // Walk parallel to the north/south street, then cross the east/west
        // road on the zebra crossing without cutting diagonally through it.
        points.push({x:lane,y:center-55},{x:lane,y:center+55});
      }else{
        // Walk parallel to the east/west street, crossing the north/south
        // road only along its marked pedestrian crossing.
        points.push({x:center-55,y:lane},{x:center+55,y:lane});
      }
    }
    return points;
  }
  for(let i=0;i<30;i++){
    const vertical=i%2===0, laneIndex=1+((i*3)%Math.max(1,(vertical?WORLD.w:WORLD.h)/WORLD.block-1));
    const side=i%4<2?-1:1,dir=i%3===0?-1:1;
    const lane=laneIndex*WORLD.block+side*(WORLD.road/2+WORLD.sidewalk/2);
    const route=makePedestrianRoute(vertical,laneIndex,side);
    if(dir<0)route.reverse();
    const along=rand(70,(vertical?WORLD.h:WORLD.w)-70);
    const start={x:vertical?lane:along,y:vertical?along:lane};
    let targetIndex=route.findIndex(p=>dir>0?(vertical?p.y>along:p.x>along):(vertical?p.y<along:p.x<along));
    if(targetIndex<0)targetIndex=0;
    pedestrians.push({x:start.x,y:start.y,route,targetIndex,speed:17+(i%5)*2,phase:i*1.7,facing:vertical?(dir>0?Math.PI/2:-Math.PI/2):(dir>0?0:Math.PI),walking:true,accessory:i%4===0,color:["#4b7892","#8d557e","#b18a4b","#557c68","#777d91"][i%5],skin:["#c58e6a","#8d5b43","#e0b18b","#a86e52"][i%4],hair:["#17151d","#49332b","#c5a45c","#272c35"][i%4]});
  }
  resetCityTraffic();
  resetPolicePatrols();
  freewayTraffic.splice(0,freewayTraffic.length);
  // Four-lane elevated freeway: two lanes in each direction, with a central median.
  // Two cars occupy each lane and remain separated by their fixed lane center.
  for(let n=0;n<8;n++){
    const dir=n%2===0?1:-1;
    const laneOffset=dir>0?(n%4===0?-34:-10):(n%4===1?10:34);
    freewayTraffic.push({id:n,x:160+n*((WORLD.w-320)/8),y:620+laneOffset,laneOffset,dir,speed:92+(n%3)*9,color:["#647b91","#9d5364","#477f91","#9a8148"][n%4],style:"sedan",vertical:false});
  }
  safehouse=nearestOpenGround(260,260,player.r);
  // Public dealerships are selected from non-market parcels and kept well clear of every ammo-market frontage.
  const garageAnchors=[{x:600,y:300},{x:1800,y:300},{x:600,y:1500},{x:1800,y:1500}];
  const buildingGap=(a,b)=>Math.hypot(Math.max(a.x-(b.x+b.w),b.x-(a.x+a.w),0),Math.max(a.y-(b.y+b.h),b.y-(a.y+a.h),0));
  const marketBuildings=buildings.filter(b=>b.type==="shop");
  const selectedGarageBuildings=[];
  garageAnchors.forEach((p,i)=>{
    const candidates=buildings.filter(b=>b.type!=="shop"&&!b.publicHome&&!b.gasStation&&!b.civicFacility&&!b.publicDealership
      &&marketBuildings.every(shop=>buildingGap(b,shop)>=190)
      &&selectedGarageBuildings.every(other=>buildingGap(b,other)>=260));
    const b=candidates.sort((a,b)=>Math.hypot(a.x+a.w/2-p.x,a.y+a.h/2-p.y)-Math.hypot(b.x+b.w/2-p.x,b.y+b.h/2-p.y))[0];
    if(b){b.label="GARAGE";b.type="industrial";b.neon=i%2?"#39d353":"#e6b94b";b.roof="#40304b";b.color="#251b30";b.publicDealership=true;selectedGarageBuildings.push(b);}
  });
  const homeGarage=nearestOpenGround(390,260,player.r);
  // Strict building-access policy: only garages, ammo markets and strip clubs are enterable.
  // Every other parcel (including homes, fuel stations, civic buildings and the station) stays sealed.
  buildings.forEach(b=>{
    const publicInterior=!!b.publicDealership||b.type==="shop"||b.type==="stripClub";
    b.accessible=publicInterior;
    b.locked=!publicInterior;
    if(b.type==="stripClub"&&!b.entryPoint)b.entryPoint={x:b.x+b.w*.5,y:b.y+b.h+22};
  });
  const publicGarages=buildings.filter(b=>b.publicDealership);
  function buildingStreetEntrance(b){
    const entrySeed=seeded(b.id*307+41);
    return {x:b.x+b.w*(.43+entrySeed*.12),y:b.y+b.h+26};
  }
  function garageEntrance(b){return buildingStreetEntrance(b);}
  const properties=[];
  const propertyAnchors=[{x:300,y:300},{x:900,y:300},{x:300,y:1200},{x:900,y:1500},{x:1500,y:300},{x:2100,y:300},{x:1500,y:1200},{x:2100,y:1500}];
  const propertySpecs=[["RIVER ROW HOUSE","STARTER HOME",1400,"#54b987"],["NEON COURT APARTMENT","CITY APARTMENT",2600,"#a45cff"],["SOUTH END BUNGALOW","STARTER HOME",1800,"#54b987"],["HILLSIDE RESIDENCE","EXECUTIVE HOME",6200,"#e6b94b"],["INDUSTRIAL LOFT","CITY APARTMENT",3200,"#e6b94b"],["NORTHSTAR ESTATE","EXECUTIVE HOME",7800,"#a45cff"],["CARNIVAL COTTAGE","STARTER HOME",2100,"#ff5caa"],["LAST LAUGH MANOR","EXECUTIVE HOME",9200,"#ff5caa"]];
  propertyAnchors.forEach((anchor,i)=>{
    const b=buildings.filter(v=>!v.publicDealership&&!v.publicHome&&!v.gasStation&&v.w>70&&v.h>70).sort((a,b)=>Math.hypot(a.x+a.w/2-anchor.x,a.y+a.h/2-anchor.y)-Math.hypot(b.x+b.w/2-anchor.x,b.y+b.h/2-anchor.y))[0];
    if(!b)return;const spec=propertySpecs[i];b.publicHome=true;b.type="house";b.label="FOR SALE";b.neon=spec[3];b.color="#252630";b.roof="#303947";b.massHeight=20+(i%3)*3;properties.push({id:"home-"+(i+1),building:b,name:spec[0],tier:spec[1],price:spec[2],owned:false});
  });
  function houseEntrance(p){return buildingStreetEntrance(p.building);}
  const gasStations=[];
  [{x:900,y:900},{x:1800,y:600},{x:300,y:1500},{x:2100,y:1500}].forEach((anchor,i)=>{
    const b=buildings.filter(v=>!v.publicDealership&&!v.publicHome&&!v.gasStation&&v.w>70&&v.h>70).sort((a,b)=>Math.hypot(a.x+a.w/2-anchor.x,a.y+a.h/2-anchor.y)-Math.hypot(b.x+b.w/2-anchor.x,b.y+b.h/2-anchor.y))[0];
    if(!b)return;b.gasStation=true;b.type="gasStation";b.label="CHAOS FUEL";b.neon="#e6b94b";b.color="#25252b";b.roof="#34343a";b.massHeight=24;gasStations.push({id:"fuel-"+(i+1),building:b,name:["DOWNTOWN FUEL","IRON DISTRICT GAS","SOUTH SIDE PETROL","CARNIVAL FUEL"][i],pricePerUnit:2});
  });
  function gasStationPump(g){const door=buildingStreetEntrance(g.building);return {x:door.x+34,y:door.y+6};}
  let packageDrop=null,flagGunDrop=null;
  // Reserve mission and event interaction points away from shops, property doors,
  // fuel pumps, dealerships and the personal garage so their prompts never compete.
  const reservedEventPoints=[];
  function findExclusiveEventPoint(x,y,clearance=105,minSpacing=190,minPlayerDistance=0,reserve=true){
    const isClear=p=>{
      if(!openGround(p.x,p.y,18))return false;
      if(Math.hypot(p.x-homeGarage.x,p.y-homeGarage.y)<clearance+82)return false;
      if(Math.hypot(p.x-safehouse.x,p.y-safehouse.y)<clearance+76)return false;
      if(publicGarages.some(g=>Math.hypot(p.x-garageEntrance(g).x,p.y-garageEntrance(g).y)<clearance+42))return false;
      if(properties.some(prop=>Math.hypot(p.x-houseEntrance(prop).x,p.y-houseEntrance(prop).y)<clearance+48))return false;
      if(gasStations.some(g=>{const pump=gasStationPump(g);return Math.hypot(p.x-pump.x,p.y-pump.y)<clearance+76;}))return false;
      if(buildings.some(b=>b.type==="shop"&&Math.hypot(Math.max(b.x-p.x,0,p.x-(b.x+b.w)),Math.max(b.y-p.y,0,p.y-(b.y+b.h)))<clearance+64))return false;
      if(packageDrop&&Math.hypot(p.x-packageDrop.x,p.y-packageDrop.y)<clearance+105)return false;
      if(flagGunDrop&&Math.hypot(p.x-flagGunDrop.x,p.y-flagGunDrop.y)<clearance+82)return false;
      if(reservedEventPoints.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<minSpacing))return false;
      if(minPlayerDistance&&Math.hypot(p.x-player.x,p.y-player.y)<minPlayerDistance)return false;
      return true;
    };
    for(let radius=0;radius<=600;radius+=36){
      const steps=radius===0?1:24;
      for(let i=0;i<steps;i++){
        const a=i*Math.PI*2/steps;
        const candidate=nearestOpenGround(clamp(x+Math.cos(a)*radius,24,WORLD.w-24),clamp(y+Math.sin(a)*radius,24,WORLD.h-24),18);
        if(isClear(candidate)){if(reserve)reservedEventPoints.push({x:candidate.x,y:candidate.y});return candidate;}
      }
    }
    // If the local search is boxed in by services or other reserved events,
    // scan the wider city for the nearest genuinely exclusive open-ground point.
    const fallbackCandidates=[];
    for(let scanY=36;scanY<WORLD.h-36;scanY+=36){
      for(let scanX=36;scanX<WORLD.w-36;scanX+=36){
        const candidate={x:scanX,y:scanY};
        if(isClear(candidate))fallbackCandidates.push({point:candidate,distance:Math.hypot(scanX-x,scanY-y)});
      }
    }
    fallbackCandidates.sort((a,b)=>a.distance-b.distance);
    const fallback=fallbackCandidates[0]?.point||nearestOpenGround(clamp(x,24,WORLD.w-24),clamp(y,24,WORLD.h-24),18);
    if(reserve&&fallbackCandidates.length)reservedEventPoints.push({x:fallback.x,y:fallback.y});
    return fallback;
  }
  packageDrop=findExclusiveEventPoint(1500,900,112,240);
  flagGunDrop=findExclusiveEventPoint(2250,1200,112,240);
  function releaseEventPoint(point){
    if(!point)return;const i=reservedEventPoints.findIndex(p=>Math.hypot(p.x-point.x,p.y-point.y)<2);if(i>=0)reservedEventPoints.splice(i,1);
  }
  // Stage 4 contracts: short, replayable city jobs with clear objectives and rewards.
  const contractContact=findExclusiveEventPoint(contact.x,contact.y,112,205);
  const contractSpots = [
    findExclusiveEventPoint(900,600,112,205),findExclusiveEventPoint(1800,900,112,205),findExclusiveEventPoint(600,1500,112,205),
    findExclusiveEventPoint(300,1200,112,205),findExclusiveEventPoint(2100,600,112,205),findExclusiveEventPoint(1500,1500,112,205)
  ];
  const contracts = [
    {id:"ghost-data",name:"GHOST IN THE GRID",brief:"Recover the encrypted data cache.",action:"RECOVER DATA",x:contractSpots[0].x,y:contractSpots[0].y,reward:250,xp:100},
    {id:"blackout",name:"LIGHTS OUT",brief:"Disable the district relay.",action:"DISABLE RELAY",x:contractSpots[1].x,y:contractSpots[1].y,reward:400,xp:150},
    {id:"clean-sweep",name:"CLEAN SWEEP",brief:"Secure the marked drop site.",action:"SECURE SITE",x:contractSpots[2].x,y:contractSpots[2].y,reward:550,xp:200},
    {id:"dead-drop",name:"DEAD DROP",brief:"Retrieve the courier package before the crew finds it.",action:"RETRIEVE PACKAGE",x:contractSpots[3].x,y:contractSpots[3].y,reward:325,xp:125},
    {id:"pressure-point",name:"PRESSURE POINT",brief:"Disrupt the rival crew's district operation.",action:"DISRUPT OPERATION",x:contractSpots[4].x,y:contractSpots[4].y,reward:475,xp:175},
    {id:"last-witness",name:"LAST WITNESS",brief:"Secure the witness at the marked location.",action:"SECURE WITNESS",x:contractSpots[5].x,y:contractSpots[5].y,reward:600,xp:225}
  ];
  let activeContract=null,contractsCompleted=0,credits=0,playerXP=0;
  patrolPoints.forEach(route=>route.forEach((p,i)=>{
    const safe=nearestOpenGround(p.x,p.y,15);
    route[i]={x:safe.x,y:safe.y};
  }));
  enemies.forEach(e=>{
    const safe=nearestOpenGround(e.route[0].x,e.route[0].y,e.r);
    e.x=safe.x;e.y=safe.y;e.homeX=safe.x;e.homeY=safe.y;e.route=buildPatrolLoop(safe,e.r);e.index=0;e.navPath=[];e.navIndex=0;e.navTimer=0;e.stuckTime=0;
  });

  function resize() {
    // Touch capability, not viewport width, determines whether the touch HUD stays enabled.
    const touchDevice=(navigator.maxTouchPoints||0)>0||window.matchMedia("(pointer: coarse)").matches;
    document.documentElement.classList.toggle("touch-device",touchDevice);
    const rect = viewport.getBoundingClientRect();
    width = Math.max(320, rect.width);
    height = Math.max(320, rect.height);
    // Mobile Safari gets a slightly lower backing-store scale to protect frame time.
    const compactViewport=window.matchMedia("(max-width: 700px)").matches;
    dpr = Math.min(window.devicePixelRatio || 1, compactViewport ? 1.5 : 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange",()=>requestAnimationFrame(resize));
  if(window.visualViewport)window.visualViewport.addEventListener("resize",resize);
  resize();

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2300);
  }
  function saveGame() {
    try {
      const snapshot = {version:12,gangReputation:{...gangReputation},nextVehicleId,homePropertyId,ownedPropertyIds:properties.filter(p=>p.owned).map(p=>p.id),ownedVehicles:vehicles.filter(v=>v.owned).map(v=>({id:v.id,name:v.name,style:v.style,color:v.color,x:v.x,y:v.y,angle:v.angle,health:v.health,maxHealth:v.maxHealth,fuel:v.fuel??100,wreckedAt:v.wreckedAt||0})),x:player.x,y:player.y,specialUnlocked,specialReadyAt,flagGunFound,flagGunAmmo,credits,playerXP,contractsCompleted,activeContractId:activeContract?.id||null,equipment,wantedLevel,territories:territories.map(t=>({id:t.id,control:t.control})),tournamentBest:tournament.best,vehicles:vehicles.filter(v=>!v.owned).map(v=>({id:v.id,x:v.x,y:v.y,angle:v.angle,health:v.health,fuel:v.fuel??100,wreckedAt:v.wreckedAt||0}))};
      localStorage.setItem("chaosCityAlpha01", JSON.stringify(snapshot));
      saveState.innerHTML = "<i></i> PROGRESS SAVED";
    } catch (_) { saveState.textContent = "LOCAL SAVE UNAVAILABLE"; }
  }
  function loadGame() {
    try {
      const data = JSON.parse(localStorage.getItem("chaosCityAlpha01") || "null");
      if (!data || typeof data !== "object") return;
      if (Number.isFinite(data.x)) player.x = clamp(data.x, 20, WORLD.w - 20);
      if (Number.isFinite(data.y)) player.y = clamp(data.y, 20, WORLD.h - 20);
      if(Array.isArray(data.ownedPropertyIds)){properties.forEach(p=>{p.owned=data.ownedPropertyIds.includes(p.id);});}if(typeof data.homePropertyId==="string"&&properties.some(p=>p.id===data.homePropertyId)){homePropertyId=data.homePropertyId;const home=properties.find(p=>p.id===homePropertyId);home.owned=true;safehouse=houseEntrance(home);interiorHome=home;player.x=safehouse.x;player.y=safehouse.y;}
      // Preserve the unlock for players who completed the old Industrial drop contract.
      specialUnlocked = !!data.specialUnlocked || (Number.isInteger(data.missionIndex) && data.missionIndex >= 3);
      specialReadyAt = Number.isFinite(data.specialReadyAt)?data.specialReadyAt:0;
      flagGunFound=!!data.flagGunFound;flagGunAmmo=flagGunFound?clamp(Math.floor(data.flagGunAmmo??12),0,12):0;
      credits=Number.isFinite(data.credits)?Math.max(0,data.credits):0;
      playerXP=Number.isFinite(data.playerXP)?Math.max(0,data.playerXP):0;
      contractsCompleted=Number.isFinite(data.contractsCompleted)?Math.max(0,Math.floor(data.contractsCompleted)):0;
      if(data.equipment&&typeof data.equipment==="object")equipment={health:clamp(data.equipment.health||0,0,3),speed:clamp(data.equipment.speed||0,0,3),damage:clamp(data.equipment.damage||0,0,3),vehicle:clamp(data.equipment.vehicle||0,0,3)};
      combat.maxHealth=100+equipment.health*20;combat.health=combat.maxHealth;
      player.speed=190*(1+equipment.speed*.12);combatDamage=35+equipment.damage*8;
      activeContract=contracts.find(c=>c.id===data.activeContractId)||null;
      if(data.gangReputation&&typeof data.gangReputation==="object")gangFactions.forEach(f=>{if(Number.isFinite(data.gangReputation[f.id]))gangReputation[f.id]=clamp(data.gangReputation[f.id],-100,100);});
      wantedLevel=clamp(data.wantedLevel||0,0,5);
      if(Array.isArray(data.territories))data.territories.forEach(saved=>{const t=territories.find(v=>v.id===saved.id);if(t&&Number.isFinite(saved.control))t.control=clamp(saved.control,0,100);});
      tournament.best=Number.isFinite(data.tournamentBest)?data.tournamentBest:0;
      if(Number.isFinite(data.nextVehicleId))nextVehicleId=Math.max(20,data.nextVehicleId);
      if(Array.isArray(data.ownedVehicles))data.ownedVehicles.forEach(saved=>{let v=vehicles.find(item=>item.id===saved.id);if(!v){v={...saved,speed:0,occupied:false,owned:true,parkedAtHome:true};vehicles.push(v);}else Object.assign(v,saved,{owned:true,speed:0,occupied:false});});
      if(Array.isArray(data.vehicles)){
        data.vehicles.forEach(saved=>{
          const v=vehicles.find(item=>item.id===saved.id);if(!v)return;
          if(Number.isFinite(saved.x)&&Number.isFinite(saved.y)){
            const x=clamp(saved.x,30,WORLD.w-30),y=clamp(saved.y,30,WORLD.h-30);
            if(!buildings.some(b=>window.ChaosGeometry.circleRect(x,y,25,b))){v.x=x;v.y=y;v._loadedPosition=true;}
          }
          if(Number.isFinite(saved.angle))v.angle=saved.angle;
          if(Number.isFinite(saved.health))v.health=clamp(saved.health,0,v.maxHealth);
      if(Number.isFinite(saved.fuel))v.fuel=clamp(saved.fuel,0,100);
          v.wreckedAt=Number.isFinite(saved.wreckedAt)?saved.wreckedAt:0;
          v.speed=0;v.occupied=false;
        });
      }
    } catch (_) {}
  }
  loadGame();
  // Migrate vehicles saved on the former ramp/deck network back to street level.
  vehicles.forEach(v=>{
    if(v.x>205&&v.x<WORLD.w-205&&v.y>565&&v.y<675){
      const safe=nearestOpenGround(v.x,760,25);
      v.x=safe.x;v.y=safe.y;v.speed=0;v.occupied=false;
    }
    if(!Number.isFinite(v.fuel))v.fuel=100;
  });
  assignCityParking();
  saveGame();
  const missionTitle = document.querySelector(".objective-card strong");
  const missionDetail = document.querySelector(".objective-card>span:last-of-type");
  function renderObjective(){
    missionTitle.textContent=!flagGunFound?"BOOM! FLAG RUN":specialUnlocked?"CITY IS YOURS":"OPEN CITY";
    missionDetail.textContent=!flagGunFound?"Find the hidden BOOM! Flag Gun cache in the Industrial Zone. Recover it, then use R / BOOM! to fire explosive flag rounds.":specialUnlocked?"Explore the districts, take on nearby hostiles, and stay alive.":"Explore freely. Find the glowing package in the Industrial Zone to unlock Chattering Teeth.";
    progressEl.style.width=specialUnlocked?"100%":"0%";updateSpecialButton();
  }
  function unlockPackage(){
    if(specialUnlocked)return;
    specialUnlocked=true;specialReadyAt=0;renderObjective();saveGame();
    showToast("PACKAGE RECOVERED — CHATTERING TEETH UNLOCKED");
  }
  renderObjective();
  const contractStatus=document.getElementById("contract-status");
  function renderContractHUD(){
    if(!contractStatus)return;
    if(activeContract){
      missionTitle.textContent=activeContract.name;
      const retrieval=["ghost-data","dead-drop"].includes(activeContract.id);
      const guardsLeft=missionGuards.some(guard=>guard.health>0);
      const phaseText=retrieval?(missionCarrier&&missionCarrier.health>0?"Track the red carrier on your map and take them down. Then clear the objective guards.":contractCarrierDrop&&guardsLeft?"Carrier down. Clear remaining security, then reach the cyan package marker and interact.":contractCarrierDrop?"Security cleared. Reach the cyan package marker and interact to recover the package.":"Locate the carrier and recover the marked package."):(guardsLeft?"Clear the marked objective's security team, then interact at the site.":"Security cleared. Reach the green objective marker and interact to complete.");
      missionDetail.textContent=activeContract.brief+" "+phaseText;
      progressEl.style.width="50%";
      contractStatus.textContent=activeContract.action+" · REWARD $"+activeContract.reward+" / "+activeContract.xp+" XP · WALLET $"+credits+" · REP "+reputationRank();
    }else{
      missionTitle.textContent=!flagGunFound?"BOOM! FLAG RUN":specialUnlocked?"CITY IS YOURS":"OPEN CITY";
      missionDetail.textContent=!flagGunFound?"Find the hidden BOOM! Flag Gun cache in the Industrial Zone. Recover it, then fire explosive flag rounds.":specialUnlocked?"Visit the purple FIXER marker to accept contracts, explore districts, and stay alive.":"Explore freely. Find the glowing package in the Industrial Zone to unlock Chattering Teeth. Visit the FIXER for contracts.";
      progressEl.style.width=Math.min(100,(contractsCompleted%contracts.length)/contracts.length*100)+"%";
      contractStatus.textContent="CONTRACTS "+contractsCompleted+"/"+contracts.length+" · $"+credits+" · "+playerXP+" XP · "+reputationRank()+" · VISIT FIXER";
    }
  }
  function reputationRank(){return playerXP>=450?"UNDERWORLD LEGEND":playerXP>=300?"ENFORCER":playerXP>=150?"KNOWN NAME":"UNKNOWN";}
  let missionCarrier=null,contractCarrierDrop=null,missionGuards=[];
  function spawnMissionSecurity(x,y,gangId,roleIndex=0){
    const role=hostileTypes[(roleIndex+1)%hostileTypes.length],safe=nearestOpenGround(x,y,role.type==="bruiser"?15:12);
    const guard={...role,x:safe.x,y:safe.y,r:role.type==="bruiser"||role.type==="enforcer"?15:12,gangId:null,maxHealth:role.health,
      route:buildPatrolLoop(safe,role.type==="bruiser"?15:12),index:0,state:"patrol",facing:0,alert:0,attackCooldown:rand(.2,.8),hitFlash:0,
      id:Math.max(0,...enemies.map(e=>e.id||0))+1,homeX:safe.x,homeY:safe.y,respawnAt:0,missionGuard:true,missionContractId:activeContract.id};
    enemies.push(guard);missionGuards.push(guard);return guard;
  }
  function clearContractSecurity(){
    const remove=new Set(missionGuards);if(missionCarrier)remove.add(missionCarrier);
    for(let i=enemies.length-1;i>=0;i--)if(remove.has(enemies[i]))enemies.splice(i,1);
    missionGuards=[];missionCarrier=null;contractCarrierDrop=null;
  }
  function activateContractSecurity(contract){
    clearContractSecurity();
    contract.missionHostileGangs=gangFactions.filter(f=>(gangReputation[f.id]??-5)<25).map(f=>f.id);
    const localGang=gangIdAt(contract.x,contract.y)||"velvet";
    const carrierMission=["ghost-data","dead-drop"].includes(contract.id);
    if(carrierMission){
      const p=nearestOpenGround(contract.x+rand(-72,72),contract.y+rand(-72,72),14);
      const role=hostileTypes[1],carrier={...role,x:p.x,y:p.y,r:12,gangId:localGang,maxHealth:role.health,
        route:buildPatrolLoop(p,12),index:0,state:"patrol",facing:rand(0,Math.PI*2),alert:0,attackCooldown:.5,hitFlash:0,
        id:Math.max(0,...enemies.map(e=>e.id||0))+1,homeX:p.x,homeY:p.y,respawnAt:0,missionCarrier:true,missionContractId:contract.id};
      enemies.push(carrier);missionCarrier=carrier;contract.x=p.x;contract.y=p.y;contract.carrierDown=false;
    }
    const guardCount=carrierMission?3:4;
    for(let i=0;i<guardCount;i++){
      const angle=i*Math.PI*2/guardCount,offset=carrierMission?95:82;
      spawnMissionSecurity(contract.x+Math.cos(angle)*offset,contract.y+Math.sin(angle)*offset,localGang,i);
    }
    contract.securityActive=true;
    worldEventMessage="FIXER CONTRACT LIVE · SECURITY ALERT";
    showToast("CONTRACT LIVE · NON-FAVORED GANGS HOSTILE · SECURITY DEPLOYED");
  }
  function acceptNextContract(){
    if(activeContract){showToast("FINISH YOUR ACTIVE CONTRACT FIRST");return;}
    const next=contracts[contractsCompleted % contracts.length];
    if(!next){showToast("NO CONTRACTS AVAILABLE");return;}
    activeContract={...next};activateContractSecurity(activeContract);renderContractHUD();saveGame();
    showToast("CONTRACT ACCEPTED — "+next.name);
  }
  let contractPromptAt=0;
  function showContractPrompt(){
    if(performance.now()<contractPromptAt)return;
    contractPromptAt=performance.now()+3500;
    showToast("OBJECTIVE SITE — PRESS E / INTERACT TO "+activeContract.action);
  }
  function completeContract(){
    if(window.ChaosAudio)window.ChaosAudio.sfx("complete");
    if(!activeContract)return;
    const done=activeContract;
    const guardsRemaining=missionGuards.some(guard=>guard.health>0);
    if(guardsRemaining){showToast("SECURITY STILL ACTIVE · CLEAR THE OBJECTIVE");return;}
    if(["ghost-data","dead-drop"].includes(done.id)&&!contractCarrierDrop){showToast("CARRIER STILL ACTIVE · LOCATE THE MARKED ENEMY");return;}
    if(contractCarrierDrop&&Math.hypot(player.x-contractCarrierDrop.x,player.y-contractCarrierDrop.y)>62){showToast("MOVE CLOSER TO THE RECOVERED PACKAGE");return;}
    credits+=done.reward;playerXP+=done.xp;contractsCompleted++;
    clearContractSecurity();activeContract=null;renderContractHUD();saveGame();
    showToast("CONTRACT COMPLETE — +$"+done.reward+" · +"+done.xp+" XP");
  }
  // Static building geometry is indexed once so player collision and police
  // line-of-sight checks inspect only parcels near the tested position.
  let buildingCollisionGrid=null;
  const BUILDING_COLLISION_CELL=WORLD.block;
  function ensureBuildingCollisionGrid(){
    if(buildingCollisionGrid)return buildingCollisionGrid;
    const grid=new Map();
    buildings.forEach(building=>{
      const minX=Math.floor(building.x/BUILDING_COLLISION_CELL),maxX=Math.floor((building.x+building.w)/BUILDING_COLLISION_CELL);
      const minY=Math.floor(building.y/BUILDING_COLLISION_CELL),maxY=Math.floor((building.y+building.h)/BUILDING_COLLISION_CELL);
      for(let gx=minX;gx<=maxX;gx++)for(let gy=minY;gy<=maxY;gy++){
        const key=gx+":"+gy;let bucket=grid.get(key);if(!bucket){bucket=[];grid.set(key,bucket);}bucket.push(building);
      }
    });
    buildingCollisionGrid=grid;return grid;
  }
  function buildingsNearBounds(minX,minY,maxX,maxY){
    const grid=ensureBuildingCollisionGrid(),found=new Set();
    const gx0=Math.floor(minX/BUILDING_COLLISION_CELL),gx1=Math.floor(maxX/BUILDING_COLLISION_CELL);
    const gy0=Math.floor(minY/BUILDING_COLLISION_CELL),gy1=Math.floor(maxY/BUILDING_COLLISION_CELL);
    for(let gx=gx0;gx<=gx1;gx++)for(let gy=gy0;gy<=gy1;gy++){
      const bucket=grid.get(gx+":"+gy);if(bucket)bucket.forEach(building=>found.add(building));
    }
    return found;
  }
  function lineOfSight(ax,ay,bx,by){
    const distance=Math.hypot(bx-ax,by-ay),steps=Math.ceil(distance/12);
    const candidates=buildingsNearBounds(Math.min(ax,bx),Math.min(ay,by),Math.max(ax,bx),Math.max(ay,by));
    for(let i=1;i<steps;i++){
      const t=i/steps,x=ax+(bx-ax)*t,y=ay+(by-ay)*t;
      for(const b of candidates)if(x>b.x&&x<b.x+b.w&&y>b.y&&y<b.y+b.h)return false;
    }
    return true;
  }
  renderContractHUD();

  function blocked(x, y) {
    if (x < player.r || y < player.r || x > WORLD.w - player.r || y > WORLD.h - player.r) return true;
    const candidates=buildingsNearBounds(x-player.r,y-player.r,x+player.r,y+player.r);
    for(const building of candidates)if(window.ChaosGeometry.circleRect(x,y,player.r,building))return true;
    return inCarnivalRide(x,y,player.r);
  }
  // If a saved position overlaps a newly sealed building, relocate to the nearest street.
  if (blocked(player.x,player.y)) {
    const safe=nearestOpenGround(player.x,player.y,player.r);
    player.x=safe.x;player.y=safe.y;
  }
  const raceStart=findExclusiveEventPoint(2050,1450,112,205);
  const raceRoutes=[findExclusiveEventPoint(2200,1450,96,170),findExclusiveEventPoint(2200,1650,96,170),findExclusiveEventPoint(1850,1650,96,170),findExclusiveEventPoint(1850,1300,96,170)];
  function spawnStreetEncounter(){
    const a=rand(0,Math.PI*2),d=rand(260,420),p=findExclusiveEventPoint(clamp(player.x+Math.cos(a)*d,30,WORLD.w-30),clamp(player.y+Math.sin(a)*d,30,WORLD.h-30),108,170,220,true);
    const types=[{name:"DISTRESS CALL",reward:180,detail:"Reach the caller and secure the scene."},{name:"GANG SHAKEDOWN",reward:240,detail:"Break up the street shakedown."},{name:"HOT PACKAGE",reward:210,detail:"Recover the package before the window closes."},{name:"DISTRICT SUPPLY RUN",reward:320,detail:"Collect the district drop and deliver the goods."},{name:"UNDERGROUND STREET RACE",reward:360,detail:"Beat the rival crew to the event marker."},{name:"NEIGHBORHOOD DEFENSE",reward:400,detail:"Respond to a hostile crew moving into the block."}];
    const type=types[Math.floor(rand(0,types.length))];encounter={...type,x:p.x,y:p.y,expiresAt:Date.now()+90000};
    worldEventMessage=type.name+" — "+type.detail+" · INTERACT";showToast("DISTRICT ACTIVITY: "+type.name);
  }
  function resolveEncounter(){
    if(window.ChaosAudio)window.ChaosAudio.sfx("complete");
    if(!encounter)return;const name=encounter.name,reward=encounter.reward;releaseEventPoint(encounter);credits+=reward;playerXP+=75;encounter=null;
    worldEventMessage=name+" COMPLETE · +$"+reward;showToast(name+" COMPLETE — $"+reward+" / 75 XP");saveGame();renderContractHUD();
  }
  function startTournament(){
    if(!vehicles.some(v=>v.health>0)){showToast("NO ROADWORTHY VEHICLE AVAILABLE");return;}
    tournament.active=true;tournament.checkpoint=0;tournament.startedAt=Date.now();tournament.route=raceRoutes.slice();
    worldEventMessage="NIGHT RUN · CHECKPOINT 1/"+tournament.route.length;showToast("NIGHT RUN STARTED — HIT EVERY CHECKPOINT");
  }
  function advanceTournament(){
    if(!tournament.active)return;tournament.checkpoint++;
    if(tournament.checkpoint>=tournament.route.length){
      const seconds=(Date.now()-tournament.startedAt)/1000,reward=Math.max(250,Math.round(1100-seconds*8));
      credits+=reward;playerXP+=180;tournament.best=tournament.best?Math.min(tournament.best,seconds):seconds;tournament.active=false;
      worldEventMessage="NIGHT RUN COMPLETE · "+seconds.toFixed(1)+"s";showToast("NIGHT RUN COMPLETE — $"+reward+" · "+seconds.toFixed(1)+"s");saveGame();renderContractHUD();
    }else{worldEventMessage="NIGHT RUN · CHECKPOINT "+(tournament.checkpoint+1)+"/"+tournament.route.length;showToast("CHECKPOINT "+tournament.checkpoint+"/"+tournament.route.length);}
  }
  function reportCrimeAt(x,y,reason){
    const footWitness=policeUnits.find(cop=>cop.health>0&&Math.hypot(cop.x-x,cop.y-y)<250&&lineOfSight(cop.x,cop.y,x,y));
    const cruiserWitness=policeVehicles.find(car=>car.health>0&&Math.hypot(car.x-x,car.y-y)<330&&lineOfSight(car.x,car.y,x,y));
    if(!footWitness&&!cruiserWitness)return false;
    const now=Date.now();
    if(wantedLevel===0){wantedLevel=1;showToast("CRIME WITNESSED — POLICE ARE RESPONDING");}
    else if(now-lastCrimeReportAt>5000)wantedLevel=Math.min(5,wantedLevel+1);
    lastCrimeReportAt=now;
    policeHeat=0;lostSightTimer=0;wantedState="pursuit";lastKnownPlayer={x:player.x,y:player.y};
    activatePoliceResponse(footWitness,cruiserWitness);
    worldEventMessage="POLICE RESPONSE · "+reason;
    return true;
  }
  function makePoliceFootRoute(x,y){
    // Patrol the four sidewalk corners around the current city block.
    // Keeping every goal on the sidewalk grid prevents diagonal wandering through parcels.
    const bx=clamp(Math.floor(x/WORLD.block)*WORLD.block,0,WORLD.w-WORLD.block);
    const by=clamp(Math.floor(y/WORLD.block)*WORLD.block,0,WORLD.h-WORLD.block);
    return [
      {x:bx+55,y:by+55},{x:bx+WORLD.block-55,y:by+55},
      {x:bx+WORLD.block-55,y:by+WORLD.block-55},{x:bx+55,y:by+WORLD.block-55}
    ].map(p=>nearestOpenGround(p.x,p.y,13));
  }
  function makePoliceSearchRoute(x,y){
    // Search teams sweep a wider six-point perimeter around the last confirmed sighting.
    const offsets=[[-165,-85],[0,-210],[165,-85],[165,105],[0,215],[-165,105]];
    return offsets.map(([dx,dy])=>nearestOpenGround(clamp(x+dx,30,WORLD.w-30),clamp(y+dy,30,WORLD.h-30),13));
  }
  function smoothPolicePath(cop){
    const path=cop.navPath||[];
    if(path.length<3)return path;
    const clear=(a,b)=>{
      const d=Math.hypot(b.x-a.x,b.y-a.y),steps=Math.ceil(d/12);
      for(let i=1;i<steps;i++){
        const t=i/steps;
        if(!openGround(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,cop.r||13))return false;
      }
      return true;
    };
    const points=[{x:cop.x,y:cop.y},...path],smoothed=[];
    let i=0;
    while(i<points.length-1){
      let far=i+1;
      for(let j=points.length-1;j>i+1;j--){
        if(clear(points[i],points[j])){far=j;break;}
      }
      smoothed.push(points[far]);i=far;
    }
    cop.navPath=smoothed;cop.navIndex=0;
    return smoothed;
  }
  function setPoliceNavigation(cop,x,y){
    // Delegate once to the shared A* navigator, then smooth its returned path.
    const ok=setEnemyNavigation(cop,x,y);
    if(ok)smoothPolicePath(cop);
    return ok;
  }
  // Police cruisers use a road-only pursuit graph. The city grid has 300-unit blocks
  // and 92-unit roads; cruisers stay inside the central 44-unit road corridors.
  function policeCruiserBlocked(car,x,y){
    if(x<24||y<24||x>WORLD.w-24||y>WORLD.h-24)return true;
    if(buildings.some(b=>window.ChaosGeometry.circleRect(x,y,24,b))||inCarnivalGrounds(x,y,24))return true;
    if(vehicles.some(v=>v.health>0&&Math.hypot(v.x-x,v.y-y)<52))return true;
    if(cityTraffic.some(v=>Math.hypot(v.x-x,v.y-y)<(v.emergencyYielding?30:48)))return true;
    if(policeVehicles.some(v=>v!==car&&v.health>0&&Math.hypot(v.x-x,v.y-y)<52))return true;
    return false;
  }
  function policeRoadPoint(x,y){
    const vx=Math.round(x/WORLD.block)*WORLD.block;
    const hy=Math.round(y/WORLD.block)*WORLD.block;
    const vertical={x:clamp(vx,0,WORLD.w),y:clamp(y,0,WORLD.h)};
    const horizontal={x:clamp(x,0,WORLD.w),y:clamp(hy,0,WORLD.h)};
    return Math.abs(x-vx)<=Math.abs(y-hy)?vertical:horizontal;
  }
  function policeRoadSegmentClear(a,b,radius=26){
    const distance=Math.hypot(b.x-a.x,b.y-a.y),steps=Math.ceil(distance/12);
    for(let i=0;i<=steps;i++){
      const t=steps?i/steps:0,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
      if(buildings.some(building=>window.ChaosGeometry.circleRect(x,y,radius,building))||inCarnivalGrounds(x,y,radius))return false;
    }
    return true;
  }
  function buildPoliceRoadPath(start,goal){
    const maxX=Math.round(WORLD.w/WORLD.block),maxY=Math.round(WORLD.h/WORLD.block);
    // The perimeter grid nodes are outside the drivable center of the map.
    // Keep both route endpoints on interior intersections so responders never
    // chase a mathematically valid but physically unreachable boundary node.
    start={x:clamp(start.x,1,maxX-1),y:clamp(start.y,1,maxY-1)};
    goal={x:clamp(goal.x,1,maxX-1),y:clamp(goal.y,1,maxY-1)};
    const key=(x,y)=>x+":"+y,startKey=key(start.x,start.y),goalKey=key(goal.x,goal.y);
    const queue=[{x:start.x,y:start.y}],previous=new Map([[startKey,null]]);
    const directions=[[1,0],[-1,0],[0,1],[0,-1]];
    for(let cursor=0;cursor<queue.length;cursor++){
      const current=queue[cursor],currentKey=key(current.x,current.y);
      if(currentKey===goalKey)break;
      directions.forEach(([dx,dy])=>{
        const x=current.x+dx,y=current.y+dy,nextKey=key(x,y);
        if(x<1||y<1||x>=maxX||y>=maxY||previous.has(nextKey))return;
        // Cruisers may cross the railway on a perpendicular street, but never
        // route east-west along the dedicated track row.
        if(dy===0&&isRailTrackRoad(false,current.y))return;
        const next={x:x*WORLD.block,y:y*WORLD.block};
        const from={x:current.x*WORLD.block,y:current.y*WORLD.block};
        if(!policeRoadSegmentClear(from,next,26))return;
        previous.set(nextKey,currentKey);queue.push({x,y});
      });
    }
    if(!previous.has(goalKey))return null;
    const path=[];let cursor=goalKey;
    while(cursor){const [x,y]=cursor.split(":").map(Number);path.push({x:x*WORLD.block,y:y*WORLD.block});cursor=previous.get(cursor);}
    return path.reverse();
  }
  function buildPoliceRoadRoute(car,target){
    const start={x:car.x,y:car.y};
    const maxX=Math.round(WORLD.w/WORLD.block),maxY=Math.round(WORLD.h/WORLD.block);
    const targetIntersection={x:clamp(Math.round(target.x/WORLD.block),1,maxX-1),
      y:clamp(Math.round(target.y/WORLD.block),1,maxY-1)};
    const startOptions=[
      {x:clamp(Math.round(car.x/WORLD.block),1,maxX-1)*WORLD.block,y:car.y},
      {x:car.x,y:clamp(Math.round(car.y/WORLD.block),1,maxY-1)*WORLD.block}
    ].sort((a,b)=>Math.hypot(a.x-target.x,a.y-target.y)-Math.hypot(b.x-target.x,b.y-target.y));
    // Try the connector closest to the destination first. The second axis is a
    // fallback only when the first road graph cannot produce a clear route.
    for(const connector of startOptions){
      if(!policeRoadSegmentClear(start,connector,26))continue;
      const startIntersection={x:clamp(Math.round(connector.x/WORLD.block),1,maxX-1),
        y:clamp(Math.round(connector.y/WORLD.block),1,maxY-1)};
      const roadPath=buildPoliceRoadPath(startIntersection,targetIntersection);
      if(!roadPath)continue;
      const points=[start,connector,...roadPath,target];
      const clean=[];
      points.forEach(point=>{const p={x:clamp(point.x,0,WORLD.w),y:clamp(point.y,0,WORLD.h)},last=clean[clean.length-1];if(!last||Math.hypot(p.x-last.x,p.y-last.y)>3)clean.push(p);});
      if(!clean.slice(1).every((point,index)=>policeRoadSegmentClear(clean[index],point,26)))continue;
      return clean;
    }
    return [start];
  }
  function policeRoadTarget(x,y){
    // Never route a responder to the outer world boundary: cruiser collision
    // clearance intentionally keeps vehicles inside the playable map.
    const maxX=Math.round(WORLD.w/WORLD.block),maxY=Math.round(WORLD.h/WORLD.block);
    const vx=clamp(Math.round(x/WORLD.block),1,maxX-1)*WORLD.block;
    const hy=clamp(Math.round(y/WORLD.block),1,maxY-1)*WORLD.block;
    const vertical={x:vx,y:clamp(y,WORLD.block,WORLD.h-WORLD.block)};
    const horizontal={x:clamp(x,WORLD.block,WORLD.w-WORLD.block),y:hy};
    if(Math.abs(hy-1500)<1)return vertical;
    return Math.hypot(vertical.x-x,vertical.y-y)<=Math.hypot(horizontal.x-x,horizontal.y-y)?vertical:horizontal;
  }
  function movePoliceCruiser(car,target,speed,dt){
    const roadTarget=policeRoadTarget(target.x,target.y);
    const targetShift=!Number.isFinite(car.roadRouteTargetX)||
      Math.hypot(roadTarget.x-car.roadRouteTargetX,roadTarget.y-car.roadRouteTargetY)>72;
    const routeMissing=!car.roadRoute||!car.roadRoute.length;
    const routeFinished=!car.roadRoute||car.roadRouteIndex>=car.roadRoute.length;
    car.roadRouteTimer=Math.max(0,(car.roadRouteTimer||0)-dt);
    // Missing routes also respect the timer: simultaneous dispatches must not
    // launch several full road-graph searches in the same animation frame.
    if((routeMissing||((targetShift||routeFinished||car.roadStuckTime>.35)&&car.roadRouteTimer<=0))&&car.roadRouteTimer<=0){
      car.roadRoute=buildPoliceRoadRoute(car,roadTarget);
      car.roadRouteIndex=1;
      car.roadRouteTargetX=roadTarget.x;car.roadRouteTargetY=roadTarget.y;
      car.roadRouteTimer=.45;car.roadStuckTime=0;
    }
    if(routeMissing&&(!car.roadRoute||!car.roadRoute.length))return false;
    let waypoint=car.roadRoute?.[car.roadRouteIndex];
    while(waypoint&&Math.hypot(waypoint.x-car.x,waypoint.y-car.y)<13){
      car.roadRouteIndex++;waypoint=car.roadRoute[car.roadRouteIndex];
    }
    if(!waypoint)return false;
    const dx=waypoint.x-car.x,dy=waypoint.y-car.y;
    const horizontal=Math.abs(dx)>=Math.abs(dy);
    const distance=horizontal?Math.abs(dx):Math.abs(dy);
    const direction=horizontal?Math.sign(dx):Math.sign(dy);
    if(distance<.5){car.roadRouteIndex++;return false;}
    const desired=horizontal?(direction>=0?0:Math.PI):(direction>=0?Math.PI/2:-Math.PI/2);
    if(!Number.isFinite(car.roadHeading))car.roadHeading=Number.isFinite(car.angle)?car.angle:desired;
    const delta=Math.atan2(Math.sin(desired-car.roadHeading),Math.cos(desired-car.roadHeading));
    car.roadHeading+=clamp(delta,-5.2*dt,5.2*dt);
    car.angle=car.roadHeading;
    // Translation stays axis-aligned with the road segment. Steering animation
    // can turn smoothly, but the vehicle never cuts a diagonal across a block.
    const step=Math.min(distance,speed*dt);
    const nx=car.x+(horizontal?direction*step:0);
    const ny=car.y+(horizontal?0:direction*step);
    const onRoad=Math.abs(nx-Math.round(nx/WORLD.block)*WORLD.block)<=42||
      Math.abs(ny-Math.round(ny/WORLD.block)*WORLD.block)<=42;
    const clearRoadAccess=car.roadRouteIndex===1&&
      !onRoad&&policeRoadSegmentClear({x:car.x,y:car.y},waypoint,26);
    if((onRoad||clearRoadAccess)&&!policeCruiserBlocked(car,nx,ny)){
      car.x=nx;car.y=ny;car.roadStuckTime=0;
      if(distance<=step+1)car.roadRouteIndex++;
      return true;
    }
    car.roadStuckTime=(car.roadStuckTime||0)+dt;
    if(car.roadStuckTime>.35)car.roadRouteTimer=0;
    return false;
  }
  function policeClearRunover(car,target){
    const d=Math.hypot(target.x-car.x,target.y-car.y);
    return d<64&&lineOfSight(car.x,car.y,target.x,target.y);
  }
  const wantedCooldownSeconds=[0,30,45,60,75,90];
  let roadRouteDispatchSequence=0;
  let policeVisionCacheUntil=0,policeVisionCache=false;
  function policeCanSeePlayer(){
    const now=performance.now();
    if(now<policeVisionCacheUntil)return policeVisionCache;
    const foot=policeUnits.some(cop=>{if(cop.health<=0||!cop.responding)return false;const dx=player.x-cop.x,dy=player.y-cop.y,d=Math.hypot(dx,dy);const facing=Number.isFinite(cop.facing)?cop.facing:Math.atan2(dy,dx);const diff=Math.atan2(Math.sin(Math.atan2(dy,dx)-facing),Math.cos(Math.atan2(dy,dx)-facing));return d<285&&Math.abs(diff)<.78&&lineOfSight(cop.x,cop.y,player.x,player.y);});
    const cruiser=policeVehicles.some(car=>{if(car.health<=0||!car.responding)return false;const dx=player.x-car.x,dy=player.y-car.y,d=Math.hypot(dx,dy);const diff=Math.atan2(Math.sin(Math.atan2(dy,dx)-car.angle),Math.cos(Math.atan2(dy,dx)-car.angle));return d<430&&Math.abs(diff)<.92&&lineOfSight(car.x,car.y,player.x,player.y);});
    policeVisionCache=foot||cruiser;policeVisionCacheUntil=now+110;
    return policeVisionCache;
  }
  function beginPoliceSearch(){
    // Preserve the last position actually seen; never let search AI track the hidden player's live coordinates.
    wantedState="search";policeHeat=0;lostSightTimer=0;
    policeUnits.forEach((cop,index)=>{if(cop.responding&&cop.health>0){cop.searchCenterX=lastKnownPlayer.x;cop.searchCenterY=lastKnownPlayer.y;cop.route=makePoliceSearchRoute(lastKnownPlayer.x,lastKnownPlayer.y);cop.routeIndex=index%cop.route.length;cop.navPath=[];cop.navIndex=0;cop.navTimer=0;}});
    policeVehicles.forEach((car,index)=>{if(car.health>0&&car.responding){car.searchCenterX=lastKnownPlayer.x;car.searchCenterY=lastKnownPlayer.y;car.searchRoute=makePoliceSearchRoute(lastKnownPlayer.x,lastKnownPlayer.y);car.searchRouteIndex=index%car.searchRoute.length;car.roadRoute=null;car.roadRouteIndex=0;car.roadRouteTimer=0;}});
    showToast("POLICE LOST VISUAL — SEARCHING LAST KNOWN AREA");
  }
  function releasePoliceToPatrol(){
    policeUnits.forEach(cop=>{cop.responding=false;cop.route=makePoliceFootRoute(cop.x,cop.y);cop.routeIndex=0;cop.navPath=[];cop.navIndex=0;cop.navTimer=0;cop.stuckTime=0;cop.walking=false;});
    policeVehicles.forEach(car=>{car.responding=false;delete car.searchRoute;delete car.roadRoute;car.roadRouteIndex=0;car.roadRouteTimer=0;});
  }
  function endPoliceSearch(){
    wantedLevel=0;policeHeat=0;lostSightTimer=0;wantedState="pursuit";
    releasePoliceToPatrol();
    showToast("POLICE CALLED OFF THE SEARCH — WANTED LEVEL CLEARED");
  }
  function startGangSkirmish(){
    const candidates=enemies.filter(e=>e.health>0&&e.state==="patrol"&&Math.hypot(e.x-player.x,e.y-player.y)>440);
    if(candidates.length<2)return false;
    for(let i=0;i<candidates.length;i++){
      const a=candidates[i];
      const b=candidates.find(other=>other!==a&&other.gangId!==a.gangId&&Math.hypot(other.x-a.x,other.y-a.y)<560);
      if(!b)continue;
      a.state="gangCombat";b.state="gangCombat";a.gangTargetId=b.id;b.gangTargetId=a.id;
      a.alert=b.alert=18;a.attackCooldown=b.attackCooldown=rand(.1,.8);
      worldEventMessage="GANG CLASH · "+gangFactions.find(f=>f.id===a.gangId)?.name+" VS "+gangFactions.find(f=>f.id===b.gangId)?.name;
      dispatchPoliceToIncident((a.x+b.x)/2,(a.y+b.y)/2,"GANG VIOLENCE");
      return true;
    }
    return false;
  }
  function engageGangFightAt(call,officer){
    if(!call||call.reason!=="GANG VIOLENCE"||call.gangIntervention)return false;
    call.gangIntervention=true;
    const members=enemies.filter(member=>member.health>0&&member.state==="gangCombat"&&Math.hypot(member.x-call.x,member.y-call.y)<=230).sort((a,b)=>Math.hypot(a.x-call.x,a.y-call.y)-Math.hypot(b.x-call.x,b.y-call.y)).slice(0,2);
    if(!members.length)return false;
    const responders=[];
    if(officer&&!policeVehicles.includes(officer))responders.push(officer);
    for(let i=responders.length;i<members.length;i++){
      const anchor=officer||members[i],p=nearestOpenGround(anchor.x+rand(-22,22),anchor.y+rand(-22,22),ACTOR_RADIUS);
      const cop={x:p.x,y:p.y,r:ACTOR_RADIUS,health:180,maxHealth:180,attack:0,responding:true,facing:Math.atan2(members[i].y-p.y,members[i].x-p.x),route:makePoliceFootRoute(p.x,p.y),routeIndex:0,navPath:[],navIndex:0,navTimer:0,gangTargetId:null};
      policeUnits.push(cop);responders.push(cop);
    }
    members.forEach((member,index)=>{
      const cop=responders[index]||responders[0];cop.gangTargetId=member.id;cop.responding=true;
      member.state="policeCombat";member.policeTarget=cop;member.gangTargetId=null;member.navPath=[];member.navIndex=0;member.navTimer=0;
    });
    worldEventMessage="POLICE ENGAGED · OFFICERS EXCHANGING FIRE WITH GANG MEMBERS";
    showToast("POLICE ENGAGED · GANG CLASH UNDER FIRE");
    return true;
  }
  function nearestEmergencyRoadSpawn(station){
    const origin={x:station.x+((station.w||0)/2),y:station.y+((station.h||0)/2)};
    const candidates=[];
    const add=(x,y)=>{
      if(!openGround(x,y,30))return;
      if(cityTraffic.some(v=>!v.offMap&&Math.hypot(v.x-x,v.y-y)<82))return;
      if(vehicles.some(v=>v.health>0&&Math.hypot(v.x-x,v.y-y)<78))return;
      if(emergencyVehicles.some(v=>Math.hypot(v.x-x,v.y-y)<78))return;
      candidates.push({point:{x,y},distance:Math.hypot(x-origin.x,y-origin.y)});
    };
    const offsets=[0,-48,48,-96,96,-144,144,-192,192,-240,240];
    for(let road=0;road<=Math.ceil(WORLD.w/WORLD.block);road++){
      const center=road*WORLD.block;
      for(const lane of [-17,17])for(const offset of offsets){
        const y=clamp(Math.round(origin.y/WORLD.block)*WORLD.block+offset,40,WORLD.h-40);
        add(center+lane,y);
      }
    }
    for(let road=0;road<=Math.ceil(WORLD.h/WORLD.block);road++){
      const center=road*WORLD.block;
      for(const lane of [-17,17])for(const offset of offsets){
        const x=clamp(Math.round(origin.x/WORLD.block)*WORLD.block+offset,40,WORLD.w-40);
        add(x,center+lane);
      }
    }
    candidates.sort((a,b)=>a.distance-b.distance);
    if(candidates.length)return candidates[0].point;
    return nearestOpenGround(clamp(origin.x+WORLD.road,35,WORLD.w-35),clamp(origin.y,35,WORLD.h-35),30);
  }
  function startCityIncident(type,x,y,source=null){
    if(!["fire","medical"].includes(type))return null;
    // Suppress duplicate structure-fire calls, but never merge separate patients
    // into one medical call: every injured civilian needs an assigned ambulance.
    const existing=cityIncidents.find(i=>i.type===type&&i.status!=="resolved"&&
      (type==="fire"?Math.hypot(i.x-x,i.y-y)<105:i.patient&&i.patient===source?.patient));
    if(existing)return existing;
    if(cityIncidents.filter(i=>i.status!=="resolved").length>=5)return null;
    const building=type==="fire"?(source?.building||buildings.find(b=>window.ChaosGeometry.circleRect(x,y,52,b))||null):null;
    const patient=type==="medical"?(source?.patient||null):null;
    if(type==="fire"&&building?.onFire)return null;
    const incident={id:nextCityIncidentId++,type,x,y,building,patient,gangCasualty:!!source?.gangCasualty,status:"dispatching",createdAt:cityClock,progress:0,unitId:null};
    if(building){
      building.onFire=true;building.fireStartedAt=cityClock;
      // Nearby pedestrians evacuate immediately instead of continuing their normal sidewalk loop.
      pedestrians.filter(p=>!p.dead&&!p.injured&&!p.evacuatingUntil&&Math.hypot(p.x-x,p.y-y)<190)
        .sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y)).slice(0,6).forEach(p=>{
          const angle=Math.atan2(p.y-y,p.x-x),distance=rand(105,165);
          const safe=nearestOpenGround(clamp(p.x+Math.cos(angle)*distance,35,WORLD.w-35),clamp(p.y+Math.sin(angle)*distance,35,WORLD.h-35),12);
          p.evacuatingUntil=cityClock+12;p.evacuationTarget=safe;p.walking=true;
        });
    }
    if(patient){patient.injured=true;patient.walking=false;patient.injuryUntil=cityClock+36;}
    cityIncidents.push(incident);
    const stationIds=type==="fire"?["fire-central","fire-east","fire-north","fire-west"]:["hospital","hospital-west","hospital-north"];
    const station=buildings.filter(b=>stationIds.includes(b.facilityId)).sort((a,b)=>Math.hypot(a.x+a.w/2-x,a.y+a.h/2-y)-Math.hypot(b.x+b.w/2-x,b.y+b.h/2-y))[0];
    const spawn=nearestEmergencyRoadSpawn(station||{x:x+WORLD.block,y:y+WORLD.block});
    const unit={id:nextEmergencyVehicleId++,type:type==="fire"?"fire":"medical",x:spawn.x,y:spawn.y,homeX:spawn.x,homeY:spawn.y,angle:0,health:100,incidentId:incident.id,responding:true,returning:false,roadRoute:null,roadRouteIndex:0,roadRouteTimer:(++roadRouteDispatchSequence%8)*.22,roadStuckTime:0,roadHeading:0};
    emergencyVehicles.push(unit);incident.unitId=unit.id;
    // Fire scenes receive a compact two-officer perimeter; medical calls get
    // one officer for traffic/crowd control. A shared cap prevents city-wide pileups.
    dispatchEmergencySceneSupport(x,y,type,incident.id);
    worldEventMessage=(type==="fire"?"STRUCTURE FIRE":"CIVILIAN INJURED")+" · "+(type==="fire"?"FIRE & RESCUE":"EMS")+" DISPATCHED";
    return incident;
  }
  function updateEmergencyServices(dt){
    for(let i=cityIncidents.length-1;i>=0;i--){
      const incident=cityIncidents[i];
      const unit=emergencyVehicles.find(v=>v.id===incident.unitId);
      if(!unit){incident.status="resolved";cityIncidents.splice(i,1);continue;}
      if(incident.status==="dispatching"){
        movePoliceCruiser(unit,{x:incident.x,y:incident.y},incident.type==="fire"?112:126,dt);
        // The nearest safe road lane can be up to half a city block from
        // a building or sidewalk patient; count that curbside approach as on scene.
        if(Math.hypot(unit.x-incident.x,unit.y-incident.y)<175){
          incident.status="on-scene";incident.progress=0;unit.responding=false;
          worldEventMessage=incident.type==="fire"?"FIRE CREW ON SCENE · EXTINGUISHING":"AMBULANCE ON SCENE · MEDICAL AID";
        }
      }else if(incident.status==="on-scene"){
        incident.progress+=dt;
        if(incident.type==="fire"&&incident.progress>=10){
          if(incident.building){incident.building.onFire=false;incident.building.fireStartedAt=0;}
          worldEventMessage="FIRE CONTAINED · FIRE & RESCUE CLEAR";
          incident.status="resolved";unit.returnAt=cityClock+4;
        }else if(incident.type==="medical"&&incident.progress>=6){
          if(incident.patient){incident.patient.injured=false;incident.patient.walking=true;incident.patient.injuryUntil=0;incident.patient.rescuedAt=cityClock;if(incident.gangCasualty){incident.patient.health=Math.max(1,Math.round(incident.patient.maxHealth*.35));incident.patient.state="patrol";incident.patient.alert=0;incident.patient.gangTargetId=null;incident.patient.navPath=[];incident.patient.navIndex=0;incident.patient.respawnAt=0;}if(incident.patient.cleanupAfterRescue){const patientIndex=pedestrians.indexOf(incident.patient);if(patientIndex>=0)pedestrians.splice(patientIndex,1);}}
          worldEventMessage="CIVILIAN STABILIZED · AMBULANCE CLEAR";
          incident.status="resolved";unit.returnAt=cityClock+4;
        }
      }else if(incident.status==="resolved"){
        if(cityClock>=(unit.returnAt||cityClock))unit.returning=true;
        if(unit.returning){
          const home={x:unit.homeX??unit.x,y:unit.homeY??unit.y};
          movePoliceCruiser(unit,home,92,dt);
          if(Math.hypot(unit.x-home.x,unit.y-home.y)<28){
            emergencyVehicles.splice(emergencyVehicles.indexOf(unit),1);cityIncidents.splice(i,1);
          }
        }
      }
    }
    emergencyVehicles.forEach(unit=>{
      if(!unit.responding)return;
      const incident=cityIncidents.find(v=>v.id===unit.incidentId);
      if(!incident)return;
      unit.angle=Math.atan2(incident.y-unit.y,incident.x-unit.x);
    });
    // Unattended fires are contained eventually, but only a dispatched crew can
    // clear the active incident and restore the building's safe state.
  }
  function startNaturalDisaster(type){
    if(activeNaturalDisaster||!["storm","earthquake"].includes(type))return false;
    const angle=rand(0,Math.PI*2),distance=rand(220,520);
    const epicenter=nearestOpenGround(clamp(player.x+Math.cos(angle)*distance,45,WORLD.w-45),clamp(player.y+Math.sin(angle)*distance,45,WORLD.h-45),20);
    const duration=type==="storm"?38:12;
    activeNaturalDisaster={type,x:epicenter.x,y:epicenter.y,startedAt:cityClock,endsAt:cityClock+duration,flashUntil:0,cracks:Array.from({length:9},(_,i)=>({angle:i*Math.PI*2/9+rand(-.18,.18),length:rand(34,92)}))};
    dispatchPoliceToIncident(epicenter.x,epicenter.y,"NATURAL DISASTER PERIMETER");
    if(type==="storm"){
      nextLightningAt=cityClock+5;
      worldEventMessage="SEVERE THUNDERSTORM · SEEK COVER";
      showToast("WEATHER ALERT · SEVERE THUNDERSTORM");
    }else{
      worldEventMessage="EARTHQUAKE · AFTERSHOCKS REPORTED";
      showToast("EMERGENCY ALERT · EARTHQUAKE");
      // One localized shock damages nearby parked traffic and can injure a small
      // number of civilians; each injury enters the regular EMS dispatch system.
      vehicles.filter(v=>v.health>0&&Math.hypot(v.x-epicenter.x,v.y-epicenter.y)<210).forEach(v=>damageVehicle(v,rand(12,24)));
      pedestrians.filter(p=>!p.dead&&!p.injured&&Math.hypot(p.x-epicenter.x,p.y-epicenter.y)<175)
        .sort((a,b)=>Math.hypot(a.x-epicenter.x,a.y-epicenter.y)-Math.hypot(b.x-epicenter.x,b.y-epicenter.y))
        .slice(0,2).forEach(p=>startCityIncident("medical",p.x,p.y,{patient:p}));
    }
    return true;
  }
  function updateNaturalDisasters(dt){
    if(!activeNaturalDisaster){
      if(cityClock>=nextNaturalDisasterAt){
        const type=Math.random()<.62?"storm":"earthquake";
        startNaturalDisaster(type);
      }
      return;
    }
    const disaster=activeNaturalDisaster;
    if(disaster.type==="storm"&&cityClock>=nextLightningAt){
      const candidates=buildings.filter(b=>!b.onFire&&!b.publicHome&&!b.publicDealership&&!b.gasStation);
      const target=candidates[Math.floor(Math.random()*candidates.length)];
      if(target){
        const x=target.x+target.w*.5,y=target.y+target.h*.5;
        disaster.lightningX=x;disaster.lightningY=y;disaster.flashUntil=cityClock+.22;
        const fireCall=startCityIncident("fire",x,y,{building:target});
        if(fireCall){fireCall.cause="lightning";fireCall.spreadAt=cityClock+7;worldEventMessage="LIGHTNING STRIKE · FIRE & RESCUE DISPATCHED";}
      }
      nextLightningAt=cityClock+rand(8,14);
    }
    if(disaster.type==="storm"){
      cityIncidents.filter(call=>call.type==="fire"&&call.status!=="resolved"&&call.cause==="lightning"&&cityClock>=(call.spreadAt||Infinity)).forEach(call=>{
        const source=call.building;if(!source)return;
        const candidates=buildings.filter(b=>!b.onFire&&Math.hypot((b.x+b.w/2)-(source.x+source.w/2),(b.y+b.h/2)-(source.y+source.h/2))<150&&!b.publicHome&&!b.publicDealership&&!b.gasStation);
        const target=candidates.sort((a,b)=>Math.hypot(a.x-source.x,a.y-source.y)-Math.hypot(b.x-source.x,b.y-source.y))[0];
        if(target){const spread=startCityIncident("fire",target.x+target.w/2,target.y+target.h/2,{building:target});if(spread){spread.cause="storm-spread";spread.spreadAt=cityClock+10;worldEventMessage="FIRE SPREADING THROUGH THE BLOCK · FIRE CREWS NEEDED";}}
        call.spreadAt=cityClock+11;
      });
    }
    if(disaster.type==="earthquake"&&!disaster.aftershockDone&&cityClock>=disaster.startedAt+6){
      disaster.aftershockDone=true;
      vehicles.filter(v=>v.health>0&&Math.hypot(v.x-disaster.x,v.y-disaster.y)<135).forEach(v=>damageVehicle(v,rand(6,13)));
      pedestrians.filter(p=>!p.dead&&!p.injured&&!p.evacuatingUntil&&Math.hypot(p.x-disaster.x,p.y-disaster.y)<115).slice(0,1).forEach(p=>startCityIncident("medical",p.x,p.y,{patient:p}));
      worldEventMessage="AFTERSHOCK · EMS & TRAFFIC DISRUPTION";
    }
    if(cityClock>=disaster.endsAt){
      worldEventMessage=disaster.type==="storm"?"THUNDERSTORM PASSED · ROADS CLEARING":"EARTHQUAKE RESPONSE COMPLETE";
      activeNaturalDisaster=null;
      nextNaturalDisasterAt=cityClock+rand(150,230);
      showToast("NATURAL DISASTER CLEAR · CITY SERVICES STANDING DOWN");
    }
  }
  function drawNaturalDisasterGround(){
    if(!activeNaturalDisaster)return;
    const d=activeNaturalDisaster;
    if(d.type==="earthquake"){
      ctx.save();ctx.translate(d.x,d.y);ctx.strokeStyle="#e7c9a088";ctx.lineWidth=2;ctx.shadowColor="#e6b94b";ctx.shadowBlur=5;
      d.cracks.forEach(crack=>{
        const a=crack.angle,len=crack.length;
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(a)*len*.42+5,Math.sin(a)*len*.42-3);ctx.lineTo(Math.cos(a)*len*.72-4,Math.sin(a)*len*.72+4);ctx.lineTo(Math.cos(a)*len,Math.sin(a)*len);ctx.stroke();
      });
      ctx.restore();
    }
    if(d.type==="storm"&&d.flashUntil>cityClock&&Number.isFinite(d.lightningX)){
      ctx.save();ctx.strokeStyle="#dff8ff";ctx.shadowColor="#9edfff";ctx.shadowBlur=26;ctx.lineWidth=4;
      ctx.beginPath();ctx.moveTo(d.lightningX-7,d.lightningY-150);ctx.lineTo(d.lightningX+8,d.lightningY-92);ctx.lineTo(d.lightningX-4,d.lightningY-55);ctx.lineTo(d.lightningX+5,d.lightningY);ctx.stroke();ctx.restore();
    }
  }
  function drawNaturalDisasterScreenEffects(){
    if(!activeNaturalDisaster||activeNaturalDisaster.type!=="storm")return;
    const flash=activeNaturalDisaster.flashUntil>cityClock;
    ctx.save();ctx.fillStyle=flash?"#dcefff30":"#101b2c24";ctx.fillRect(0,0,width,height);
    ctx.strokeStyle="#b9d9ef66";ctx.lineWidth=1;
    for(let i=0;i<72;i++){
      const x=(i*83+cityClock*310)%width,y=(i*47+cityClock*540)%height;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-7,y+17);ctx.stroke();
    }
    if(flash){ctx.fillStyle="#dcefff42";ctx.fillRect(0,0,width,height);}
    ctx.restore();
  }
  function dispatchPoliceToIncident(x,y,reason="CIVILIAN DISTURBANCE",sceneIncidentId=null){
    const candidates=[
      ...policeUnits.filter(unit=>unit.health>0&&!unit.incidentTarget&&!unit.responding).map(unit=>({unit,kind:"foot",distance:Math.hypot(unit.x-x,unit.y-y)})),
      ...policeVehicles.filter(unit=>unit.health>0&&!unit.incidentTarget&&!unit.responding).map(unit=>({unit,kind:"cruiser",distance:Math.hypot(unit.x-x,unit.y-y)*1.12}))
    ].sort((a,b)=>a.distance-b.distance);
    const selected=candidates[0];
    if(!selected)return null;
    const unit=selected.unit;
    const holdSeconds=reason==="NATURAL DISASTER PERIMETER"?14:
      reason==="FIRE SCENE"?12:reason==="MEDICAL SCENE"?9:5;
    unit.incidentTarget={x,y,reason,arriveAt:0,kind:selected.kind,holdSeconds,sceneIncidentId};
    unit.responding=true;
    if(selected.kind==="foot"){unit.navPath=[];unit.navIndex=0;unit.navTimer=0;}
    else{unit.roadRoute=null;unit.roadRouteIndex=0;unit.roadRouteTimer=(++roadRouteDispatchSequence%8)*.22;unit.roadStuckTime=0;}
    worldEventMessage=(selected.kind==="cruiser"?"CRUISER":"OFFICER")+" DISPATCHED · "+reason;
    return unit;
  }
  function dispatchEmergencySceneSupport(x,y,type,incidentId=null){
    const reason=type==="fire"?"FIRE SCENE":"MEDICAL SCENE";
    const activeSceneResponders=[...policeUnits,...policeVehicles]
      .filter(unit=>unit.health>0&&unit.incidentTarget&&
        (unit.incidentTarget.reason==="FIRE SCENE"||unit.incidentTarget.reason==="MEDICAL SCENE")).length;
    const citySceneCap=4,requested=type==="fire"?2:1;
    const available=Math.max(0,citySceneCap-activeSceneResponders);
    const count=Math.min(requested,available);
    const radius=type==="fire"?68:48;
    const dispatched=[];
    for(let i=0;i<count;i++){
      const angle=(i/count)*Math.PI*2+(type==="fire"?Math.PI/2:0);
      const unit=dispatchPoliceToIncident(x+Math.cos(angle)*radius,y+Math.sin(angle)*radius,reason,incidentId);
      if(unit)dispatched.push(unit);
    }
    return dispatched;
  }
  function startRoadRageEvent(){
    const candidates=cityTraffic.filter(v=>!v.roadRageUntil&&Math.abs(v.currentSpeed??v.speed??60)>12);
    let pair=null,best=Infinity;
    for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++){
      const a=candidates[i],b=candidates[j];
      if(a.vertical!==b.vertical||a.roadIndex!==b.roadIndex||a.dir===b.dir)continue;
      const d=Math.hypot(a.x-b.x,a.y-b.y);
      if(d<105||d>190||d>=best)continue;
      const midX=(a.x+b.x)/2,midY=(a.y+b.y)/2;
      if(Math.hypot(midX-player.x,midY-player.y)<240)continue;
      pair=[a,b];best=d;
    }
    if(!pair)return false;
    const midX=(pair[0].x+pair[1].x)/2,midY=(pair[0].y+pair[1].y)/2;
    const eventPoint=findExclusiveEventPoint(midX,midY,112,170,240,true);
    if(Math.hypot(eventPoint.x-midX,eventPoint.y-midY)>96){releaseEventPoint(eventPoint);return false;}
    const id=nextRoadRageId++,actors=pair.map((car,index)=>{
      const side=index===0?-1:1;
      const p=nearestOpenGround(eventPoint.x+side*27,eventPoint.y+(index?18:-18),CIVILIAN_RADIUS);
      const actor={x:p.x,y:p.y,route:null,targetIndex:0,speed:0,phase:id+index,walking:false,accessory:false,
        color:index?"#a84c3e":"#426b8b",skin:index?"#b98261":"#d3a07c",hair:index?"#201a19":"#b38b56",
        facing:Math.atan2(pair[1-index].y-p.y,pair[1-index].x-p.x),roadRageId:id,injured:false,dead:false,
        health:100,maxHealth:100,brawlCooldown:rand(.2,.8),hitFlash:0,brawlSwing:0};
      pedestrians.push(actor);return actor;
    });
    const event={id,cars:pair,actors,x:eventPoint.x,y:eventPoint.y,reservedPoint:eventPoint,
      startedAt:cityClock,phase:"argument",fightAt:cityClock+3,endsAt:cityClock+24,policeDispatched:false,medicalDispatched:false,casualty:null};
    pair.forEach(car=>{car.roadRageUntil=event.endsAt+1;car.currentSpeed=0;car.braking=true;});
    roadRageEvents.push(event);
    worldEventMessage="ROAD RAGE · DRIVERS CONFRONT EACH OTHER";
    return true;
  }
  function updateRoadRageEvents(dt){
    if(cityClock>=nextRoadRageAt){
      if(startRoadRageEvent())nextRoadRageAt=cityClock+rand(75,125);
      else nextRoadRageAt=cityClock+rand(18,30);
    }
    for(let i=roadRageEvents.length-1;i>=0;i--){
      const event=roadRageEvents[i];
      event.actors.forEach((actor,index)=>{
        const other=event.actors[1-index];
        actor.hitFlash=Math.max(0,(actor.hitFlash||0)-dt);
        actor.brawlSwing=Math.max(0,(actor.brawlSwing||0)-dt);
        if(!actor.injured&&!actor.dead)actor.facing=Math.atan2(other.y-actor.y,other.x-actor.x);
        actor.walking=event.phase==="fight"&&!actor.injured&&!actor.dead;
      });
      if(event.phase==="argument"&&cityClock>=event.fightAt){
        event.phase="fight";event.fightAt=cityClock;
        if(!event.policeDispatched){dispatchPoliceToIncident(event.x,event.y,"ROAD RAGE");event.policeDispatched=true;}
        worldEventMessage="ROAD RAGE ESCALATES · DRIVERS BRAWL · POLICE RESPONDING";
      }
      if(event.phase==="fight"&&!event.policeOnScene){
        const responders=[...policeUnits,...policeVehicles];
        const officerOnScene=responders.some(unit=>unit.health>0&&unit.incidentTarget?.reason==="ROAD RAGE"&&unit.incidentTarget.arriveAt>0);
        if(officerOnScene){
          event.phase="police";event.policeOnScene=true;event.endsAt=cityClock+6;
          event.actors.forEach(actor=>{
            if(actor.injured||actor.dead)return;
            const away=Math.atan2(actor.y-event.y,actor.x-event.x);
            actor.policeFleeTarget=nearestOpenGround(clamp(actor.x+Math.cos(away)*rand(105,145),30,WORLD.w-30),clamp(actor.y+Math.sin(away)*rand(105,145),30,WORLD.h-30),CIVILIAN_RADIUS);
            actor.policeFleeUntil=cityClock+5.5;
          });
          worldEventMessage="POLICE ON SCENE · ROAD RAGE BRAWL BROKEN UP";
        }
      }
      if(event.phase==="fight"){
        event.actors.forEach((actor,index)=>{
          if(actor.injured||actor.dead)return;
          actor.brawlCooldown=Math.max(0,(actor.brawlCooldown||0)-dt);
          const target=event.actors[1-index];
          if(target.injured||target.dead||actor.brawlCooldown>0||Math.hypot(target.x-actor.x,target.y-actor.y)>34)return;
          actor.brawlCooldown=rand(.82,1.12);actor.brawlSwing=.24;
          target.health=Math.max(0,(target.health??100)-rand(15,22));target.hitFlash=.2;
          if(target.health<=0){
            const rescue=startCityIncident("medical",target.x,target.y,{patient:target});
            if(rescue){
              target.injured=true;target.walking=false;target.injuryUntil=cityClock+36;
              event.casualty=target;event.medicalDispatched=true;event.phase="casualty";event.endsAt=cityClock+8;
              worldEventMessage="ROAD RAGE VICTIM DOWN · EMS DISPATCHED";
            }else target.health=1;
          }
        });
      }
      if(cityClock>=event.endsAt){
        event.cars.forEach(car=>{car.roadRageUntil=0;car.braking=false;car.currentSpeed=0;});
        event.actors.forEach(actor=>{const awaitingEMS=cityIncidents.some(incident=>incident.patient===actor&&incident.status!=="resolved");if(awaitingEMS){actor.cleanupAfterRescue=true;return;}const index=pedestrians.indexOf(actor);if(index>=0)pedestrians.splice(index,1);});
        releaseEventPoint(event.reservedPoint);
        roadRageEvents.splice(i,1);
        worldEventMessage="ROAD RAGE CLEARED · TRAFFIC FLOW RESTORED";
      }
    }
  }
  function startTrafficAccident(){
    if(trafficAccidents.length>=1)return false;
    const candidates=cityTraffic.filter(car=>!car.offMap&&!car.accidentUntil&&!car.roadRageUntil&&
      (car.currentSpeed??car.cruiseSpeed??car.speed??0)>28&&Math.hypot(car.x-player.x,car.y-player.y)>340);
    if(!candidates.length)return false;
    const car=candidates[Math.floor(Math.random()*candidates.length)];
    const x=car.x,y=car.y,id=nextTrafficAccidentId++;
    const nearbyPedestrians=pedestrians.filter(p=>!p.dead&&!p.injured&&!p.evacuatingUntil&&!p.roadRageId&&
      Math.hypot(p.x-x,p.y-y)<86&&Math.hypot(p.x-player.x,p.y-player.y)>260);
    const patient=nearbyPedestrians.length?nearbyPedestrians.sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0]:null;
    car.accidentUntil=cityClock+12;car.currentSpeed=0;car.braking=true;
    const event={id,car,x,y,startedAt:cityClock,endsAt:cityClock+12,patient,medicalDispatched:false,policeDispatched:false};
    trafficAccidents.push(event);
    if(patient){
      const incident=startCityIncident("medical",patient.x,patient.y,{patient,reason:"TRAFFIC ACCIDENT"});
      if(incident){incident.cause="traffic-accident";event.medicalDispatched=true;}
    }
    dispatchPoliceToIncident(x,y,"TRAFFIC ACCIDENT");event.policeDispatched=true;
    pedestrians.filter(p=>p!==patient&&!p.dead&&!p.injured&&!p.evacuatingUntil&&Math.hypot(p.x-x,p.y-y)<118)
      .slice(0,4).forEach(p=>{
        const away=Math.atan2(p.y-y,p.x-x),distance=rand(78,125);
        p.evacuationTarget=nearestOpenGround(clamp(p.x+Math.cos(away)*distance,35,WORLD.w-35),
          clamp(p.y+Math.sin(away)*distance,35,WORLD.h-35),CIVILIAN_RADIUS);
        p.evacuatingUntil=cityClock+8;p.walking=true;
      });
    worldEventMessage=patient&&event.medicalDispatched?
      "TRAFFIC ACCIDENT · POLICE & AMBULANCE DISPATCHED":"TRAFFIC ACCIDENT · POLICE RESPONDING";
    return true;
  }
  function updateTrafficAccidents(){
    if(cityClock>=nextTrafficAccidentAt){
      if(startTrafficAccident())nextTrafficAccidentAt=cityClock+rand(185,270);
      else nextTrafficAccidentAt=cityClock+rand(28,42);
    }
    for(let i=trafficAccidents.length-1;i>=0;i--){
      const event=trafficAccidents[i];
      if(cityClock<event.endsAt)continue;
      if(event.car){event.car.accidentUntil=0;event.car.braking=false;event.car.currentSpeed=0;}
      trafficAccidents.splice(i,1);
      worldEventMessage="TRAFFIC ACCIDENT CLEARED · TRAFFIC FLOW RESTORED";
    }
  }
  function updateCivilianMedicalCalls(){
    if(cityClock<nextCivilianMedicalAt)return;
    // Rare, off-screen civilian emergencies add life to the city without
    // interrupting the player's immediate area or duplicating existing calls.
    const candidates=pedestrians.filter(p=>!p.dead&&!p.injured&&!p.evacuatingUntil&&!p.roadRageId&&
      Math.hypot(p.x-player.x,p.y-player.y)>260);
    if(!candidates.length){nextCivilianMedicalAt=cityClock+22;return;}
    const patient=candidates[Math.floor(Math.random()*candidates.length)];
    const incident=startCityIncident("medical",patient.x,patient.y,{patient,reason:"CIVILIAN MEDICAL EMERGENCY"});
    if(incident){
      incident.cause="civilian-emergency";
      worldEventMessage="CIVILIAN MEDICAL EMERGENCY · EMS DISPATCHED";
      nextCivilianMedicalAt=cityClock+rand(125,190);
    }else nextCivilianMedicalAt=cityClock+24;
  }
  function updateWorldSystems(dt){
    updateNaturalDisasters(dt);
    updateEmergencyServices(dt);
    updateCivilianMedicalCalls();
    updateTrafficAccidents();
    updateRoadRageEvents(dt);
    if(cityClock>=nextGangConflictAt){
      if(startGangSkirmish())nextGangConflictAt=cityClock+rand(42,72);
      else nextGangConflictAt=cityClock+12;
    }
    // Patrol officers are present in the city, but remain neutral until they witness a crime.
    if(!policeUnits.length){
      [[300,145],[900,445],[1500,745],[2100,1045],[600,1450]].forEach(([x,y])=>{
        const p=nearestOpenGround(x,y,18);policeUnits.push({x:p.x,y:p.y,r:ACTOR_RADIUS,health:180,maxHealth:180,attack:0,responding:false,route:makePoliceFootRoute(p.x,p.y),routeIndex:0});
      });
    }
    // Marked cruisers continuously patrol the street grid independently of foot patrols.
    if(!policeVehicles.length){
      policeVehicles.push({x:300,y:17,angle:Math.PI/2,vertical:true,dir:1,lane:17,speed:72,health:180,maxHealth:180,responding:false,attack:0});
      policeVehicles.push({x:1517,y:900,angle:0,vertical:false,dir:-1,lane:17,speed:66,health:180,maxHealth:180,responding:false,attack:0});
      policeVehicles.push({x:917,y:1200,angle:Math.PI,vertical:false,dir:1,lane:-17,speed:68,health:180,maxHealth:180,responding:false,attack:0});
    }
    if(wantedLevel>0){
      const visual=policeCanSeePlayer();
      if(visual){
        if(wantedState==="search"){wantedState="pursuit";policeHeat=0;lostSightTimer=0;showToast("POLICE REACQUIRED YOUR POSITION — PURSUIT RESUMED");}
        lastKnownPlayer={x:player.x,y:player.y};
        policeUnits.forEach(cop=>{if(cop.responding){cop.lastKnownX=player.x;cop.lastKnownY=player.y;}});
        policeVehicles.forEach(car=>{if(car.responding){car.lastKnownX=player.x;car.lastKnownY=player.y;}});
      }else if(wantedState==="pursuit"){
        lostSightTimer+=dt;if(lostSightTimer>=1.35)beginPoliceSearch();
      }else{
        policeHeat+=dt;if(policeHeat>=wantedCooldownSeconds[wantedLevel])endPoliceSearch();
      }
      if(wantedState==="pursuit"&&policeUnits.filter(cop=>cop.responding&&cop.health>0).length<4&&Math.random()<dt*.16){
        const p=nearestOpenGround(clamp(lastKnownPlayer.x+rand(-340,340),30,WORLD.w-30),clamp(lastKnownPlayer.y+rand(-340,340),30,WORLD.h-30),18);
        const backup={x:p.x,y:p.y,r:ACTOR_RADIUS,health:180,maxHealth:180,attack:0,responding:true,backup:true,facing:Math.atan2(lastKnownPlayer.y-p.y,lastKnownPlayer.x-p.x),lastKnownX:lastKnownPlayer.x,lastKnownY:lastKnownPlayer.y,route:makePoliceFootRoute(p.x,p.y),routeIndex:0,navPath:[],navIndex:0,navTimer:0};
        policeUnits.push(backup);
      }
    }
    policeUnits=policeUnits.filter(cop=>cop.health>0&&(cop.incidentTarget||!cop.responding||wantedState==="search"||Math.hypot(player.x-cop.x,player.y-cop.y)<560||policeHeat<12));
    policeVehicles.forEach(car=>{
      if(typeof car.health!=="number"){car.health=180;car.maxHealth=180;}
      if(car.health<=0)return;
      if(car.incidentTarget){
        const sceneCall=car.incidentTarget.reason==="FIRE SCENE"||car.incidentTarget.reason==="MEDICAL SCENE";
        const sceneIncident=sceneCall?cityIncidents.find(incident=>incident.id===car.incidentTarget.sceneIncidentId):null;
        if(sceneCall&&(!sceneIncident||sceneIncident.status==="resolved")){car.incidentTarget=null;car.responding=false;delete car.roadRoute;car.roadRouteIndex=0;car.roadRouteTimer=0;car.roadStuckTime=0;}
        if(car.incidentTarget){
        const call=car.incidentTarget,d=Math.hypot(call.x-car.x,call.y-car.y);
        if(d>128){
          movePoliceCruiser(car,call,118,dt);
        }else{
          car.angle=Math.atan2(call.y-car.y,call.x-car.x);
          if(!call.arriveAt)call.arriveAt=cityClock+(call.holdSeconds||5);
          engageGangFightAt(call,car);
          if(call.gangIntervention){car.incidentTarget=null;car.responding=false;delete car.roadRoute;car.roadRouteIndex=0;car.roadRouteTimer=0;car.roadStuckTime=0;return;}
          if(!sceneCall&&cityClock>=call.arriveAt){
            car.incidentTarget=null;car.responding=false;
            delete car.roadRoute;car.roadRouteIndex=0;car.roadRouteTimer=0;car.roadStuckTime=0;
          }
        }
        }
      }else if(wantedLevel>0&&car.responding){
        if(wantedState==="pursuit"){
          const target=activeVehicle?{x:activeVehicle.x,y:activeVehicle.y}:{x:player.x,y:player.y};
          const d=Math.hypot(target.x-car.x,target.y-car.y);
          const speed=activeVehicle?178:142;
          // Cruisers chase through the street grid instead of steering directly
          // through blocks. They only attempt a hit when the target is exposed.
          movePoliceCruiser(car,target,speed,dt);
          car.attack=Math.max(0,car.attack-dt);
          if(policeClearRunover(car,target)&&car.attack<=0){
            car.attack=1.5;if(activeVehicle)damageVehicle(activeVehicle,10);else damagePlayer(7);
          }
        }else{
          const route=car.searchRoute?.length?car.searchRoute:makePoliceSearchRoute(car.searchCenterX??lastKnownPlayer.x,car.searchCenterY??lastKnownPlayer.y);
          const index=(car.searchRouteIndex||0)%route.length,target=route[index];
          if(Math.hypot(target.x-car.x,target.y-car.y)<58){car.searchRouteIndex=(index+1)%route.length;car.roadRoute=null;car.roadRouteIndex=0;car.roadRouteTimer=0;}
          else movePoliceCruiser(car,target,82,dt);
        }
      }else{
        const axis=car.vertical?"y":"x",limit=car.vertical?WORLD.h:WORLD.w;
        const step=car.dir*car.speed*dt;
        const nx=car.x+(car.vertical?0:step),ny=car.y+(car.vertical?step:0);
        if(!policeCruiserBlocked(car,nx,ny)){
          car[axis]+=step;
          if(car[axis]< -30||car[axis]>limit+30){
            const spawn=car[axis]<0?limit+25:-25;
            const sx=car.vertical?car.x:spawn,sy=car.vertical?spawn:car.y;
            if(!policeCruiserBlocked(car,sx,sy))car[axis]=spawn;
            else car[axis]=car[axis]<0?-29:limit+29;
          }
        }
        car.angle=car.vertical?(car.dir>0?Math.PI/2:-Math.PI/2):(car.dir>0?0:Math.PI);
      }
    });
    policeUnits.forEach((cop,officerIndex)=>{
      cop.walking=false;
      // Stagger the first expensive navigation request when patrol officers join
      // an incident or pursuit. Reset the flag while patrolling so a later call
      // receives a fresh phase instead of every officer pathfinding together.
      if(!cop.responding)cop.policeNavStaggered=false;
      else if(!cop.policeNavStaggered){
        cop.navTimer=Math.max(cop.navTimer||0,.06+(officerIndex%12)*.09);
        cop.policeNavStaggered=true;
      }
      if(!cop.route||cop.route.length<4){cop.route=makePoliceFootRoute(cop.x,cop.y);cop.routeIndex=0;}
      if(!cop.responding){
        cop.routeIndex=((cop.routeIndex||0)%cop.route.length+cop.route.length)%cop.route.length;
        const target=cop.route[cop.routeIndex];
        if(Math.hypot(target.x-cop.x,target.y-cop.y)<12){cop.routeIndex=(cop.routeIndex+1)%cop.route.length;cop.navPath=[];cop.navIndex=0;cop.navTimer=0;cop.stuckTime=0;return;}
        cop.navTimer=(cop.navTimer||0)-dt;
        const goalMoved=Math.hypot((cop.navGoalX??-9999)-target.x,(cop.navGoalY??-9999)-target.y)>18;
        if(cop.navTimer<=0||goalMoved||!cop.navPath||cop.navIndex>=cop.navPath.length)setPoliceNavigation(cop,target.x,target.y);
        const beforeX=cop.x,beforeY=cop.y;
        cop.walking=followPoliceNavigation(cop,dt,32);
        if(!cop.walking||Math.hypot(cop.x-beforeX,cop.y-beforeY)<.5){cop.stuckTime=(cop.stuckTime||0)+dt;cop.navTimer=0;if(cop.stuckTime>.8){cop.route=makePoliceFootRoute(cop.x,cop.y);cop.routeIndex=0;cop.navPath=[];cop.navIndex=0;cop.navTimer=0;cop.stuckTime=0;}}
        else cop.stuckTime=0;
        return;
      }
      if(cop.incidentTarget){
        const sceneCall=cop.incidentTarget.reason==="FIRE SCENE"||cop.incidentTarget.reason==="MEDICAL SCENE";
        const sceneIncident=sceneCall?cityIncidents.find(incident=>incident.id===cop.incidentTarget.sceneIncidentId):null;
        if(sceneCall&&(!sceneIncident||sceneIncident.status==="resolved")){cop.incidentTarget=null;cop.responding=false;cop.route=makePoliceFootRoute(cop.x,cop.y);cop.routeIndex=0;cop.navPath=[];cop.navIndex=0;cop.navTimer=0;cop.stuckTime=0;return;}
        const call=cop.incidentTarget,d=Math.hypot(call.x-cop.x,call.y-cop.y);
        if(d>24){cop.navTimer=(cop.navTimer||0)-dt;const moved=Math.hypot((cop.navGoalX??-9999)-call.x,(cop.navGoalY??-9999)-call.y)>18;
          if(cop.navTimer<=0&&(moved||!cop.navPath||cop.navIndex>=cop.navPath.length)){
            setPoliceNavigation(cop,call.x,call.y);
            cop.navTimer=.95+((officerIndex%8)*.11);
          }
          cop.walking=followPoliceNavigation(cop,dt,66);
        }else{cop.walking=false;cop.facing=Math.atan2(call.y-cop.y,call.x-cop.x);if(!call.arriveAt)call.arriveAt=cityClock+(call.holdSeconds||5);
          engageGangFightAt(call,cop);
          if(call.gangIntervention){cop.incidentTarget=null;cop.responding=true;cop.navPath=[];cop.navIndex=0;cop.navTimer=0;return;}
          if(!sceneCall&&cityClock>=call.arriveAt){cop.incidentTarget=null;cop.responding=false;cop.route=makePoliceFootRoute(cop.x,cop.y);cop.routeIndex=0;cop.navPath=[];cop.navIndex=0;cop.navTimer=0;}}
        return;
      }
      if(cop.gangTargetId){
        const target=enemies.find(enemy=>enemy.id===cop.gangTargetId&&enemy.health>0);
        if(!target){cop.gangTargetId=null;cop.responding=false;cop.route=makePoliceFootRoute(cop.x,cop.y);cop.routeIndex=0;cop.navPath=[];cop.navIndex=0;return;}
        const d=Math.hypot(target.x-cop.x,target.y-cop.y);cop.facing=Math.atan2(target.y-cop.y,target.x-cop.x);
        if(d>28){cop.navTimer=(cop.navTimer||0)-dt;if(cop.navTimer<=0||!cop.navPath||cop.navIndex>=cop.navPath.length)setPoliceNavigation(cop,target.x,target.y);cop.walking=followPoliceNavigation(cop,dt,72);}
        else{cop.walking=false;cop.attack=Math.max(0,(cop.attack||0)-dt);if(cop.attack<=0){cop.attack=1.05;target.health=Math.max(0,target.health-18);target.hitFlash=.16;if(target.health<=0){const rescue=startCityIncident("medical",target.x,target.y,{patient:target,gangCasualty:true});target.respawnAt=rescue?0:performance.now()+90000;target.state="down";target.policeTarget=null;cop.gangTargetId=null;}}}
        return;
      }
      if(!wantedLevel)return;
      if(wantedState==="search"){
        const route=cop.route;
        const target=route[cop.routeIndex||0];
        if(!target)return;
        if(Math.hypot(target.x-cop.x,target.y-cop.y)<12){cop.routeIndex=((cop.routeIndex||0)+1)%route.length;cop.navPath=[];cop.navIndex=0;cop.navTimer=0;cop.stuckTime=0;return;}
        cop.navTimer=(cop.navTimer||0)-dt;
        const goalMoved=Math.hypot((cop.navGoalX??-9999)-target.x,(cop.navGoalY??-9999)-target.y)>18;
        if(cop.navTimer<=0&&(goalMoved||!cop.navPath||cop.navIndex>=cop.navPath.length)){
          setPoliceNavigation(cop,target.x,target.y);
          cop.navTimer=.9+((officerIndex%8)*.11);
        }
        cop.walking=followPoliceNavigation(cop,dt,43);
        return;
      }
      const target=activeVehicle?{x:activeVehicle.x,y:activeVehicle.y}:{x:player.x,y:player.y};
      const d=Math.hypot(target.x-cop.x,target.y-cop.y);
      const reach=(activeVehicle?30:(player.r||ACTOR_RADIUS))+(cop.r||ACTOR_RADIUS)+8;
      cop.navTimer=(cop.navTimer||0)-dt;
      const goalMoved=Math.hypot((cop.navGoalX??-9999)-target.x,(cop.navGoalY??-9999)-target.y)>150;
      if(d>reach){
        // Keep pursuit A* work staggered and bounded. A moving target must not
        // force every officer to rebuild a path on the same render frame.
        if(cop.navTimer<=0&&(goalMoved||!cop.navPath||cop.navIndex>=cop.navPath.length)){
          setPoliceNavigation(cop,target.x,target.y);
          cop.navTimer=1.15+((officerIndex%8)*.13);
        }
        cop.walking=followPoliceNavigation(cop,dt,activeVehicle?150:105);
      }else{
        cop.navPath=[];cop.navIndex=0;
        cop.facing=Math.atan2(target.y-cop.y,target.x-cop.x);
      }
      cop.attack=Math.max(0,cop.attack-dt);
      if(d<=reach&&lineOfSight(cop.x,cop.y,target.x,target.y)&&cop.attack<=0){
        cop.attack=1.2;
        if(activeVehicle)damageVehicle(activeVehicle,7);else damagePlayer(5);
      }
    });
    if(!encounter&&Date.now()>nextEncounterAt&&Math.hypot(player.x,player.y)>180){nextEncounterAt=Date.now()+rand(42000,78000);spawnStreetEncounter();}
    if(encounter&&Date.now()>encounter.expiresAt){releaseEventPoint(encounter);encounter=null;worldEventMessage="STREET ENCOUNTER EXPIRED";}
    if(tournament.active){
      const elapsed=Date.now()-tournament.startedAt;
      const p=tournament.route[tournament.checkpoint];
      if(!activeVehicle&&elapsed>20000){tournament.active=false;worldEventMessage="NIGHT RUN CANCELLED";showToast("RACE CANCELLED — GET INTO A VEHICLE");}
      else if(activeVehicle&&Math.hypot(player.x-p.x,player.y-p.y)<48)advanceTournament();
      if(tournament.active&&elapsed>180000){tournament.active=false;worldEventMessage="NIGHT RUN FAILED";showToast("RACE FAILED — TIME LIMIT EXCEEDED");}
    }
    const status=document.getElementById("world-event-status");if(status)status.textContent=(wantedLevel?"WANTED "+wantedLevel+"/5 · "+(wantedState==="search"?"SEARCH "+Math.floor(policeHeat)+"/"+wantedCooldownSeconds[wantedLevel]+"s · ":"PURSUIT · "):"")+worldEventMessage;
  }
  function drawTerritories(){
    territories.forEach(t=>{ctx.save();ctx.strokeStyle=t.color+"55";ctx.fillStyle=t.color+"0a";ctx.lineWidth=3;ctx.setLineDash([16,14]);ctx.strokeRect(t.x+8,t.y+8,t.w-16,t.h-16);ctx.setLineDash([]);ctx.fillStyle=t.color;ctx.font="900 13px Inter";ctx.textAlign="left";ctx.shadowColor=t.color;ctx.shadowBlur=10;ctx.fillText(t.gang+" · "+Math.round(t.control)+"% CONTROL",t.x+34,t.y+WORLD.road/2+30);ctx.restore();});
  }
  function drawBuildingInterior(){
    const b=interiorBuilding;if(!b)return;
    ctx.fillStyle="#080b12";ctx.fillRect(0,0,width,height);
    const roomW=Math.min(width*.78,760),roomH=Math.min(height*.68,480),x=(width-roomW)/2,y=(height-roomH)/2;
    const wall=b.type==="industrial"?"#35302b":b.type==="glass"?"#1c3540":b.type==="shop"?"#26382f":b.type==="club"||b.type==="stripClub"?"#38213b":"#302b3b";
    ctx.fillStyle=wall;ctx.fillRect(x,y,roomW,roomH);
    ctx.fillStyle="#111722";ctx.fillRect(x+12,y+12,roomW-24,roomH-24);
    ctx.fillStyle="#202a36";ctx.fillRect(x+22,y+22,roomW-44,roomH-44);
    ctx.strokeStyle=b.neon||"#39d353";ctx.lineWidth=4;ctx.strokeRect(x+12,y+12,roomW-24,roomH-24);
    ctx.fillStyle="#0a1018";ctx.fillRect(x+roomW*.12,y+roomH*.22,roomW*.28,roomH*.22);
    ctx.strokeStyle="#71869b";ctx.lineWidth=3;ctx.strokeRect(x+roomW*.12,y+roomH*.22,roomW*.28,roomH*.22);
    ctx.fillStyle=b.neon||"#39d353";ctx.globalAlpha=.8;ctx.fillRect(x+roomW*.55,y+roomH*.25,roomW*.3,8);ctx.globalAlpha=1;
    ctx.fillStyle="#151d29";ctx.fillRect(x+roomW*.18,y+roomH*.66,roomW*.64,roomH*.1);
    ctx.fillStyle="#384454";ctx.fillRect(x+roomW*.2,y+roomH*.64,roomW*.6,roomH*.04);
    ctx.fillStyle="#dce6ef";ctx.font="900 18px Inter, sans-serif";ctx.textAlign="center";ctx.fillText(b.label,x+roomW/2,y+roomH*.16);
    ctx.fillStyle="#9caebe";ctx.font="12px Inter, sans-serif";ctx.fillText("OPEN TO THE PUBLIC · NO KEY REQUIRED",x+roomW/2,y+roomH*.9);
    if(b.type==="stripClub"){
      // Stylized, fully clothed stage performers: nightlife atmosphere without explicit content.
      const stageX=x+roomW*.5,stageY=y+roomH*.55;
      ctx.fillStyle="#17101f";ctx.fillRect(x+roomW*.18,stageY-12,roomW*.64,roomH*.22);
      ctx.fillStyle="#ff4fa5";ctx.globalAlpha=.28;ctx.fillRect(x+roomW*.18,stageY-12,roomW*.64,roomH*.22);ctx.globalAlpha=1;
      for(let i=0;i<3;i++){
        const px=x+roomW*(.34+i*.16),py=stageY+roomH*.035;
        ctx.fillStyle="#f5c8ad";ctx.beginPath();ctx.arc(px,py-22,7,0,Math.PI*2);ctx.fill();
        ctx.fillStyle=i===1?"#8d55c7":"#29364d";ctx.fillRect(px-8,py-14,16,25);
        ctx.strokeStyle="#d6a2b5";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(px-5,py+10);ctx.lineTo(px-7,py+23);ctx.moveTo(px+5,py+10);ctx.lineTo(px+7,py+23);ctx.stroke();
        ctx.strokeStyle="#f5c8ad";ctx.beginPath();ctx.moveTo(px-7,py-8);ctx.lineTo(px-15,py+2);ctx.moveTo(px+7,py-8);ctx.lineTo(px+15,py+2);ctx.stroke();
      }
      ctx.fillStyle="#ff9acb";ctx.font="900 10px Inter, sans-serif";ctx.fillText("LIVE STAGE",stageX,stageY+roomH*.19);
    }
    ctx.fillStyle="#fff";ctx.font="bold 14px Inter, sans-serif";ctx.fillText("PRESS E / INTERACT TO EXIT",width/2,height-24);
  }
  function drawHomeInterior(){
    const home=interiorHome;if(!home)return;ctx.fillStyle="#080b12";ctx.fillRect(0,0,width,height);
    const pad=Math.min(28,width*.055),x=pad,y=pad+12,w=width-pad*2,h=height-pad*2-24;
    ctx.fillStyle="#252936";ctx.fillRect(x,y,w,h);ctx.fillStyle="#d7c7ae";ctx.fillRect(x+18,y+18,w-36,h-36);ctx.strokeStyle="#7e6d5d";ctx.lineWidth=5;ctx.strokeRect(x+8,y+8,w-16,h-16);
    ctx.fillStyle="#394452";ctx.fillRect(x+30,y+65,w*.34,h*.30);ctx.fillStyle="#62778a";ctx.fillRect(x+36,y+71,w*.34-12,h*.30-12);
    ctx.fillStyle="#3c3344";ctx.beginPath();ctx.roundRect(x+42,y+h*.48,w*.37,h*.19,12);ctx.fill();ctx.fillStyle="#76617d";ctx.fillRect(x+52,y+h*.51,w*.34,h*.10);ctx.fillStyle="#6b523d";ctx.fillRect(x+w*.39,y+h*.56,w*.19,h*.12);
    ctx.fillStyle="#39434b";ctx.fillRect(x+w*.62,y+h*.48,w*.27,h*.10);ctx.fillStyle="#d2d7dc";ctx.fillRect(x+w*.65,y+h*.50,w*.21,5);ctx.fillStyle="#313c4c";ctx.fillRect(x+w*.06,y+h*.75,w*.34,h*.15);ctx.fillStyle="#a6b6c5";ctx.fillRect(x+w*.08,y+h*.77,w*.30,h*.11);
    ctx.fillStyle="#f4d995";ctx.font="900 17px Inter";ctx.textAlign="center";ctx.fillText(home.name,width/2,y+30);ctx.fillStyle="#596777";ctx.font="bold 10px Inter";ctx.fillText(home.tier+" · OWNED SAFEHOUSE",width/2,y+48);
    ctx.fillStyle="#263240";ctx.fillRect(x+w*.04,y+h*.04,w*.22,25);ctx.fillStyle="#39d353";ctx.font="900 10px Inter";ctx.fillText("SECURE RESIDENCE",x+w*.15,y+h*.04+17);
    ctx.fillStyle="#f1e7d8";ctx.font="bold 12px Inter";ctx.fillText("YOU ARE SAFE — POLICE AND HOSTILES CANNOT ENTER",width/2,height-28);ctx.fillStyle="#b58bd5";ctx.font="10px Inter";ctx.fillText("PRESS E / INTERACT TO EXIT TO THE FRONT DOOR",width/2,height-12);
  }
  function drawGarageInterior(){
    ctx.fillStyle="#090b12";ctx.fillRect(0,0,width,height);
    const pad=Math.min(34,width*.06),x=pad,y=pad,w=width-pad*2,h=height-pad*2;
    ctx.fillStyle="#171d29";ctx.fillRect(x,y,w,h);
    ctx.fillStyle="#252d3b";ctx.fillRect(x,y,w,22);ctx.fillRect(x,y+h-22,w,22);ctx.fillRect(x,y,22,h);ctx.fillRect(x+w-22,y,22,h);
    ctx.strokeStyle="#e6b94b55";ctx.lineWidth=2;ctx.setLineDash([18,12]);
    for(let i=1;i<=3;i++){const bx=x+w*i/4;ctx.beginPath();ctx.moveTo(bx,y+35);ctx.lineTo(bx,y+h-35);ctx.stroke();}ctx.setLineDash([]);
    ctx.fillStyle="#e6b94b";ctx.font="900 18px Inter";ctx.textAlign="center";ctx.fillText("CHAOS CITY MOTOR WORKS",width/2,y+54);
    ctx.fillStyle="#aeb8ca";ctx.font="12px Inter";ctx.fillText("DEALERSHIP · SERVICE · VEHICLE STORAGE",width/2,y+75);
    const slots=[.2,.4,.6,.8];slots.forEach((p,i)=>{const sx=x+w*p,sy=y+h*.53;ctx.strokeStyle="#39d35388";ctx.lineWidth=2;ctx.strokeRect(sx-38,sy-28,76,72);ctx.fillStyle="#39d353";ctx.font="10px Inter";ctx.fillText("BAY "+(i+1),sx,sy+62);});
    ctx.fillStyle="#e8edf5";ctx.font="bold 13px Inter";ctx.fillText("PRESS E / INTERACT TO OPEN THE DEALERSHIP",width/2,height-34);
    ctx.fillStyle="#b45aff";ctx.font="11px Inter";ctx.fillText("PRESS E AGAIN TO EXIT",width/2,height-16);
  }
  function drawHomeGarageMarker(){
    ctx.save();ctx.translate(homeGarage.x,homeGarage.y);
    ctx.strokeStyle="#b45aff";ctx.fillStyle="#b45aff";ctx.shadowColor="#b45aff";ctx.shadowBlur=14;ctx.lineWidth=2;
    ctx.strokeRect(-15,-12,30,24);ctx.beginPath();ctx.moveTo(-19,-12);ctx.lineTo(0,-25);ctx.lineTo(19,-12);ctx.stroke();
    ctx.font="900 9px Inter";ctx.textAlign="center";ctx.fillText("HOME GARAGE",0,-32);ctx.restore();
  }
  function drawCityIncidents(){
    const viewLeft=camera.x-90,viewTop=camera.y-90;
    const viewRight=camera.x+width+90,viewBottom=camera.y+height/CAMERA_PITCH+90;
    cityIncidents.forEach(incident=>{
      if(incident.x<viewLeft||incident.x>viewRight||incident.y<viewTop||incident.y>viewBottom)return;
      const pulse=1+Math.sin(cityClock*5)*.12;
      ctx.save();ctx.translate(incident.x,incident.y);
      ctx.strokeStyle=incident.type==="fire"?"#ff633f":"#65d9e8";ctx.lineWidth=3;ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=10;
      ctx.beginPath();ctx.arc(0,0,18*pulse,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle=ctx.strokeStyle;ctx.font="900 9px Inter";ctx.textAlign="center";
      ctx.fillText(incident.type==="fire"?"FIRE":"EMS",0,-27);ctx.restore();
    });
    // Only animate visible burning buildings. Compact flame shapes avoid stacking
    // multiple expensive canvas shadow-blur passes when simultaneous fires occur.
    // Draw only buildings referenced by active fire incidents instead of scanning
    // the entire city building array on every animation frame.
    cityIncidents.forEach(incident=>{
      const b=incident.building;
      if(incident.type!=="fire"||!b?.onFire||b.x+b.w<viewLeft||b.x>viewRight||b.y+b.h<viewTop||b.y>viewBottom)return;
      const x=b.x+b.w*.5,y=b.y+b.h*.5;
      for(let n=0;n<3;n++){
        const flicker=(cityClock*2.7+n*1.7)%1;
        ctx.globalAlpha=1-flicker;ctx.fillStyle=n%2?"#ffb347":"#f04435";
        ctx.beginPath();ctx.ellipse(x+(n-1)*10,y-8-flicker*24,4*(1-flicker*.5),7*(1-flicker*.55),Math.sin(cityClock*3+n)*.2,0,Math.PI*2);ctx.fill();
      }
      ctx.globalAlpha=.22;ctx.fillStyle="#b7b9c1";
      ctx.beginPath();ctx.ellipse(x,y-26,15+Math.sin(cityClock*2)*3,9,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
    });
  }
  function drawEmergencyVehicle(unit){
    {
      if(unit.x<camera.x-80||unit.y<camera.y-80||unit.x>camera.x+width+80||unit.y>camera.y+height/CAMERA_PITCH+80)return;
      const active=unit.responding,flash=Math.floor(cityClock*7)%2===0;
      ctx.save();ctx.translate(unit.x,unit.y);ctx.scale(1,1/CAMERA_PITCH);ctx.rotate(projectCameraAngle(unit.angle));
      ctx.fillStyle="#020308bb";ctx.beginPath();ctx.ellipse(0,7,30,16,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#080d16";[[-15,-12],[13,-12],[-15,12],[13,12]].forEach(([x,y])=>{ctx.beginPath();ctx.roundRect(x-4,y-3,8,6,2);ctx.fill();});
      ctx.fillStyle=unit.type==="fire"?"#c63e32":"#e7edf4";ctx.strokeStyle="#f4f6fa";ctx.lineWidth=1.2;
      ctx.beginPath();ctx.roundRect(-25,-13,50,26,5);ctx.fill();ctx.stroke();
      ctx.fillStyle=unit.type==="fire"?"#f4d6c5":"#245b91";ctx.fillRect(-8,-11,19,22);
      ctx.fillStyle="#142536";ctx.beginPath();ctx.roundRect(2,-9,12,18,3);ctx.fill();
      ctx.fillStyle="#bdeaff";ctx.fillRect(4,-7,8,5);
      ctx.fillStyle="#101722";ctx.fillRect(-22,-9,12,18);
      ctx.fillStyle=active?(flash?"#ff4b42":"#2c7dff"):"#526173";ctx.shadowColor=active?(flash?"#ff4b42":"#2c7dff"):"#000";ctx.shadowBlur=active?15:0;
      ctx.fillRect(-3,-14,7,28);ctx.shadowBlur=0;
      ctx.fillStyle="#fff";ctx.font="900 6px Inter";ctx.textAlign="center";ctx.fillText(unit.type==="fire"?"FIRE":"EMS",0,2);
      ctx.restore();
    }
  }
  function drawWorldEventMarkers(){
    roadRageEvents.forEach(event=>{ctx.save();ctx.translate(event.x,event.y);ctx.strokeStyle=event.phase==="fight"?"#f04444":"#e6b94b";ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=15;ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(0,0,22+Math.sin(cityClock*6)*3,0,Math.PI*2);ctx.stroke();ctx.fillStyle="#fff";ctx.font="900 9px Inter";ctx.textAlign="center";ctx.fillText(event.phase==="fight"?"FIGHT":"ROAD RAGE",0,-31);ctx.restore();});
    if(missionCarrier&&missionCarrier.health>0){ctx.save();ctx.translate(missionCarrier.x,missionCarrier.y);ctx.strokeStyle="#ff3d56";ctx.shadowColor="#ff3d56";ctx.shadowBlur=22;ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,24+Math.sin(cityClock*6)*3,0,Math.PI*2);ctx.stroke();ctx.fillStyle="#fff";ctx.font="900 10px Inter";ctx.textAlign="center";ctx.fillText("CARRIER",0,-34);ctx.restore();}
    if(contractCarrierDrop){ctx.save();ctx.translate(contractCarrierDrop.x,contractCarrierDrop.y);ctx.strokeStyle="#55e8ff";ctx.shadowColor="#55e8ff";ctx.shadowBlur=20;ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,17+Math.sin(cityClock*6)*2,0,Math.PI*2);ctx.stroke();ctx.fillStyle="#fff";ctx.font="900 9px Inter";ctx.textAlign="center";ctx.fillText("PACKAGE",0,-26);ctx.restore();}
    if(encounter){ctx.save();ctx.translate(encounter.x,encounter.y);ctx.strokeStyle="#55e8ff";ctx.shadowColor="#55e8ff";ctx.shadowBlur=18;ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,18+Math.sin(cityClock*5)*3,0,Math.PI*2);ctx.stroke();ctx.font="900 10px Inter";ctx.textAlign="center";ctx.fillText("EVENT",0,-27);ctx.restore();}
    if(!tournament.active){ctx.save();ctx.translate(raceStart.x,raceStart.y);ctx.strokeStyle="#e6b94b";ctx.shadowColor="#e6b94b";ctx.shadowBlur=18;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-18);ctx.lineTo(14,0);ctx.lineTo(0,18);ctx.lineTo(-14,0);ctx.closePath();ctx.stroke();ctx.font="900 10px Inter";ctx.textAlign="center";ctx.fillText("NIGHT RUN",0,-27);ctx.restore();}
    if(tournament.active){const p=tournament.route[tournament.checkpoint];ctx.save();ctx.translate(p.x,p.y);ctx.strokeStyle="#e6b94b";ctx.lineWidth=5;ctx.shadowColor="#e6b94b";ctx.shadowBlur=20;ctx.beginPath();ctx.arc(0,0,30,0,Math.PI*2);ctx.stroke();ctx.restore();}
    if(!flagGunFound){const p=flagGunDrop,pulse=1+Math.sin(cityClock*4)*.1;ctx.save();ctx.translate(p.x,p.y);ctx.scale(pulse,pulse);ctx.shadowColor="#ff4fa3";ctx.shadowBlur=22;ctx.strokeStyle="#ff4fa3";ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,19,0,Math.PI*2);ctx.stroke();ctx.fillStyle="#241329";ctx.fillRect(-13,-9,26,18);ctx.fillStyle="#d9dce5";ctx.fillRect(-9,-3,18,6);ctx.fillStyle="#f04444";ctx.fillRect(2,-16,3,12);ctx.beginPath();ctx.moveTo(5,-16);ctx.lineTo(18,-12);ctx.lineTo(5,-8);ctx.closePath();ctx.fill();ctx.font="900 9px Inter";ctx.textAlign="center";ctx.fillStyle="#fff";ctx.fillText("BOOM!",0,31);ctx.restore();}
  }
  // Police cruisers use the same raised-shell language as civilian vehicles:
  // ground shadow, exposed tires, beveled bodywork, recessed glazing and roof hardware.
  function drawPolice(){
    policeVehicles.forEach(car=>{
      const wrecked=car.health<=0;
      ctx.save();ctx.globalAlpha=wrecked?.78:1;ctx.translate(car.x,car.y);ctx.scale(1,1/CAMERA_PITCH);ctx.rotate(projectCameraAngle(car.angle));
      const shell=ctx.createLinearGradient(0,-13,0,13);
      shell.addColorStop(0,wrecked?"#77716d":"#f4f6fa");
      shell.addColorStop(.18,wrecked?"#454348":"#dce5ef");
      shell.addColorStop(.78,wrecked?"#29282b":"#aabbd0");
      shell.addColorStop(1,wrecked?"#171719":"#3c4c62");
      // Soft cast shadow and undercarriage give the cruiser a lifted footprint.
      const shadow=ctx.createRadialGradient(2,7,3,2,7,31);
      shadow.addColorStop(0,"#020308d9");shadow.addColorStop(1,"#02030800");
      ctx.fillStyle=shadow;ctx.beginPath();ctx.ellipse(2,7,29,17,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#05070b";ctx.beginPath();ctx.roundRect(-19,-15,11,7,2);ctx.fill();ctx.beginPath();ctx.roundRect(8,-15,11,7,2);ctx.fill();
      ctx.beginPath();ctx.roundRect(-19,8,11,7,2);ctx.fill();ctx.beginPath();ctx.roundRect(8,8,11,7,2);ctx.fill();
      ctx.fillStyle="#8995a3";
      [[-13,-11],[15,-11],[-13,11],[15,11]].forEach(([x,y])=>{ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill();});
      ctx.fillStyle=wrecked?"#352d2d":"#020308b8";ctx.beginPath();ctx.ellipse(0,4,24,12,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=shell;ctx.strokeStyle=wrecked?"#76645b":"#edf4ff";ctx.lineWidth=1.25;
      ctx.shadowColor=wrecked?"#f07832":"#8eb7df";ctx.shadowBlur=wrecked?5:5;
      ctx.beginPath();ctx.roundRect(-23,-12,46,24,6);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
      // Dark blue belt line, white door panels and subtle side pinstripe.
      ctx.fillStyle=wrecked?"#343238":"#182b47";ctx.fillRect(-13,-10,25,20);
      ctx.fillStyle=wrecked?"#5b514c":"#e7edf4";ctx.fillRect(-9,-9,18,18);
      ctx.fillStyle=wrecked?"#29282b":"#1c3452";ctx.fillRect(-5,-9,10,18);
      ctx.strokeStyle=wrecked?"#8b6854":"#8da4c0";ctx.lineWidth=.8;
      ctx.beginPath();ctx.moveTo(-21,0);ctx.lineTo(21,0);ctx.stroke();
      // Recessed cabin and windshield highlights.
      const glass=ctx.createLinearGradient(-7,-9,8,9);
      glass.addColorStop(0,wrecked?"#282629":"#b9e6f4");
      glass.addColorStop(.38,wrecked?"#25252b":"#31516a");
      glass.addColorStop(1,wrecked?"#18191e":"#101b2c");
      ctx.fillStyle=glass;ctx.strokeStyle="#d4e8f477";ctx.lineWidth=.8;
      ctx.beginPath();ctx.roundRect(-7,-9,19,18,4);ctx.fill();ctx.stroke();
      ctx.fillStyle="#ffffff55";ctx.fillRect(-5,-7,7,2);
      ctx.fillStyle="#0a101a";ctx.fillRect(1,-8,1.2,16);
      // Front bumper, grille and directional lamp housings.
      ctx.fillStyle="#303c4d";ctx.fillRect(21,-10,4,20);
      ctx.fillStyle="#f8e7b8";ctx.shadowColor="#ffe6a4";ctx.shadowBlur=wrecked?0:7;
      ctx.fillRect(21,-8,3,5);ctx.fillRect(21,3,3,5);
      ctx.fillStyle="#f04457";ctx.shadowColor="#ff263e";ctx.shadowBlur=wrecked?0:5;
      ctx.fillRect(-24,-8,3,5);ctx.fillRect(-24,3,3,5);ctx.shadowBlur=0;
      ctx.fillStyle="#151c29";ctx.fillRect(23,-5,2,10);
      // Roof-mounted lightbar is transverse to the chassis, never offset to one side.
      const flash=Math.floor(Date.now()/135)%2===0,active=car.responding&&!wrecked;
      ctx.fillStyle="#080d16";ctx.strokeStyle="#8ea4bd";ctx.lineWidth=.8;
      ctx.beginPath();ctx.roundRect(-3.5,-10.5,7,21,2);ctx.fill();ctx.stroke();
      ctx.shadowBlur=active?18:2;
      ctx.shadowColor=active?(flash?"#4da6ff":"#f04444"):"#6c8bab";
      ctx.fillStyle=active?(flash?"#55baff":"#35151d"):"#344b63";ctx.fillRect(-2.5,-9.5,5,9);
      ctx.shadowColor=active?(flash?"#f04444":"#4da6ff"):"#6c8bab";
      ctx.fillStyle=active?(flash?"#35151d":"#55baff"):"#56343d";ctx.fillRect(-2.5,.5,5,9);
      if(active){ctx.globalAlpha=.3;ctx.fillStyle=flash?"#4da6ff":"#f04444";ctx.fillRect(-5,-12,10,24);ctx.globalAlpha=wrecked?.78:1;}
      ctx.shadowBlur=0;
      if(car.responding&&!wrecked){ctx.fillStyle="#4da6ff";ctx.font="900 6px Inter";ctx.textAlign="center";ctx.fillText("POLICE",0,3);}
      if(wrecked){ctx.fillStyle="#e87936";ctx.shadowColor="#f07832";ctx.shadowBlur=13;ctx.beginPath();ctx.ellipse(2,0,5,8,0,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
      ctx.restore();
      if(!wrecked&&car.health<car.maxHealth){
        ctx.fillStyle="#10131c";ctx.fillRect(car.x-19,car.y-30,38,4);
        ctx.fillStyle=car.health<car.maxHealth*.3?"#f04444":"#39d353";
        ctx.fillRect(car.x-19,car.y-30,38*(car.health/car.maxHealth),4);
      }
      if(car.health<car.maxHealth*.65){
        const t=performance.now()/280+(car.x+car.y);
        for(let i=0;i<(wrecked?4:2);i++){
          const rise=(t+i*.65)%1;ctx.globalAlpha=(wrecked?.34:.2)*(1-rise);
          ctx.fillStyle=wrecked?"#a66a43":"#b8c2cd";
          ctx.beginPath();ctx.arc(car.x+Math.sin(t+i)*5,car.y-rise*20,3+rise*4,0,Math.PI*2);ctx.fill();
        }
        ctx.globalAlpha=1;
      }
    });
  }
  function drawPoliceFootActor(cop){
    if(cop.health<=0)return;
    if(window.ChaosArt?.drawPolice){
      window.ChaosArt.drawPolice(ctx,{x:cop.x,y:cop.y,direction:(Number.isFinite(cop.facing)?cop.facing:0),moving:!!cop.walking,phase:cop.phase||cop.x*.017+cop.y*.013,hit:cop.hitFlash>0,health:cop.health,maxHealth:cop.maxHealth},cityClock*1000);
    }
    if(cop.health<cop.maxHealth){
      ctx.fillStyle="#151b27";ctx.fillRect(cop.x-17,cop.y-32,34,5);
      ctx.fillStyle="#4da6ff";ctx.fillRect(cop.x-17,cop.y-32,34*(cop.health/cop.maxHealth),5);
    }
  }
  // Keep any traffic lane whose pavement overlaps an attraction parcel out of the route graph.
  // This includes turns created dynamically at intersections, not just initial spawn lanes.
  function trafficLaneCrossesAttraction(vertical,roadIndex){
    const center=roadIndex*WORLD.block,halfRoad=WORLD.road/2;
    return attractionZones.some(z=>vertical
      ? center+halfRoad>z.x&&center-halfRoad<z.x+z.w
      : center+halfRoad>z.y&&center-halfRoad<z.y+z.h);
  }
  // Reset ambient traffic into evenly spaced, collision-free lanes on every fresh load.
  // The selected streets deliberately avoid the fixed curbside/mission vehicle spawn rows.
  function resetCityTraffic(){
    cityTraffic.splice(0,cityTraffic.length);
    const palette=["#7a8797","#9c4253","#326e80","#b18a4b","#51418d","#477f91"];
    const styles=["sedan","hatch","sport","muscle"];
    let id=0;
    const addLane=(vertical,roadIndex,dir,positions)=>{
      const lane=vertical?(dir>0?-17:17):(dir>0?17:-17);
      positions.forEach((along,n)=>{
        const x=vertical?roadIndex*WORLD.block+lane:along;
        const y=vertical?along:roadIndex*WORLD.block+lane;
        cityTraffic.push({id:id++,x,y,vertical,roadIndex,lane,dir,
          laneKey:(vertical?"v":"h")+roadIndex+":"+lane+":"+dir,
          speed:58+(id%4)*6,cruiseSpeed:58+(id%4)*6,currentSpeed:0,
          color:palette[id%palette.length],style:styles[id%styles.length],phase:id*.73});
      });
    };
    // Rebuild traffic on evenly distributed streets throughout the expanded grid.
    // Lane indices and spawn positions are derived from the new perimeter so no
    // vehicle remains trapped in the former 3,000 x 2,400 map footprint.
    const shuffle=list=>{
      const copy=list.slice();
      for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}
      return copy;
    };
    const verticalCandidates=[2,4,6,8,10,11,12,13].filter(n=>n*WORLD.block<WORLD.w-90&&!trafficLaneCrossesAttraction(true,n));
    const horizontalCandidates=[1,2,5,7,9,11].filter(n=>n*WORLD.block<WORLD.h-90&&!isRailTrackRoad(false,n)&&!trafficLaneCrossesAttraction(false,n));
    // Re-seed the road network on every fresh session: different streets carry
    // traffic, and vehicles no longer appear in the same repeated grid pattern.
    const verticalRoads=shuffle(verticalCandidates).slice(0,5+Math.floor(Math.random()*4));
    const horizontalRoads=shuffle(horizontalCandidates).slice(0,3+Math.floor(Math.random()*4));
    const pair=(limit)=>{const a=rand(limit*.08,limit*.38),b=rand(limit*.62,limit*.92);return [a,b];};
    verticalRoads.forEach(road=>{
      addLane(true,road,1,pair(WORLD.h));
      addLane(true,road,-1,pair(WORLD.h));
    });
    horizontalRoads.forEach(road=>{
      addLane(false,road,1,pair(WORLD.w));
      addLane(false,road,-1,pair(WORLD.w));
    });
  }
  function resetPolicePatrols(){
    // Clear the previous patrol layout before creating a fresh city-wide roster.
    policeUnits.splice(0,policeUnits.length);
    policeVehicles.splice(0,policeVehicles.length);
    const vertical=[2,4,6,8,10,11,12,13].filter(n=>n*WORLD.block<WORLD.w-90&&!trafficLaneCrossesAttraction(true,n));
    const horizontal=[1,2,5,7,9,11].filter(n=>n*WORLD.block<WORLD.h-90&&!isRailTrackRoad(false,n)&&!trafficLaneCrossesAttraction(false,n));
    const shuffled=list=>{const copy=list.slice();for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}return copy;};
    const roads=shuffled([...vertical.map(n=>({vertical:true,index:n})),...horizontal.map(n=>({vertical:false,index:n}))]);
    roads.slice(0,8).forEach((road,i)=>{
      const dir=Math.random()<.5?-1:1,lane=dir>0?-17:17;
      const along=rand(180,(road.vertical?WORLD.h:WORLD.w)-180);
      const x=road.vertical?road.index*WORLD.block+lane:along;
      const y=road.vertical?along:road.index*WORLD.block+lane;
      policeVehicles.push({x,y,angle:road.vertical?(dir>0?Math.PI/2:-Math.PI/2):(dir>0?0:Math.PI),vertical:road.vertical,dir,lane,speed:64+Math.random()*18,health:180,maxHealth:180,responding:false,attack:0,patrolSeed:i});
    });
    const patrolSpots=shuffled([[300,145],[900,445],[1500,745],[2100,1045],[600,1450],[2700,750],[3300,1350],[900,2250],[2700,2550],[1500,1450],[2100,2050],[3300,2200],[600,2400],[3000,2500]]);
    patrolSpots.slice(0,12).forEach(([x,y])=>{
      const p=nearestOpenGround(x+rand(-70,70),y+rand(-70,70),18);
      policeUnits.push({x:p.x,y:p.y,r:ACTOR_RADIUS,health:180,maxHealth:180,attack:0,responding:false,route:makePoliceFootRoute(p.x,p.y),routeIndex:0,phase:Math.random()*6.28});
    });
  }
  function trafficSignalGreen(vertical,ix,iy){
    // Coordinated 20-second urban signal cycle with an all-red clearance interval.
    const phase=((cityClock+(ix/WORLD.block)*2.3+(iy/WORLD.block)*3.1)%20+20)%20;
    return vertical?(phase<8.8):(phase>=10.2&&phase<19);
  }
  function isRailTrackRoad(vertical,roadIndex){
    // Row 5 is the dedicated railway right-of-way, not a public trolley street.
    return !vertical&&roadIndex===5;
  }
  function railCrossingActive(x){
    const t=cityTrain;
    // The crossing stays closed while any carriage occupies it, and in the
    // approach zone ahead of the locomotive. It reopens only after the rear clears.
    return t.direction>0
      ? x>=t.x-207&&x<=t.x+260
      : x<=t.x+207&&x>=t.x-260;
  }
  function trafficPassLaneClear(v,targetLane){
    const axis=v.vertical?"y":"x",lateralAxis=v.vertical?"x":"y",position=v[axis],lanePosition=v.roadIndex*WORLD.block+targetLane;
    const trafficBlocked=cityTraffic.some(other=>{
      if(other===v||other.offMap||other.vertical!==v.vertical||other.roadIndex!==v.roadIndex||Math.abs(other[lateralAxis]-lanePosition)>22)return false;
      const gap=(other[axis]-position)*v.dir;
      return other.dir!==v.dir?gap>-55&&gap<245:gap>-85&&gap<125;
    });
    if(trafficBlocked)return false;
    return !vehicles.some(other=>other.health>0&&Math.abs(other[lateralAxis]-lanePosition)<27&&Math.abs(other[axis]-position)<105)
      &&!policeVehicles.some(other=>other.health>0&&Math.abs((v.vertical?other.x:other.y)-lanePosition)<30&&Math.abs((v.vertical?other.y:other.x)-position)<115);
  }
  function updateCityTraffic(dt){
    const cars=cityTraffic.slice().sort((a,b)=>{
      if(a.laneKey!==b.laneKey)return a.laneKey.localeCompare(b.laneKey);
      return (b[a.vertical?"y":"x"]-a[a.vertical?"y":"x"])*a.dir;
    });
    const trafficByLane=new Map();
    cars.forEach(car=>{let lane=trafficByLane.get(car.laneKey);if(!lane){lane=[];trafficByLane.set(car.laneKey,lane);}lane.push(car);});
    const obstacles=[...vehicles.filter(v=>v.health>0),...policeVehicles.filter(v=>v.health>0)];
    const emergencyResponders=[...emergencyVehicles.filter(unit=>unit.responding),...policeVehicles.filter(unit=>unit.health>0&&unit.responding)];
    cars.forEach(v=>{
      if(v.accidentUntil){if(cityClock<v.accidentUntil){v.currentSpeed=0;v.braking=true;return;}v.accidentUntil=0;v.braking=false;}
      if(v.roadRageUntil){if(cityClock<v.roadRageUntil){v.currentSpeed=0;v.braking=true;return;}v.roadRageUntil=0;v.braking=false;}
      // A temporary road perimeter keeps ordinary traffic out of an active
      // earthquake/storm danger zone; the flag clears automatically afterward.
      const disasterRadius=activeNaturalDisaster?(activeNaturalDisaster.type==="earthquake"?235:195):0;
      const insideDisaster=!!activeNaturalDisaster&&Math.hypot(v.x-activeNaturalDisaster.x,v.y-activeNaturalDisaster.y)<disasterRadius;
      if(insideDisaster){v.currentSpeed=0;v.braking=true;v.disasterYielding=true;return;}
      v.disasterYielding=false;
      // Civilians stop and yield when a siren-equipped responder approaches, then
      // resume their route once the emergency vehicle has passed.
      let responder=null,responderDistance=132;
      const lateralAxis=v.vertical?"x":"y",roadCenter=v.roadIndex*WORLD.block;
      for(const unit of emergencyResponders){
        // Only yield to a responder sharing this road corridor; a siren on a
        // perpendicular street should not freeze an unrelated traffic lane.
        const lateralDistance=Math.abs((v.vertical?unit.x:unit.y)-roadCenter);
        if(lateralDistance>70)continue;
        const distance=Math.hypot(unit.x-v.x,unit.y-v.y);
        if(distance<responderDistance){responder=unit;responderDistance=distance;}
      }
      const originalLane=roadCenter+(Number.isFinite(v.lane)?v.lane:0);
      if(responder&&v.passing){
        v.lane=v.passing.originalLane;
        v.laneKey=(v.vertical?"v":"h")+v.roadIndex+":"+v.lane+":"+v.dir;
        v.passing=null;
      }
      if(responder){
        const responderSide=(v.vertical?responder.x:responder.y)-roadCenter;
        const currentSide=v[lateralAxis]-roadCenter;
        const side=Math.abs(responderSide)>5?-Math.sign(responderSide):(Math.sign(currentSide)||Math.sign(v.lane)||1);
        const pullOverLane=roadCenter+side*40;
        v[lateralAxis]+=clamp(pullOverLane-v[lateralAxis],-105*dt,105*dt);
        v.currentSpeed=0;v.braking=true;v.emergencyYielding=true;return;
      }
      if(v.emergencyYielding){
        v[lateralAxis]+=clamp(originalLane-v[lateralAxis],-105*dt,105*dt);
        if(Math.abs(originalLane-v[lateralAxis])<2){v[lateralAxis]=originalLane;v.emergencyYielding=false;}
      }else v.emergencyYielding=false;
      const axis=v.vertical?"y":"x",limit=v.vertical?WORLD.h:WORLD.w,pos=v[axis],cruise=v.cruiseSpeed||v.speed||62;
      // Cars beyond the city boundary wait off-map without blocking the curb lane.
      if(v.offMap){
        const entry=v.dir>0?-30:limit+30;
        const clear=!cityTraffic.some(o=>o!==v&&!o.offMap&&o.laneKey===v.laneKey&&Math.abs(o[axis]-entry)<112);
        if(clear){v[axis]=entry;v.offMap=false;v.currentSpeed=0;v.braking=false;}
        else{v[axis]=v.dir>0?-150:limit+150;v.currentSpeed=0;v.braking=false;return;}
      }
      let step=v.dir*cruise*dt,reason="cruise";
      // Same-lane ordering is already established by the traffic sort;
      // avoid rescanning every vehicle in the city for each follower.
      let blockingLead=null,blockingGap=Infinity;
      for(const lead of trafficByLane.get(v.laneKey)||[]){
        if(lead===v||lead.offMap)continue;
        const gap=(lead[axis]-pos)*v.dir;
        if(gap>0&&gap<96){
          if(gap<blockingGap){blockingGap=gap;blockingLead=lead;}
          step=v.dir*Math.min(Math.abs(step),Math.max(0,gap-76));reason="following";
        }
      }
      for(const other of obstacles){
        const lateral=Math.abs((v.vertical?other.x:other.y)-(v.vertical?v.x:v.y));
        const gap=((v.vertical?other.y:other.x)-pos)*v.dir;
        if(lateral<31&&gap>0&&gap<78){step=v.dir*Math.min(Math.abs(step),Math.max(0,gap-48));reason="obstacle";}
      }
      const nextIntersection=v.dir>0?(Math.floor(pos/WORLD.block)+1)*WORLD.block:(Math.ceil(pos/WORLD.block)-1)*WORLD.block;
      let distance=Infinity;
      if(nextIntersection>0&&nextIntersection<limit){
        distance=(nextIntersection-pos)*v.dir;
        const intersectionX=v.vertical?v.roadIndex*WORLD.block:nextIntersection;
        const intersectionY=v.vertical?nextIntersection:v.roadIndex*WORLD.block;
        const intersectionKey=Math.round(intersectionX)+":"+Math.round(intersectionY);
        const waitingAtIntersection=v.intersectionWaitNode===intersectionKey;
        // A vehicle that reaches the stop line must retain its wait state across
        // frames. Otherwise the exact 54-unit stop distance bypasses the red light
        // and lets queues enter an occupied junction on the following tick.
        if((distance>54&&distance<=82)||waitingAtIntersection){
          const signalGreen=trafficSignalGreen(v.vertical,intersectionX,intersectionY);
          // Test the actual junction center. Using nextIntersection for both axes
          // made cars at many intersections inspect the wrong square and either
          // block unnecessarily or enter a junction that was still occupied.
          const occupied=cityTraffic.some(o=>o!==v&&!o.offMap&&o.vertical!==v.vertical&&Math.hypot(o.x-intersectionX,o.y-intersectionY)<48);
          if(!signalGreen||occupied){
            v.intersectionWaitNode=intersectionKey;
            if(distance>54)step=v.dir*Math.min(Math.abs(step),Math.max(0,distance-54));
            else step=0;
            reason=signalGreen?"intersection":"red-light";
          }else if(waitingAtIntersection)v.intersectionWaitNode=null;
        }
      }
      const blockedByLead=!!blockingLead&&blockingGap<78&&reason==="following";
      v.congestionTimer=blockedByLead?(v.congestionTimer||0)+dt:Math.max(0,(v.congestionTimer||0)-dt*2);
      // Overtake only on a clear opposing lane, well away from junctions.
      // The car returns to its own lane as soon as it clears the slower vehicle.
      if(blockedByLead&&v.congestionTimer>=1.05&&distance>190&&!v.passing&&cityClock>=(v.passCooldownUntil||0)){
        const targetLane=-(Number.isFinite(v.lane)?v.lane:0);
        if(Math.abs(targetLane)>0&&trafficPassLaneClear(v,targetLane)){
          v.passing={originalLane:v.lane,targetLane,leaderId:blockingLead.id,startedAt:cityClock,phase:"outbound"};
          v.lane=targetLane;
          v.laneKey=(v.vertical?"v":"h")+v.roadIndex+":"+v.lane+":"+v.dir;
          v.congestionTimer=0;
          step=v.dir*Math.min(cruise*.55*dt,Math.max(0,blockingGap-44));
          reason="lane-change";
        }
      }
      // Road traffic may cross the railway only on perpendicular streets.
      // It must stop before an active train crossing; no traffic lane runs beside it.
      if(v.vertical&&v.roadIndex>0&&v.roadIndex< WORLD.w/WORLD.block&&railCrossingActive(v.roadIndex*WORLD.block)){
        const crossingDistance=(1500-pos)*v.dir;
        if(crossingDistance>58&&crossingDistance<=130){
          step=v.dir*Math.min(Math.abs(step),Math.max(0,crossingDistance-58));
          reason="rail-crossing";
        }
      }
      if(v.passing){
        const pass=v.passing;
        const leader=cityTraffic.find(other=>other!==v&&other.id===pass.leaderId);
        const oncoming=cityTraffic.some(other=>{
          if(other===v||other.offMap||other.vertical!==v.vertical||other.roadIndex!==v.roadIndex||other.dir===v.dir)return false;
          if(Math.abs(other[lateralAxis]-(roadCenter+pass.targetLane))>22)return false;
          const gap=(other[axis]-pos)*v.dir;
          return gap>-45&&gap<205;
        });
        if(pass.phase==="outbound"&&(!leader||((pos-leader[axis])*v.dir)>54||oncoming||cityClock-pass.startedAt>2.8))pass.phase="return";
        const desiredLane=pass.phase==="outbound"?pass.targetLane:pass.originalLane;
        v[lateralAxis]+=clamp((roadCenter+desiredLane)-v[lateralAxis],-92*dt,92*dt);
        if(pass.phase==="return"&&Math.abs(v[lateralAxis]-(roadCenter+pass.originalLane))<2){
          v[lateralAxis]=roadCenter+pass.originalLane;
          v.lane=pass.originalLane;
          v.laneKey=(v.vertical?"v":"h")+v.roadIndex+":"+v.lane+":"+v.dir;
          v.passing=null;
          v.passCooldownUntil=cityClock+8;
        }
      }
      if(reason!=="blocked"){
        v[axis]+=step;v.currentSpeed=dt>0?Math.abs(step/dt):0;
        v.braking=reason==="red-light"||reason==="rail-crossing"||reason==="obstacle"||reason==="intersection"||(reason==="following"&&v.currentSpeed<cruise*.62);
      }
      // Re-route a portion of cars at green junctions so the street grid is a network,
      // not six isolated straight-line loops.
      if(distance<=Math.abs(step)+1&&distance>=-1&&reason!=="red-light"&&reason!=="intersection"){
        const ix=v.vertical?v.roadIndex*WORLD.block:nextIntersection;
        const iy=v.vertical?nextIntersection:v.roadIndex*WORLD.block;
        const key=Math.round(ix)+":"+Math.round(iy);
        if(v.lastTurnNode!==key){
          v.lastTurnNode=key;
          const roll=Math.abs(Math.sin(v.id*91.7+ix*.017+iy*.031)*10000)%1;
          const turnChance=(v.congestionTimer||0)>2.5?.62:.24;
          if(roll<turnChance){
            const turnVertical=!v.vertical;
            const turnRoadIndex=Math.round((v.vertical?iy:ix)/WORLD.block);
            const newDir=roll<.12?v.dir:-v.dir;
            if(!isRailTrackRoad(turnVertical,turnRoadIndex)&&!trafficLaneCrossesAttraction(turnVertical,turnRoadIndex)&&v.vertical){
              v.vertical=false;v.dir=newDir;v.roadIndex=Math.round(iy/WORLD.block);
              v.x=ix;v.y=iy+(newDir>0?17:-17);v.lane=newDir>0?17:-17;
            }else if(!isRailTrackRoad(turnVertical,turnRoadIndex)&&!trafficLaneCrossesAttraction(turnVertical,turnRoadIndex)){
              v.vertical=true;v.dir=newDir;v.roadIndex=Math.round(ix/WORLD.block);
              v.x=ix+(newDir>0?-17:17);v.y=iy;v.lane=newDir>0?-17:17;
            }
            v.laneKey=(v.vertical?"v":"h")+v.roadIndex+":"+v.lane+":"+v.dir;
            v.congestionTimer=0;v.passing=null;
            v.lastTurnNode=null;
          }
        }
      }
      const currentAxis=v.vertical?"y":"x",currentLimit=v.vertical?WORLD.h:WORLD.w;
      if(v[currentAxis]<-35||v[currentAxis]>currentLimit+35){
        v.offMap=true;v[currentAxis]=v.dir>0?-150:currentLimit+150;
        v.currentSpeed=0;v.braking=false;
      }
    });
  }
  function updateFreewayTraffic(dt){
    freewayTraffic.forEach(car=>{car.x+=car.dir*car.speed*dt;if(car.x>WORLD.w+110)car.x=-110;if(car.x< -110)car.x=WORLD.w+110;});
  }
  function updateCityTrain(dt){
    const t=cityTrain;
    t.previousX=t.x;t.previousDirection=t.direction;
    t.x+=t.direction*t.speed*dt;
    if(t.x>WORLD.w+180){t.x=WORLD.w+180;t.direction=-1;}
    if(t.x< -180){t.x=-180;t.direction=1;}
    // Swept collision checks prevent a fast train from passing through a pedestrian
    // between frames. All three cars share the same fatal rail corridor.
    const offsets=[0,-84,-168];
    pedestrians.forEach(p=>{
      if(p.dead)return;
      for(const offset of offsets){
        const ax=t.previousX+offset*t.previousDirection,bx=t.x+offset*t.direction;
        const seg=bx-ax;
        const u=seg?clamp((p.x-ax)/seg,0,1):0;
        const nearestX=ax+seg*u;
        if(Math.hypot(p.x-nearestX,p.y-t.y)<23){
          p.dead=true;p.walking=false;p.deathAt=cityClock;
          p.x=nearestX;p.y=t.y+(p.y<t.y?-7:7);
          break;
        }
      }
    });
  }
  function updateCityLife(dt){
    cityClock+=dt;
    const activeResponders=[...emergencyVehicles.filter(unit=>unit.responding),...policeVehicles.filter(unit=>unit.health>0&&unit.responding)];
    // Build shared threat lists once per simulation tick instead of rescanning
    // every enemy, brawl and recent blast separately for every pedestrian.
    const activeGangThreats=enemies.filter(e=>e.health>0&&["gangCombat","policeCombat"].includes(e.state));
    const activeBrawlThreats=roadRageEvents.filter(event=>event.phase==="fight")
      .flatMap(event=>event.actors).filter(actor=>!actor.injured&&!actor.dead);
    const recentGunBlasts=flagGunBlasts.filter(blast=>Date.now()-blast.at<=1500);
    pedestrians.forEach(p=>{
      if(p.dead||p.injured)return;
      if(p.evacuatingUntil){
        if(cityClock<p.evacuatingUntil&&p.evacuationTarget){
          const dx=p.evacuationTarget.x-p.x,dy=p.evacuationTarget.y-p.y,d=Math.hypot(dx,dy);
          if(d>3){const step=Math.min(d,p.speed*2.7*dt);p.x+=dx/d*step;p.y+=dy/d*step;p.facing=Math.atan2(dy,dx);p.walking=true;return;}
        }
        p.evacuatingUntil=0;p.evacuationTarget=null;
      }
      // Pedestrians clear the immediate path of approaching siren-equipped units,
      // then return to their existing sidewalk route after the vehicle passes.
      if(p.emergencyYieldUntil){
        if(cityClock<p.emergencyYieldUntil&&p.emergencyYieldTarget){
          const dx=p.emergencyYieldTarget.x-p.x,dy=p.emergencyYieldTarget.y-p.y,d=Math.hypot(dx,dy);
          if(d>4){const step=Math.min(d,p.speed*2.2*dt);p.x+=dx/d*step;p.y+=dy/d*step;p.facing=Math.atan2(dy,dx);p.walking=true;return;}
        }
        p.emergencyYieldUntil=0;p.emergencyYieldTarget=null;
      }
      // Civilians flee nearby gang violence, road-rage brawls, fresh explosions
      // and the active danger zone around a storm or earthquake.
      if(p.violencePanicUntil){
        if(cityClock<p.violencePanicUntil&&p.violencePanicTarget){
          const dx=p.violencePanicTarget.x-p.x,dy=p.violencePanicTarget.y-p.y,d=Math.hypot(dx,dy);
          if(d>5){const step=Math.min(d,p.speed*3.1*dt);p.x+=dx/d*step;p.y+=dy/d*step;p.facing=Math.atan2(dy,dx);p.walking=true;return;}
        }
        p.violencePanicUntil=0;p.violencePanicTarget=null;
      }
      if(p.policeFleeUntil){
        if(cityClock<p.policeFleeUntil&&p.policeFleeTarget){
          const dx=p.policeFleeTarget.x-p.x,dy=p.policeFleeTarget.y-p.y,d=Math.hypot(dx,dy);
          if(d>5){const step=Math.min(d,p.speed*2.8*dt);p.x+=dx/d*step;p.y+=dy/d*step;p.facing=Math.atan2(dy,dx);p.walking=true;return;}
        }
        p.policeFleeUntil=0;p.policeFleeTarget=null;
      }
      if(!p.roadRageId&&cityClock>=(p.violencePanicCooldownUntil||0)){
        let threat=null,threatDistance=158;
        if(activeNaturalDisaster){
          const disasterDistance=Math.hypot(p.x-activeNaturalDisaster.x,p.y-activeNaturalDisaster.y);
          const dangerRadius=activeNaturalDisaster.type==="earthquake"?220:185;
          if(disasterDistance<dangerRadius){threat=activeNaturalDisaster;threatDistance=disasterDistance;}
        }
        // Fires remain dangerous after the first evacuation wave; nearby bystanders
        // outside the initial group also move away until crews contain the incident.
        cityIncidents.forEach(incident=>{
          if(incident.type!=="fire"||incident.status==="resolved")return;
          const fireDistance=Math.hypot(p.x-incident.x,p.y-incident.y);
          if(fireDistance<210&&(!threat||fireDistance<threatDistance)){threat=incident;threatDistance=fireDistance;}
        });
        activeGangThreats.forEach(e=>{
          const d=Math.hypot(p.x-e.x,p.y-e.y);
          if(d<threatDistance){threat=e;threatDistance=d;}
        });
        activeBrawlThreats.forEach(actor=>{
          const d=Math.hypot(p.x-actor.x,p.y-actor.y);
          if(d<threatDistance){threat=actor;threatDistance=d;}
        });
        recentGunBlasts.forEach(blast=>{
          const d=Math.hypot(p.x-blast.x,p.y-blast.y);
          if(d<threatDistance){threat=blast;threatDistance=d;}
        });
        if(threat){
          const away=Math.atan2(p.y-threat.y,p.x-threat.x);
          const safe=nearestOpenGround(clamp(p.x+Math.cos(away)*rand(125,175),30,WORLD.w-30),clamp(p.y+Math.sin(away)*rand(125,175),30,WORLD.h-30),12);
          p.violencePanicTarget=safe;p.violencePanicUntil=cityClock+6;
          p.violencePanicCooldownUntil=cityClock+12;
          const dx=safe.x-p.x,dy=safe.y-p.y,d=Math.hypot(dx,dy);
          if(d>5){const step=Math.min(d,p.speed*3.1*dt);p.x+=dx/d*step;p.y+=dy/d*step;p.facing=Math.atan2(dy,dx);p.walking=true;return;}
        }
      }
      let approaching=null,approachDistance=96;
      activeResponders.forEach(unit=>{
        const dx=p.x-unit.x,dy=p.y-unit.y,d=Math.hypot(dx,dy);
        const forward=dx*Math.cos(unit.angle||0)+dy*Math.sin(unit.angle||0);
        if(d<approachDistance&&forward>-12){approaching=unit;approachDistance=d;}
      });
      if(approaching){
        const away=Math.atan2(p.y-approaching.y,p.x-approaching.x),distance=rand(58,88);
        p.emergencyYieldTarget=nearestOpenGround(clamp(p.x+Math.cos(away)*distance,30,WORLD.w-30),clamp(p.y+Math.sin(away)*distance,30,WORLD.h-30),12);
        p.emergencyYieldUntil=cityClock+3.5;
        const dx=p.emergencyYieldTarget.x-p.x,dy=p.emergencyYieldTarget.y-p.y,d=Math.hypot(dx,dy);
        if(d>4){const step=Math.min(d,p.speed*2.2*dt);p.x+=dx/d*step;p.y+=dy/d*step;p.facing=Math.atan2(dy,dx);p.walking=true;return;}
      }
      if(!p.route||!p.route.length)return;
      let target=p.route[p.targetIndex],dx=target.x-p.x,dy=target.y-p.y,d=Math.hypot(dx,dy);
      if(d<3){
        p.x=target.x;p.y=target.y;
        p.targetIndex=(p.targetIndex+1)%p.route.length;
        target=p.route[p.targetIndex];dx=target.x-p.x;dy=target.y-p.y;d=Math.hypot(dx,dy);
      }
      if(d>0){
        const step=Math.min(d,p.speed*dt);
        p.x+=dx/d*step;p.y+=dy/d*step;
        p.facing=Math.atan2(dy,dx);p.walking=true;
      }else p.walking=false;
    });
    updateCityTraffic(dt);
    updateFreewayTraffic(dt);
    updateCityTrain(dt);
  }
  function update(dt) {
    if (paused||progressionPanelOpen||interiorGarage||interiorHome) return;
    updateCityLife(dt);
    updateWorldSystems(dt);
    updateWreckCleanup();
    updateCombat(dt);
    if (combat.gameOver) return;
    updateChatteringTeeth(dt);
    updateHealthDrops();
    updateVehicleShots(dt);
    updateFlagGunShots(dt);
    flagGunCooldown=Math.max(0,flagGunCooldown-dt);
    updateFlagGunButton();
    if(activeParkRide){
      const ride=activeParkRide,progress=clamp((Date.now()-parkRideStartedAt)/7000,0,1),angle=progress*Math.PI*2;
      player.moving=true;player.steps+=dt*18;
      // Carry the player through a short ride sequence instead of freezing them at the gate.
      if(ride.id==="coaster"){
        player.x=2155+106*Math.cos(angle);player.y=2047+54*Math.sin(angle)-15*Math.sin(angle*2);
      }else if(ride.id==="sky-wheel"){
        player.x=1960+48*Math.cos(angle);player.y=1980+48*Math.sin(angle);
      }else if(ride.id==="carousel"){
        player.x=1956+27*Math.cos(angle);player.y=2140+13*Math.sin(angle);
      }else if(ride.id==="drop-tower"){
        const lift=progress<.32?progress/.32:progress<.52?1-(progress-.32)/.20:0;
        player.x=2230;player.y=2180-112*lift;
      }else if(ride.id==="trapeze"){
        player.x=2772+78*Math.sin(angle*2);player.y=1860-38*Math.abs(Math.sin(angle*2));
      }else if(ride.id==="wheel-of-destiny"){
        player.x=2900+46*Math.cos(angle);player.y=1992+46*Math.sin(angle);
      }else if(ride.id==="acrobatics"){
        player.x=2650+42*Math.cos(angle*2);player.y=2180+18*Math.sin(angle*2);
      }
      if(Date.now()>=parkRideEndsAt){
        activeParkRide=null;
        const exit=nearestOpenGround(ride.x+72,ride.y+72,player.r);player.x=exit.x;player.y=exit.y;player.moving=false;
        playerXP+=ride.reward||25;credits+=Math.round((ride.reward||25)*.6);
        if(ride.type==="family")combat.health=Math.min(combat.maxHealth,combat.health+8);
        updateHealthUI();saveGame();renderContractHUD();
        showToast(ride.name+" COMPLETE · +"+ride.reward+" XP · +"+Math.round((ride.reward||25)*.6)+" CREDITS");
      }
      updateCameraFollow(dt);return;
    }
    if(activeVehicle){updateVehicle(dt);return;}
    let dx = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
    let dy = (keys.has("s") || keys.has("arrowdown") ? 1 : 0) - (keys.has("w") || keys.has("arrowup") ? 1 : 0);
    dx += joystick.x; dy += joystick.y;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    player.moving = len > .08;
    const running = keys.has("shift") || runTouch;
    const velocity = player.speed * (running ? player.run : 1) * (combat.dodgeTime>0?2.5:1) * dt;
    if (player.moving) {
      player.direction = Math.atan2(dy, dx);
      const nx = player.x + dx * velocity;
      const ny = player.y + dy * velocity;
      if (!blocked(nx, player.y)) player.x = nx;
      if (!blocked(player.x, ny)) player.y = ny;
      player.steps += dt * (running ? 14 : 9);
    }
    updateCameraFollow(dt);
    if(!specialUnlocked && Math.hypot(player.x-packageDrop.x,player.y-packageDrop.y)<30)unlockPackage();
    if(!flagGunFound && Math.hypot(player.x-flagGunDrop.x,player.y-flagGunDrop.y)<42)showFlagGunPrompt();
    if(activeContract){if(missionCarrier&&missionCarrier.health>0){activeContract.x=missionCarrier.x;activeContract.y=missionCarrier.y;}if(Math.hypot(player.x-activeContract.x,player.y-activeContract.y)<85)showContractPrompt();}
    districtEl.textContent = player.x >= WORLD.w/2 ? (player.y >= WORLD.h/2 ? "SOUTHEAST DISTRICT" : "INDUSTRIAL ZONE") : (player.y >= WORLD.h/2 ? "THE OUTSKIRTS" : "DOWNTOWN");
    updateVehicleButton();
  }

  // Phase 2.5D: restrained additive lighting makes the flat ground plane feel layered.
  // Lights are clipped to the visible camera area and remain decorative (no gameplay/collision changes).
  function drawAtmosphericLighting(){
    window.ChaosRendering.drawAtmosphericLighting({ctx,props,buildings,camera,width,height});
  }

  // Cinematic 2.5D lighting: layered street pools, directional headlight beams,
  // neon bounce and soft atmospheric depth. Decorative only; no gameplay geometry changes.
  function drawCinematicDepthPass(){
    const now=performance.now()/1000;
    ctx.save();ctx.globalCompositeOperation="screen";
    const pool=(x,y,r,color,alpha)=>{
      const g=ctx.createRadialGradient(x,y,2,x,y,r);
      g.addColorStop(0,color+Math.round(alpha*255).toString(16).padStart(2,"0"));
      g.addColorStop(.42,color+Math.round(alpha*92).toString(16).padStart(2,"0"));
      g.addColorStop(1,color+"00");
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    };
    window.ChaosRendering.visiblePropsInBounds(props,camera.x-120,camera.y-120,camera.x+width+120,camera.y+height+120).forEach(p=>{
      if(p.type!=="lamp")return;
      const flicker=.94+.06*Math.sin(now*2.7+(p.id%71));
      pool(p.x+7,p.y-14,62,"#f4d69a",.12*flicker);
      const beam=ctx.createLinearGradient(p.x+7,p.y-15,p.x+7,p.y+112);
      beam.addColorStop(0,"#f4d69a18");beam.addColorStop(1,"#f4d69a00");
      ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(p.x+2,p.y-15);ctx.lineTo(p.x-24,p.y+108);ctx.lineTo(p.x+39,p.y+108);ctx.closePath();ctx.fill();
    });
    // Every car's lamps are drawn in its own local forward axis (+X), then rotated
    // by the same heading as its body. Background traffic has no angle field, so
    // derive it from its lane orientation and travel direction instead of defaulting east.
    const trafficHeading=v=>v.vertical?(v.dir>0?Math.PI/2:-Math.PI/2):(v.dir>0?0:Math.PI);
    const carLights=(v,bodyLength,bodyHalf,beamLength,beamSpread,headColor,tailColor="#ff4657")=>{
      const x=v.x,y=v.y,a=Number.isFinite(v.angle)?v.angle:trafficHeading(v);
      if(x<camera.x-beamLength||y<camera.y-beamLength||x>camera.x+width+beamLength||y>camera.y+height+beamLength)return;
      ctx.save();ctx.translate(x,y);ctx.rotate(a);
      // Twin headlight cones originate exactly at the two front lamp positions.
      for(const side of [-1,1]){
        const sy=side*bodyHalf*.55,sx=bodyLength*.39;
        const g=ctx.createLinearGradient(sx,sy,bodyLength*.5+beamLength,sy);
        g.addColorStop(0,headColor+"35");g.addColorStop(.38,headColor+"19");g.addColorStop(1,headColor+"00");
        ctx.fillStyle=g;ctx.beginPath();
        ctx.moveTo(sx,sy-2);ctx.lineTo(bodyLength*.5+beamLength,sy-beamSpread);
        ctx.lineTo(bodyLength*.5+beamLength,sy+beamSpread);ctx.lineTo(sx,sy+2);ctx.closePath();ctx.fill();
        const lamp=ctx.createRadialGradient(sx,sy,1,sx,sy,15);
        lamp.addColorStop(0,headColor+"66");lamp.addColorStop(1,headColor+"00");
        ctx.fillStyle=lamp;ctx.beginPath();ctx.arc(sx,sy,15,0,Math.PI*2);ctx.fill();
      }
      // Broad low-intensity road spill blends the twin beams into one readable
      // pool of light. It is drawn in vehicle-local coordinates, so it follows
      // the exact same heading as the headlights on every vehicle type.
      const spillStart=bodyLength*.42,spillEnd=bodyLength*.5+beamLength*.82;
      const spill=ctx.createLinearGradient(spillStart,0,spillEnd,0);
      spill.addColorStop(0,headColor+"16");spill.addColorStop(.42,headColor+"0d");spill.addColorStop(1,headColor+"00");
      ctx.fillStyle=spill;ctx.beginPath();
      ctx.moveTo(spillStart,-beamSpread*.42);ctx.lineTo(spillEnd,-beamSpread*1.2);
      ctx.lineTo(spillEnd,beamSpread*1.2);ctx.lineTo(spillStart,beamSpread*.42);ctx.closePath();ctx.fill();
      // Narrow road glints sit beneath the headlight wash, suggesting polished
      // asphalt without implying permanent wet-road or weather gameplay.
      for(const side of [-1,1]){
        const glintX=spillStart+beamLength*.34;
        const glintY=side*bodyHalf*.78;
        const glint=ctx.createLinearGradient(glintX,glintY,spillEnd,glintY+side*beamSpread*.22);
        glint.addColorStop(0,headColor+"16");glint.addColorStop(.32,headColor+"0b");glint.addColorStop(1,headColor+"00");
        ctx.fillStyle=glint;ctx.beginPath();
        ctx.moveTo(glintX,glintY-1.1);ctx.lineTo(spillEnd,glintY+side*beamSpread*.22-1.8);
        ctx.lineTo(spillEnd,glintY+side*beamSpread*.22+1.8);ctx.lineTo(glintX,glintY+1.1);ctx.closePath();ctx.fill();
      }
      // Rear lamps glow and cast a short reflected red trail behind the vehicle,
      // never sideways; both the glow and trail rotate with the car body.
      const rearX=-bodyLength*.48;
      const tailTrail=ctx.createLinearGradient(rearX,0,rearX-44,0);
      tailTrail.addColorStop(0,tailColor+"20");tailTrail.addColorStop(1,tailColor+"00");
      ctx.fillStyle=tailTrail;ctx.beginPath();
      ctx.moveTo(rearX, -bodyHalf*.52);ctx.lineTo(rearX-44,-bodyHalf*1.05);
      ctx.lineTo(rearX-44,bodyHalf*1.05);ctx.lineTo(rearX,bodyHalf*.52);ctx.closePath();ctx.fill();
      const rear=ctx.createRadialGradient(rearX,0,1,rearX,0,20);
      rear.addColorStop(0,tailColor+"66");rear.addColorStop(1,tailColor+"00");
      ctx.fillStyle=rear;ctx.beginPath();ctx.ellipse(rearX,0,20,bodyHalf*1.25,0,0,Math.PI*2);ctx.fill();
      // Brake lamps intensify only while a vehicle is actively slowing or held at a stop.
      const braking=!!v.braking||(Number.isFinite(v.currentSpeed)&&v.currentSpeed<(v.cruiseSpeed||64)*.72);
      if(braking){
        const intensity=.72+.18*Math.sin(now*18);
        const brakeGlow=ctx.createRadialGradient(rearX,0,1,rearX,0,28);
        brakeGlow.addColorStop(0,"#ff263e"+Math.round(intensity*150).toString(16).padStart(2,"0"));
        brakeGlow.addColorStop(1,"#ff263e00");
        ctx.fillStyle=brakeGlow;ctx.beginPath();ctx.ellipse(rearX,0,28,bodyHalf*1.55,0,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    };
    vehicles.forEach(v=>{if(v.health>0)carLights(v,46,12,104,25,"#ffe7b2");});
    policeVehicles.forEach(v=>{if(v.health>0)carLights(v,46,12,104,25,v.responding&&Math.floor(now*7)%2?"#4da6ff":"#f04444");});
    cityTraffic.forEach(v=>carLights(v,46,12,96,23,"#f7e2b5"));
    freewayTraffic.forEach(v=>carLights(v,46,12,110,24,"#f7e2b5"));
    buildings.forEach(b=>{
      if(b.x+b.w<camera.x-100||b.y+b.h<camera.y-100||b.x>camera.x+width+100||b.y>camera.y+height+100)return;
      const pulse=.88+.12*Math.sin(now*1.35+b.id*.7);
      pool(b.x+b.w*.5,b.y+b.h+18,Math.min(76,b.w*.48),b.neon,.075*pulse);
    });
    ctx.restore();
  }

  function drawCinematicScreenGrade(){
    window.ChaosRendering.drawCinematicScreenGrade({ctx,width,height,cityClock});
  }

  // 2.5D street-prop depth pass: lamp posts and park furniture overlap actors
  // on the far side of their ground plane without changing collision geometry.
  function drawStreetPropOcclusion(){
    window.ChaosRendering.drawStreetPropOcclusion({ctx,activeVehicle,player,ACTOR_RADIUS,enemies,policeUnits,policeVehicles,vehicles,pedestrians,CIVILIAN_RADIUS,cityTraffic,freewayTraffic,WORLD,camera,width,height,props});
  }

function drawTreeOcclusion(){
    window.ChaosRendering.drawTreeOcclusion({ctx,activeVehicle,player,enemies,policeUnits,policeVehicles,vehicles,pedestrians,CIVILIAN_RADIUS,cityTraffic,props,camera,width,height});
  }

  function drawBuildingOcclusion(){
    window.ChaosRendering.drawBuildingOcclusion({
      ctx,player,activeVehicle,enemies,policeUnits,policeVehicles,vehicles,
      pedestrians,cityTraffic,freewayTraffic,buildings,seeded,camera,width,height
    });
  }

  // Shared camera-local actor set for the foreground architecture passes.
  // The city can contain many active officers, civilians and vehicles; only
  // actors near the viewport can affect the visible storefront projections.
  function collectVisibleDepthActors(margin=180){
    const left=camera.x-margin,top=camera.y-margin;
    const right=camera.x+width+margin,bottom=camera.y+height/CAMERA_PITCH+margin;
    const actors=[];
    const add=(actor,r)=>{
      if(actor&&actor.x>=left-r&&actor.y>=top-r&&actor.x<=right+r&&actor.y<=bottom+r)
        actors.push({x:actor.x,y:actor.y,r});
    };
    if(!activeVehicle)add(player,ACTOR_RADIUS);else add(activeVehicle,25);
    enemies.forEach(e=>{if(e.health>0)add(e,e.r||13);});
    policeUnits.forEach(c=>{if(c.health>0)add(c,c.r||13);});
    policeVehicles.forEach(v=>{if(v.health>0)add(v,24);});
    vehicles.forEach(v=>{if(v.health>0&&v!==activeVehicle)add(v,23);});
    pedestrians.forEach(p=>add(p,CIVILIAN_RADIUS));
    cityTraffic.forEach(v=>add(v,17));
    return {actors,left,top,right,bottom};
  }

  // Projecting storefront hardware remains in front of actors behind the building.
  // Only the canopy, awning and blade sign are redrawn; facade graphics stay on the wall.
  function drawBuildingFixtureOcclusion(){
    const {actors,left,top,right,bottom}=collectVisibleDepthActors(180);
    buildings.forEach(b=>{
      if(b.w<=64||b.x+b.w<left||b.x>right||b.y+b.h+80<top||b.y>bottom)return;
      const height=b.massHeight||(b.type==="tower"?44:b.type==="glass"?36:b.type==="industrial"?29:b.type==="club"||b.type==="stripClub"?33:25);
      const depthX=Math.round(height*.62),depthY=Math.round(height*.42);
      const entrySeed=seeded(b.id*307+41),doorW=Math.max(15,Math.min(24,b.w*.13));
      const doorX=b.x+b.w*(.43+entrySeed*.12),doorY=b.y+b.h+depthY*.34,doorH=Math.max(18,Math.min(27,b.h*.24));
      const canopyY=doorY-5,canopyOut=Math.max(10,depthY*.38);
      const hasBlade=b.type==="shop"||b.type==="club"||b.type==="stripClub";
      const awnY=doorY-doorH*.88,awnX=doorX-7,awnW=doorW+14,proj=Math.max(5,depthX*.22);
      const signX=doorX+doorW+13+proj,signY=doorY-doorH*.72,signH=Math.max(19,doorH*.68);
      const fixtureLeft=hasBlade?Math.min(doorX-10,signX-6):doorX-10;
      const fixtureRight=hasBlade?signX+10:doorX+doorW+10;
      const fixtureTop=hasBlade?Math.min(canopyY-4,awnY-2,signY):canopyY-4;
      const fixtureBottom=Math.max(doorY+canopyOut*.55+3,awnY+proj*.42+2,hasBlade?signY+signH:doorY);
      const behind=actors.some(a=>a.y+a.r<b.y+b.h+depthY+1&&a.y+a.r>b.y-10&&a.x+a.r>fixtureLeft&&a.x-a.r<fixtureRight&&a.y-a.r<fixtureBottom&&a.y+a.r>fixtureTop);
      if(!behind)return;
      ctx.save();
      ctx.fillStyle="#02040a88";ctx.beginPath();
      ctx.moveTo(doorX-9,canopyY+2);ctx.lineTo(doorX+doorW+9,canopyY+2);
      ctx.lineTo(doorX+doorW+9+canopyOut*.22,canopyY+canopyOut*.52+3);
      ctx.lineTo(doorX-9+canopyOut*.22,canopyY+canopyOut*.52+3);ctx.closePath();ctx.fill();
      ctx.fillStyle=b.type==="industrial"?"#d39b37":b.neon;ctx.globalAlpha=.78;ctx.beginPath();
      ctx.moveTo(doorX-9,canopyY-3);ctx.lineTo(doorX+doorW+9,canopyY-3);
      ctx.lineTo(doorX+doorW+9+canopyOut*.22,canopyY+canopyOut*.52);
      ctx.lineTo(doorX-9+canopyOut*.22,canopyY+canopyOut*.52);ctx.closePath();ctx.fill();ctx.globalAlpha=1;
      ctx.strokeStyle="#dce5edaa";ctx.lineWidth=1;ctx.beginPath();
      ctx.moveTo(doorX-7,canopyY-3);ctx.lineTo(doorX-7,doorY+doorH*.12);
      ctx.moveTo(doorX+doorW+7,canopyY-3);ctx.lineTo(doorX+doorW+7,doorY+doorH*.12);ctx.stroke();
      ctx.strokeStyle=b.neon;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(doorX-8,canopyY-3);ctx.lineTo(doorX+doorW+8,canopyY-3);ctx.stroke();
      if(hasBlade){
        ctx.fillStyle="#050812";ctx.beginPath();ctx.moveTo(awnX,awnY);ctx.lineTo(awnX+awnW,awnY);
        ctx.lineTo(awnX+awnW+proj,awnY+proj*.42);ctx.lineTo(awnX+proj,awnY+proj*.42);ctx.closePath();ctx.fill();
        ctx.fillStyle=b.neon+"bb";ctx.beginPath();ctx.moveTo(awnX+1,awnY+1);ctx.lineTo(awnX+awnW-1,awnY+1);
        ctx.lineTo(awnX+awnW+proj-1,awnY+proj*.42-1);ctx.lineTo(awnX+proj+1,awnY+proj*.42-1);ctx.closePath();ctx.fill();
        ctx.strokeStyle="#dce5ef99";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(awnX+proj,awnY+proj*.42);ctx.lineTo(awnX+awnW+proj,awnY+proj*.42);ctx.stroke();
        for(let stripe=1;stripe<5;stripe++){const sx=awnX+awnW*stripe/5;ctx.strokeStyle="#f5e6ff88";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(sx,awnY+1);ctx.lineTo(sx+proj,awnY+proj*.42);ctx.stroke();}
        ctx.strokeStyle="#69798b";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(signX-5,signY+4);ctx.lineTo(signX-1,signY+4);ctx.lineTo(signX-1,signY+signH*.5);ctx.stroke();
        ctx.fillStyle="#080d18";ctx.fillRect(signX,signY,8,signH);
        ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=7;ctx.fillRect(signX+2,signY+3,4,signH-6);ctx.shadowBlur=0;
        ctx.strokeStyle="#d8e2ee99";ctx.lineWidth=1;ctx.strokeRect(signX-.5,signY-.5,9,signH+1);
      }
      ctx.restore();
    });
  }

  // Foreground architectural pass: projecting balconies and wall-mounted fire escapes
  // are redrawn over actors occupying the far side of their building planes.
  function drawBuildingProjectionOcclusion(){
    const {actors,left,top,right,bottom}=collectVisibleDepthActors(180);
    buildings.forEach(b=>{
      if(b.x+b.w+40<left||b.x>right||b.y+b.h+80<top||b.y>bottom)return;
      const height=b.massHeight||(b.type==="tower"?44:b.type==="glass"?36:b.type==="industrial"?29:b.type==="club"||b.type==="stripClub"?33:25);
      const depthY=Math.round(height*.42),frontY=b.y+b.h+depthY;
      // Projecting balcony decks and rails occupy the front building elevation.
      if(b.w>78){
        const balconyCount=b.w>155?3:2;
        for(let bi=0;bi<balconyCount;bi++){
          const bw=Math.min(34,(b.w-28)/balconyCount-5);
          const bx=b.x+14+bi*((b.w-28)/balconyCount),by=frontY+2;
          const behind=actors.some(a=>a.x+a.r>bx-3&&a.x-a.r<bx+bw+3&&a.y+a.r<by+5&&a.y+a.r>by-18);
          if(!behind)continue;
          ctx.save();
          ctx.fillStyle="#020308aa";ctx.fillRect(bx+3,by+5,bw,5);
          ctx.fillStyle="#202a37";ctx.fillRect(bx,by,bw,4);
          ctx.fillStyle="#81909e";ctx.fillRect(bx,by-5,2,7);ctx.fillRect(bx+bw-2,by-5,2,7);
          ctx.strokeStyle="#aebdca";ctx.lineWidth=1.2;ctx.beginPath();
          ctx.moveTo(bx,by-4);ctx.lineTo(bx+bw,by-4);
          for(let rail=1;rail<5;rail++){const rx=bx+bw*rail/5;ctx.moveTo(rx,by-4);ctx.lineTo(rx,by+1);}
          ctx.stroke();ctx.strokeStyle=b.neon+"88";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(bx+2,by+2);ctx.lineTo(bx+bw-2,by+2);ctx.stroke();
          ctx.restore();
        }
      }
      // Industrial and tower fire escapes sit on the exposed right-hand elevation.
      if(b.type==="industrial"||b.type==="tower"){
        const fx=b.x+b.w-13,top=b.y+b.h*.34,bottom=frontY+4;
        const behind=actors.some(a=>Math.abs(a.x-fx)<(a.r||8)+18&&a.y+a.r>top-5&&a.y-a.r<bottom&&a.y+a.r<frontY+8);
        if(behind){
          ctx.save();
          ctx.strokeStyle="#101923";ctx.lineWidth=4;ctx.beginPath();
          ctx.moveTo(fx-5,top);ctx.lineTo(fx-5,bottom);ctx.moveTo(fx+5,top);ctx.lineTo(fx+5,bottom);ctx.stroke();
          ctx.strokeStyle="#a9b6c2";ctx.lineWidth=1.2;ctx.beginPath();
          ctx.moveTo(fx-5,top);ctx.lineTo(fx-5,bottom);ctx.moveTo(fx+5,top);ctx.lineTo(fx+5,bottom);
          for(let rung=top+5;rung<bottom;rung+=7){ctx.moveTo(fx-5,rung);ctx.lineTo(fx+5,rung);}ctx.stroke();
          for(let landing=0;landing<2;landing++){
            const ly=top+(bottom-top)*(landing+.5)/2;
            ctx.fillStyle="#263442";ctx.fillRect(fx-13,ly,26,3);
            ctx.strokeStyle="#aab8c5";ctx.lineWidth=1;ctx.strokeRect(fx-13,ly-4,26,7);
          }
          ctx.restore();
        }
      }
    });
  }

  // Wet asphalt reflection layer: restrained neon and streetlamp reflections,
  // generated from the fixed city grid so the pattern stays stable between frames.
  function drawWetRoadReflections(){
    window.ChaosRendering.drawWetRoadReflections({ctx,camera,width,height,WORLD,cityClock,seeded});
  }

  // Raised 2.5D traffic signal assemblies. Their lamps share the traffic AI's exact cycle.
  function drawTrafficSignals(){
    window.ChaosRendering.drawTrafficSignals({ctx,WORLD,camera,width,height,cityClock,trafficSignalGreen});
  }


  function drawOverheadUtilityCables(){
    window.ChaosRendering.drawOverheadUtilityCables({ctx,WORLD,camera,width,height});
  }

  function drawNprArchitectureAccents(){
    buildings.forEach(b=>{
      if(b.x+b.w<camera.x-100||b.y+b.h<camera.y-100||b.x>camera.x+width+100||b.y>camera.y+height/CAMERA_PITCH+100)return;
      const h=b.massHeight||(b.type==="tower"?44:b.type==="glass"?36:b.type==="industrial"?29:25);
      const dx=Math.round(h*.62),dy=Math.round(h*.42);
      ctx.save();ctx.lineJoin="round";
      ctx.strokeStyle="#02050bd9";ctx.lineWidth=3.2;
      ctx.beginPath();ctx.moveTo(b.x,b.y+b.h);ctx.lineTo(b.x+b.w,b.y+b.h);ctx.lineTo(b.x+b.w+dx,b.y+b.h+dy);ctx.stroke();
      ctx.strokeStyle="#b8c8d766";ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(b.x+2,b.y+2);ctx.lineTo(b.x+b.w-2,b.y+2);ctx.lineTo(b.x+b.w+dx-2,b.y+dy+2);ctx.stroke();
      ctx.strokeStyle=(b.neon||"#7acbe8")+"55";ctx.lineWidth=1.1;
      ctx.beginPath();ctx.moveTo(b.x+b.w+dx-1,b.y+dy+3);ctx.lineTo(b.x+b.w+dx-1,b.y+b.h+dy-2);ctx.stroke();
      ctx.globalAlpha=.22;ctx.strokeStyle="#d5dce5";ctx.lineWidth=.7;
      for(let k=0;k<3;k++){const yy=b.y+b.h*.28+k*b.h*.17,xx=b.x+b.w+dx*.34+(k%2)*5;ctx.beginPath();ctx.moveTo(xx,yy);ctx.lineTo(xx+3,yy+5);ctx.lineTo(xx+1,yy+10);ctx.stroke();}
      ctx.restore();
    });
  }

  function drawElevatedHighway(){
    // 4-lane raised expressway: two eastbound lanes, two westbound lanes,
    // full-width shoulders and a raised central divider.
    const y=620,top=y-55,bottom=y+55;
    if(y<camera.y-150||y>camera.y+height/CAMERA_PITCH+150)return;
    // Isolate bridge rendering from leftover actor/neon canvas effects. The
    // roadway slab must be fully opaque so street-level headlights and glow
    // can never bleed through the freeway artwork.
    ctx.save();
    ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
    ctx.shadowBlur=0;ctx.shadowColor="transparent";
    const shadow=ctx.createLinearGradient(0,bottom-2,0,790);
    shadow.addColorStop(0,"#02040a99");shadow.addColorStop(.55,"#02040a55");shadow.addColorStop(1,"#02040a00");
    ctx.fillStyle=shadow;ctx.fillRect(0,bottom,WORLD.w,72);
    const deck=ctx.createLinearGradient(0,top,0,bottom);
    deck.addColorStop(0,"#8995a2");deck.addColorStop(.12,"#485462");deck.addColorStop(.55,"#252f3c");deck.addColorStop(1,"#111a25");
    ctx.fillStyle=deck;ctx.fillRect(0,top,WORLD.w,bottom-top);
    ctx.fillStyle="#0b111b";ctx.fillRect(0,top+6,WORLD.w,bottom-top-12);
    // Raised central concrete median separates opposing traffic streams.
    ctx.fillStyle="#101923";ctx.fillRect(0,y-6,WORLD.w,12);
    ctx.fillStyle="#64717e";ctx.fillRect(0,y-6,WORLD.w,2);
    ctx.fillStyle="#263443";ctx.fillRect(0,y+4,WORLD.w,2);
    ctx.fillStyle="#c5d0d8";ctx.fillRect(0,y-1,WORLD.w,2);
    ctx.fillStyle="#b9c6d288";ctx.fillRect(0,top+1,WORLD.w,1.5);
    ctx.fillStyle="#d5e0eb66";ctx.fillRect(0,bottom-2,WORLD.w,1.5);
    for(let x=0;x<WORLD.w;x+=90){ctx.fillStyle="#c7d1dc18";ctx.fillRect(x,top+7,2,bottom-top-14);}
    for(const edge of [top+4,bottom-7]){
      ctx.fillStyle="#182330";ctx.fillRect(0,edge,WORLD.w,5);
      ctx.fillStyle="#aab7c877";ctx.fillRect(0,edge,WORLD.w,1);
    }
    for(let x=0;x<WORLD.w;x+=150){ctx.fillStyle="#0c1420";ctx.fillRect(x,bottom-1,8,12);ctx.fillStyle="#657383";ctx.fillRect(x+1,bottom,2,9);}
    ctx.fillStyle="#252f3c";
    ctx.beginPath();ctx.moveTo(0,top);ctx.lineTo(210,y-17);ctx.lineTo(210,y+17);ctx.lineTo(0,bottom);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(WORLD.w,top);ctx.lineTo(WORLD.w-210,y-17);ctx.lineTo(WORLD.w-210,y+17);ctx.lineTo(WORLD.w,bottom);ctx.closePath();ctx.fill();
    // Raised concrete barriers with reflective caps, expansion joints and light posts.
    for(const edgeY of [top+3,bottom-3]){
      ctx.fillStyle="#101923";ctx.fillRect(0,edgeY,WORLD.w,7);
      ctx.fillStyle="#9eabb8";ctx.fillRect(0,edgeY,WORLD.w,2);
      ctx.fillStyle="#d7e0e8";ctx.globalAlpha=.22;ctx.fillRect(0,edgeY+2,WORLD.w,1);ctx.globalAlpha=1;
      for(let x=36;x<WORLD.w;x+=72){
        ctx.fillStyle="#e6b94b";ctx.fillRect(x,edgeY+2,9,3);
        ctx.fillStyle="#dce5ed";ctx.fillRect(x+1,edgeY-3,2,4);
      }
    }
    // Overhead gantries and directional freeway boards add unmistakable highway scale.
    [480,1200,1920].forEach((gx,i)=>{
      ctx.fillStyle="#121b27";ctx.fillRect(gx-3,top-35,6,35);
      ctx.fillStyle="#7f8d9b";ctx.fillRect(gx-1,top-34,2,32);
      ctx.fillStyle="#111a28";ctx.fillRect(gx-48,top-51,96,18);
      ctx.strokeStyle="#aebbc8";ctx.lineWidth=1;ctx.strokeRect(gx-48,top-51,96,18);
      ctx.fillStyle=i===1?"#e6b94b":"#39d353";ctx.font="900 7px Inter";ctx.textAlign="center";
      ctx.fillText("CHAOS FREEWAY",gx,top-39);
      ctx.fillStyle="#e8edf3";ctx.font="bold 6px Inter";ctx.fillText("THROUGH TRAFFIC",gx,top-32);
    });
    // Dashed lane separators: one between the two lanes in each direction.
    ctx.strokeStyle="#f4f0dfcc";ctx.lineWidth=1.8;ctx.setLineDash([28,19]);
    ctx.beginPath();
    ctx.moveTo(0,y-22);ctx.lineTo(WORLD.w,y-22);
    ctx.moveTo(0,y+22);ctx.lineTo(WORLD.w,y+22);
    ctx.stroke();ctx.setLineDash([]);
    // Continuous shoulder lines and rumble strips make the road edges readable.
    ctx.strokeStyle="#f8f5e8dd";ctx.lineWidth=2;ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(0,y-48);ctx.lineTo(WORLD.w,y-48);
    ctx.moveTo(0,y+48);ctx.lineTo(WORLD.w,y+48);
    ctx.stroke();
    ctx.strokeStyle="#e7edf477";ctx.lineWidth=1;ctx.setLineDash([5,5]);
    ctx.beginPath();
    ctx.moveTo(0,y-53);ctx.lineTo(WORLD.w,y-53);
    ctx.moveTo(0,y+53);ctx.lineTo(WORLD.w,y+53);
    ctx.stroke();ctx.setLineDash([]);
    // Repeating directional arrows are painted into the center of each lane.
    for(let x=100;x<WORLD.w;x+=240){
      for(const laneY of [y-34,y-10,y+10,y+34]){
        const dir=laneY<y?1:-1;
        // The arrowhead is on the positive X axis; mirror it for westbound lanes.
        // The previous path put its point on negative Y, so every marker looked northbound.
        ctx.save();ctx.translate(x,laneY);ctx.scale(dir,1);
        ctx.fillStyle="#f3f6f9b8";ctx.beginPath();
        ctx.moveTo(10,0);ctx.lineTo(1,-6);ctx.lineTo(1,-2.4);
        ctx.lineTo(-9,-2.4);ctx.lineTo(-9,2.4);ctx.lineTo(1,2.4);
        ctx.lineTo(1,6);ctx.closePath();ctx.fill();
        ctx.restore();
      }
    }
    // Shoulder rumble blocks and reflectors.
    for(let x=30;x<WORLD.w;x+=84){
      ctx.fillStyle="#d9e0e855";ctx.fillRect(x,y-52,20,1.5);
      ctx.fillRect(x,y+50,20,1.5);
    }
    ctx.fillStyle="#e6b94b";ctx.font="900 11px Inter";ctx.textAlign="left";ctx.fillText("CHAOS FREEWAY  ·  ELEVATED",camera.x+28,y-39);
    // Reinforce only the lower fascia edge. The old full-width plate was
    // painted over the driving surface and erased lane markings and ramp merges.
    ctx.shadowBlur=0;ctx.globalAlpha=1;ctx.fillStyle="#111a25";
    ctx.fillRect(0,bottom-3,WORLD.w,5);
    ctx.fillStyle="#9eabb8";ctx.fillRect(0,bottom-3,WORLD.w,1.5);
    ctx.restore();
  }
  function drawRailwayStation(){
    const y=1500;if(y<camera.y-110||y>camera.y+height/CAMERA_PITCH+110)return;
    // Platform foundation, raised curb and tactile warning strip.
    ctx.fillStyle="#050a11";ctx.fillRect(1034,y-48,332,31);
    ctx.fillStyle="#172330";ctx.fillRect(1038,y-49,324,27);
    ctx.fillStyle="#344454";ctx.fillRect(1040,y-47,320,22);
    ctx.fillStyle="#9aa8b6";ctx.fillRect(1040,y-47,320,2);
    ctx.fillStyle="#e6b94b";ctx.fillRect(1040,y-27,320,3);
    ctx.fillStyle="#101923";ctx.fillRect(1047,y-43,306,13);
    for(let x=1056;x<1348;x+=36){
      ctx.fillStyle="#536474";ctx.fillRect(x,y-43,2,13);
      ctx.fillStyle="#d6e1e9";ctx.fillRect(x+2,y-43,1,13);
    }
    // Raised lamp columns and a shelter with a roof plane, fascia and supports.
    [1060,1340].forEach(x=>{
      ctx.fillStyle="#0b111a";ctx.fillRect(x-4,y-83,8,39);
      ctx.fillStyle="#8797a7";ctx.fillRect(x-1,y-82,2,35);
      ctx.fillStyle="#f4d995";ctx.shadowColor="#f4d995";ctx.shadowBlur=9;
      ctx.beginPath();ctx.arc(x,y-85,4,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
    });
    ctx.fillStyle="#080d15";ctx.beginPath();ctx.moveTo(1115,y-68);ctx.lineTo(1285,y-68);ctx.lineTo(1293,y-61);ctx.lineTo(1123,y-61);ctx.closePath();ctx.fill();
    ctx.fillStyle="#536579";ctx.fillRect(1120,y-68,160,4);
    ctx.fillStyle="#aebbc8";ctx.fillRect(1122,y-68,156,1.5);
    [1126,1274].forEach(x=>{ctx.fillStyle="#253746";ctx.fillRect(x,y-62,3,17);ctx.fillStyle="#9aa9b8";ctx.fillRect(x+1,y-62,1,17);});
    // Dedicated 2.5D railway right-of-way: raised ballast, timber sleepers,
    // steel rail webs and bright rail heads. This is no longer a trolley road.
    const trackLeft=Math.max(0,Math.floor((camera.x-60)/24)*24);
    const trackRight=Math.min(WORLD.w,camera.x+width+60);
    const trackTop=y-31,trackBottom=y+31,faceDepth=8;
    ctx.fillStyle="#070c13";ctx.beginPath();ctx.moveTo(trackLeft,trackTop+3);ctx.lineTo(trackRight,trackTop+3);ctx.lineTo(trackRight,trackBottom+3);ctx.lineTo(trackLeft,trackBottom+3);ctx.closePath();ctx.fill();
    ctx.fillStyle="#343c45";ctx.beginPath();ctx.moveTo(trackLeft,trackTop);ctx.lineTo(trackRight,trackTop);ctx.lineTo(trackRight,trackBottom);ctx.lineTo(trackLeft,trackBottom);ctx.closePath();ctx.fill();
    // Near-side ballast fascia gives the track bed a visible raised edge.
    ctx.fillStyle="#171f29";ctx.beginPath();ctx.moveTo(trackLeft,trackBottom-3);ctx.lineTo(trackRight,trackBottom-3);ctx.lineTo(trackRight,trackBottom+faceDepth);ctx.lineTo(trackLeft,trackBottom+faceDepth);ctx.closePath();ctx.fill();
    ctx.strokeStyle="#697783";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(trackLeft,trackTop);ctx.lineTo(trackRight,trackTop);ctx.moveTo(trackLeft,trackBottom);ctx.lineTo(trackRight,trackBottom);ctx.stroke();
    ctx.fillStyle="#242c35";ctx.fillRect(trackLeft,y-25,trackRight-trackLeft,50);
    // Repeated timber ties sit across the full bed with a dark front bevel and a worn top edge.
    for(let x=trackLeft;x<trackRight;x+=24){
      ctx.fillStyle="#211c1a";ctx.beginPath();ctx.moveTo(x+2,y-24);ctx.lineTo(x+20,y-24);ctx.lineTo(x+20,y+27);ctx.lineTo(x+2,y+27);ctx.closePath();ctx.fill();
      ctx.fillStyle="#765b43";ctx.fillRect(x+1,y-23,17,47);
      ctx.fillStyle="#b69a73";ctx.fillRect(x+2,y-22,2,44);
      ctx.fillStyle="#4b392b";ctx.fillRect(x+2,y+22,16,3);
      ctx.fillStyle="#8e7558";ctx.fillRect(x+4,y-21,12,1.5);
    }
    // Twin steel rails: dark shadow, deep web, broad foot and polished raised head.
    [-13,13].forEach(offset=>{
      const railY=y+offset;
      ctx.fillStyle="#090e15";ctx.fillRect(trackLeft,railY-5,trackRight-trackLeft,12);
      ctx.fillStyle="#34424f";ctx.fillRect(trackLeft,railY-3,trackRight-trackLeft,8);
      ctx.fillStyle="#758797";ctx.fillRect(trackLeft,railY-3,trackRight-trackLeft,3);
      ctx.fillStyle="#c8d4dd";ctx.fillRect(trackLeft,railY-4,trackRight-trackLeft,2);
      ctx.fillStyle="#eef4f7";ctx.fillRect(trackLeft,railY-4,trackRight-trackLeft,1);
      ctx.fillStyle="#253440";ctx.fillRect(trackLeft,railY+4,trackRight-trackLeft,2);
      for(let x=trackLeft+5;x<trackRight;x+=24){
        ctx.fillStyle="#1d2934";ctx.fillRect(x,railY-6,5,4);
        ctx.fillStyle="#c0cbd3";ctx.fillRect(x+1,railY-5,1.5,1.5);
      }
    });
    // Ballast shoulder markers distinguish the permanent railway from asphalt.
    ctx.fillStyle="#d1a958";ctx.globalAlpha=.85;
    ctx.fillRect(trackLeft,trackTop-2,trackRight-trackLeft,1.5);
    ctx.fillRect(trackLeft,trackBottom+faceDepth,trackRight-trackLeft,1.5);
    ctx.globalAlpha=1;
  }
  function drawRailCrossingSignals(){
    window.ChaosRendering.drawRailCrossingSignals({ctx,WORLD,cityClock,railCrossingActive});
  }

function drawCityTrain(){
    window.ChaosRendering.drawCityTrain({ctx,cityTrain,WORLD,camera,height,CAMERA_PITCH,cityClock});
  }

function drawFreewaySupportPlots(){
    window.ChaosRendering.drawFreewaySupportPlots({ctx,freewayPierPlots,camera,width,height,CAMERA_PITCH});
  }

  // Attraction renderer intentionally dormant while carnival and circus are withdrawn.
  function drawAttractionGrounds(){}
  function drawStreetNameSigns(){
    const minX=Math.max(0,Math.floor((camera.x-130)/WORLD.block)),maxX=Math.min(verticalStreetNames.length-1,Math.ceil((camera.x+width+130)/WORLD.block));
    const minY=Math.max(0,Math.floor((camera.y-130)/WORLD.block)),maxY=Math.min(horizontalStreetNames.length-1,Math.ceil((camera.y+height/CAMERA_PITCH+130)/WORLD.block));
    for(let ix=minX;ix<=maxX;ix++)for(let iy=minY;iy<=maxY;iy++){
      const x=ix*WORLD.block+WORLD.road/2+WORLD.sidewalk/2+8,y=iy*WORLD.block+WORLD.road/2+WORLD.sidewalk/2+8;
      if(attractionZones.some(z=>x>=z.x&&x<=z.x+z.w&&y>=z.y&&y<=z.y+z.h))continue;
      ctx.fillStyle="#050a12";ctx.beginPath();ctx.ellipse(x+4,y+5,15,7,0,0,Math.PI*2);ctx.fill();ctx.fillStyle="#263544";ctx.fillRect(x-2,y-43,4,47);ctx.fillStyle="#9aa9b8";ctx.fillRect(x-1,y-42,1,44);
      const plate=(px,py,w,label,fill)=>{ctx.fillStyle="#07111a";ctx.fillRect(px,py,w,12);ctx.fillStyle=fill;ctx.fillRect(px+1,py+1,w-2,10);ctx.strokeStyle="#aab9c8";ctx.lineWidth=.7;ctx.strokeRect(px+.5,py+.5,w-1,11);ctx.fillStyle="#f1f5f7";ctx.font="900 6.5px Inter";ctx.textAlign="center";ctx.fillText(label,px+w/2,py+8,w-5);};
      plate(x-52,y-40,104,verticalStreetName(ix),"#245aa8");plate(x-52,y-26,104,horizontalStreetName(iy),"#287447");
    }
  }
  // RENDER PIPELINE — base surfaces → district campuses → architecture → actors → occlusion → screen grade.
  function drawWorld() {
    if(interiorHome){drawHomeInterior();return;}
    if(interiorGarage){drawGarageInterior();return;}
    if(interiorBuilding){drawBuildingInterior();return;}
    ctx.fillStyle = "#101319"; ctx.fillRect(0, 0, width, height);
    ctx.save();
    // Pitch the ground plane before translating the camera; camera.y stays in world coordinates.
    // This keeps the player anchored while travelling north or south.
    ctx.translate(0,cameraOffsetY());ctx.scale(1,CAMERA_PITCH);ctx.translate(-camera.x,-camera.y);
    // PASS 1 · Ground plane, road grid, intersections and street markings.
    // Asphalt, sidewalks, curb seams and detailed lane markings.
    ctx.fillStyle="#11161b";ctx.fillRect(0,0,WORLD.w,WORLD.h);
    for(let x=0;x<=WORLD.w;x+=WORLD.block){
      const left=x-WORLD.road/2;
      ctx.fillStyle="#242832";ctx.fillRect(left,0,WORLD.road,WORLD.h);
      ctx.fillStyle="#343640";ctx.fillRect(left-WORLD.sidewalk,0,WORLD.sidewalk,WORLD.h);ctx.fillRect(left+WORLD.road,0,WORLD.sidewalk,WORLD.h);
      ctx.fillStyle="#0c1015";ctx.fillRect(left-2,0,2,WORLD.h);ctx.fillRect(left+WORLD.road,0,2,WORLD.h);
      ctx.strokeStyle="#e0b96a38";ctx.lineWidth=2;ctx.setLineDash([22,24]);for(let seg=0;seg<WORLD.h;seg+=WORLD.block){ctx.beginPath();ctx.moveTo(x,seg+54);ctx.lineTo(x,Math.min(WORLD.h,seg+WORLD.block-54));ctx.stroke();}ctx.setLineDash([]);
      ctx.strokeStyle="#e7e5d51d";ctx.lineWidth=1;ctx.setLineDash([8,22]);
      ctx.beginPath();ctx.moveTo(left+13,0);ctx.lineTo(left+13,WORLD.h);ctx.moveTo(left+WORLD.road-13,0);ctx.lineTo(left+WORLD.road-13,WORLD.h);ctx.stroke();ctx.setLineDash([]);
      for(let y=0;y<WORLD.h;y+=52){ctx.fillStyle="#d6d8df12";ctx.fillRect(left+6,y,3,20);ctx.fillRect(left+WORLD.road-9,y,3,20);}
       ctx.strokeStyle="#d9e0e866";ctx.lineWidth=1.5;ctx.setLineDash([13,10]);ctx.beginPath();ctx.moveTo(x-31,0);ctx.lineTo(x-31,WORLD.h);ctx.moveTo(x+31,0);ctx.lineTo(x+31,WORLD.h);ctx.stroke();ctx.setLineDash([]);
       for(let seg=42;seg<WORLD.h;seg+=42){const within=seg%WORLD.block;if(within<44||within>WORLD.block-44)continue;ctx.strokeStyle="#d9e0e84d";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left+5,seg);ctx.lineTo(left+31,seg);ctx.moveTo(left+WORLD.road-31,seg);ctx.lineTo(left+WORLD.road-5,seg);ctx.stroke();}
    }
    for(let y=0;y<=WORLD.h;y+=WORLD.block){
      const top=y-WORLD.road/2;
      ctx.fillStyle="#242832";ctx.fillRect(0,top,WORLD.w,WORLD.road);
      ctx.fillStyle="#343640";ctx.fillRect(0,top-WORLD.sidewalk,WORLD.w,WORLD.sidewalk);ctx.fillRect(0,top+WORLD.road,WORLD.w,WORLD.sidewalk);
      ctx.fillStyle="#0c1015";ctx.fillRect(0,top-2,WORLD.w,2);ctx.fillRect(0,top+WORLD.road,WORLD.w,2);
      ctx.strokeStyle="#e0b96a38";ctx.lineWidth=2;ctx.setLineDash([22,24]);for(let seg=0;seg<WORLD.w;seg+=WORLD.block){ctx.beginPath();ctx.moveTo(seg+54,y);ctx.lineTo(Math.min(WORLD.w,seg+WORLD.block-54),y);ctx.stroke();}ctx.setLineDash([]);
      ctx.strokeStyle="#e7e5d51d";ctx.lineWidth=1;ctx.setLineDash([8,22]);
      ctx.beginPath();ctx.moveTo(0,top+13);ctx.lineTo(WORLD.w,top+13);ctx.moveTo(0,top+WORLD.road-13);ctx.lineTo(WORLD.w,top+WORLD.road-13);ctx.stroke();ctx.setLineDash([]);
      for(let x=0;x<WORLD.w;x+=52){ctx.fillStyle="#d6d8df12";ctx.fillRect(x,top+6,20,3);ctx.fillRect(x,top+WORLD.road-9,20,3);}
       ctx.strokeStyle="#d9e0e866";ctx.lineWidth=1.5;ctx.setLineDash([13,10]);ctx.beginPath();ctx.moveTo(0,y-31);ctx.lineTo(WORLD.w,y-31);ctx.moveTo(0,y+31);ctx.lineTo(WORLD.w,y+31);ctx.stroke();ctx.setLineDash([]);
       for(let seg=42;seg<WORLD.w;seg+=42){const within=seg%WORLD.block;if(within<44||within>WORLD.block-44)continue;ctx.strokeStyle="#d9e0e84d";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(seg,top+5);ctx.lineTo(seg,top+31);ctx.moveTo(seg,top+WORLD.road-31);ctx.lineTo(seg,top+WORLD.road-5);ctx.stroke();}
    }
    // 2.5D curb bevels: layered gutter shadow, vertical curb face and lit sidewalk lip.
    // These are purely visual and follow the existing road grid exactly.
    for(let x=0;x<=WORLD.w;x+=WORLD.block){
      const left=x-WORLD.road/2,right=left+WORLD.road;
      const edgeA=ctx.createLinearGradient(left-WORLD.sidewalk,0,left,0);
      edgeA.addColorStop(0,"#111820");edgeA.addColorStop(.58,"#343a43");edgeA.addColorStop(1,"#59616a");
      ctx.fillStyle=edgeA;ctx.fillRect(left-WORLD.sidewalk,0,WORLD.sidewalk,WORLD.h);
      const edgeB=ctx.createLinearGradient(right,0,right+WORLD.sidewalk,0);
      edgeB.addColorStop(0,"#59616a");edgeB.addColorStop(.42,"#343a43");edgeB.addColorStop(1,"#111820");
      ctx.fillStyle=edgeB;ctx.fillRect(right,0,WORLD.sidewalk,WORLD.h);
      ctx.fillStyle="#090d13";ctx.fillRect(left-1,0,2,WORLD.h);ctx.fillRect(right-1,0,2,WORLD.h);
      ctx.strokeStyle="#b9c3ce24";ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(left-16,0);ctx.lineTo(left-16,WORLD.h);ctx.moveTo(right+15,0);ctx.lineTo(right+15,WORLD.h);ctx.stroke();
    }
    for(let y=0;y<=WORLD.h;y+=WORLD.block){
      const top=y-WORLD.road/2,bottom=top+WORLD.road;
      const edgeA=ctx.createLinearGradient(0,top-WORLD.sidewalk,0,top);
      edgeA.addColorStop(0,"#111820");edgeA.addColorStop(.58,"#343a43");edgeA.addColorStop(1,"#59616a");
      ctx.fillStyle=edgeA;ctx.fillRect(0,top-WORLD.sidewalk,WORLD.w,WORLD.sidewalk);
      const edgeB=ctx.createLinearGradient(0,bottom,0,bottom+WORLD.sidewalk);
      edgeB.addColorStop(0,"#59616a");edgeB.addColorStop(.42,"#343a43");edgeB.addColorStop(1,"#111820");
      ctx.fillStyle=edgeB;ctx.fillRect(0,bottom,WORLD.w,WORLD.sidewalk);
      ctx.fillStyle="#090d13";ctx.fillRect(0,top-1,WORLD.w,2);ctx.fillRect(0,bottom-1,WORLD.w,2);
      ctx.strokeStyle="#b9c3ce24";ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(0,top-16);ctx.lineTo(WORLD.w,top-16);ctx.moveTo(0,bottom+15);ctx.lineTo(WORLD.w,bottom+15);ctx.stroke();
    }
    // Road-edge gutter channels and curb drainage slots add a readable asphalt-to-curb transition.
    // These marks are purely visual; they do not alter road width, lanes or vehicle paths.
    for(let x=0;x<=WORLD.w;x+=WORLD.block){
      if(x<camera.x-50||x>camera.x+width+50)continue;
      const left=x-WORLD.road/2,right=left+WORLD.road;
      for(let y=Math.max(0,Math.floor((camera.y-80)/WORLD.block)*WORLD.block);y<Math.min(WORLD.h,camera.y+height/CAMERA_PITCH+100);y+=WORLD.block){
        ctx.strokeStyle="#070b10a8";ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(left+4,y+8);ctx.lineTo(left+4,Math.min(WORLD.h,y+WORLD.block-8));ctx.moveTo(right-4,y+8);ctx.lineTo(right-4,Math.min(WORLD.h,y+WORLD.block-8));ctx.stroke();
        ctx.strokeStyle="#9aa8b51c";ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(left+6,y+8);ctx.lineTo(left+6,Math.min(WORLD.h,y+WORLD.block-8));ctx.moveTo(right-6,y+8);ctx.lineTo(right-6,Math.min(WORLD.h,y+WORLD.block-8));ctx.stroke();
        // Drain slots are kept away from intersection corners and crossing approaches.
        for(const edge of [left+8,right-8]){
          const drainY=y+WORLD.block*.5;
          ctx.fillStyle="#080d13";ctx.fillRect(edge-3,drainY-9,6,18);
          ctx.strokeStyle="#78869266";ctx.lineWidth=.7;
          for(let slot=-5;slot<=5;slot+=5){ctx.beginPath();ctx.moveTo(edge-2,drainY+slot);ctx.lineTo(edge+2,drainY+slot);ctx.stroke();}
        }
      }
    }
    for(let y=0;y<=WORLD.h;y+=WORLD.block){
      if(y<camera.y-50||y>camera.y+height/CAMERA_PITCH+50)continue;
      const top=y-WORLD.road/2,bottom=top+WORLD.road;
      for(let x=Math.max(0,Math.floor((camera.x-80)/WORLD.block)*WORLD.block);x<Math.min(WORLD.w,camera.x+width+100);x+=WORLD.block){
        ctx.strokeStyle="#070b10a8";ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(x+8,top+4);ctx.lineTo(Math.min(WORLD.w,x+WORLD.block-8),top+4);ctx.moveTo(x+8,bottom-4);ctx.lineTo(Math.min(WORLD.w,x+WORLD.block-8),bottom-4);ctx.stroke();
        ctx.strokeStyle="#9aa8b51c";ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(x+8,top+6);ctx.lineTo(Math.min(WORLD.w,x+WORLD.block-8),top+6);ctx.moveTo(x+8,bottom-6);ctx.lineTo(Math.min(WORLD.w,x+WORLD.block-8),bottom-6);ctx.stroke();
        for(const edge of [top+8,bottom-8]){
          const drainX=x+WORLD.block*.5;
          ctx.fillStyle="#080d13";ctx.fillRect(drainX-9,edge-3,18,6);
          ctx.strokeStyle="#78869266";ctx.lineWidth=.7;
          for(let slot=-5;slot<=5;slot+=5){ctx.beginPath();ctx.moveTo(drainX+slot,edge-2);ctx.lineTo(drainX+slot,edge+2);ctx.stroke();}
        }
      }
    }
    // Crosswalk bars and corner tactile paving.
    for(let x=0;x<=WORLD.w;x+=WORLD.block)for(let y=0;y<=WORLD.h;y+=WORLD.block){
      ctx.fillStyle="#d7d9e02b";
      for(let i=-4;i<=4;i++){ctx.fillRect(x+i*8-2,y-47,4,17);ctx.fillRect(x+i*8-2,y+30,4,17);ctx.fillRect(x-47,y+i*8-2,17,4);ctx.fillRect(x+30,y+i*8-2,17,4);}
      ctx.fillStyle="#e0b96a44";ctx.fillRect(x-48,y-48,9,9);ctx.fillRect(x+39,y-48,9,9);ctx.fillRect(x-48,y+39,9,9);ctx.fillRect(x+39,y+39,9,9);
    }
    // Raised-looking intersection paint: stop bars and lane arrows reinforce the road plane.
    // Markings follow the existing right-hand traffic lanes and remain purely visual.
    for(let ix=0;ix<=WORLD.w;ix+=WORLD.block)for(let iy=0;iy<=WORLD.h;iy+=WORLD.block){
      if(ix<camera.x-100||iy<camera.y-100||ix>camera.x+width+100||iy>camera.y+height/CAMERA_PITCH+100)continue;
      ctx.save();
      ctx.fillStyle="#e8edf0a8";
      ctx.fillRect(ix-31,iy-59,28,3);ctx.fillRect(ix+3,iy+56,28,3);
      ctx.fillRect(ix-59,iy+3,3,28);ctx.fillRect(ix+56,iy-31,3,28);
      const arrow=(x,y,angle)=>{
        ctx.save();ctx.translate(x,y);ctx.rotate(angle);
        ctx.fillStyle="#d9e0e65c";ctx.strokeStyle="#eef2f477";ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(6,0);ctx.lineTo(2,0);
        ctx.lineTo(2,8);ctx.lineTo(-2,8);ctx.lineTo(-2,0);ctx.lineTo(-6,0);ctx.closePath();
        ctx.fill();ctx.stroke();ctx.restore();
      };
      arrow(ix-17,iy-91,Math.PI);arrow(ix+17,iy+91,0);
      arrow(ix-91,iy+17,Math.PI/2);arrow(ix+91,iy-17,-Math.PI/2);
      ctx.strokeStyle="#f2d99535";ctx.lineWidth=1;ctx.beginPath();
      ctx.moveTo(ix-34,iy-64);ctx.lineTo(ix-15,iy-64);
      ctx.moveTo(ix+15,iy+61);ctx.lineTo(ix+34,iy+61);
      ctx.moveTo(ix-64,iy+15);ctx.lineTo(ix-64,iy+34);
      ctx.moveTo(ix+61,iy-34);ctx.lineTo(ix+61,iy-15);
      ctx.stroke();ctx.restore();
    }
    // Beveled 2.5D curb-cut ramps at every marked crossing.
    // Highlighted lips, sloped concrete faces and tactile pads bridge road and sidewalk.
    // This is a render-only upgrade; pedestrian paths and traffic geometry are unchanged.
    const drawRamp=(points,edgeA,edgeB,accent)=>{
      const [a,b,c,d]=points;
      const ramp=ctx.createLinearGradient(a.x,a.y,c.x,c.y);
      ramp.addColorStop(0,"#303944");ramp.addColorStop(.48,"#202a34");ramp.addColorStop(1,"#111820");
      ctx.fillStyle=ramp;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.closePath();ctx.fill();
      // Raised curb lip on the sidewalk edge, with a dark vertical return on the road edge.
      ctx.strokeStyle="#aeb9c477";ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      ctx.strokeStyle="#05090fbb";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(d.x,d.y);ctx.lineTo(c.x,c.y);ctx.stroke();
      ctx.strokeStyle="#71808e66";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(edgeA.x,edgeA.y);ctx.lineTo(edgeB.x,edgeB.y);ctx.stroke();
      // Subtle district-colored reflectance at the ramp's outside shoulders.
      ctx.strokeStyle=accent+"44";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(d.x,d.y);ctx.moveTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.stroke();
      // Fine transverse scoring gives the sloped surface readable scale.
      ctx.strokeStyle="#c0c9d022";ctx.lineWidth=.7;
      for(let n=1;n<=2;n++){
        const t=n/3;
        ctx.beginPath();ctx.moveTo(a.x+(d.x-a.x)*t,a.y+(d.y-a.y)*t);ctx.lineTo(b.x+(c.x-b.x)*t,b.y+(c.y-b.y)*t);ctx.stroke();
      }
    };
    for(let x=0;x<=WORLD.w;x+=WORLD.block)for(let y=0;y<=WORLD.h;y+=WORLD.block){
      if(x<camera.x-110||y<camera.y-110||x>camera.x+width+110||y>camera.y+height/CAMERA_PITCH+110)continue;
      const accent=x>=WORLD.w/2?(y>=WORLD.h/2?"#ff5caa":"#e6b94b"):(y>=WORLD.h/2?"#54b987":"#a45cff");
      // North and south approaches: first edge touches the sidewalk, last edge meets asphalt.
      for(const sign of [-1,1]){
        const cy=y+sign*(WORLD.road/2+8);
        drawRamp([
          {x:x-17,y:cy-sign*8},{x:x+17,y:cy-sign*8},
          {x:x+12,y:cy+sign*10},{x:x-12,y:cy+sign*10}
        ],{x:x-12,y:cy+sign*8},{x:x+12,y:cy+sign*8},accent);
        // Tactile warning domes sit on the level sidewalk side of the ramp.
        ctx.fillStyle="#d4b47788";
        for(let d=-8;d<=8;d+=8)for(let t=0;t<2;t++){
          ctx.beginPath();ctx.ellipse(x+d,cy+sign*(11+t*5),1.35,1,0,0,Math.PI*2);ctx.fill();
        }
      }
      // West and east approaches.
      for(const sign of [-1,1]){
        const cx=x+sign*(WORLD.road/2+8);
        drawRamp([
          {x:cx-sign*8,y:y-17},{x:cx-sign*8,y:y+17},
          {x:cx+sign*10,y:y+12},{x:cx+sign*10,y:y-12}
        ],{x:cx+sign*8,y:y-12},{x:cx+sign*8,y:y+12},accent);
        ctx.fillStyle="#d4b47788";
        for(let d=-8;d<=8;d+=8)for(let t=0;t<2;t++){
          ctx.beginPath();ctx.ellipse(cx+sign*(11+t*5),y+d,1,1.35,0,0,Math.PI*2);ctx.fill();
        }
      }
    }
    // Environmental detail pass: pavement joints, manholes, road arrows and ground decals.
    for(let gy=0;gy<WORLD.h;gy+=WORLD.block)for(let gx=0;gx<WORLD.w;gx+=WORLD.block){
      const bx=gx+WORLD.road/2+WORLD.sidewalk+10,by=gy+WORLD.road/2+WORLD.sidewalk+10;
      const bw=WORLD.block-WORLD.road-2*(WORLD.sidewalk+10),bh=bw;
      if(bx>camera.x+width+20||by>camera.y+height+20||bx+bw<camera.x-20||by+bh<camera.y-20)continue;
      const n=seeded(gx*3+gy*7);
      // District-specific sidewalk inlays: a restrained paving signature per quarter.
      const sidewalkAccent=gx>=WORLD.w/2
        ? (gy>=WORLD.h/2?"#ff5caa":"#e6b94b")
        : (gy>=WORLD.h/2?"#54b987":"#a45cff");
      ctx.save();ctx.globalAlpha=.16;ctx.strokeStyle=sidewalkAccent;ctx.lineWidth=2;
      // Narrow inset bands sit inside the existing sidewalk strips, never on the road.
      for(const sx of [gx+54,gx+WORLD.block-54]){
        ctx.beginPath();ctx.moveTo(sx,gy+68);ctx.lineTo(sx,gy+WORLD.block-68);ctx.stroke();
        for(let sy=gy+78;sy<gy+WORLD.block-72;sy+=36){
          ctx.beginPath();ctx.moveTo(sx-3,sy);ctx.lineTo(sx+3,sy+5);ctx.stroke();
        }
      }
      for(const sy of [gy+54,gy+WORLD.block-54]){
        ctx.beginPath();ctx.moveTo(gx+68,sy);ctx.lineTo(gx+WORLD.block-68,sy);ctx.stroke();
        for(let sx=gx+78;sx<gx+WORLD.block-72;sx+=36){
          ctx.beginPath();ctx.moveTo(sx,sy-3);ctx.lineTo(sx+5,sy+3);ctx.stroke();
        }
      }
      ctx.restore();
      // Concrete sidewalk slab joints and subtle drainage grates.
      ctx.strokeStyle="#aeb5c00b";ctx.lineWidth=1;
      for(let q=0;q<4;q++){const px=gx+q*74+22,py=gy+q*68+19;ctx.beginPath();ctx.moveTo(px,gy-WORLD.road/2+3);ctx.lineTo(px,gy+WORLD.road/2-3);ctx.stroke();ctx.beginPath();ctx.moveTo(gx-WORLD.road/2+3,py);ctx.lineTo(gx+WORLD.road/2-3,py);ctx.stroke();}
      // Small manhole and storm drain details stay on the asphalt, away from crossings.
      ctx.fillStyle="#090d12";ctx.beginPath();ctx.ellipse(gx+WORLD.road*.25,gy+WORLD.road*.22,7,4,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#77818d55";ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(gx+WORLD.road*.25,gy+WORLD.road*.22,7,4,0,0,Math.PI*2);ctx.stroke();
      for(let k=0;k<4;k++){ctx.beginPath();ctx.moveTo(gx+WORLD.road*.25-4+k*2.5,gy+WORLD.road*.22-2);ctx.lineTo(gx+WORLD.road*.25-4+k*2.5,gy+WORLD.road*.22+2);ctx.stroke();}
      // Sparse worn asphalt patches, fixed to the world grid (not frame-random).
      if(n>.48){ctx.fillStyle="#080c12";ctx.globalAlpha=.22;ctx.beginPath();ctx.ellipse(gx+WORLD.road*.72,gy+WORLD.road*.72,8+n*8,3+n*3,n*2,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}
    }
    // Subtle wet-road sheen catches nearby neon without obscuring lane markings.
    drawWetRoadReflections();
    // Directional arrows on the approach lanes, kept clear of crosswalk bars.
    for(let gx=0;gx<=WORLD.w;gx+=WORLD.block)for(let gy=0;gy<=WORLD.h;gy+=WORLD.block){
      ctx.save();ctx.translate(gx+WORLD.road*.25,gy+WORLD.road*.72);ctx.globalAlpha=.22;ctx.strokeStyle="#c7ccd5";ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(-5,-9);ctx.lineTo(0,-15);ctx.lineTo(5,-9);ctx.moveTo(0,-15);ctx.lineTo(0,4);ctx.stroke();ctx.restore();
    }
    drawOverheadUtilityCables();
    drawTrafficSignals();
    // Empty lots, planted trees and fully layered building rooftops.
    window.ChaosRendering.visiblePropsInBounds(props,camera.x-90,camera.y-90,camera.x+width+90,camera.y+height+90).forEach(p=>{
      if(p.type==="park"){
        ctx.fillStyle="#101c19";ctx.fillRect(p.x,p.y,p.w,p.h);
        ctx.fillStyle="#172923";ctx.fillRect(p.x+5,p.y+5,p.w-10,p.h-10);
        // Inset intersecting footpaths and a central plaza leave clear tree beds.
        ctx.fillStyle="#354039";ctx.fillRect(p.x+12,p.y+p.h*.43,p.w-24,18);ctx.fillRect(p.x+p.w*.43,p.y+12,18,p.h-24);
        ctx.fillStyle="#596052";ctx.fillRect(p.x+12,p.y+p.h*.43,p.w-24,2);ctx.fillRect(p.x+p.w*.43,p.y+12,2,p.h-24);
        ctx.fillStyle="#253a30";ctx.fillRect(p.x+p.w*.43-8,p.y+p.h*.43-8,34,34);
        ctx.strokeStyle="#6c987055";ctx.lineWidth=1;ctx.strokeRect(p.x+8,p.y+8,p.w-16,p.h-16);
        ctx.fillStyle="#203d2c";[[p.x+18,p.y+18],[p.x+p.w-42,p.y+18],[p.x+18,p.y+p.h-38],[p.x+p.w-42,p.y+p.h-38]].forEach(([gx,gy])=>ctx.fillRect(gx,gy,24,20));
        // Park fixtures: four benches, warm bollard lights and a planted central feature.
        const benches=[[p.x+p.w*.25,p.y+p.h*.43-7],[p.x+p.w*.75,p.y+p.h*.43+25],[p.x+p.w*.43-7,p.y+p.h*.25],[p.x+p.w*.43+25,p.y+p.h*.75]];
        benches.forEach(([bx,by],i)=>{ctx.fillStyle="#111820";ctx.fillRect(bx,by,17,5);ctx.fillStyle="#8b6040";ctx.fillRect(bx+1,by+1,15,2);ctx.fillStyle="#58616b";ctx.fillRect(bx+2,by+4,2,3);ctx.fillRect(bx+13,by+4,2,3);});
        const fx=p.x+p.w*.43+1,fy=p.y+p.h*.43+1;
        ctx.fillStyle="#0c1c24";ctx.beginPath();ctx.arc(fx,fy,8,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="#55dfff";ctx.lineWidth=1.5;ctx.shadowColor="#55dfff";ctx.shadowBlur=8;ctx.beginPath();ctx.arc(fx,fy,6,0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;
        ctx.fillStyle="#b5e9e1";ctx.beginPath();ctx.arc(fx,fy,2,0,Math.PI*2);ctx.fill();
        [[p.x+10,p.y+10],[p.x+p.w-10,p.y+10],[p.x+10,p.y+p.h-10],[p.x+p.w-10,p.y+p.h-10]].forEach(([lx,ly])=>{ctx.fillStyle="#f1d995";ctx.shadowColor="#f1d995";ctx.shadowBlur=7;ctx.beginPath();ctx.arc(lx,ly,2,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;});
      }else if(p.type==="bench"||p.type==="bin"||p.type==="utility"){
        // Compact curbside props sit within the sidewalk strip and cast grounded shadows.
        ctx.fillStyle="#02030888";ctx.beginPath();ctx.ellipse(p.x+7,p.y+4,p.type==="bench"?13:8,4,0,0,Math.PI*2);ctx.fill();
        if(p.type==="bench"){
          ctx.fillStyle="#111923";ctx.fillRect(p.x-1,p.y-7,19,5);ctx.fillStyle="#986b45";ctx.fillRect(p.x,p.y-6,17,2);
          ctx.fillStyle="#596675";ctx.fillRect(p.x+2,p.y-2,2,6);ctx.fillRect(p.x+14,p.y-2,2,6);
          ctx.strokeStyle="#a9b6c588";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(p.x,p.y-8);ctx.lineTo(p.x+17,p.y-8);ctx.stroke();
        }else if(p.type==="bin"){
          ctx.fillStyle="#172b32";ctx.fillRect(p.x+1,p.y-10,11,12);ctx.fillStyle="#354e57";ctx.fillRect(p.x,p.y-11,13,3);
          ctx.fillStyle="#72c9bd";ctx.fillRect(p.x+3,p.y-8,2,7);ctx.fillStyle="#101a21";ctx.fillRect(p.x+5,p.y-8,5,7);
        }else{
          ctx.fillStyle="#111923";ctx.fillRect(p.x,p.y-13,15,15);ctx.fillStyle="#263746";ctx.fillRect(p.x+2,p.y-11,11,11);
          ctx.strokeStyle="#8195a7";ctx.lineWidth=1;ctx.strokeRect(p.x+2.5,p.y-10.5,10,10);
          ctx.fillStyle="#e6b94b";ctx.fillRect(p.x+4,p.y-8,7,1);ctx.fillRect(p.x+4,p.y-5,7,1);
        }
      }else if(p.type==="streetSign"){
        // Slim reflective street-name blade on a raised post with a cast ground shadow.
        ctx.fillStyle="#02030877";ctx.beginPath();ctx.ellipse(p.x+2,p.y+3,7,3,0,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="#202b38";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(p.x,p.y+2);ctx.lineTo(p.x,p.y-24);ctx.stroke();
        ctx.strokeStyle="#9ba9b8";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(p.x-1,p.y+1);ctx.lineTo(p.x-1,p.y-23);ctx.stroke();
        const signColor=["#164b42","#254a68","#55416d","#6a5128"][p.variant%4];
        ctx.fillStyle="#09121c";ctx.fillRect(p.x-10,p.y-25,25,9);ctx.fillStyle=signColor;ctx.fillRect(p.x-9,p.y-24,23,7);
        ctx.fillStyle="#dce9ef";ctx.fillRect(p.x-6,p.y-22,15,1);ctx.fillStyle="#b8d6dd";ctx.fillRect(p.x-6,p.y-19,10,1);
        ctx.fillStyle="#f2d995";ctx.fillRect(p.x+12,p.y-22,1,3);
      }else if(p.type==="lamp"){
        // 2.5D streetlamp pool: a soft warm ellipse sits on the pavement beneath
        // each fixed lamp, giving the pole a readable light source and ground contact.
        ctx.save();ctx.globalCompositeOperation="screen";
        const pool=ctx.createRadialGradient(p.x+7,p.y+1,2,p.x+7,p.y+1,48);
        pool.addColorStop(0,"#f2d99530");pool.addColorStop(.34,"#f2d9951b");pool.addColorStop(.72,"#f2d99508");pool.addColorStop(1,"#f2d99500");
        ctx.fillStyle=pool;ctx.beginPath();ctx.ellipse(p.x+7,p.y+1,46,25,-.18,0,Math.PI*2);ctx.fill();
        ctx.restore();
        ctx.fillStyle="#02030888";ctx.beginPath();ctx.ellipse(p.x+2,p.y+5,7,4,0,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="#667182";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(p.x,p.y+3);ctx.lineTo(p.x,p.y-15);ctx.lineTo(p.x+5,p.y-18);ctx.stroke();
        ctx.fillStyle="#171e2a";ctx.fillRect(p.x+2,p.y-21,9,5);
        ctx.fillStyle="#f2d995";ctx.shadowColor="#f2d995";ctx.shadowBlur=12;ctx.beginPath();ctx.arc(p.x+7,p.y-18,2.5,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
        ctx.strokeStyle="#9ba9b855";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(p.x-3,p.y+3);ctx.lineTo(p.x+3,p.y+3);ctx.stroke();
      }else{
        // Multi-layer canopy tree: broad ground shadow, raised trunk and overlapping foliage tiers.
        ctx.fillStyle="#020508a8";ctx.beginPath();ctx.ellipse(p.x+5,p.y+8,17,9,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle="#07110e";ctx.beginPath();ctx.ellipse(p.x+2,p.y+5,14,7,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle="#65442d";ctx.fillRect(p.x-2,p.y-5,5,13);
        ctx.fillStyle="#9b7048";ctx.fillRect(p.x-1,p.y-4,1.5,10);
        ctx.strokeStyle="#4c382b";ctx.lineWidth=2.2;ctx.lineCap="round";
        ctx.beginPath();ctx.moveTo(p.x,p.y-2);ctx.lineTo(p.x-7,p.y-10);ctx.moveTo(p.x+1,p.y-1);ctx.lineTo(p.x+8,p.y-9);ctx.stroke();
        const canopy=ctx.createRadialGradient(p.x-5,p.y-15,2,p.x,p.y-8,20);
        canopy.addColorStop(0,"#67966a");canopy.addColorStop(.42,"#2f694b");canopy.addColorStop(.78,"#1c4937");canopy.addColorStop(1,"#10291f");
        ctx.fillStyle=canopy;ctx.beginPath();ctx.ellipse(p.x,p.y-11,15,13,0,0,Math.PI*2);ctx.fill();
        // Three overlapping crown lobes create a sculpted, diorama-like silhouette.
        [[-8,-13,8,9],[7,-15,9,10],[0,-21,8,9]].forEach(([ox,oy,rx,ry],i)=>{
          ctx.fillStyle=i===2?"#477b55":i===1?"#285f43":"#356f4b";
          ctx.beginPath();ctx.ellipse(p.x+ox,p.y+oy,rx,ry,-.18,0,Math.PI*2);ctx.fill();
        });
        ctx.strokeStyle="#91c48b88";ctx.lineWidth=1.1;ctx.beginPath();ctx.arc(p.x-2,p.y-16,8,3.45,5.25);ctx.stroke();
        ctx.fillStyle="#b4d69a55";ctx.beginPath();ctx.ellipse(p.x-5,p.y-17,4,2.2,-.55,0,Math.PI*2);ctx.fill();
        ctx.fillStyle="#0e3025aa";ctx.beginPath();ctx.ellipse(p.x+5,p.y-5,7,3,0,0,Math.PI*2);ctx.fill();
      }
    });
    // PASS 2 · Destination campuses and landmark structures sit above the street plane.
    drawAttractionGrounds();
    drawStreetNameSigns();
    drawFreewaySupportPlots();
    // Pedestrian-only alley cuts between mixed-use parcels; kept clear of road lanes.
    alleyways.forEach(p=>{
      if(p.x+p.w<camera.x-40||p.y+p.h<camera.y-40||p.x>camera.x+width+40||p.y>camera.y+height/CAMERA_PITCH+40)return;
      ctx.fillStyle="#171c22";ctx.fillRect(p.x,p.y,p.w,p.h);
      ctx.fillStyle="#2b3038";ctx.fillRect(p.x+2,p.y+2,Math.max(0,p.w-4),Math.max(0,p.h-4));
      ctx.strokeStyle="#8b929d35";ctx.lineWidth=1;ctx.setLineDash([5,7]);ctx.strokeRect(p.x+4,p.y+4,Math.max(0,p.w-8),Math.max(0,p.h-8));ctx.setLineDash([]);
      ctx.fillStyle="#0a0e13";ctx.fillRect(p.x,p.y,Math.min(3,p.w),p.h);ctx.fillRect(p.x,p.y, p.w,Math.min(3,p.h));
    });
    // PASS 3 · Building masses, facades, entrances and district architecture.
    buildings.forEach(b=>{
      if(b.x+b.w<camera.x-90||b.y+b.h<camera.y-90||b.x>camera.x+width+90||b.y>camera.y+height+90)return;
      // 2.5D massing: long cast shadow, elevated side planes and diagonal corner seams.
      const towerHeight=b.massHeight||(b.type==="tower"?44:b.type==="glass"?36:b.type==="industrial"?29:b.type==="club"||b.type==="stripClub"?33:25);
      const depthX=Math.round(towerHeight*.62),depthY=Math.round(towerHeight*.42);
      // 2.5D foundation contact shadow: softens the building-to-ground transition
      // and follows the same southeast extrusion as the existing facade depth.
      const shadowX=b.x+b.w*.5+depthX*.48,shadowY=b.y+b.h+depthY*.72;
      const shadowRx=Math.min(190,b.w*.72+depthX),shadowRy=Math.min(82,18+depthY+b.h*.08);
      const foundation=ctx.createRadialGradient(shadowX,shadowY,Math.max(5,shadowRx*.12),shadowX,shadowY,shadowRx);
      foundation.addColorStop(0,"#02040a66");foundation.addColorStop(.52,"#02040a38");foundation.addColorStop(1,"#02040a00");
      ctx.fillStyle=foundation;ctx.beginPath();ctx.ellipse(shadowX,shadowY,shadowRx,shadowRy,.12,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#020308b8";ctx.beginPath();ctx.moveTo(b.x+10,b.y+12);ctx.lineTo(b.x+b.w+depthX+8,b.y+depthY+12);ctx.lineTo(b.x+b.w+depthX+8,b.y+b.h+depthY+12);ctx.lineTo(b.x+depthX+8,b.y+b.h+depthY+12);ctx.closePath();ctx.fill();
      ctx.fillStyle="#080b13";ctx.beginPath();ctx.moveTo(b.x,b.y+b.h);ctx.lineTo(b.x+b.w,b.y+b.h);ctx.lineTo(b.x+b.w+depthX,b.y+b.h+depthY);ctx.lineTo(b.x+depthX,b.y+b.h+depthY);ctx.closePath();ctx.fill();
      ctx.fillStyle="#202431";ctx.beginPath();ctx.moveTo(b.x+depthX,b.y+b.h+depthY-3);ctx.lineTo(b.x+b.w+depthX,b.y+b.h+depthY-3);ctx.lineTo(b.x+b.w+depthX,b.y+b.h+depthY);ctx.lineTo(b.x+depthX,b.y+b.h+depthY);ctx.closePath();ctx.fill();
      ctx.strokeStyle=b.neon+"66";ctx.lineWidth=1;
      for(let f=1;f<=3;f++){const fy=b.y+b.h+depthY*f/4;ctx.beginPath();ctx.moveTo(b.x+depthX*f/4,fy);ctx.lineTo(b.x+b.w+depthX*f/4,fy);ctx.stroke();}
      ctx.fillStyle="#0c111c";ctx.beginPath();ctx.moveTo(b.x+b.w,b.y);ctx.lineTo(b.x+b.w+depthX,b.y+depthY);ctx.lineTo(b.x+b.w+depthX,b.y+b.h+depthY);ctx.lineTo(b.x+b.w,b.y+b.h);ctx.closePath();ctx.fill();
      ctx.strokeStyle="#9caec044";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(b.x+b.w+depthX-1,b.y+depthY);ctx.lineTo(b.x+b.w+depthX-1,b.y+b.h+depthY);ctx.stroke();
      const facadeRows=Math.max(2,Math.floor(towerHeight/8));
      for(let f=0;f<facadeRows;f++){
        const fy=b.y+depthY+(b.h/facadeRows)*f+4;
        ctx.fillStyle=seeded(b.id*47+f)>.35?b.neon+"aa":"#344052";
        ctx.fillRect(b.x+b.w+depthX*.28,fy,Math.max(3,depthX*.48),3);
      }
      ctx.fillStyle="#090c13";ctx.fillRect(b.x-3,b.y-3,b.w+7,b.h+7);
      ctx.fillStyle=b.roof;ctx.fillRect(b.x,b.y,b.w,b.h);
      ctx.fillStyle=b.color;ctx.fillRect(b.x+5,b.y+5,b.w-10,b.h-10);
      // Raised roof coping and inset bevel catch the scene lighting like a miniature set.
      ctx.fillStyle="#ffffff0b";ctx.fillRect(b.x+6,b.y+6,b.w-12,3);
      ctx.fillStyle="#02040a55";ctx.fillRect(b.x+6,b.y+b.h-9,b.w-12,3);
      ctx.strokeStyle="#b9c7d522";ctx.lineWidth=1;ctx.strokeRect(b.x+6.5,b.y+6.5,b.w-13,b.h-13);
      ctx.fillStyle=b.neon+"22";ctx.fillRect(b.x+8,b.y+8,b.w-16,2);
      ctx.strokeStyle=b.neon+"aa";ctx.lineWidth=2;ctx.strokeRect(b.x+2,b.y+2,b.w-4,b.h-4);
      // Roof panel seams and raised HVAC equipment.
      ctx.strokeStyle="#d8dbe51c";ctx.lineWidth=1;
      for(let yy=b.y+12;yy<b.y+b.h-8;yy+=26){ctx.beginPath();ctx.moveTo(b.x+8,yy);ctx.lineTo(b.x+b.w-8,yy);ctx.stroke();}
      const unitW=Math.max(22,Math.min(42,b.w*.24));
      [[b.x+13,b.y+14],[b.x+b.w-unitW-13,b.y+b.h-36]].forEach(([ux,uy],i)=>{
        ctx.fillStyle="#111722";ctx.fillRect(ux,uy,unitW,21);
        ctx.strokeStyle="#7c899b88";ctx.strokeRect(ux,uy,unitW,21);
        ctx.fillStyle="#394456";ctx.fillRect(ux+4,uy+4,unitW-8,3);
        for(let k=0;k<3;k++){ctx.strokeStyle="#9ca9b744";ctx.beginPath();ctx.moveTo(ux+5+k*5,uy+10);ctx.lineTo(ux+5+k*5,uy+17);ctx.stroke();}
      });
      // Roof access hatch with a small warning stripe.
      const hx=b.x+b.w*.55,hy=b.y+b.h*.18;
      ctx.fillStyle="#11151e";ctx.fillRect(hx,hy,Math.min(30,b.w*.22),18);
      ctx.strokeStyle="#aab5c466";ctx.strokeRect(hx,hy,Math.min(30,b.w*.22),18);
      ctx.fillStyle="#e6b94b";ctx.fillRect(hx+3,hy+3,Math.min(24,b.w*.18),2);
      // District-specific rooftop silhouettes: compact penthouses, service stacks and parapet caps.
      // All placements are seeded from the building ID, so the skyline never flickers.
      const roofSeed=seeded(b.id*73+19),roofX=b.x+b.w*(.28+roofSeed*.34),roofY=b.y+b.h*(.28+seeded(b.id*17)*.34);
      const roofW=Math.max(24,Math.min(b.w*.34,48)),roofH=b.type==="tower"?25:b.type==="glass"?18:b.type==="industrial"?15:17;
      if(b.type==="tower"||b.type==="glass"){
        ctx.fillStyle="#090f19";ctx.fillRect(roofX,roofY,roofW,roofH);
        ctx.fillStyle=b.roof;ctx.fillRect(roofX+3,roofY+3,roofW-6,roofH-5);
        ctx.strokeStyle="#b8c7d955";ctx.lineWidth=1;ctx.strokeRect(roofX+.5,roofY+.5,roofW-1,roofH-1);
        ctx.fillStyle=b.neon+"88";ctx.fillRect(roofX+5,roofY+5,roofW-10,2);
        ctx.fillStyle="#080d15";ctx.fillRect(roofX+roofW*.62,roofY-7,4,8);
        ctx.strokeStyle="#aab8c577";ctx.beginPath();ctx.moveTo(roofX+roofW*.64,roofY-7);ctx.lineTo(roofX+roofW*.64,roofY-15);ctx.stroke();
      }else if(b.type==="industrial"){
        for(let stack=0;stack<2;stack++){
          const sx=roofX+stack*(roofW*.48);
          ctx.fillStyle="#0a1018";ctx.fillRect(sx,roofY-5,roofW*.34,roofH+5);
          ctx.fillStyle="#596575";ctx.fillRect(sx-2,roofY-7,roofW*.34+4,3);
          ctx.strokeStyle="#aab8c566";ctx.strokeRect(sx+.5,roofY-4,roofW*.34-1,roofH+3);
          ctx.fillStyle=b.neon+"66";ctx.fillRect(sx+3,roofY+3,2,roofH-1);
        }
      }else{
        const capW=Math.min(roofW,b.w*.46);
        ctx.fillStyle="#0a1018";ctx.fillRect(roofX,roofY,capW,roofH);
        ctx.fillStyle=b.roof;ctx.fillRect(roofX+2,roofY+2,capW-4,roofH-4);
        ctx.fillStyle=b.neon+"88";ctx.fillRect(roofX+4,roofY+4,capW-8,2);
        ctx.strokeStyle="#aab8c566";ctx.strokeRect(roofX+.5,roofY+.5,capW-1,roofH-1);
      }
      // Seeded roofline variants give neighboring blocks distinct silhouettes.
      // These raised details are visual-only; building footprints and collision stay unchanged.
      if(b.w>96){
        const variant=b.architecture%4;
        if((b.type==="tower"||b.type==="glass")&&variant===1){
          const mx=b.x+b.w*.72,my=b.y+b.h*.22;
          ctx.fillStyle="#070c15";ctx.fillRect(mx-7,my-5,14,10);
          ctx.fillStyle="#566477";ctx.fillRect(mx-5,my-3,10,3);
          ctx.strokeStyle="#b9c8d8aa";ctx.lineWidth=1.4;
          ctx.beginPath();ctx.moveTo(mx,my-5);ctx.lineTo(mx,my-31);
          ctx.moveTo(mx-7,my-22);ctx.lineTo(mx+7,my-22);
          ctx.moveTo(mx-4,my-14);ctx.lineTo(mx+4,my-14);ctx.stroke();
          ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=7;
          ctx.fillRect(mx-1.5,my-32,3,3);ctx.shadowBlur=0;
        }else if((b.type==="tower"||b.type==="glass")&&variant===2){
          const tx=b.x+b.w*.22,ty=b.y+b.h*.23;
          ctx.fillStyle="#080d16";ctx.fillRect(tx,ty+5,27,15);
          ctx.fillStyle="#687789";ctx.fillRect(tx-2,ty+3,31,4);
          ctx.fillStyle="#303c4b";ctx.beginPath();ctx.ellipse(tx+13.5,ty+5,14,4,0,0,Math.PI*2);ctx.fill();
          ctx.strokeStyle="#aab8c777";ctx.lineWidth=1;ctx.strokeRect(tx+2,ty+8,23,11);
          ctx.strokeStyle="#d2deeb66";ctx.beginPath();
          ctx.moveTo(tx+5,ty+20);ctx.lineTo(tx+5,ty+24);
          ctx.moveTo(tx+22,ty+20);ctx.lineTo(tx+22,ty+24);ctx.stroke();
        }else if(b.type==="industrial"&&variant===1){
          const sx=b.x+b.w*.18,sy=b.y+b.h*.2,sw=Math.min(66,b.w*.58);
          ctx.fillStyle="#080d15";ctx.fillRect(sx,sy,sw,25);
          ctx.fillStyle="#536171";ctx.fillRect(sx+3,sy+3,sw-6,19);
          ctx.strokeStyle="#d4dce655";ctx.lineWidth=1;
          for(let panel=0;panel<4;panel++){
            const px=sx+5+panel*(sw-10)/4;
            ctx.beginPath();ctx.moveTo(px,sy+4);ctx.lineTo(px+7,sy+20);ctx.stroke();
          }
          ctx.fillStyle=b.neon+"88";ctx.fillRect(sx+4,sy+22,sw-8,2);
        }else if(b.type!=="industrial"&&variant===3){
          const sx=b.x+b.w*.18,sy=b.y+b.h*.72,sw=Math.min(58,b.w*.58);
          ctx.fillStyle="#080d15";ctx.fillRect(sx,sy,sw,13);
          ctx.fillStyle="#26384a";ctx.fillRect(sx+3,sy+3,sw-6,7);
          ctx.strokeStyle="#8bbbd477";ctx.lineWidth=1;
          for(let panel=0;panel<3;panel++){
            const px=sx+5+panel*(sw-10)/3;
            ctx.strokeRect(px,sy+3,Math.max(4,(sw-16)/3),7);
          }
        }
      }
      // Continuous raised coping breaks the flat roof outline into a dimensional parapet.
      ctx.fillStyle="#9baabd55";ctx.fillRect(b.x+4,b.y+3,b.w-8,2);
      ctx.fillStyle="#050910";ctx.fillRect(b.x+4,b.y+b.h-5,b.w-8,2);
      // Perimeter windows and lit vertical facade bands.
      const count=Math.max(2,Math.floor((b.w-24)/22));
      for(let i=0;i<count;i++){
        const wx=b.x+13+i*((b.w-28)/count);
        const lit=seeded(b.id*31+i)>.28;
        ctx.fillStyle="#080d16";ctx.fillRect(wx,b.y+5,9,4);ctx.fillRect(wx,b.y+b.h-9,9,4);
        ctx.fillStyle=lit?b.neon:"#637080";ctx.globalAlpha=lit?.72:.24;
        ctx.fillRect(wx+2,b.y+6,5,2);ctx.fillRect(wx+2,b.y+b.h-8,5,2);ctx.globalAlpha=1;
      }
      const sideCount=Math.max(2,Math.floor((b.h-28)/25));
      for(let i=0;i<sideCount;i++){
        const wy=b.y+14+i*((b.h-30)/sideCount),lit=seeded(b.id*19+i)>.3;
        ctx.fillStyle="#080d16";ctx.fillRect(b.x+5,wy,4,9);ctx.fillRect(b.x+b.w-9,wy,4,9);
        ctx.fillStyle=lit?b.neon:"#637080";ctx.globalAlpha=lit?.7:.22;
        ctx.fillRect(b.x+6,wy+2,2,5);ctx.fillRect(b.x+b.w-8,wy+2,2,5);ctx.globalAlpha=1;
      }
      // 2.5D side elevation: inset window bays follow the building's extruded
      // plane, so the right wall reads as a real vertical surface rather than a flat stripe.
      ctx.save();
      const sideRows=Math.max(2,Math.min(5,Math.floor(b.h/34)));
      for(let row=0;row<sideRows;row++){
        const v=.13+row*(.72/Math.max(1,sideRows-1));
        for(let col=0;col<2;col++){
          const u0=.16+col*.43,u1=u0+.25;
          const y0=b.y+v*b.h, y1=y0+Math.min(11,b.h*.12);
          const x0=b.x+b.w+u0*depthX, x1=b.x+b.w+u1*depthX;
          const skew=(u1-u0)*depthY;
          const lit=seeded(b.id*137+row*11+col)>.27;
          ctx.fillStyle="#030711";ctx.beginPath();
          ctx.moveTo(x0,y0+u0*depthY);ctx.lineTo(x1,y0+u1*depthY);
          ctx.lineTo(x1,y1+u1*depthY);ctx.lineTo(x0,y1+u0*depthY);ctx.closePath();ctx.fill();
          ctx.fillStyle=lit?(row%3===0?"#f2d995aa":b.neon+"bb"):"#34425299";
          ctx.beginPath();ctx.moveTo(x0+1,y0+u0*depthY+1);ctx.lineTo(x1-1,y0+u1*depthY+1);
          ctx.lineTo(x1-1,y1+u1*depthY-1);ctx.lineTo(x0+1,y1+u0*depthY-1);ctx.closePath();ctx.fill();
          ctx.strokeStyle="#c5d2df55";ctx.lineWidth=.65;
          ctx.beginPath();ctx.moveTo((x0+x1)/2,y0+((u0+u1)/2)*depthY+1);
          ctx.lineTo((x0+x1)/2,y1+((u0+u1)/2)*depthY-1);ctx.stroke();
        }
      }
      // Projected structural piers and floor plates make the extruded wall read as
      // a stack of real storeys instead of a single dark slab. Keep these on the
      // visible side plane so the top-down roof footprint and collision stay intact.
      const pierCount=b.type==="tower"?3:b.type==="glass"?2:1;
      ctx.lineWidth=1;
      for(let pier=0;pier<=pierCount;pier++){
        const u=.08+(.84*pier/pierCount);
        const px=b.x+b.w+u*depthX;
        const py=b.y+u*depthY;
        ctx.strokeStyle=pier===0||pier===pierCount?"#c1ccd655":"#8292a044";
        ctx.beginPath();ctx.moveTo(px,py+2);ctx.lineTo(px,py+b.h+2);ctx.stroke();
        ctx.strokeStyle="#d8e1ec22";
        ctx.beginPath();ctx.moveTo(px+1,py+3);ctx.lineTo(px+1,py+b.h+3);ctx.stroke();
      }
      const plateCount=b.type==="tower"?4:b.type==="glass"?3:2;
      for(let plate=1;plate<plateCount;plate++){
        const v=plate/plateCount,fy=b.y+b.h*v;
        ctx.strokeStyle="#050910aa";ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(b.x+b.w+depthX*.03,fy+depthY*.03);ctx.lineTo(b.x+b.w+depthX*.97,fy+depthY*.97);ctx.stroke();
        ctx.strokeStyle=b.neon+"44";ctx.lineWidth=.8;
        ctx.beginPath();ctx.moveTo(b.x+b.w+depthX*.08,fy+depthY*.08-1);ctx.lineTo(b.x+b.w+depthX*.92,fy+depthY*.92-1);ctx.stroke();
      }
      // Type-specific corner treatment: glass towers get bright mullions,
      // industrial blocks get heavier steel braces, and nightlife gets a lit edge.
      if(b.type==="glass"||b.type==="industrial"||b.type==="club"||b.type==="stripClub"){
        const braceColor=b.type==="industrial"?"#a7aeb866":b.neon+"77";
        ctx.strokeStyle=braceColor;ctx.lineWidth=b.type==="industrial"?2:1.2;
        ctx.beginPath();
        ctx.moveTo(b.x+b.w+depthX*.14,b.y+depthY*.14);
        ctx.lineTo(b.x+b.w+depthX*.14,b.y+b.h+depthY*.14);
        ctx.moveTo(b.x+b.w+depthX*.84,b.y+depthY*.84);
        ctx.lineTo(b.x+b.w+depthX*.84,b.y+b.h+depthY*.84);
        ctx.stroke();
      }
      // Corner pilaster and exposed service conduits give each wall a readable edge.
      ctx.strokeStyle="#9baabd55";ctx.lineWidth=1.3;
      ctx.beginPath();
      ctx.moveTo(b.x+b.w+depthX*.08,b.y+depthY*.08);
      ctx.lineTo(b.x+b.w+depthX*.08,b.y+b.h+depthY*.08);
      ctx.moveTo(b.x+b.w+depthX*.91,b.y+depthY*.91);
      ctx.lineTo(b.x+b.w+depthX*.91,b.y+b.h+depthY*.91);ctx.stroke();
      ctx.strokeStyle=b.neon+"55";ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(b.x+b.w+depthX*.52,b.y+depthY*.52);
      ctx.lineTo(b.x+b.w+depthX*.52,b.y+b.h+depthY*.52);ctx.stroke();
      // The short front elevation receives recessed clerestory strips along its depth.
      const frontWindows=Math.max(2,Math.min(6,Math.floor(b.w/34)));
      for(let wi=0;wi<frontWindows;wi++){
        const u=(wi+.5)/frontWindows;
        const wx=b.x+b.w*u,wy=b.y+b.h+depthY*.12;
        const ww=Math.min(12,b.w/frontWindows*.42),wh=Math.max(2,depthY*.42);
        ctx.fillStyle="#02050a";ctx.beginPath();
        ctx.moveTo(wx-ww/2,wy);ctx.lineTo(wx+ww/2,wy+depthY*.06);
        ctx.lineTo(wx+ww/2+depthX*.08,wy+wh+depthY*.06);
        ctx.lineTo(wx-ww/2+depthX*.08,wy+wh);ctx.closePath();ctx.fill();
        ctx.fillStyle=seeded(b.id*211+wi)>.32?b.neon+"99":"#53607166";
        ctx.fillRect(wx-ww*.32,wy+1,ww*.64,Math.max(1,wh-2));
      }
      ctx.restore();
      // Multi-level 2.5D facade: visible floor bands, inset windows and projecting balconies.
      // All details remain visual-only and sit outside the building's collision footprint.
      const floors=b.type==="tower"?4:b.type==="glass"?3:b.type==="industrial"?2:2;
      const facadeY=b.y+b.h-3;
      for(let floor=0;floor<floors;floor++){
        const fy=facadeY-floor*(Math.min(13,b.h*.13));
        const bandW=Math.max(0,b.w-20);
        ctx.fillStyle="#050910";ctx.fillRect(b.x+10,fy,bandW,2);
        ctx.fillStyle="#aab8c522";ctx.fillRect(b.x+10,fy+2,bandW,1);
        const windowCount=Math.max(2,Math.floor((b.w-30)/30));
        for(let wi=0;wi<windowCount;wi++){
          const wx=b.x+16+wi*((b.w-34)/windowCount);
          const lit=seeded(b.id*83+floor*17+wi)>.32;
          const ww=Math.min(13,(b.w-38)/windowCount-3);
          ctx.fillStyle="#050a12";ctx.fillRect(wx,fy-8,ww,8);
          ctx.fillStyle=lit?b.neon+"cc":"#66708055";
          ctx.globalAlpha=lit?.78:.32;ctx.fillRect(wx+2,fy-6,Math.max(2,ww-4),4);ctx.globalAlpha=1;
          ctx.fillStyle="#d7e3ed44";ctx.fillRect(wx,fy-8,ww,1);
        }
      }
      // Street-level entrance portals and projecting shop canopies add readable 2.5D scale.
      // Deterministic placement keeps the facade stable and all details remain outside collision bounds.
      if(b.w>64){
        const entrySeed=seeded(b.id*307+41),doorW=Math.max(15,Math.min(24,b.w*.13));
        const doorX=b.x+b.w*(.43+entrySeed*.12),doorY=b.y+b.h+depthY*.34,doorH=Math.max(18,Math.min(27,b.h*.24));
        b.streetFront="south";
        const faceSkew=depthX*.055,faceDrop=depthY*.24;
        // Recessed doorway with a deep jamb, threshold and warm interior spill.
        ctx.fillStyle="#02050b";ctx.beginPath();
        ctx.moveTo(doorX-3,doorY-2);ctx.lineTo(doorX+doorW+3,doorY-2);
        ctx.lineTo(doorX+doorW+3+faceSkew,doorY+doorH+faceDrop);
        ctx.lineTo(doorX-3+faceSkew,doorY+doorH+faceDrop);ctx.closePath();ctx.fill();
        ctx.fillStyle="#101a28";ctx.beginPath();
        ctx.moveTo(doorX,doorY);ctx.lineTo(doorX+doorW,doorY);
        ctx.lineTo(doorX+doorW+faceSkew,doorY+doorH+faceDrop);
        ctx.lineTo(doorX+faceSkew,doorY+doorH+faceDrop);ctx.closePath();ctx.fill();
        ctx.fillStyle=b.type==="industrial"?"#536171":"#d6a76b";
        ctx.globalAlpha=b.type==="industrial"?.62:.78;
        ctx.beginPath();ctx.moveTo(doorX+3,doorY+3);ctx.lineTo(doorX+doorW-3,doorY+3);
        ctx.lineTo(doorX+doorW-3+faceSkew*.7,doorY+doorH*.55+faceDrop*.55);
        ctx.lineTo(doorX+3+faceSkew*.7,doorY+doorH*.55+faceDrop*.55);ctx.closePath();ctx.fill();ctx.globalAlpha=1;
        ctx.strokeStyle="#c5d0dc99";ctx.lineWidth=1;ctx.beginPath();
        ctx.moveTo(doorX+doorW*.5,doorY+2);ctx.lineTo(doorX+doorW*.5+faceSkew*.5,doorY+doorH+faceDrop);ctx.stroke();
        ctx.fillStyle="#e8c47b";ctx.beginPath();ctx.arc(doorX+doorW*.78,doorY+doorH*.58,1.4,0,Math.PI*2);ctx.fill();
        // Canopy top, dark underside and two slim supports make the entrance project into space.
        const canopyY=doorY-5,canopyOut=Math.max(10,depthY*.38),canopyW=doorW+16;
        ctx.fillStyle="#02040a88";ctx.beginPath();
        ctx.moveTo(doorX-9,canopyY+2);ctx.lineTo(doorX+doorW+9,canopyY+2);
        ctx.lineTo(doorX+doorW+9+canopyOut*.22,canopyY+canopyOut*.52+3);
        ctx.lineTo(doorX-9+canopyOut*.22,canopyY+canopyOut*.52+3);ctx.closePath();ctx.fill();
        ctx.fillStyle=b.type==="industrial"?"#d39b37":b.neon;
        ctx.globalAlpha=.78;ctx.beginPath();
        ctx.moveTo(doorX-9,canopyY-3);ctx.lineTo(doorX+doorW+9,canopyY-3);
        ctx.lineTo(doorX+doorW+9+canopyOut*.22,canopyY+canopyOut*.52);
        ctx.lineTo(doorX-9+canopyOut*.22,canopyY+canopyOut*.52);ctx.closePath();ctx.fill();ctx.globalAlpha=1;
        ctx.strokeStyle="#dce5edaa";ctx.lineWidth=1;ctx.beginPath();
        ctx.moveTo(doorX-7,canopyY-3);ctx.lineTo(doorX-7,doorY+doorH*.12);
        ctx.moveTo(doorX+doorW+7,canopyY-3);ctx.lineTo(doorX+doorW+7,doorY+doorH*.12);ctx.stroke();
        ctx.strokeStyle=b.neon;ctx.lineWidth=1.5;ctx.beginPath();
        ctx.moveTo(doorX-8,canopyY-3);ctx.lineTo(doorX+doorW+8,canopyY-3);ctx.stroke();
        // Lit display panes flank the entry on wider storefronts.
        if(b.w>100){
          for(const side of [-1,1]){
            const wx=side<0?doorX-29:doorX+doorW+12,wy=doorY+4,ww=17,wh=doorH*.58;
            ctx.fillStyle="#050b14";ctx.fillRect(wx-2,wy-2,ww+4,wh+4);
            ctx.fillStyle=b.neon+"55";ctx.fillRect(wx,wy,ww,wh);
            ctx.fillStyle="#e8c47b66";ctx.fillRect(wx+3,wy+3,ww-6,2);
            ctx.strokeStyle="#b8c6d477";ctx.lineWidth=1;ctx.strokeRect(wx-.5,wy-.5,ww+1,wh+1);
          }
        }
        // Projected storefront awning and hanging blade sign add a readable street-facing layer.
        if(b.type==="shop"||b.type==="club"||b.type==="stripClub"){
          const awnY=doorY-doorH*.88,awnX=doorX-7,awnW=doorW+14,proj=Math.max(5,depthX*.22);
          ctx.fillStyle="#050812";ctx.beginPath();
          ctx.moveTo(awnX,awnY);ctx.lineTo(awnX+awnW,awnY);
          ctx.lineTo(awnX+awnW+proj,awnY+proj*.42);ctx.lineTo(awnX+proj,awnY+proj*.42);ctx.closePath();ctx.fill();
          ctx.fillStyle=b.neon+"bb";ctx.beginPath();
          ctx.moveTo(awnX+1,awnY+1);ctx.lineTo(awnX+awnW-1,awnY+1);
          ctx.lineTo(awnX+awnW+proj-1,awnY+proj*.42-1);ctx.lineTo(awnX+proj+1,awnY+proj*.42-1);ctx.closePath();ctx.fill();
          ctx.strokeStyle="#dce5ef99";ctx.lineWidth=1;ctx.beginPath();
          ctx.moveTo(awnX+proj,awnY+proj*.42);ctx.lineTo(awnX+awnW+proj,awnY+proj*.42);ctx.stroke();
          for(let stripe=1;stripe<5;stripe++){
            const sx=awnX+awnW*stripe/5;
            ctx.strokeStyle="#f5e6ff88";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(sx,awnY+1);ctx.lineTo(sx+proj,awnY+proj*.42);ctx.stroke();
          }
          const signX=doorX+doorW+13+proj,signY=doorY-doorH*.72,signH=Math.max(19,doorH*.68);
          ctx.strokeStyle="#69798b";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(signX-5,signY+4);ctx.lineTo(signX-1,signY+4);ctx.lineTo(signX-1,signY+signH*.5);ctx.stroke();
          ctx.fillStyle="#080d18";ctx.fillRect(signX,signY,8,signH);
          ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=7;ctx.fillRect(signX+2,signY+3,4,signH-6);ctx.shadowBlur=0;
          ctx.strokeStyle="#d8e2ee99";ctx.lineWidth=1;ctx.strokeRect(signX-.5,signY-.5,9,signH+1);
        }
        // Contact shadow visually seats the stoop against the sidewalk.
        ctx.fillStyle="#02040a66";ctx.beginPath();
        ctx.ellipse(doorX+doorW*.5+faceSkew,doorY+doorH+faceDrop+3,doorW*.95,4,.04,0,Math.PI*2);ctx.fill();
        ctx.fillStyle="#8b98a7";ctx.fillRect(doorX-4,doorY+doorH+faceDrop,doorW+10,3);
        ctx.fillStyle="#d7e0e855";ctx.fillRect(doorX-2,doorY+doorH+faceDrop,doorW+6,1);
      }
      // Cantilevered balconies with railings and under-deck shadows.
      if(b.w>78){
        const balconyCount=b.w>155?3:2;
        for(let bi=0;bi<balconyCount;bi++){
          const bw=Math.min(34,(b.w-28)/balconyCount-5);
          const bx=b.x+14+bi*((b.w-28)/balconyCount),by=b.y+b.h+depthY+2;
          ctx.fillStyle="#020308aa";ctx.fillRect(bx+3,by+5,bw,5);
          ctx.fillStyle="#202a37";ctx.fillRect(bx,by,bw,4);
          ctx.fillStyle="#81909e";ctx.fillRect(bx,by-5,2,7);ctx.fillRect(bx+bw-2,by-5,2,7);
          ctx.strokeStyle="#aebdca";ctx.lineWidth=1.2;ctx.beginPath();
          ctx.moveTo(bx,by-4);ctx.lineTo(bx+bw,by-4);
          for(let rail=1;rail<5;rail++){const rx=bx+bw*rail/5;ctx.moveTo(rx,by-4);ctx.lineTo(rx,by+1);}
          ctx.stroke();
          ctx.strokeStyle=b.neon+"88";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(bx+2,by+2);ctx.lineTo(bx+bw-2,by+2);ctx.stroke();
        }
      }
      // Industrial fire escape: stacked landings, ladder rails and cross rungs.
      if(b.type==="industrial"||b.type==="tower"){
        const fx=b.x+b.w-13,top=b.y+b.h*.34,bottom=b.y+b.h+depthY+4;
        ctx.strokeStyle="#101923";ctx.lineWidth=4;ctx.beginPath();
        ctx.moveTo(fx-5,top);ctx.lineTo(fx-5,bottom);ctx.moveTo(fx+5,top);ctx.lineTo(fx+5,bottom);ctx.stroke();
        ctx.strokeStyle="#a9b6c2";ctx.lineWidth=1.2;ctx.beginPath();
        ctx.moveTo(fx-5,top);ctx.lineTo(fx-5,bottom);ctx.moveTo(fx+5,top);ctx.lineTo(fx+5,bottom);
        for(let rung=top+5;rung<bottom;rung+=7){ctx.moveTo(fx-5,rung);ctx.lineTo(fx+5,rung);}
        ctx.stroke();
        for(let landing=0;landing<2;landing++){
          const ly=top+(bottom-top)*(landing+.5)/2;
          ctx.fillStyle="#263442";ctx.fillRect(fx-13,ly,26,3);
          ctx.strokeStyle="#aab8c5";ctx.lineWidth=1;ctx.strokeRect(fx-13,ly-4,26,7);
        }
      }
      // Rooftop service details vary by building type without changing its footprint.
      if(b.type==="glass"||b.type==="industrial"){
        const px=b.x+b.w*.18,py=b.y+b.h*.62,pw=Math.min(46,b.w*.34),ph=Math.min(22,b.h*.23);
        ctx.fillStyle="#080e18";ctx.fillRect(px-2,py-2,pw+4,ph+4);
        ctx.fillStyle="#182738";ctx.fillRect(px,py,pw,ph);
        ctx.strokeStyle="#8fa3b855";ctx.lineWidth=1;ctx.strokeRect(px,py,pw,ph);
        for(let grid=1;grid<4;grid++){
          const gx=px+pw*grid/4;
          ctx.strokeStyle="#9eb5c777";ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(gx,py+2);ctx.lineTo(gx,py+ph-2);ctx.stroke();
        }
        ctx.strokeStyle="#39d35366";ctx.beginPath();ctx.moveTo(px+2,py+ph*.5);ctx.lineTo(px+pw-2,py+ph*.5);ctx.stroke();
      }
      if(b.type==="tower"||b.type==="club"||b.type==="stripClub"){
        const ventX=b.x+b.w*.18,ventY=b.y+b.h*.72;
        ctx.fillStyle="#0b111a";ctx.fillRect(ventX,ventY,Math.min(24,b.w*.2),10);
        ctx.strokeStyle="#8291a255";ctx.strokeRect(ventX,ventY,Math.min(24,b.w*.2),10);
        ctx.strokeStyle="#b9c6d366";ctx.lineWidth=1;
        for(let fin=0;fin<3;fin++){ctx.beginPath();ctx.moveTo(ventX+4+fin*5,ventY+2);ctx.lineTo(ventX+4+fin*5,ventY+8);ctx.stroke();}
      }
      // District landmarks: varied roof silhouettes make the skyline readable at a glance.
      // All structures are decorative and remain inside the existing parcel footprint.
      if(b.w>72){
        const rx=b.x+b.w*.68,ry=b.y+b.h*.22;
        const scale=Math.min(1,b.w/110);
        ctx.save();
        if(b.district==="downtown"){
          // Stepped penthouse crown and rooftop water tank.
          ctx.fillStyle="#111521";ctx.fillRect(rx-8*scale,ry-7*scale,30*scale,18*scale);
          ctx.fillStyle="#3d4657";ctx.fillRect(rx-5*scale,ry-10*scale,24*scale,4*scale);
          ctx.fillStyle="#202b3b";ctx.fillRect(rx+2*scale,ry-18*scale,13*scale,11*scale);
          ctx.strokeStyle="#a7b6c7";ctx.lineWidth=1.2;ctx.strokeRect(rx+2*scale,ry-18*scale,13*scale,11*scale);
          ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=7;
          ctx.fillRect(rx+5*scale,ry-16*scale,7*scale,2*scale);ctx.shadowBlur=0;
        }else if(b.district==="industrial"){
          // Twin exhaust stacks with heat collars and a broad rooftop duct.
          ctx.fillStyle="#10151b";ctx.fillRect(rx-10*scale,ry+2*scale,34*scale,8*scale);
          for(let stack=0;stack<2;stack++){
            const sx=rx+stack*13*scale;
            ctx.fillStyle="#303a43";ctx.fillRect(sx,ry-18*scale,7*scale,21*scale);
            ctx.fillStyle="#77818a";ctx.fillRect(sx-1*scale,ry-18*scale,9*scale,3*scale);
            ctx.fillStyle="#d3a64c";ctx.fillRect(sx+1*scale,ry-13*scale,5*scale,2*scale);
          }
          ctx.strokeStyle="#89949d";ctx.lineWidth=1;ctx.beginPath();
          ctx.moveTo(rx-12*scale,ry+11*scale);ctx.lineTo(rx+27*scale,ry+11*scale);ctx.stroke();
        }else if(b.district==="outskirts"){
          // Small elevated water tower with legs and a corrugated tank cap.
          ctx.strokeStyle="#9ba69c";ctx.lineWidth=1.5;
          ctx.beginPath();ctx.moveTo(rx-5*scale,ry+18*scale);ctx.lineTo(rx-2*scale,ry-2*scale);
          ctx.lineTo(rx+15*scale,ry-2*scale);ctx.lineTo(rx+19*scale,ry+18*scale);
          ctx.moveTo(rx+1*scale,ry+8*scale);ctx.lineTo(rx+13*scale,ry+8*scale);ctx.stroke();
          ctx.fillStyle="#263b36";ctx.fillRect(rx-4*scale,ry-15*scale,22*scale,13*scale);
          ctx.fillStyle="#71877a";ctx.fillRect(rx-2*scale,ry-18*scale,18*scale,4*scale);
          ctx.strokeStyle="#b1c0b1";ctx.lineWidth=1;ctx.strokeRect(rx-4*scale,ry-15*scale,22*scale,13*scale);
        }else{
          // Carnival marquee crown: twin sign pylons, arch and animated bulb points.
          ctx.fillStyle="#100b19";ctx.fillRect(rx-12*scale,ry-16*scale,34*scale,18*scale);
          ctx.strokeStyle=b.neon;ctx.lineWidth=2;ctx.shadowColor=b.neon;ctx.shadowBlur=8;
          ctx.beginPath();ctx.moveTo(rx-9*scale,ry+2*scale);ctx.lineTo(rx-9*scale,ry-9*scale);
          ctx.quadraticCurveTo(rx+5*scale,ry-24*scale,rx+19*scale,ry-9*scale);
          ctx.lineTo(rx+19*scale,ry+2*scale);ctx.stroke();ctx.shadowBlur=0;
          ctx.fillStyle="#f4d6ff";
          for(let bulb=0;bulb<5;bulb++){ctx.beginPath();ctx.arc(rx-7*scale+bulb*6*scale,ry-5*scale-Math.sin(bulb/4*Math.PI)*7*scale,1.3*scale,0,Math.PI*2);ctx.fill();}
        }
        // Architecture seed adds one secondary landmark per broad roof, not every small shop.
        if(b.w>108&&b.architecture%2===0){
          const ax=b.x+b.w*.22,ay=b.y+b.h*.20;
          ctx.fillStyle="#0a1018";ctx.fillRect(ax,ay,Math.min(28,b.w*.2),8);
          ctx.fillStyle="#536171";ctx.fillRect(ax+2,ay+2,Math.min(24,b.w*.17),2);
          ctx.strokeStyle=b.neon+"88";ctx.lineWidth=1;ctx.strokeRect(ax,ay,Math.min(28,b.w*.2),8);
        }
        ctx.restore();
      }
      // Premium nightlife frontage: larger glass display bays with detailed, animated stage performers.
      // Performers are adult, fully clothed dancers; the display remains non-explicit.
      if(b.type==="stripClub"){
        const t=performance.now()/1000;
        // Narrow storefront parcels can be smaller than the old fixed two-bay layout.
        // Keep every stage and glow radius positive so Canvas never throws IndexSizeError.
        const bayCount=b.w>150?3:(b.w>72?2:1);
        const bayGap=8;
        const bayW=Math.max(16,(b.w-20-(bayCount-1)*bayGap)/bayCount);
        const bayH=Math.min(46,Math.max(36,b.h*.22));
        const bayY=b.y+b.h*.69;
        for(let i=0;i<bayCount;i++){
          const x=b.x+10+i*(bayW+bayGap),y=bayY;
          const phase=t*2.2+i*2.05;
          const sway=Math.sin(phase)*3.1;
          const hip=Math.sin(phase*1.35)*1.8;
          const cx=x+bayW*.5+sway;
          ctx.save();
          // Recessed glass, velvet curtains, illuminated frame and stage floor.
          ctx.fillStyle="#080711";ctx.fillRect(x-2,y-2,bayW+4,bayH+4);
          ctx.fillStyle="#241025";ctx.fillRect(x,y,bayW,bayH);
          ctx.fillStyle="#5b174c";ctx.globalAlpha=.68;
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+bayW*.17,y);ctx.lineTo(x+bayW*.12,y+bayH);ctx.lineTo(x,y+bayH);ctx.fill();
          ctx.beginPath();ctx.moveTo(x+bayW,y);ctx.lineTo(x+bayW*.83,y);ctx.lineTo(x+bayW*.88,y+bayH);ctx.lineTo(x+bayW,y+bayH);ctx.fill();
          ctx.globalAlpha=1;
          const glowRadius=Math.max(3,bayW*.65);
          const glow=ctx.createRadialGradient(cx,y+bayH*.43,2,cx,y+bayH*.43,glowRadius);
          glow.addColorStop(0,"#ff75d755");glow.addColorStop(1,"#ff3caa00");
          ctx.fillStyle=glow;ctx.fillRect(x,y,bayW,bayH);
          ctx.strokeStyle="#ff63c8";ctx.lineWidth=1.7;ctx.shadowColor="#ff42bb";ctx.shadowBlur=13;ctx.strokeRect(x,y,bayW,bayH);ctx.shadowBlur=0;
          // Rotating overhead spotlight and visible cone.
          const spotX=cx+Math.sin(phase*.55)*bayW*.22;
          ctx.globalAlpha=.23;ctx.fillStyle="#ffd5f2";
          ctx.beginPath();ctx.moveTo(spotX,y+2);ctx.lineTo(spotX-bayW*.28,y+bayH-2);ctx.lineTo(spotX+bayW*.28,y+bayH-2);ctx.closePath();ctx.fill();ctx.globalAlpha=1;
          // Original adult carnival-show performer, inspired by copper-red hair and gold styling.
          // Fictional character design: fully covered stage costume, no direct portrait or identifying marks.
          const headY=y+bayH*.23,shoulderY=y+bayH*.40,waistY=y+bayH*.66;
          const skins=["#f0c2a9","#d9a18f","#9b6654","#e8b99c","#c98f75"];
          const hairs=[["#b96f63","#e6a08c"],["#17131f","#8061a5"],["#d9b45d","#fff0a8"],["#29202a","#c27a9d"],["#4b251d","#d17a42"]];
          const skin=skins[i%skins.length],hair=hairs[i%hairs.length][0],hairLight=hairs[i%hairs.length][1];
          const outfits=["#21152d","#16131e","#38152c","#10202b","#2b1915"];
          const outfit=outfits[i%outfits.length];
          const gold="#e8c75c",purple="#8529cf";
          // Soft contact shadow and raised stage-footing create a little 2.5D volume.
          ctx.fillStyle="#05030b99";ctx.beginPath();ctx.ellipse(cx,y+bayH-4,9,2.4,0,0,Math.PI*2);ctx.fill();
          // High copper ponytail with a tied crown, layered locks and bright strand highlights.
          ctx.fillStyle="#713f42";ctx.beginPath();
          ctx.moveTo(cx-3.4,headY-3);ctx.quadraticCurveTo(cx-9,headY-11,cx-3,headY-10);
          ctx.quadraticCurveTo(cx+1,headY-12,cx+2,headY-6);
          ctx.quadraticCurveTo(cx+12,headY-10,cx+11,headY+1);
          ctx.quadraticCurveTo(cx+10,headY+7,cx+5,shoulderY+1);
          ctx.quadraticCurveTo(cx+5,headY+1,cx+6,headY-2);
          ctx.quadraticCurveTo(cx+1,headY-5,cx-3.4,headY-3);ctx.fill();
          ctx.fillStyle=hair;ctx.beginPath();ctx.ellipse(cx,headY,3.8,4.4,0,0,Math.PI*2);ctx.fill();
          ctx.strokeStyle=hairLight;ctx.lineWidth=.8;ctx.beginPath();
          ctx.moveTo(cx-2.5,headY-3);ctx.quadraticCurveTo(cx-1,headY-6,cx+1,headY-3);
          ctx.moveTo(cx+7,headY-5);ctx.quadraticCurveTo(cx+12,headY-1,cx+8,headY+5);
          ctx.moveTo(cx+5,headY+1);ctx.quadraticCurveTo(cx+8,headY+5,cx+5,shoulderY-1);ctx.stroke();
          ctx.fillStyle=gold;ctx.fillRect(cx-1,headY-7,2.5,1.2);
          ctx.fillStyle=skin;ctx.beginPath();ctx.ellipse(cx,headY,3.2,3.8,0,0,Math.PI*2);ctx.fill();
          // Small, readable face and warm stage makeup.
          ctx.strokeStyle="#35202d";ctx.lineWidth=.7;ctx.beginPath();
          ctx.moveTo(cx-2.1,headY-.4);ctx.lineTo(cx-1,headY-.6);
          ctx.moveTo(cx+1,headY-.6);ctx.lineTo(cx+2.1,headY-.4);ctx.stroke();
          ctx.fillStyle="#f8d5d0";ctx.fillRect(cx-.8,headY+1.8,1.6,.55);
          ctx.fillStyle="#ffd4ef";ctx.beginPath();ctx.arc(cx-3.5,headY+1,0.8,0,Math.PI*2);ctx.fill();
          // Adult cabaret corset: sweetheart neckline, fitted opaque panels and a cinched waist.
          ctx.fillStyle="#090811";ctx.beginPath();
          ctx.moveTo(cx-5.8,shoulderY);ctx.lineTo(cx-4.4,shoulderY-2);
          ctx.lineTo(cx-1.8,shoulderY-1);ctx.lineTo(cx,shoulderY+1);
          ctx.lineTo(cx+1.8,shoulderY-1);ctx.lineTo(cx+4.4,shoulderY-2);
          ctx.lineTo(cx+5.8,shoulderY);ctx.lineTo(cx+3.2,waistY);ctx.lineTo(cx-3.2,waistY);ctx.closePath();ctx.fill();
          ctx.fillStyle=outfit;ctx.beginPath();
          ctx.moveTo(cx-4.9,shoulderY);ctx.lineTo(cx-3.8,shoulderY-1);
          ctx.lineTo(cx-1.5,shoulderY);ctx.lineTo(cx,shoulderY+2);
          ctx.lineTo(cx+1.5,shoulderY);ctx.lineTo(cx+3.8,shoulderY-1);
          ctx.lineTo(cx+4.9,shoulderY);ctx.lineTo(cx+2.7,waistY);ctx.lineTo(cx-2.7,waistY);ctx.closePath();ctx.fill();
          ctx.fillStyle="#090811";ctx.fillRect(cx-1.1,shoulderY+1,2.2,waistY-shoulderY-1);
          ctx.strokeStyle=gold;ctx.lineWidth=.85;ctx.beginPath();
          ctx.moveTo(cx-4.5,shoulderY);ctx.lineTo(cx-2.5,waistY);
          ctx.moveTo(cx+4.5,shoulderY);ctx.lineTo(cx+2.5,waistY);
          ctx.moveTo(cx-2.7,shoulderY-2);ctx.lineTo(cx+2.7,shoulderY-2);ctx.stroke();
          ctx.fillStyle=purple;ctx.fillRect(cx-3.2,waistY-1.5,6.4,2.2);
          ctx.fillStyle=gold;ctx.fillRect(cx-.8,waistY-1.2,1.6,1.6);
          const armSwing=Math.sin(phase*1.4)*4.4;
          ctx.strokeStyle=outfit;ctx.lineWidth=3.2;ctx.lineCap="round";
          ctx.beginPath();
          ctx.moveTo(cx-4.2,shoulderY);ctx.quadraticCurveTo(cx-7.5,shoulderY+4+armSwing,cx-6.5,waistY-1+armSwing);
          ctx.moveTo(cx+4.2,shoulderY);ctx.quadraticCurveTo(cx+7.5,shoulderY+4-armSwing,cx+6.5,waistY-1-armSwing);ctx.stroke();
          ctx.strokeStyle=gold;ctx.lineWidth=.7;ctx.beginPath();
          ctx.moveTo(cx-4.2,shoulderY);ctx.lineTo(cx-6.5,waistY-1+armSwing);
          ctx.moveTo(cx+4.2,shoulderY);ctx.lineTo(cx+6.5,waistY-1-armSwing);ctx.stroke();
          ctx.fillStyle=skin;ctx.beginPath();
          ctx.arc(cx-6.5,waistY-1+armSwing,1.1,0,Math.PI*2);
          ctx.arc(cx+6.5,waistY-1-armSwing,1.1,0,Math.PI*2);ctx.fill();
          // High-cut cabaret stage brief, opaque panels, fishnet tights and thigh-high heeled boots.
          const hem=waistY+4,bootTop=waistY+7,footY=y+bayH-5;
          ctx.fillStyle=outfit;ctx.beginPath();ctx.moveTo(cx-3.2,waistY);ctx.lineTo(cx+3.2,waistY);
          ctx.lineTo(cx+4.1,hem);ctx.lineTo(cx,hem+1.4);ctx.lineTo(cx-4.1,hem);ctx.closePath();ctx.fill();
          ctx.strokeStyle=gold;ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(cx-3.5,waistY+1);ctx.lineTo(cx+3.5,waistY+1);ctx.stroke();
          ctx.fillStyle="#211321";ctx.fillRect(cx-3.8,bootTop,2.6,footY-bootTop-1);ctx.fillRect(cx+1.2,bootTop,2.6,footY-bootTop-1);
          ctx.strokeStyle="#d7a6c9";ctx.lineWidth=.42;
          for(let fy=bootTop+1;fy<footY-1;fy+=2.4){ctx.beginPath();ctx.moveTo(cx-4,fy);ctx.lineTo(cx-1,fy+2);ctx.moveTo(cx+1,fy);ctx.lineTo(cx+4,fy+2);ctx.stroke();}
          ctx.strokeStyle=gold;ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(cx-3.8,bootTop);ctx.lineTo(cx-1.2,bootTop);ctx.moveTo(cx+1.2,bootTop);ctx.lineTo(cx+3.8,bootTop);ctx.stroke();
          ctx.fillStyle="#08070d";ctx.fillRect(cx-4.2,footY,3.6,2.2);ctx.fillRect(cx+.6,footY,3.6,2.2);
          ctx.fillStyle=gold;ctx.fillRect(cx-3.5,footY-1.5,2.2,1);ctx.fillRect(cx+1.3,footY-1.5,2.2,1);
          // Stage pole, footlights and glass reflections add depth at game scale.
          ctx.strokeStyle="#e7c6e8aa";ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(x+bayW*.82,y+5);ctx.lineTo(x+bayW*.82,y+bayH-5);ctx.stroke();
          ctx.fillStyle="#ff9cdd";ctx.shadowColor="#ff5fc8";ctx.shadowBlur=7;
          for(let k=0;k<4;k++){ctx.beginPath();ctx.arc(x+4+k*(bayW-8)/3,y+bayH-2,1.2,0,Math.PI*2);ctx.fill();}
          ctx.shadowBlur=0;ctx.globalAlpha=.28;ctx.fillStyle="#fff";ctx.beginPath();ctx.moveTo(x+3,y+4);ctx.lineTo(x+bayW*.23,y+4);ctx.lineTo(x+bayW*.08,y+bayH-4);ctx.lineTo(x+3,y+bayH-4);ctx.closePath();ctx.fill();ctx.globalAlpha=1;
          ctx.restore();
        }
        // Marquee fascia makes the venue read clearly as an adult nightlife destination.
        ctx.fillStyle="#100713";ctx.fillRect(b.x+7,b.y+b.h*.62,b.w-14,4);
        ctx.fillStyle="#ff63c8";ctx.shadowColor="#ff42bb";ctx.shadowBlur=8;
        for(let q=0;q<Math.floor((b.w-18)/9);q++){ctx.beginPath();ctx.arc(b.x+11+q*9,b.y+b.h*.62+2,1.3,0,Math.PI*2);ctx.fill();}
        ctx.shadowBlur=0;
      }
      // District-specific architecture pass: silhouette language, material seams and street-level identity.
      // These marks are painted inside the existing footprint and never alter collision or pathing.
      ctx.save();
      const ax=b.x,ay=b.y,aw=b.w,ah=b.h;
      if(b.district==="downtown"){
        // Older mixed-use blocks: stone corner piers, narrow brick courses and inset cornice.
        ctx.fillStyle="#b8a8c012";
        for(let side=0;side<2;side++){
          const px=ax+(side?aw-7:4);
          ctx.fillRect(px,ay+5,3,ah-10);
          ctx.fillStyle="#d4c4d022";ctx.fillRect(px-1,ay+7,5,2);
          ctx.fillStyle="#b8a8c012";
        }
        ctx.strokeStyle="#d4c4d01c";ctx.lineWidth=1;
        for(let course=1;course<5;course++){
          const yy=ay+ah*(course/5);
          ctx.beginPath();ctx.moveTo(ax+8,yy);ctx.lineTo(ax+aw-8,yy);ctx.stroke();
        }
        ctx.fillStyle="#090d16";ctx.fillRect(ax+aw*.12,ay+4,aw*.76,3);
        ctx.fillStyle="#b9a8c044";ctx.fillRect(ax+aw*.12,ay+7,aw*.76,1);
      }else if(b.district==="industrial"){
        // Factory/warehouse language: broad loading-bay frames, ribbed metal and warning paint.
        ctx.fillStyle="#080d13";ctx.fillRect(ax+aw*.12,ay+ah*.70,aw*.76,Math.max(8,ah*.16));
        ctx.strokeStyle="#9aa4a044";ctx.lineWidth=1;
        for(let rib=1;rib<8;rib++){
          const xx=ax+aw*.12+(aw*.76)*rib/8;
          ctx.beginPath();ctx.moveTo(xx,ay+ah*.70);ctx.lineTo(xx,ay+ah*.86);ctx.stroke();
        }
        ctx.fillStyle="#e6b94b66";
        for(let stripe=0;stripe<5;stripe++)ctx.fillRect(ax+aw*.14+stripe*7,ay+ah*.88,4,2);
        ctx.fillStyle="#66717c33";ctx.fillRect(ax+aw*.08,ay+ah*.12,aw*.84,3);
      }else if(b.district==="outskirts"){
        // Low-rise neighborhood: faded awning, patch repairs and utility conduit.
        const awningY=ay+ah*.54;
        ctx.fillStyle="#10191a";ctx.fillRect(ax+aw*.08,awningY,aw*.84,5);
        const panels=Math.max(3,Math.floor(aw/18));
        for(let panel=0;panel<panels;panel++){
          const pw=aw*.84/panels,px=ax+aw*.08+panel*pw;
          ctx.fillStyle=panel%2?"#b6a27b28":"#4d9b7930";
          ctx.fillRect(px,awningY+5,pw-1,4);
        }
        ctx.strokeStyle="#a9b8a033";ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(ax+aw*.16,ay+ah*.18);ctx.lineTo(ax+aw*.16,ay+ah*.47);ctx.stroke();
        if(b.wear>.42){ctx.fillStyle="#080d13";ctx.fillRect(ax+aw*.72,ay+ah*.12,Math.max(5,aw*.12),3);}
      }else{
        // Carnival/nightlife: vertical marquee fins and a stepped, glowing roof crown.
        const finCount=Math.max(3,Math.floor(aw/25));
        for(let fin=0;fin<finCount;fin++){
          const fx=ax+aw*.08+fin*(aw*.84/finCount);
          ctx.fillStyle=fin%2?"#ff69b422":"#d7b4ff20";
          ctx.fillRect(fx,ay+3,Math.max(2,aw*.84/finCount-2),Math.min(ah*.48,18));
        }
        ctx.fillStyle="#080711";ctx.fillRect(ax+aw*.08,ay+2,aw*.84,4);
        ctx.strokeStyle=b.neon+"aa";ctx.lineWidth=1.2;
        ctx.beginPath();ctx.moveTo(ax+aw*.08,ay+6);ctx.lineTo(ax+aw*.92,ay+6);ctx.stroke();
        ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=7;
        for(let bulb=0;bulb<Math.floor(aw/12);bulb++){
          ctx.beginPath();ctx.arc(ax+aw*.12+bulb*12,ay+8,1.15,0,Math.PI*2);ctx.fill();
        }
        ctx.shadowBlur=0;
      }
      // Street-facing structural add-ons create stronger 2.5D silhouettes per district.
      // They remain visual-only and stay inside the existing building footprint.
      const exteriorVariant=b.architecture%4;
      if(b.district==="downtown"&&b.w>88&&exteriorVariant===1){
        // Narrow fire escape: stacked landings, rails and a vertical ladder.
        const fx=ax+aw*.76,fy=ay+ah*.18,fw=Math.min(22,aw*.18),fh=Math.min(ah*.52,44);
        ctx.fillStyle="#050910";ctx.fillRect(fx-2,fy+3,fw+4,fh);
        ctx.fillStyle="#657080";
        for(let level=0;level<3;level++){
          const ly=fy+level*(fh/2);
          ctx.fillRect(fx,ly,fw,3);
          ctx.strokeStyle="#aab6c577";ctx.lineWidth=1;
          ctx.beginPath();ctx.moveTo(fx,ly);ctx.lineTo(fx,ly-7);ctx.lineTo(fx+fw,ly-7);ctx.lineTo(fx+fw,ly);ctx.stroke();
        }
        ctx.strokeStyle="#bac5d477";ctx.lineWidth=1.5;
        ctx.beginPath();ctx.moveTo(fx+fw*.32,fy+fh-2);ctx.lineTo(fx+fw*.32,fy+fh+5);
        ctx.moveTo(fx+fw*.68,fy+fh-2);ctx.lineTo(fx+fw*.68,fy+fh+5);
        ctx.moveTo(fx+fw*.32,fy+fh+5);ctx.lineTo(fx+fw*.68,fy+fh+5);ctx.stroke();
        ctx.strokeStyle="#d4dce655";ctx.lineWidth=1;
        for(let rung=0;rung<5;rung++){const ry=fy+fh-2-rung*5;ctx.beginPath();ctx.moveTo(fx+fw*.32,ry);ctx.lineTo(fx+fw*.68,ry);ctx.stroke();}
      }else if(b.district==="outskirts"&&b.w>82&&exteriorVariant===1){
        // Projecting vertical blade sign with a dark mounting bracket and neon edge.
        const sx=ax+aw*.82,sy=ay+ah*.24,sh=Math.min(ah*.48,40);
        ctx.fillStyle="#070811";ctx.fillRect(sx-3,sy,aw*.12,sh);
        ctx.fillStyle="#211126";ctx.fillRect(sx,sy+2,aw*.12-3,sh-4);
        ctx.strokeStyle=b.neon;ctx.lineWidth=1.5;ctx.shadowColor=b.neon;ctx.shadowBlur=7;
        ctx.strokeRect(sx,sy+2,aw*.12-3,sh-4);ctx.shadowBlur=0;
        ctx.fillStyle="#f7d9ff";ctx.font="900 6px Inter";ctx.textAlign="center";
        ctx.fillText("LIVE",sx+(aw*.12-3)/2,sy+sh*.58);
        ctx.fillStyle="#8b96a5";ctx.fillRect(sx-5,sy+6,5,3);ctx.fillRect(sx-5,sy+sh-9,5,3);
      }else if(b.district==="industrial"&&b.w>100&&exteriorVariant===2){
        // Loading canopy with a sloped top plane, heavy fascia and steel braces.
        const cx=ax+aw*.16,cy=ay+ah*.62,cw=aw*.68,ch=Math.max(8,ah*.1);
        ctx.fillStyle="#050a11";ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+cw,cy);
        ctx.lineTo(cx+cw+5,cy+ch*.55);ctx.lineTo(cx+5,cy+ch*.55);ctx.closePath();ctx.fill();
        ctx.fillStyle="#596574";ctx.fillRect(cx+2,cy+ch*.55,cw+1,3);
        ctx.fillStyle="#e6b94b88";ctx.fillRect(cx+4,cy+ch*.55+3,cw-4,2);
        ctx.strokeStyle="#9aa7b477";ctx.lineWidth=1.5;
        for(let post=0;post<4;post++){const px=cx+post*(cw/3);
          ctx.beginPath();ctx.moveTo(px+3,cy+ch*.55+3);ctx.lineTo(px+3,cy+ch+5);
          ctx.moveTo(px+3,cy+ch+5);ctx.lineTo(px+9,cy+ch*.55+3);ctx.stroke();}
      }else if(b.district==="outskirts"&&b.w>78&&exteriorVariant===2){
        // Small porch balcony: projecting slab, two posts and a simple handrail.
        const px=ax+aw*.18,py=ay+ah*.62,pw=aw*.62,ph=Math.max(7,ah*.08);
        ctx.fillStyle="#080e12";ctx.fillRect(px,py,pw,ph);
        ctx.fillStyle="#65766f";ctx.fillRect(px-2,py+ph,pw+4,2);
        ctx.strokeStyle="#9eafa477";ctx.lineWidth=1.2;
        ctx.beginPath();ctx.moveTo(px+2,py);ctx.lineTo(px+2,py-8);ctx.lineTo(px+pw-2,py-8);ctx.lineTo(px+pw-2,py);
        ctx.moveTo(px+pw*.34,py-8);ctx.lineTo(px+pw*.34,py);
        ctx.moveTo(px+pw*.67,py-8);ctx.lineTo(px+pw*.67,py);ctx.stroke();
        ctx.fillStyle="#3e504a";ctx.fillRect(px+3,py+2,pw-6,2);
      }
      // Small weathering patches are deterministic, restrained and district-aware.
      if(b.wear>.58){
        ctx.globalAlpha=.22;ctx.fillStyle=b.district==="industrial"?"#b18b55":"#05070c";
        ctx.fillRect(ax+aw*.11,ay+ah*.22,Math.max(5,aw*.13),2);
        ctx.fillRect(ax+aw*.68,ay+ah*.36,Math.max(4,aw*.09),3);
        ctx.globalAlpha=1;
      }
      ctx.restore();
      // Facade sign, awning and entrance lighting.
      const signWidth=Math.min(b.w-14,b.type==="stripClub"?Math.max(54,b.w*.84):Math.max(46,b.w*.68));
      const signX=b.x+(b.w-signWidth)/2,signY=b.y+b.h*.43;
      ctx.fillStyle="#070910";ctx.fillRect(signX,signY,signWidth,23);
      ctx.strokeStyle=b.neon;ctx.lineWidth=1.5;ctx.strokeRect(signX,signY,signWidth,23);
      ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=12;
      ctx.font=b.type==="stripClub"?"900 7px Inter":"900 9px Inter";
      ctx.textAlign="center";ctx.fillText(b.label,b.x+b.w/2,signY+15);ctx.shadowBlur=0;
      if(b.marketOpen){
        ctx.fillStyle="#39d353";ctx.fillRect(signX+signWidth-34,signY-9,32,9);
        ctx.fillStyle="#06100a";ctx.font="900 6px Inter";ctx.fillText("OPEN",signX+signWidth-18,signY-2);
      }
      if(b.railwayStation){
        // Illuminated terminal clock and platform wayfinding are mounted to the main facade.
        const clockX=b.x+b.w*.5,clockY=b.y+b.h*.23;
        ctx.fillStyle="#0a1420";ctx.beginPath();ctx.arc(clockX,clockY,13,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="#e6b94b";ctx.lineWidth=2;ctx.stroke();
        ctx.strokeStyle="#f4e5bd";ctx.lineWidth=1.5;ctx.beginPath();
        ctx.moveTo(clockX,clockY);ctx.lineTo(clockX,clockY-7);ctx.moveTo(clockX,clockY);ctx.lineTo(clockX+6,clockY+3);ctx.stroke();
        ctx.fillStyle="#dce8f0";ctx.font="900 7px Inter";ctx.textAlign="center";
        ctx.fillText("PLATFORM 01",clockX,b.y+b.h*.69);
        ctx.fillStyle="#e6b94b";ctx.fillRect(b.x+18,b.y+b.h-7,b.w-36,2);
      }
      // Recessed entry portal, projecting canopy and shallow landing step.
      const entryX=b.x+b.w*.30,entryW=b.w*.40,entryY=b.y+b.h-21;
      ctx.fillStyle="#03060b";ctx.fillRect(entryX-3,entryY-3,entryW+6,21);
      ctx.fillStyle="#202b38";ctx.fillRect(entryX-2,entryY-2,entryW+4,2);
      ctx.fillStyle="#080d16";ctx.fillRect(entryX+2,entryY+2,entryW-4,12);
      ctx.fillStyle=b.label==="GARAGE"?"#39d353":"#e6b94b";
      ctx.shadowColor=b.neon;ctx.shadowBlur=8;
      ctx.fillRect(entryX-5,entryY-5,entryW+10,3);
      ctx.shadowBlur=0;
      // Canopy top plane and front fascia create a visible cast edge.
      ctx.fillStyle="#090d15";ctx.beginPath();
      ctx.moveTo(entryX-8,entryY-8);ctx.lineTo(entryX+entryW+8,entryY-8);
      ctx.lineTo(entryX+entryW+12,entryY-3);ctx.lineTo(entryX-4,entryY-3);ctx.closePath();ctx.fill();
      ctx.fillStyle=b.neon+"88";ctx.fillRect(entryX-4,entryY-4,entryW+16,2);
      ctx.fillStyle="#303746";ctx.fillRect(entryX-5,entryY+14,entryW+10,3);
      ctx.fillStyle="#080b12";ctx.fillRect(entryX-7,entryY+17,entryW+14,2);
      // Side jamb highlights reinforce the recessed doorway at small scale.
      ctx.fillStyle="#aeb9c633";ctx.fillRect(entryX-3,entryY-1,2,14);
      ctx.fillStyle="#00000055";ctx.fillRect(entryX+entryW+1,entryY-1,2,14);
      ctx.fillStyle=b.label==="GARAGE"?"#090e16":"#0a0d13";ctx.fillRect(b.x+b.w*.30,b.y+b.h-21,b.w*.40,16);
      ctx.fillStyle=b.label==="GARAGE"||b.railwayStation?"#39d353":"#e6b94b";ctx.fillRect(b.x+b.w*.30,b.y+b.h-22,b.w*.40,2);
      ctx.fillStyle=b.label==="GARAGE"||b.railwayStation?"#39d353":"#ff9a9e";ctx.font="bold 6px Inter";
      ctx.fillText(b.railwayStation?"ENTER STATION":b.label==="GARAGE"?"PRESS E · OPEN":b.marketOpen?"OPEN · AMMO":"LOCKED",b.x+b.w/2,b.y+b.h-26);
      // Entrance lamps and corner beacon housings.
      [[b.x+7,b.y+7],[b.x+b.w-7,b.y+7],[b.x+7,b.y+b.h-7],[b.x+b.w-7,b.y+b.h-7]].forEach(([px,py])=>{
        ctx.fillStyle="#080b12";ctx.fillRect(px-3,py-3,6,6);
        ctx.fillStyle=b.neon;ctx.shadowColor=b.neon;ctx.shadowBlur=9;ctx.fillRect(px-1.5,py-1.5,3,3);
      });
      ctx.shadowBlur=0;
      // Residential conversion: pitched roof planes, chimney, dormer windows,
      // front porch, steps and a small garden path make homes read as houses.
      if(b.type==="house"){
        const hx=b.x,hy=b.y,hw=b.w,hh=b.h,mid=hx+hw*.5;
        ctx.save();
        ctx.fillStyle="#080d13";ctx.beginPath();ctx.moveTo(hx+3,hy+17);ctx.lineTo(mid,hy+2);ctx.lineTo(hx+hw-3,hy+17);ctx.lineTo(hx+hw-3,hy+hh-8);ctx.lineTo(hx+3,hy+hh-8);ctx.closePath();ctx.fill();
        const roofA=ctx.createLinearGradient(hx,hy,mid,hy+hh);
        roofA.addColorStop(0,"#596878");roofA.addColorStop(1,"#222d3a");
        ctx.fillStyle=roofA;ctx.beginPath();ctx.moveTo(hx+5,hy+17);ctx.lineTo(mid,hy+4);ctx.lineTo(mid,hy+hh-9);ctx.lineTo(hx+5,hy+hh-9);ctx.closePath();ctx.fill();
        const roofB=ctx.createLinearGradient(mid,hy,hx+hw,hy+hh);
        roofB.addColorStop(0,"#3c4b5b");roofB.addColorStop(1,"#131d29");
        ctx.fillStyle=roofB;ctx.beginPath();ctx.moveTo(mid,hy+4);ctx.lineTo(hx+hw-5,hy+17);ctx.lineTo(hx+hw-5,hy+hh-9);ctx.lineTo(mid,hy+hh-9);ctx.closePath();ctx.fill();
        ctx.strokeStyle="#c4d0dc88";ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(hx+5,hy+17);ctx.lineTo(mid,hy+4);ctx.lineTo(hx+hw-5,hy+17);ctx.stroke();
        ctx.strokeStyle="#d8e1ea22";ctx.lineWidth=1;
        for(let sy=hy+23;sy<hy+hh-12;sy+=12){ctx.beginPath();ctx.moveTo(hx+8,sy);ctx.lineTo(mid-3,sy-7);ctx.moveTo(mid+3,sy-7);ctx.lineTo(hx+hw-8,sy);ctx.stroke();}
        // Chimney with a cap and a small cast shadow.
        const chimneyX=hx+hw*.72;
        ctx.fillStyle="#080d14";ctx.fillRect(chimneyX-5,hy+8,13,17);
        ctx.fillStyle="#8b6256";ctx.fillRect(chimneyX-4,hy+7,11,14);
        ctx.fillStyle="#c39b82";ctx.fillRect(chimneyX-6,hy+6,15,3);
        // Two dormer windows project from the roof plane.
        [-1,1].forEach(side=>{
          const wx=mid+side*hw*.22,wy=hy+hh*.37;
          ctx.fillStyle="#111b28";ctx.fillRect(wx-7,wy-6,14,13);
          ctx.fillStyle="#80c9dc";ctx.fillRect(wx-5,wy-4,10,9);
          ctx.strokeStyle="#d8e2ec";ctx.lineWidth=1;ctx.strokeRect(wx-7,wy-6,14,13);
          ctx.fillStyle="#243343";ctx.fillRect(wx-.7,wy-4,1.4,9);ctx.fillRect(wx-5,wy,10,1);
        });
        // Porch roof, posts and front steps.
        const porchY=hy+hh-7,porchW=Math.min(52,hw*.56),porchX=mid-porchW/2;
        ctx.fillStyle="#090e16";ctx.fillRect(porchX-5,porchY-10,porchW+10,5);
        ctx.fillStyle=b.neon;ctx.globalAlpha=.72;ctx.fillRect(porchX-4,porchY-10,porchW+8,2);ctx.globalAlpha=1;
        ctx.fillStyle="#b5c0cb";ctx.fillRect(porchX,porchY-7,3,12);ctx.fillRect(porchX+porchW-3,porchY-7,3,12);
        ctx.fillStyle="#d2b28b";ctx.fillRect(mid-7,porchY-4,14,10);
        ctx.fillStyle="#101a27";ctx.fillRect(mid-4,porchY-3,8,8);
        ctx.fillStyle="#b6c2ce";ctx.fillRect(porchX-4,porchY+5,porchW+8,3);
        ctx.fillStyle="#7e8c9b";ctx.fillRect(mid-12,porchY+8,24,3);
        // Garden border and stepping stones stay outside the building collision footprint.
        ctx.fillStyle="#254a39";ctx.fillRect(hx+4,hy+hh+5,hw-8,3);
        ctx.fillStyle="#c5b99d";for(let step=0;step<4;step++)ctx.fillRect(mid-3,hy+hh+10+step*5,6,2);
        ctx.restore();
      }
    });
    // Stage 5 safehouse and garage waypoints.
    [[safehouse,homePropertyId?"OWNED HOME":"SAFEHOUSE","#39d353"]].forEach(([p,label,color])=>{ctx.save();ctx.translate(p.x,p.y);ctx.strokeStyle=color;ctx.fillStyle=color;ctx.shadowColor=color;ctx.shadowBlur=16;ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,17+Math.sin(performance.now()/250)*2,0,Math.PI*2);ctx.stroke();ctx.fillRect(-5,-5,10,10);ctx.font="900 10px Inter";ctx.textAlign="center";ctx.fillText(label,0,-25);ctx.restore();});
    // Stage 4 contract marker: pulsing diamond and beacon beam at the active objective.
    if(activeContract&&!["ghost-data","dead-drop"].includes(activeContract.id)){
      const p=activeContract,pulse=1+Math.sin(performance.now()/180)*.18;
      ctx.save();ctx.translate(p.x,p.y);ctx.strokeStyle="#39d353";ctx.fillStyle="#39d353";
      ctx.shadowColor="#39d353";ctx.shadowBlur=20;ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(0,-18*pulse);ctx.lineTo(13*pulse,0);ctx.lineTo(0,18*pulse);ctx.lineTo(-13*pulse,0);ctx.closePath();ctx.stroke();
      ctx.globalAlpha=.28;ctx.fill();ctx.globalAlpha=1;
      ctx.beginPath();ctx.moveTo(0,-25);ctx.lineTo(0,-70);ctx.stroke();ctx.restore();
    }
    // Dealerships can only be entered at their marked street-facing doorway.
    properties.forEach(p=>{const d=houseEntrance(p);ctx.save();ctx.translate(d.x,d.y);ctx.fillStyle="#10151e";ctx.strokeStyle=p.owned?"#39d353":"#e6b94b";ctx.lineWidth=2;ctx.shadowColor=p.owned?"#39d353":"#e6b94b";ctx.shadowBlur=12;ctx.fillRect(-10,-9,20,18);ctx.strokeRect(-10,-9,20,18);ctx.fillStyle=p.owned?"#39d353":"#e6b94b";ctx.font="900 8px Inter";ctx.textAlign="center";ctx.fillText(p.owned?"OWNED":"FOR SALE",0,24);ctx.restore();});
    gasStations.forEach(g=>{const p=gasStationPump(g);ctx.save();ctx.translate(p.x,p.y);ctx.fillStyle="#111923";ctx.strokeStyle="#e6b94b";ctx.lineWidth=2;ctx.shadowColor="#e6b94b";ctx.shadowBlur=10;ctx.fillRect(-9,-13,18,26);ctx.strokeRect(-9,-13,18,26);ctx.fillStyle="#e6b94b";ctx.fillRect(-5,-8,10,6);ctx.font="900 8px Inter";ctx.textAlign="center";ctx.fillText("FUEL",0,25);ctx.restore();});
    publicGarages.forEach(b=>{const door=garageEntrance(b);ctx.save();ctx.translate(door.x,door.y);ctx.fillStyle="#0a0d13";ctx.strokeStyle=b.neon;ctx.lineWidth=2;ctx.shadowColor=b.neon;ctx.shadowBlur=12;ctx.fillRect(-9,-8,18,16);ctx.strokeRect(-9,-8,18,16);ctx.fillStyle=b.neon;ctx.fillRect(4,-1,2,2);ctx.font="900 8px Inter";ctx.textAlign="center";ctx.fillText("ENTRANCE",0,22);ctx.restore();});
    // Contract contact marker remains visible when a job is ready to accept.
    if(!activeContract){
      ctx.save();ctx.translate(contractContact.x,contractContact.y);
      ctx.strokeStyle="#d56cff";ctx.fillStyle="#d56cff";ctx.shadowColor="#d56cff";ctx.shadowBlur=15;
      ctx.beginPath();ctx.arc(0,0,15+Math.sin(performance.now()/240)*3,0,Math.PI*2);ctx.stroke();
      ctx.font="900 10px Inter";ctx.textAlign="center";ctx.fillText("FIXER",0,-23);ctx.restore();
    }
    drawNprArchitectureAccents();
    drawElevatedHighway();
    drawRailwayStation();
    drawRailCrossingSignals();
    drawTerritories();
    drawHomeGarageMarker();
    drawCityIncidents();
    drawNaturalDisasterGround();
    drawWorldEventMarkers();
    // PASS 4 · World markers, police cruisers and the unified ground-anchor actor depth queue.
    // Police cruisers are vehicles; foot officers join the shared actor depth queue below.
    drawPolice();
    // Emergency vehicles join the same depth queue as traffic and pedestrians.
    // Ambient pedestrians, vehicles, player, officers and hostiles share one ground-anchor depth queue.
    drawAmbientDepthSorted();
    // Foreground bridge occlusion: street-level actors and traffic pass underneath the deck.
    drawElevatedHighway();
    drawHighwayOverpassDepthPass();
    freewayTraffic.forEach(v=>drawTrafficCar(v));
    
    vehicleShots.forEach(s=>{
      ctx.save();ctx.translate(s.x,s.y);ctx.rotate(s.angle);
      ctx.fillStyle="#ffd36a";ctx.shadowColor="#ff9d3d";ctx.shadowBlur=12;
      ctx.fillRect(-7,-2,14,4);ctx.restore();
    });
    flagGunShots.forEach(p=>{ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);ctx.fillStyle="#f4e8d2";ctx.shadowColor="#ff4fa3";ctx.shadowBlur=8;ctx.fillRect(-8,-2,15,4);ctx.fillStyle="#f04444";ctx.beginPath();ctx.moveTo(2,-2);ctx.lineTo(12,-8+Math.sin(cityClock*15+p.phase)*2);ctx.lineTo(12,2);ctx.lineTo(2,2);ctx.closePath();ctx.fill();ctx.fillStyle="#fff";ctx.font="bold 5px Inter";ctx.fillText("BOOM",3,0);ctx.restore();});
    flagGunBlasts.forEach(b=>{const age=Math.min(1,(performance.now()-b.at)/520),r=10+age*78;ctx.save();ctx.globalAlpha=1-age;ctx.strokeStyle="#ff4fa3";ctx.shadowColor="#ff4a32";ctx.shadowBlur=26;ctx.lineWidth=7;ctx.beginPath();ctx.arc(b.x,b.y,r,0,Math.PI*2);ctx.stroke();ctx.strokeStyle="#ffd36a";ctx.lineWidth=3;ctx.beginPath();ctx.arc(b.x,b.y,r*.58,0,Math.PI*2);ctx.stroke();ctx.fillStyle="#ff7b2828";ctx.beginPath();ctx.arc(b.x,b.y,r*.7,0,Math.PI*2);ctx.fill();ctx.restore();});
    // Enemy sight cones and player combat effects remain screen-independent overlays.
    drawCombat(ctx);
    // The Industrial package is a one-time world discovery, not a campaign mission.
    if(!specialUnlocked){
      const p=packageDrop,pulse=1+Math.sin(performance.now()/220)*.08;
      ctx.save();ctx.translate(p.x,p.y);ctx.scale(pulse,pulse);
      ctx.fillStyle="#0009";ctx.beginPath();ctx.ellipse(2,13,19,8,0,0,Math.PI*2);ctx.fill();
      ctx.shadowColor="#ffcf5a";ctx.shadowBlur=24;
      ctx.fillStyle="#382712";ctx.strokeStyle="#ffcf5a";ctx.lineWidth=2;
      ctx.fillRect(-15,-11,30,23);ctx.strokeRect(-15,-11,30,23);
      ctx.fillStyle="#61431d";ctx.fillRect(-12,-8,24,17);
      ctx.strokeStyle="#d79b3e";ctx.lineWidth=1;ctx.strokeRect(-10,-6,20,13);
      ctx.fillStyle="#e8b85a";ctx.fillRect(-3,-11,6,23);ctx.fillRect(-15,-2,30,5);
      ctx.fillStyle="#120e0a";ctx.fillRect(-5,-5,10,7);
      ctx.fillStyle="#ffcf5a";ctx.fillRect(-2,-4,4,5);
      ctx.fillStyle="#ffcf5a";ctx.shadowBlur=9;ctx.beginPath();ctx.arc(-12,-8,1.5,0,Math.PI*2);ctx.arc(12,9,1.5,0,Math.PI*2);ctx.fill();
      ctx.shadowBlur=0;ctx.fillStyle="#ffcf5a";ctx.font="900 8px Inter";ctx.textAlign="center";ctx.fillText("OTJ",0,24);
      ctx.font="bold 8px Inter";ctx.fillText("SUPPLY DROP",0,-22);ctx.restore();
    }
    healthDrops.forEach(p=>{
      const pulse=1+Math.sin(performance.now()/180)*.1;
      ctx.save();ctx.translate(p.x,p.y);ctx.scale(pulse,pulse);
      ctx.fillStyle="#0008";ctx.beginPath();ctx.ellipse(0,9,13,5,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#55e8ff55";ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,16,0,Math.PI*2);ctx.stroke();
      ctx.shadowColor="#39dfff";ctx.shadowBlur=18;ctx.fillStyle="#123a48";ctx.strokeStyle="#8bf2ff";ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(0,0,9,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.fillStyle="#d8fbff";ctx.fillRect(-2,-6,4,12);ctx.fillRect(-6,-2,12,4);
      ctx.restore();
    });
    chatteringTeeth.forEach(t=>{
      const chomp=Math.sin(performance.now()*.035)*3.2;
      ctx.save();ctx.translate(t.x,t.y);ctx.rotate(t.angle||0);
      ctx.fillStyle="#020308aa";ctx.beginPath();ctx.ellipse(0,5,19,15,0,0,Math.PI*2);ctx.fill();
      ctx.shadowColor="#ff4fa3";ctx.shadowBlur=18;ctx.lineWidth=1.5;
      ctx.fillStyle="#b94d78";ctx.strokeStyle="#ff91bd";ctx.beginPath();ctx.roundRect(-17,-13+chomp,34,10,4);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.roundRect(-17,3-chomp,34,10,4);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
      for(let row=0;row<2;row++)for(let i=0;i<8;i++){
        const x=-14+i*4,y=row===0?-12+chomp:4-chomp;
        ctx.fillStyle="#fff8e8";ctx.strokeStyle="#d7c9b6";ctx.lineWidth=.65;ctx.beginPath();ctx.roundRect(x,y,3.5,7,1.1);ctx.fill();ctx.stroke();
        ctx.fillStyle="#ffffff88";ctx.fillRect(x+.7,y+1,1,2.5);
      }
      ctx.fillStyle="#f6d6e3";ctx.beginPath();ctx.arc(-17,-7+chomp,2.2,0,Math.PI*2);ctx.arc(17,-7+chomp,2.2,0,Math.PI*2);ctx.arc(-17,8-chomp,2.2,0,Math.PI*2);ctx.arc(17,8-chomp,2.2,0,Math.PI*2);ctx.fill();ctx.restore();
    });
    toothBursts.forEach(b=>{
      const age=Math.min(1,(performance.now()-b.at)/350),radius=18+age*82;
      ctx.save();ctx.globalAlpha=1-age;ctx.fillStyle="#ff7b2820";ctx.beginPath();ctx.arc(b.x,b.y,radius*.55,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#ff7b28";ctx.shadowColor="#ff3b18";ctx.shadowBlur=28;ctx.lineWidth=5;
      ctx.beginPath();ctx.arc(b.x,b.y,radius,0,Math.PI*2);ctx.stroke();
      ctx.strokeStyle="#ffd36a";ctx.lineWidth=2;ctx.beginPath();ctx.arc(b.x,b.y,radius*.68,0,Math.PI*2);ctx.stroke();ctx.restore();
    });
    // PASS 5 · Foreground street, foliage, building and elevated-structure occlusion.
    // All ground-anchored actors were depth-sorted before this foreground occlusion pass.
    // Street fixtures, foliage and building faces now share a foreground depth pass.
    drawStreetPropOcclusion();
    drawTreeOcclusion();
    // Final foreground pass lets building mass correctly cover actors behind it.
    drawBuildingOcclusion();
    drawBuildingFixtureOcclusion();
    drawBuildingProjectionOcclusion();
    drawAtmosphericLighting();
    drawCinematicDepthPass();
    // FINAL elevated-structure occlusion: all screen/world-space neon and
    // vehicle light passes have now completed. Repaint the bridge slab and
    // underside after them so underpass headlights, taillights and glow cannot
    // bleed through the deck. Elevated traffic is deliberately redrawn above it.
    drawElevatedHighway();
    drawHighwayOverpassDepthPass();
    freewayTraffic.forEach(v=>drawTrafficCar(v));
    
    ctx.restore();
    // PASS 6 · Screen-space lighting, grade and vignette.
    drawCinematicScreenGrade();
    // Screen-space vignette and restrained neon atmosphere frame the play area.
    const vignette=ctx.createRadialGradient(width*.5,height*.48,Math.min(width,height)*.22,width*.5,height*.48,Math.max(width,height)*.72);
    vignette.addColorStop(0,"#00000000");vignette.addColorStop(1,"#03040a88");
    ctx.fillStyle=vignette;ctx.fillRect(0,0,width,height);
    drawNaturalDisasterScreenEffects();
  }

  function drawTrafficCar(v){
    if(v.x<camera.x-70||v.y<camera.y-70||v.x>camera.x+width+70||v.y>camera.y+height/CAMERA_PITCH+70)return;
    const angle=v.vertical?(v.dir>0?Math.PI/2:-Math.PI/2):(v.dir>0?0:Math.PI);
    ctx.save();ctx.translate(v.x,v.y);ctx.scale(1,1/CAMERA_PITCH);ctx.rotate(projectCameraAngle(angle));
    const shadow=ctx.createRadialGradient(1,5,3,1,5,33);
    shadow.addColorStop(0,"#020308d8");shadow.addColorStop(.62,"#02030899");shadow.addColorStop(1,"#02030800");
    ctx.fillStyle=shadow;ctx.beginPath();ctx.ellipse(1,5,32,19,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#020308bb";ctx.beginPath();ctx.roundRect(-18,-8,36,16,4);ctx.fill();
    [-15,15].forEach(wx=>[-1,1].forEach(side=>{
      const wy=side<0?-11.5:12.5;
      ctx.fillStyle="#010207";ctx.beginPath();ctx.ellipse(wx+1,wy+2,5.8,3,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#8794a2aa";ctx.lineWidth=.65;ctx.beginPath();ctx.ellipse(wx,wy+1.2,4.5,2.3,0,Math.PI*1.05,Math.PI*1.95);ctx.stroke();
      ctx.fillStyle="#05070b";ctx.strokeStyle="#687482";ctx.lineWidth=.8;
      ctx.beginPath();ctx.roundRect(wx-5,side<0?-15:9,10,7,2);ctx.fill();ctx.stroke();
      ctx.fillStyle="#a5b4c2";ctx.beginPath();ctx.arc(wx,side<0?-11.5:12.5,1.7,0,Math.PI*2);ctx.fill();
       const wheelSpin=cityClock*(Math.abs(v.speed||v.cruiseSpeed||0)*.055)*(v.dir||1);
       ctx.save();ctx.translate(wx,side<0?-11.5:12.5);ctx.rotate(wheelSpin);
       ctx.strokeStyle="#d2dce5aa";ctx.lineWidth=.65;ctx.beginPath();
       ctx.moveTo(-2.8,0);ctx.lineTo(2.8,0);ctx.moveTo(0,-2.8);ctx.lineTo(0,2.8);ctx.stroke();ctx.restore();
    }));
    const shell=ctx.createLinearGradient(0,-12,0,12);
    shell.addColorStop(0,"#ffffff55");shell.addColorStop(.24,v.color);shell.addColorStop(.78,v.color);shell.addColorStop(1,"#02050c");
    ctx.fillStyle=shell;ctx.strokeStyle="#b8c8d755";ctx.lineWidth=1;
    ctx.beginPath();ctx.roundRect(-23,-12,46,24,6);ctx.fill();ctx.stroke();
    ctx.fillStyle="#101a29";ctx.beginPath();ctx.roundRect(-9,-9,20,18,4);ctx.fill();
    const glass=ctx.createLinearGradient(-8,-9,10,9);
    glass.addColorStop(0,"#b9f0ffbb");glass.addColorStop(.45,"#335a70");glass.addColorStop(1,"#101b2c");
    ctx.fillStyle=glass;ctx.fillRect(-7,-8,16,16);
    ctx.strokeStyle="#ffffff66";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-6,-7);ctx.lineTo(1,-7);ctx.stroke();
    ctx.fillStyle="#ffffff33";ctx.fillRect(-19,-9,35,1.5);
    // Small exterior trim makes each traffic car read as a finished road vehicle.
    ctx.strokeStyle="#07101b99";ctx.lineWidth=.75;ctx.beginPath();
    ctx.moveTo(-1,-11);ctx.lineTo(-1,11);ctx.moveTo(12,-11);ctx.lineTo(12,11);ctx.stroke();
    ctx.fillStyle="#d9e3eb99";ctx.fillRect(3,-10.5,4,1.1);ctx.fillRect(3,9.4,4,1.1);
    [-1,1].forEach(side=>{
      ctx.fillStyle="#111b29";ctx.beginPath();ctx.roundRect(4,side*11,5,3,1.2);ctx.fill();
      ctx.fillStyle="#9db3c4";ctx.fillRect(5,side*11.5,3,1);
    });
    ctx.fillStyle="#d9e1e8";ctx.fillRect(20.5,-2.3,2.2,4.6);ctx.fillRect(-23,-2.3,2.2,4.6);
    ctx.fillStyle="#435363";ctx.fillRect(21,-1.5,1,3);ctx.fillRect(-22.5,-1.5,1,3);
    // Lamp housings sit at the nose and tail in local car coordinates;
    // the parent rotation keeps them aligned through every traffic turn.
    ctx.fillStyle="#fff0c8";ctx.shadowColor="#ffe6a4";ctx.shadowBlur=7;
    ctx.fillRect(20,-8,3,6);ctx.fillRect(20,2,3,6);
    ctx.fillStyle="#ff4657";ctx.shadowColor="#ff263e";ctx.shadowBlur=5;
    ctx.fillRect(-23,-8,3,6);ctx.fillRect(-23,2,3,6);ctx.shadowBlur=0;ctx.restore();
  }
  function drawPedestrians(){
    pedestrians.forEach(p=>{
      if(p.x<camera.x-30||p.y<camera.y-30||p.x>camera.x+width+30||p.y>camera.y+height/CAMERA_PITCH+30)return;
      if(p.dead){
        ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-.22);
        ctx.fillStyle="#020308aa";ctx.beginPath();ctx.ellipse(1,4,12,5,0,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="#171a23";ctx.lineWidth=3.4;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(-7,1);ctx.lineTo(7,1);ctx.stroke();
        ctx.fillStyle=p.color;ctx.fillRect(-5,-2,10,5);ctx.fillStyle=p.skin;ctx.beginPath();ctx.arc(9,0,3,0,Math.PI*2);ctx.fill();
        ctx.restore();return;
      }
      const walk=Math.sin(cityClock*8+p.phase)*1.8;
      ctx.save();ctx.translate(p.x,p.y);
      // Grounded contact shadow and offset cast shadow reinforce the shared
      // three-quarter camera pitch without enlarging the pedestrian hitbox.
      const shadow=ctx.createRadialGradient(0,5,1,0,5,10);
      shadow.addColorStop(0,"#020308c9");shadow.addColorStop(.58,"#02030888");shadow.addColorStop(1,"#02030800");
      ctx.fillStyle=shadow;ctx.beginPath();ctx.ellipse(0,5,10,4,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#02030855";ctx.beginPath();ctx.ellipse(-2,3,4,2,-.25,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#171a23";ctx.lineWidth=2.8;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(-2,1);ctx.lineTo(-3+walk,5);ctx.moveTo(2,1);ctx.lineTo(3-walk,5);ctx.stroke();
      ctx.strokeStyle=p.skin;ctx.lineWidth=1.8;ctx.beginPath();ctx.moveTo(-2,1);ctx.lineTo(-3+walk,5);ctx.moveTo(2,1);ctx.lineTo(3-walk,5);ctx.stroke();
      ctx.fillStyle="#080b12";ctx.beginPath();ctx.ellipse(0,-1,5.1,6.2,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=p.color;ctx.beginPath();ctx.roundRect(-4,-5,8,10,2);ctx.fill();
      ctx.fillStyle="#ffffff35";ctx.fillRect(-3.1,-4,1.15,7);
      ctx.fillStyle="#080b12";ctx.fillRect(3,-3,1.1,6);
      ctx.fillStyle=p.skin;ctx.beginPath();ctx.arc(0,-8,3.2,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=p.hair;ctx.beginPath();ctx.arc(0,-9.2,3.3,Math.PI,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#ffffff44";ctx.lineWidth=.7;ctx.beginPath();ctx.arc(-.8,-8.7,2.2,Math.PI*1.05,Math.PI*1.75);ctx.stroke();
      ctx.restore();
    });
  }
  // The near-side bridge girder is a foreground layer: street actors remain visible below it,
  // while freeway traffic is drawn afterward on the elevated deck.
  // Draw only the bridge underside fascia and piers over street-level actors.
  // Never repaint the elevated road surface across the underpass.
  function drawHighwayOverpassDepthPass(){
    const underside=675,streetY=750;
    if(streetY<camera.y-120||streetY>camera.y+height/CAMERA_PITCH+120)return;
    ctx.save();
    const fascia=ctx.createLinearGradient(0,underside-2,0,underside+15);
    fascia.addColorStop(0,"#9aa7b4");fascia.addColorStop(.18,"#566372");fascia.addColorStop(1,"#101925");
    ctx.fillStyle="#02040ad9";ctx.fillRect(0,underside,WORLD.w,16);
    ctx.fillStyle=fascia;ctx.fillRect(0,underside+1,WORLD.w,11);
    ctx.fillStyle="#d4dee888";ctx.fillRect(0,underside+1,WORLD.w,1.5);
    ctx.fillStyle="#070d16";ctx.fillRect(0,underside+12,WORLD.w,4);
    // Recessed shadow pockets and service seams make the underside read as a
    // real bridge soffit; the open span below remains clear for surface traffic.
    for(let gx=48;gx<WORLD.w;gx+=96){
      ctx.fillStyle="#02071088";ctx.fillRect(gx,underside+4,42,5);
      ctx.fillStyle="#9aa8b622";ctx.fillRect(gx+2,underside+4,38,1);
    }
    // Repeating underside girder plates give the overpass a readable structural
    // thickness in the 2.5D view without creating new collision geometry.
    for(let gx=72;gx<WORLD.w;gx+=144){
      ctx.fillStyle="#080f19";ctx.fillRect(gx,underside+12,10,5);
      ctx.fillStyle="#8997a655";ctx.fillRect(gx+1,underside+12,2,3);
      ctx.fillStyle="#02060c88";ctx.fillRect(gx+8,underside+13,2,4);
    }
    ctx.strokeStyle="#aebdca22";ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(0,underside+8);ctx.lineTo(WORLD.w,underside+8);ctx.stroke();
    // Piers sit beyond the widened cross-street carriageway, aligned to block corners.
    // The near-side row is drawn only where the full footprint clears buildings and props.
    const pierSites=[];
    freewayPierPlots.forEach(plot=>{
        const x=plot.x+plot.w/2,groundY=plot.y+plot.h/2,halfW=14,halfH=18;
        // Include the visible 2.5D building extrusion, not just its ground footprint.
        const blockedByBuilding=buildings.some(b=>{
          const massH=b.massHeight||(b.type==="tower"?44:b.type==="glass"?36:b.type==="industrial"?29:b.type==="club"||b.type==="stripClub"?33:25);
          const extrudeX=Math.round(massH*.62),extrudeY=Math.round(massH*.42);
          return x+halfW>b.x-2&&x-halfW<b.x+b.w+extrudeX+2&&
            groundY+halfH>b.y-10&&groundY-halfH<b.y+b.h+extrudeY+2;
        });
        // Parks, trees, lamps, signs and sidewalk furniture also reserve their footprint.
        const blockedByProp=props.some(p=>{
          if(p.type==="park")return x+halfW>p.x&&x-halfW<p.x+p.w&&groundY+halfH>p.y&&groundY-halfH<p.y+p.h;
          const radius=p.type==="tree"||p.parkTree?19:p.type==="lamp"?18:p.type==="streetSign"?12:15;
          return Math.abs(x-p.x)<halfW+radius&&Math.abs(groundY-p.y)<halfH+radius;
        });
        const inRoad=Math.abs(groundY-600)<WORLD.road/2+8||Math.abs(groundY-900)<WORLD.road/2+8;
        if(!blockedByBuilding&&!blockedByProp&&!inRoad)pierSites.push({x,groundY});
    });
    pierSites.forEach(({x,groundY})=>{
      const topY=underside+9,span=Math.max(18,groundY-topY);
      const pier=ctx.createLinearGradient(x-13,0,x+13,0);
      pier.addColorStop(0,"#121c29");pier.addColorStop(.28,"#657383");pier.addColorStop(.55,"#354252");pier.addColorStop(1,"#111a26");
      // Wide pier cap transfers the deck load into a reinforced concrete column.
      ctx.fillStyle="#050a12aa";ctx.fillRect(x-31,topY-3,62,span+12);
      ctx.fillStyle="#263443";ctx.beginPath();ctx.moveTo(x-10,topY+2);ctx.lineTo(x-27,topY+16);ctx.lineTo(x+27,topY+16);ctx.lineTo(x+10,topY+2);ctx.closePath();ctx.fill();
      ctx.fillStyle="#738293";ctx.fillRect(x-29,topY-3,58,7);
      ctx.fillStyle="#aebbc8";ctx.fillRect(x-27,topY-3,54,1.5);
      ctx.fillStyle=pier;ctx.fillRect(x-10,topY+13,20,Math.max(8,span-13));
      ctx.fillStyle="#c0ccd777";ctx.fillRect(x-8,topY+14,2,Math.max(1,span-18));
      ctx.fillStyle="#111c29";ctx.fillRect(x-13,groundY-8,26,8);
      ctx.fillStyle="#0a111b";ctx.fillRect(x-22,groundY-4,44,11);
      ctx.fillStyle="#8997a6aa";ctx.fillRect(x-20,groundY-4,40,2);
      ctx.fillStyle="#d5e0e822";for(let ry=topY+26;ry<groundY-16;ry+=34)ctx.fillRect(x-9,ry,18,1);
      ctx.fillStyle="#263443";ctx.beginPath();ctx.moveTo(x-10,topY+13);ctx.lineTo(x-25,topY+24);ctx.lineTo(x+25,topY+24);ctx.lineTo(x+10,topY+13);ctx.closePath();ctx.fill();
    });
    const bounce=ctx.createLinearGradient(0,underside+14,0,streetY+22);
    bounce.addColorStop(0,"#111c2a44");bounce.addColorStop(.6,"#0b142055");bounce.addColorStop(1,"#02050a00");
    ctx.fillStyle=bounce;ctx.fillRect(0,underside+14,WORLD.w,streetY-underside+20);
    ctx.restore();
  }
  function drawAmbientDepthSorted(){
    const queue=[];
    const left=camera.x-48,top=camera.y-48,right=camera.x+width+48,bottom=camera.y+height/CAMERA_PITCH+48;
    const visible=a=>a.x>=left&&a.y>=top&&a.x<=right&&a.y<=bottom;
    // Cull before sorting: offscreen city populations remain simulated but do
    // not allocate depth-queue closures or participate in the per-frame sort.
    cityTraffic.forEach(v=>{if(visible(v))queue.push({depth:v.y+18,draw:()=>drawTrafficCar(v)});});
    // Elevated-road vehicles render in their own upper layer after the underpass fascia.
    queue.push({depth:cityTrain.y+22,draw:drawCityTrain});
    vehicles.forEach(v=>{if(visible(v))queue.push({depth:v.y+14,draw:()=>drawVehicle(v)});});
    pedestrians.forEach(p=>{if(visible(p))queue.push({depth:p.y+5,draw:()=>drawPedestrian(p)});});
    emergencyVehicles.forEach(unit=>{if(visible(unit))queue.push({depth:unit.y+17,draw:()=>drawEmergencyVehicle(unit)});});
    policeUnits.forEach(cop=>{if(cop.health>0&&visible(cop))queue.push({depth:cop.y+(cop.r||13),draw:()=>drawPoliceFootActor(cop)});});
    enemies.forEach(e=>{if(e.health>0&&visible(e))queue.push({depth:e.y+(e.r||13),draw:()=>drawEnemyFootActor(e)});});
    if(!activeVehicle&&window.ChaosArt)queue.push({depth:player.y+(player.r||ACTOR_RADIUS),draw:()=>window.ChaosArt.drawPlayer(ctx,player,performance.now())});
    window.ChaosRendering.drawDepthQueue(queue);
  }
  function drawPedestrian(p){
    if(p.x<camera.x-30||p.y<camera.y-30||p.x>camera.x+width+30||p.y>camera.y+height/CAMERA_PITCH+30)return;
    if(p.dead||p.injured){
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.injured?-.08:-.22);
      ctx.fillStyle="#020308aa";ctx.beginPath();ctx.ellipse(1,4,12,5,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#171a23";ctx.lineWidth=3.4;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(-7,1);ctx.lineTo(7,1);ctx.stroke();
      ctx.fillStyle=p.color;ctx.fillRect(-5,-2,10,5);ctx.fillStyle=p.skin;ctx.beginPath();ctx.arc(9,0,3,0,Math.PI*2);ctx.fill();
      if(p.injured){ctx.fillStyle="#65d9e8";ctx.font="900 8px Inter";ctx.textAlign="center";ctx.fillText("＋",0,-9);}
      ctx.restore();return;
    }
    if(window.ChaosArt?.drawCivilian){
      window.ChaosArt.drawCivilian(ctx,{x:p.x,y:p.y,direction:(Number.isFinite(p.facing)?p.facing:0),moving:!!p.walking,variant:Math.abs(Math.floor((p.phase||0)*3))%5,accent:p.color,skin:p.skin,hair:p.hair,accessory:p.accessory},cityClock*1000);
    }
  }
  function drawMiniMap() {
    window.ChaosRendering.drawMiniMap({
      mini, mctx, WORLD, buildings, specialUnlocked, packageDrop, flagGunFound, flagGunDrop, safehouse, publicGarages, homeGarage, properties, houseEntrance, gasStations, gasStationPump, activeContract, contractContact, healthDrops, camera, width, height, vehicles, activeVehicle, policeUnits, encounter, tournament, raceStart, player, missionCarrier, contractCarrierDrop, missionGuards, activeNaturalDisaster, cityIncidents, emergencyVehicles, policeVehicles, roadRageEvents, enemies
    });
  }

  let runtimeWorldValidated=false,runtimeHalted=false,nextMiniMapRenderAt=0;
  function drawRuntimeFailure(message,error){
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle="#08090d";ctx.fillRect(0,0,canvas.width,canvas.height);
    let panel=document.getElementById("chaos-runtime-failure");
    if(!panel){
      panel=document.createElement("section");
      panel.id="chaos-runtime-failure";
      panel.setAttribute("role","alert");
      Object.assign(panel.style,{
        position:"fixed",zIndex:"2147483647",left:"max(8px,env(safe-area-inset-left))",
        right:"max(8px,env(safe-area-inset-right))",top:"max(8px,env(safe-area-inset-top))",
        boxSizing:"border-box",width:"auto",maxHeight:"65vh",overflow:"auto",
        margin:"0",padding:"14px",border:"2px solid #f04444",borderRadius:"9px",
        background:"rgba(12,8,13,.98)",color:"#f4edf4",
        font:"12px/1.5 ui-monospace,monospace",whiteSpace:"pre-wrap",
        overflowWrap:"anywhere",wordBreak:"break-word",textAlign:"left",
        pointerEvents:"auto",touchAction:"pan-y",userSelect:"text",WebkitUserSelect:"text",
        boxShadow:"0 8px 32px rgba(0,0,0,.8)"
      });
      document.body.appendChild(panel);
    }
    const detail=error&&(error.stack||error.message)?(error.stack||error.message):String(message||"Unknown error");
    panel.textContent="CHAOS CITY PAUSED\\nA runtime safeguard stopped the simulation to prevent further damage.\\n\\nERROR DETAILS\\n"+String(detail)+"\\n\\nPlease copy or screenshot this message before reloading.";
  }
  function frame(time) {
    const frameStartedAt=performance.now();
    const dt = Math.min((time - last) / 1000 || 0, .04); last = time;
    if(runtimeHalted){requestAnimationFrame(frame);return;}
    try{
      update(dt);
      drawWorld();
      // The minimap is a secondary display; refresh it at 15 Hz instead of
      // redrawing the full city map on every 60 Hz gameplay frame.
      const minimapNow=performance.now();
      if(!interiorGarage&&!interiorHome&&minimapNow>=nextMiniMapRenderAt){
        drawMiniMap();nextMiniMapRenderAt=minimapNow+66;
      }
      const diagnostics=window.ChaosRuntimeChecks;
      if(diagnostics){
        if(!runtimeWorldValidated){
          diagnostics.validateWorld({world:WORLD,buildings,props,vehicles,pedestrians,cityTraffic,freewayTraffic,policeUnits,enemies,attractionZones});
          runtimeWorldValidated=true;
        }
        diagnostics.sampleFrame(dt,frameStartedAt,canvas,diagnostics.enabled?{
          pedestrians:pedestrians.length,cityTraffic:cityTraffic.length,freewayTraffic:freewayTraffic.length,
          footPolice:policeUnits.length,cruisers:policeVehicles.length,hostiles:enemies.length,
          activeIncidents:cityIncidents.length,emergencyVehicles:emergencyVehicles.length,
          roadRageEvents:roadRageEvents.length,trafficAccidents:trafficAccidents.length,
          naturalDisaster:!!activeNaturalDisaster
        }:null);
      }
    }catch(error){
      runtimeHalted=true;
      const message=window.ChaosRuntimeChecks?.fatal(error,"game loop")||error?.message||String(error);
      drawRuntimeFailure(message,error);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function updateSpecialButton(){
    const btn=document.getElementById("special-btn");if(!btn)return;
    btn.style.display=specialUnlocked?"":"none";
    if(!specialUnlocked){btn.disabled=true;return;}
    const left=Math.max(0,specialReadyAt-Date.now());
    btn.disabled=left>0;
    btn.textContent=left>0?"TEETH "+Math.ceil(left/60000)+"M":"DROP TEETH [G]";
    btn.title=left>0?"Chattering Teeth cooldown":"Deploy chattering teeth";
  }
  function useSpecialAbility(){
    if(paused||progressionPanelOpen||interiorGarage||combat.gameOver)return;
    if(!specialUnlocked){showToast("RECOVER THE INDUSTRIAL PACKAGE TO UNLOCK THIS ABILITY");return;}
    if(Date.now()<specialReadyAt){updateSpecialButton();showToast("CHATTERING TEETH RECHARGING");return;}
    const targets=enemies.filter(e=>e.health>0&&(e.state==="chase"||e.state==="attack"||Math.hypot(e.x-player.x,e.y-player.y)<245));
    if(!targets.length){showToast("NO DETECTED HOSTILES — TEETH NOT DEPLOYED");return;}
    chatteringTeeth.push({x:player.x,y:player.y,createdAt:performance.now(),expiresAt:performance.now()+4200,biteAt:0,targetId:null});
    specialReadyAt=Date.now()+20*60*1000;saveGame();updateSpecialButton();
    showToast("CHATTERING TEETH DEPLOYED — TARGET ACQUIRED");
  }
  function updateChatteringTeeth(dt){
    const now=performance.now();
    for(let i=chatteringTeeth.length-1;i>=0;i--){
      const t=chatteringTeeth[i];
      const candidates=enemies.filter(e=>e.health>0&&(e.state==="chase"||e.state==="attack"||Math.hypot(e.x-player.x,e.y-player.y)<245));
      let target=candidates.find(e=>e.id===t.targetId)||candidates.sort((a,b)=>Math.hypot(a.x-t.x,a.y-t.y)-Math.hypot(b.x-t.x,b.y-t.y))[0];
      if(target){
        t.targetId=target.id;const dx=target.x-t.x,dy=target.y-t.y,d=Math.hypot(dx,dy)||1;t.angle=Math.atan2(dy,dx);
        if(d>18){t.x+=dx/d*230*dt;t.y+=dy/d*230*dt;}
        else if(now>=t.biteAt){damageEnemy(target,5);target.state="chase";target.alert=4;t.biteAt=now+450;}
      }
      if(now>=t.expiresAt){
        toothBursts.push({x:t.x,y:t.y,at:now});
        enemies.forEach(e=>{if(e.health>0&&Math.hypot(e.x-t.x,e.y-t.y)<=105){damageEnemy(e,28);if(e.health>0){e.burnUntil=now+2500;e.burnNextAt=now+500;}}});
        chatteringTeeth.splice(i,1);showToast("TEETH DETONATED — FIRE DAMAGE");
      }
    }
    for(let i=toothBursts.length-1;i>=0;i--)if(now-toothBursts[i].at>350)toothBursts.splice(i,1);
  }
  function spawnHealthDrop(){
    if(healthDrops.length>=4)return;
    for(let tries=0;tries<18;tries++){
      const a=rand(0,Math.PI*2),d=rand(260,620);
      const p=nearestOpenGround(clamp(player.x+Math.cos(a)*d,25,WORLD.w-25),clamp(player.y+Math.sin(a)*d,25,WORLD.h-25),10);
      if(Math.hypot(p.x-player.x,p.y-player.y)>180&&!healthDrops.some(h=>Math.hypot(h.x-p.x,h.y-p.y)<90)){
        healthDrops.push({x:p.x,y:p.y,expiresAt:performance.now()+90000});return;
      }
    }
  }
  function updateHealthDrops(){
    const now=performance.now();
    if(!nextHealthSpawnAt)nextHealthSpawnAt=now+12000;
    if(now>=nextHealthSpawnAt){spawnHealthDrop();nextHealthSpawnAt=now+45000;}
    for(let i=healthDrops.length-1;i>=0;i--){
      const p=healthDrops[i];
      if(Math.hypot(player.x-p.x,player.y-p.y)<24 && combat.health<combat.maxHealth){
        combat.health=Math.min(combat.maxHealth,combat.health+combat.maxHealth*.10);
        showToast("HEALTH PICKUP +10%");updateHealthUI();healthDrops.splice(i,1);
      }else if(now>=p.expiresAt)healthDrops.splice(i,1);
    }
  }
  let flagGunPromptAt=0;
  function showFlagGunPrompt(){if(performance.now()<flagGunPromptAt)return;flagGunPromptAt=performance.now()+2800;showToast("HIDDEN CACHE — PRESS E TO RECOVER THE BOOM! FLAG GUN");}
  function collectFlagGun(){if(flagGunFound)return;flagGunFound=true;flagGunAmmo=12;renderObjective();renderContractHUD();saveGame();updateFlagGunButton();showToast("BOOM! FLAG GUN RECOVERED — 12 EXPLOSIVE FLAGS");}
  function interact() {
    if(progressionPanelOpen){closeProgressionPanel();return;}
    if(!flagGunFound && Math.hypot(player.x-flagGunDrop.x,player.y-flagGunDrop.y)<82){collectFlagGun();return;}
    if(interiorHome){const home=interiorHome,door=houseEntrance(home);interiorHome=null;player.x=door.x;player.y=door.y+12;player.moving=false;saveGame();showToast("EXITED "+home.name+" · STREET ACCESS RESTORED");return;}
    if(interiorGarage){interiorGarage=null;showToast("EXITED GARAGE BUILDING");return;}
    if(interiorBuilding){const building=interiorBuilding;interiorBuilding=null;player.x=building.entryPoint.x;player.y=building.entryPoint.y+8;player.moving=false;showToast("EXITED "+building.label+" · STREET ACCESS RESTORED");return;}
    // Mission and event interactions always win over shops, fuel pumps, properties and garages.
    if(activeContract&&contractCarrierDrop&&Math.hypot(player.x-contractCarrierDrop.x,player.y-contractCarrierDrop.y)<62){completeContract();return;}
    if(activeContract&&Math.hypot(player.x-activeContract.x,player.y-activeContract.y)<58){completeContract();return;}
    if(!activeContract&&Math.hypot(player.x-contractContact.x,player.y-contractContact.y)<72){acceptNextContract();return;}
    if(encounter&&Math.hypot(player.x-encounter.x,player.y-encounter.y)<62){resolveEncounter();return;}
    if(!tournament.active&&Math.hypot(player.x-raceStart.x,player.y-raceStart.y)<76){startTournament();return;}
    if(!specialUnlocked && Math.hypot(player.x-packageDrop.x,player.y-packageDrop.y)<105){unlockPackage();return;}
    const nearbyProperty=properties.map(p=>{const door=houseEntrance(p);return {p,door,d:Math.hypot(player.x-door.x,player.y-door.y)};}).filter(v=>v.d<48).sort((a,b)=>a.d-b.d)[0];
    if(nearbyProperty){if(activeVehicle){showToast("PARK OUTSIDE AND EXIT YOUR VEHICLE TO ENTER");return;}selectedProperty=nearbyProperty.p;if(selectedProperty.owned){enterOwnedHome(selectedProperty);return;}openProgressionPanel("property");return;}
    const nearbyFuel=gasStations.map(g=>{const pump=gasStationPump(g),actor=activeVehicle||player;return {g,d:Math.hypot(actor.x-pump.x,actor.y-pump.y)};}).filter(v=>v.d<76).sort((a,b)=>a.d-b.d)[0];
    if(nearbyFuel){if(!activeVehicle){showToast("PULL A VEHICLE UP TO THE PUMP TO REFUEL");return;}selectedGasStation=nearbyFuel.g;openProgressionPanel("gas");return;}
    if(flagGunFound&&!activeVehicle){
      const market=buildings.filter(b=>b.type==="shop").map(b=>{
        const dx=Math.max(b.x-player.x,0,player.x-(b.x+b.w));
        const dy=Math.max(b.y-player.y,0,player.y-(b.y+b.h));
        return {b,d:Math.hypot(dx,dy)};
      }).filter(v=>v.d<64).sort((a,b)=>a.d-b.d)[0];
      if(market){
        const missing=12-flagGunAmmo,cost=missing*5;
        if(missing<=0)showToast("FLAG AMMO FULL — MARKET STOCK READY");
        else if(credits<cost)showToast("MARKET AMMO REFILL COSTS $"+cost+" · INSUFFICIENT CREDITS");
        else{credits-=cost;flagGunAmmo=12;updateFlagGunButton();saveGame();renderContractHUD();showToast("MARKET REFILL — 12 FLAG ROUNDS RESTOCKED · -$"+cost);}
        return;
      }
    }
    const nearbyGarage=publicGarages.map(b=>{const door=garageEntrance(b);return {b,door,d:Math.hypot(player.x-door.x,player.y-door.y)};}).filter(v=>v.d<42).sort((a,b)=>a.d-b.d)[0];
    if(nearbyGarage){
      if(activeVehicle){showToast("PARK OUTSIDE AND EXIT YOUR VEHICLE TO ENTER");return;}
      interiorGarage=nearbyGarage.b;player.moving=false;
      showToast("ENTERED "+nearbyGarage.b.label+" · DEALERSHIP OPEN");
      openProgressionPanel("garage");return;
    }
    const nearbyBuilding=buildings.filter(b=>b.accessible&&!b.locked&&b.entryPoint).map(b=>({b,d:Math.hypot(player.x-b.entryPoint.x,player.y-b.entryPoint.y)})).filter(v=>v.d<38).sort((a,b)=>a.d-b.d)[0];
    if(nearbyBuilding){if(activeVehicle){showToast("PARK OUTSIDE AND EXIT YOUR VEHICLE TO ENTER");return;}interiorBuilding=nearbyBuilding.b;player.moving=false;showToast("ENTERED "+nearbyBuilding.b.label+" · BUILDING OPEN");return;}
    if(activeVehicle){if(Math.hypot(activeVehicle.x-homeGarage.x,activeVehicle.y-homeGarage.y)<92){activeVehicle.owned=true;activeVehicle.stolen=false;activeVehicle.parkedAtHome=true;activeVehicle.occupied=false;activeVehicle.speed=0;showToast("VEHICLE STORED IN PERSONAL GARAGE");saveGame();activeVehicle=null;updateVehicleButton();return;}exitVehicle();return;}
    const nearbyParkRide=parkRides.map(r=>({r,d:Math.hypot(player.x-r.x,player.y-r.y)})).filter(v=>v.d<68).sort((a,b)=>a.d-b.d)[0];
    if(nearbyParkRide){
      const {r}=nearbyParkRide,now=Date.now();
      if(now<(parkRideCooldowns[r.id]||0)){showToast(r.name+" IS RESETTING — PLEASE WAIT");return;}
      parkRideCooldowns[r.id]=now+18000;activeParkRide=r;parkRideStartedAt=now;parkRideEndsAt=now+7000;player.moving=false;
      showToast("BOARDING "+r.name+" — ENJOY THE RIDE!");return;
    }
    const carnivalGame=carnivalGames.map(g=>({g,d:Math.hypot(player.x-g.x,player.y-g.y)})).filter(v=>v.d<54).sort((a,b)=>a.d-b.d)[0];
    if(carnivalGame){const {g}=carnivalGame,now=Date.now();if(now<(carnivalGameCooldowns[g.id]||0)){showToast(g.type==="snacks"?"THE SNACK STAND IS RESTOCKING":"STEP RIGHT UP — THIS GAME IS RESETTING");return;}carnivalGameCooldowns[g.id]=now+(g.type==="snacks"?18000:12000);if(g.type==="snacks"){const healed=Math.min(12,combat.maxHealth-combat.health);combat.health+=healed;updateHealthUI();showToast(healed>0?"MIDWAY SNACKS — +"+healed+" HEALTH":"YOU ARE ALREADY FULL");}else{const won=Math.random()<.58;playerXP+=won?20:5;if(won){credits+=35;showToast((g.type==="hoops"?"BUCKET! THREE POINTER!":"DIRECT HIT! DUCK DOWN!")+" +35 CREDITS · +20 XP");}else showToast(g.type==="hoops"?"RIM OUT! KEEP SHOOTING · +5 XP":"MISS! THE DUCKS GOT AWAY · +5 XP");saveGame();renderContractHUD();}return;}
    const attraction=attractionZones.map(z=>({z,d:Math.hypot(player.x-z.entry.x,player.y-z.entry.y)})).filter(v=>v.d<76).sort((a,b)=>a.d-b.d)[0];
    if(attraction){
      const type=attraction.z.type,now=Date.now();
      if(now<(attractionCooldowns[type]||0)){showToast(type==="carnival"?"THE MIDWAY RIDE IS RESETTING — COME BACK SOON":"THE NEXT CIRCUS PERFORMANCE IS PREPARING");return;}
      attractionCooldowns[type]=now+120000;playerXP+=25;
      if(type==="carnival"){combat.health=Math.min(combat.maxHealth,combat.health+10);updateHealthUI();showToast("THE MIDWAY — FERRIS WHEEL RIDE COMPLETE · +25 XP");}
      else showToast("THE GRAND CIRCUS — LIVE PERFORMANCE COMPLETE · +25 XP");
      saveGame();renderContractHUD();return;
    }
    if(Math.hypot(player.x-safehouse.x,player.y-safehouse.y)<76){openProgressionPanel("safehouse");return;}
    if(Math.hypot(player.x-homeGarage.x,player.y-homeGarage.y)<82){openProgressionPanel("homegarage");return;}
    const nearby=vehicles.filter(v=>v.health>0&&Math.hypot(v.x-player.x,v.y-player.y)<58).sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0];
    if(nearby){enterVehicle(nearby);return;}
    showToast(specialUnlocked?"NO INTERACTION HERE — CHECK THE EVENT MARKERS":"EXPLORE THE CITY — WATCH FOR STREET EVENTS AND RACES");
  }
  function enterOwnedHome(property){
    if(!property||!property.owned)return;interiorHome=property;safehouse=houseEntrance(property);homePropertyId=property.id;player.x=safehouse.x;player.y=safehouse.y;player.moving=false;combat.health=combat.maxHealth;updateHealthUI();saveGame();showToast("SAFEHOUSE SECURED · "+property.name);openProgressionPanel("safehouse");
  }
  function purchaseProperty(property){
    if(!property||property.owned)return;if(credits<property.price){showToast("NOT ENOUGH CREDITS — NEED $"+property.price);return;}credits-=property.price;property.owned=true;homePropertyId=property.id;safehouse=houseEntrance(property);saveGame();renderContractHUD();enterOwnedHome(property);
  }
  function refuelVehicle(){
    const v=activeVehicle;if(!v||!selectedGasStation)return;const missing=100-(v.fuel??100),cost=Math.ceil(missing*selectedGasStation.pricePerUnit);if(missing<1){showToast("TANK ALREADY FULL");return;}if(credits<cost){showToast("NOT ENOUGH CREDITS — NEED $"+cost);return;}credits-=cost;v.fuel=100;v.fuelWarned=false;saveGame();renderProgressionPanel();renderContractHUD();showToast("TANK FULL · "+selectedGasStation.name);
  }
  function openProgressionPanel(mode){
    progressionPanelMode=mode;
    if(mode==="safehouse"){combat.health=combat.maxHealth;updateHealthUI();saveGame();showToast("SAFEHOUSE REST — HEALTH FULLY RESTORED");}progressionPanelOpen=true;const panel=document.getElementById("progression-panel");if(!panel)return;
    panel.classList.remove("hidden");renderProgressionPanel();
  }
  function closeProgressionPanel(){progressionPanelOpen=false;document.getElementById("progression-panel").classList.add("hidden");}
  function buyUpgrade(kind){
    const costs={health:[300,650,1100],speed:[350,700,1200],damage:[400,800,1300],vehicle:[500,950,1500]};
    const level=equipment[kind],cost=costs[kind][level];if(level>=3){showToast("UPGRADE MAXED OUT");return;}
    if(credits<cost){showToast("NOT ENOUGH CREDITS — NEED $"+cost);return;}
    credits-=cost;equipment[kind]++;
    if(kind==="health"){combat.maxHealth=100+equipment.health*20;combat.health=Math.min(combat.maxHealth,combat.health+20);}
    if(kind==="speed")player.speed=190*(1+equipment.speed*.12);
    if(kind==="damage")combatDamage=35+equipment.damage*8;
    saveGame();renderProgressionPanel();renderContractHUD();showToast("UPGRADE INSTALLED — "+kind.toUpperCase()+" LEVEL "+equipment[kind]);
  }
  function renderProgressionPanel(){
    const panel=document.getElementById("progression-panel");if(!panel)return;
    const rank=reputationRank();document.getElementById("progression-title").textContent=progressionPanelMode==="safehouse"?"SAFEHOUSE":progressionPanelMode==="homegarage"?"PERSONAL GARAGE":progressionPanelMode==="property"?"PROPERTY LISTING":progressionPanelMode==="gas"?"GAS STATION":"CITY AUTO DEALERSHIP";
    document.getElementById("progression-subtitle").textContent="WALLET $"+credits+"  ·  "+playerXP+" XP  ·  REP: "+rank;
    const rows=progressionPanelMode==="safehouse"?[
      ["health","Reinforced armor","Increase maximum health by 20.",[300,650,1100]],["speed","Runner implants","Increase movement speed by 12%.",[350,700,1200]],["damage","Combat training","Increase melee damage by 8.",[400,800,1300]]
    ]:progressionPanelMode==="garage"?[["vehicle","Performance tuning","Improve acceleration and top speed for every car.",[500,950,1500]]]:[];
    const list=document.getElementById("progression-options");list.replaceChildren();
    if(progressionPanelMode==="property"&&selectedProperty){const p=selectedProperty,row=document.createElement("div");row.className="upgrade-row";const info=document.createElement("div"),title=document.createElement("strong"),detail=document.createElement("span"),button=document.createElement("button");title.textContent=p.name+" · "+p.tier;detail.textContent="Private residence, secure interior, full health recovery and a new spawn location.";button.textContent=p.owned?"OWNED":"BUY · $"+p.price;button.disabled=p.owned||credits<p.price;button.addEventListener("click",()=>purchaseProperty(p));info.append(title,detail);row.append(info,button);list.append(row);}
    if(progressionPanelMode==="gas"&&selectedGasStation&&activeVehicle){const row=document.createElement("div");row.className="upgrade-row";const info=document.createElement("div"),title=document.createElement("strong"),detail=document.createElement("span"),button=document.createElement("button");const missing=100-(activeVehicle.fuel??100),cost=Math.ceil(missing*selectedGasStation.pricePerUnit);title.textContent=selectedGasStation.name+" · FUEL "+Math.floor(activeVehicle.fuel??100)+"%";detail.textContent="Fill the tank · $2 per fuel unit.";button.textContent=missing<1?"TANK FULL":"REFUEL · $"+cost;button.disabled=missing<1||credits<cost;button.addEventListener("click",refuelVehicle);info.append(title,detail);row.append(info,button);list.append(row);}
    rows.forEach(([kind,name,desc,costs])=>{const level=equipment[kind],row=document.createElement("div");row.className="upgrade-row";const info=document.createElement("div"),title=document.createElement("strong"),detail=document.createElement("span"),button=document.createElement("button");title.textContent=name+" · LV "+level+"/3";detail.textContent=desc;button.textContent=level>=3?"MAXED":"UPGRADE · $"+costs[level];button.disabled=level>=3||credits<costs[level];button.addEventListener("click",()=>buyUpgrade(kind));info.append(title,detail);row.append(info,button);list.append(row);});
    if(progressionPanelMode==="safehouse"&&wantedLevel>0){
      const bounty=wantedLevel*500,row=document.createElement("div");row.className="upgrade-row";
      const info=document.createElement("div"),title=document.createElement("strong"),detail=document.createElement("span"),button=document.createElement("button");
      title.textContent="CLEAR WANTED LEVEL · "+wantedLevel+"/5";detail.textContent="Pay the police bounty to clear your record immediately. Current bounty: $"+bounty+".";
      button.textContent="PAY BOUNTY · $"+bounty;button.disabled=credits<bounty;
      button.addEventListener("click",()=>{if(credits<bounty){showToast("NOT ENOUGH CREDITS FOR BOUNTY");return;}credits-=bounty;wantedLevel=0;policeHeat=0;releasePoliceToPatrol();saveGame();renderProgressionPanel();renderContractHUD();showToast("BOUNTY PAID · POLICE RECORD CLEARED");});
      info.append(title,detail);row.append(info,button);list.append(row);
    }
    if(progressionPanelMode==="safehouse"&&homePropertyId){const home=properties.find(p=>p.id===homePropertyId);if(home){const note=document.createElement("p");note.className="progression-foot";note.textContent="OWNED PROPERTY · "+home.name+" · ACTIVE SAFEHOUSE AND SPAWN LOCATION.";list.append(note);}}
    if(progressionPanelMode==="homegarage"){const owned=vehicles.filter(v=>v.owned);const note=document.createElement("p");note.className="progression-foot";note.textContent="PERSONAL FLEET · "+owned.length+" OWNED VEHICLE(S). Drive an unowned car into this bay and press INTERACT to store it.";list.append(note);owned.forEach(v=>{const row=document.createElement("div");row.className="upgrade-row";const label=document.createElement("strong");label.textContent=(v.name||v.style.toUpperCase())+" · "+Math.ceil(v.health)+" HULL";row.append(label);list.append(row);});}if(progressionPanelMode==="garage"){carCatalog.forEach(car=>{const row=document.createElement("div");row.className="upgrade-row";const info=document.createElement("div"),title=document.createElement("strong"),detail=document.createElement("span"),button=document.createElement("button");title.textContent=car.name;detail.textContent="New "+car.style+" · "+car.health+" hull";button.textContent="BUY · $"+car.price;button.disabled=credits<car.price;button.addEventListener("click",()=>buyCar(car));info.append(title,detail);row.append(info,button);list.append(row);});const repair=document.createElement("button");repair.className="garage-repair";repair.textContent="REPAIR ALL VEHICLES · $"+Math.ceil(vehicles.reduce((sum,v)=>sum+(v.maxHealth-v.health),0)*2);repair.disabled=credits<vehicles.reduce((sum,v)=>sum+(v.maxHealth-v.health),0)*2||vehicles.every(v=>v.health>=v.maxHealth);repair.addEventListener("click",()=>{const cost=Math.ceil(vehicles.reduce((sum,v)=>sum+(v.maxHealth-v.health),0)*2);if(credits<cost)return;credits-=cost;vehicles.forEach(v=>v.health=v.maxHealth);saveGame();renderProgressionPanel();showToast("GARAGE SERVICE COMPLETE — FLEET RESTORED");});list.append(repair);}
  }
  function buyCar(car){
    if(credits<car.price){showToast("NOT ENOUGH CREDITS — NEED $"+car.price);return;}
    const offsets=[[0,0],[58,0],[0,58],[58,58]],slot=vehicles.length%offsets.length;
    const p=nearestOpenGround(homeGarage.x+offsets[slot][0],homeGarage.y+offsets[slot][1],28);
    credits-=car.price;
    const v={id:nextVehicleId++,name:car.name,x:p.x,y:p.y,angle:0,color:car.color,style:car.style,health:car.health,maxHealth:car.health,fuel:100,speed:0,occupied:false,owned:true,parkedAtHome:true};
    vehicles.push(v);saveGame();renderProgressionPanel();renderContractHUD();showToast(car.name+" PURCHASED — PARKED AT HOME GARAGE");
  }
  function enterVehicle(v){
    if(!v||v.health<=0||activeVehicle)return;
    if(!v.owned)v.stolen=true;
    activeVehicle=v;v.occupied=true;v.speed=0;
    player.x=v.x;player.y=v.y;player.moving=false;
    showToast("VEHICLE ACQUIRED — DRIVE WITH WASD / JOYSTICK · FIRE WITH SPACE");
    updateVehicleButton();
  }
  function exitVehicle(){
    if(!activeVehicle)return;
    const v=activeVehicle;
    if(Math.abs(v.speed)>8){showToast("SLOW DOWN BEFORE EXITING");return;}
    const spots=[[-30,0],[30,0],[0,-34],[0,34],[-38,-28],[38,28]];
    let safe=null;
    for(const [ox,oy] of spots){
      const x=v.x+ox,y=v.y+oy;
      if(!blocked(x,y)&&!vehicles.some(other=>other!==v&&Math.hypot(other.x-x,other.y-y)<34)){safe={x,y};break;}
    }
    if(!safe){showToast("NO ROOM TO EXIT — MOVE THE VEHICLE FIRST");return;}
    player.x=safe.x;player.y=safe.y;player.direction=v.angle;player.moving=false;
    v.occupied=false;v.speed=0;activeVehicle=null;
    showToast("EXITED VEHICLE");saveGame();updateVehicleButton();
  }
  function vehicleBlocked(x,y,v){
    // The elevated freeway stays isolated from surface traffic until a true 3D interchange exists.
    const raisedDeck=x>205&&x<WORLD.w-205&&y>565&&y<675;
    const attraction=attractionZones.some(z=>x+25>z.x&&x-25<z.x+z.w&&y+25>z.y&&y-25<z.y+z.h);
    return x<24||y<24||x>WORLD.w-24||y>WORLD.h-24||
      buildings.some(b=>window.ChaosGeometry.circleRect(x,y,25,b))||
      inCarnivalGrounds(x,y,25)||
      attraction||raisedDeck||
      vehicles.some(o=>o!==v&&o.health>0&&Math.hypot(o.x-x,o.y-y)<50)||
      policeVehicles.some(o=>o.health>0&&Math.hypot(o.x-x,o.y-y)<50)||
      cityTraffic.some(o=>Math.hypot(o.x-x,o.y-y)<27);
  }
  // Abandoned wrecks are cleared by city recovery crews after 75 seconds.
  // Player-owned wrecks are towed back to the home garage instead of being lost.
  function updateWreckCleanup(){
    const now=Date.now();
    for(let i=vehicles.length-1;i>=0;i--){
      const v=vehicles[i];
      if(v.health>0)continue;
      if(!v.wreckedAt)v.wreckedAt=now;
      if(now-v.wreckedAt<75000)continue;
      if(v.owned){
        const parked=vehicles.filter(o=>o!==v&&o.owned&&o.parkedAtHome).length;
        v.x=homeGarage.x+parked*24;v.y=homeGarage.y+parked*16;
        v.health=Math.max(1,Math.round(v.maxHealth*.35));v.speed=0;v.occupied=false;
        v.parkedAtHome=true;v.wreckedAt=0;
        showToast(v.name.toUpperCase()+" TOWED TO HOME GARAGE — 35% HULL REMAINING");
      }else{
        vehicles.splice(i,1);
        showToast("CITY RECOVERY TOWED AN ABANDONED WRECK");
      }
      saveGame();updateVehicleButton();
    }
  }
  function damageVehicle(v,amount){
    if(!v||v.health<=0)return;
    v.health=Math.max(0,v.health-amount);
    updateVehicleHUD();
    if(v.health===0){
      v.wreckedAt=Date.now();v.speed=0;v.occupied=false;
      if(activeVehicle===v){activeVehicle=null;const safe=nearestOpenGround(v.x+30,v.y+30,player.r);player.x=safe.x;player.y=safe.y;showToast("VEHICLE WRECKED — EJECTED TO SAFETY");}
      else showToast("VEHICLE WRECKED");
      saveGame();updateVehicleButton();
    }
  }
  function updateVehicle(dt){
    const v=activeVehicle;if(!v)return;
    const throttle=(keys.has("w")||keys.has("arrowup")||joystick.y<-.12?1:0)-(keys.has("s")||keys.has("arrowdown")||joystick.y>.12?1:0);
    if((v.fuel??100)<=0){v.fuel=0;v.speed*=Math.pow(.90,dt*60);if(Math.abs(v.speed)<3)v.speed=0;if(!v.fuelWarned){showToast("OUT OF FUEL · FIND A CHAOS FUEL STATION");v.fuelWarned=true;}}
    const steer=(keys.has("d")||keys.has("arrowright")?1:0)-(keys.has("a")||keys.has("arrowleft")?1:0);
    const mobileSteer=Math.abs(joystick.x)>.12?joystick.x:0;
    const turn=steer||mobileSteer;
    v.turnSignal=Math.abs(turn)>.08?Math.sign(turn):0;
    const braking=keys.has("shift")||runTouch;
    v.braking=braking||throttle<0;
    if(braking)v.speed=Math.abs(v.speed)<520*dt?0:v.speed-Math.sign(v.speed)*520*dt;
    else if(throttle>0&&v.fuel>0)v.speed=Math.min(265*(1+equipment.vehicle*.08),300*(1+equipment.vehicle*.1)*dt+v.speed);
    else if(throttle<0)v.speed=Math.max(-105,v.speed-250*dt);
    else v.speed*=Math.pow(.965,dt*60);
    if(Math.abs(v.speed)>8&&v.fuel>0){v.fuel=Math.max(0,(v.fuel??100)-Math.abs(v.speed)*dt*.0015);if(v.fuel<15&&!v.fuelWarned){showToast("LOW FUEL · "+Math.ceil(v.fuel)+"%");v.fuelWarned=true;}}
    if(Math.abs(v.speed)<2)v.speed=0;
    const grip=.25+Math.min(1,Math.abs(v.speed)/170)*.75;
    const steeringAuthority=Math.min(1,Math.abs(v.speed)/55);
    v.angle+=turn*2.05*grip*(.18+.82*steeringAuthority)*Math.sign(v.speed||1)*dt;
    const nx=v.x+Math.cos(v.angle)*v.speed*dt,ny=v.y+Math.sin(v.angle)*v.speed*dt;
    if(!vehicleBlocked(nx,ny,v)){v.x=nx;v.y=ny;}
    else{
      if(Math.abs(v.speed)>72)damageVehicle(v,Math.min(24,Math.abs(v.speed)*.065));
      v.speed*=-.22;
    }
    // Police cruisers have their own hull and can be disabled by a high-speed ram.
    policeVehicles.forEach(car=>{
      if(car.health<=0||Math.hypot(car.x-v.x,car.y-v.y)>30)return;
      if(Math.abs(v.speed)>32)damagePoliceVehicle(car,Math.min(65,Math.abs(v.speed)*.24));
      v.speed*=-.2;
      if(Math.abs(v.speed)>85)damageVehicle(v,7);
    });
    // A high-speed collision can injure a pedestrian and trigger a real EMS call.
    if(Math.abs(v.speed)>48){
      const struck=pedestrians.find(p=>!p.dead&&!p.injured&&Math.hypot(p.x-v.x,p.y-v.y)<22);
      if(struck){
        // The dispatch function marks the patient injured only after it has
        // accepted a dedicated medical incident; capacity limits cannot strand them.
        const rescue=startCityIncident("medical",struck.x,struck.y,{patient:struck});
        v.speed*=-.16;reportCrimeAt(struck.x,struck.y,"PEDESTRIAN COLLISION");
        worldEventMessage=rescue?"TRAFFIC COLLISION · AMBULANCE REQUESTED":"TRAFFIC COLLISION · EMS CAPACITY REACHED";
      }
    }
    // Ram damage is substantial but does not instantly erase a full-health hostile.
    enemies.forEach(e=>{
      if(e.health<=0||Math.hypot(e.x-v.x,e.y-v.y)>25)return;
      if(Math.abs(v.speed)>32){damageEnemy(e,Math.min(60,Math.abs(v.speed)*.22));e.state="chase";e.alert=4;}
      v.speed*=-.18;
      if(Math.abs(v.speed)>85)damageVehicle(v,5);
    });
    player.x=v.x;player.y=v.y;player.direction=v.angle;player.moving=Math.abs(v.speed)>8;
    vehicleFireCooldown=Math.max(0,vehicleFireCooldown-dt);
    if((keys.has(" ")||keys.has("q"))&&vehicleFireCooldown<=0)fireVehicleWeapon();
    updateCameraFollow(dt);
    if(!specialUnlocked&&Math.hypot(player.x-packageDrop.x,player.y-packageDrop.y)<30)unlockPackage();
    districtEl.textContent=player.x>1500&&player.y>1100?"CARNIVAL DISTRICT":player.x>1200?"INDUSTRIAL ZONE":player.y<650?"DOWNTOWN":"THE OUTSKIRTS";
    updateVehicleButton();
  }
  function updateFlagGunButton(){const b=document.getElementById("flag-fire-btn");if(!b)return;b.style.display=flagGunFound&&!activeVehicle?"":"none";b.disabled=!flagGunFound||flagGunAmmo<=0||flagGunCooldown>0;b.textContent=flagGunAmmo>0?"BOOM! "+flagGunAmmo:"EMPTY";}
  function fireFlagGun(){
    if(!flagGunFound||activeVehicle||paused||progressionPanelOpen||interiorGarage||combat.gameOver||flagGunCooldown>0||flagGunAmmo<=0)return;
    if(window.ChaosAudio)window.ChaosAudio.sfx("shot");
    flagGunCooldown=.62;flagGunAmmo--;const a=player.direction;
    flagGunShots.push({x:player.x+Math.cos(a)*18,y:player.y+Math.sin(a)*18,angle:a,speed:430,life:1.45,phase:Math.random()*6});
    updateFlagGunButton();saveGame();
  }
  function explodeFlag(x,y){
    const now=performance.now();flagGunBlasts.push({x,y,at:now});if(window.ChaosAudio)window.ChaosAudio.sfx("hit");
    const struckBuilding=buildings.find(b=>window.ChaosGeometry.circleRect(x,y,58,b));
    if(struckBuilding)startCityIncident("fire",clamp(x,struckBuilding.x,struckBuilding.x+struckBuilding.w),clamp(y,struckBuilding.y,struckBuilding.y+struckBuilding.h),{building:struckBuilding});
    // Nearby bystanders can be hurt by the blast; only accepted EMS calls mark
    // them injured, so dispatch-capacity limits never leave unassigned patients.
    const blastVictims=pedestrians.filter(p=>!p.dead&&!p.injured&&!p.roadRageId&&!p.evacuatingUntil&&Math.hypot(p.x-x,p.y-y)<=78)
      .sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y)).slice(0,2);
    let blastInjuries=0;
    blastVictims.forEach(victim=>{
      const rescue=startCityIncident("medical",victim.x,victim.y,{patient:victim,reason:"FLAG GUN BLAST"});
      if(rescue){rescue.cause="flag-gun-blast";blastInjuries++;}
    });
    if(blastInjuries){reportCrimeAt(x,y,"EXPLOSIVE ASSAULT");worldEventMessage="FLAG GUN BLAST · EMS DISPATCHED";}
    enemies.forEach(e=>{if(e.health>0&&Math.hypot(e.x-x,e.y-y)<=78){damageEnemy(e,28);if(e.health>0){e.state="chase";e.alert=4;}}});
    policeUnits.forEach(c=>{if(c.health>0&&Math.hypot(c.x-x,c.y-y)<=78)damageCop(c,28);});
    policeVehicles.forEach(car=>{if(car.health>0){const d=Math.hypot(car.x-x,car.y-y);if(d<=82)damagePoliceVehicle(car,Math.round(46*(1-d/100)));}});
    showToast("BOOM! FLAG DETONATED — BLAST DAMAGE");
  }
  function updateFlagGunShots(dt){
    for(let i=flagGunShots.length-1;i>=0;i--){const p=flagGunShots[i];p.x+=Math.cos(p.angle)*p.speed*dt;p.y+=Math.sin(p.angle)*p.speed*dt;p.life-=dt;
      const hitEnemy=enemies.some(e=>e.health>0&&Math.hypot(e.x-p.x,e.y-p.y)<e.r+7);
      const hitCop=policeUnits.some(c=>c.health>0&&Math.hypot(c.x-p.x,c.y-p.y)<(c.r||13)+7);
      const hitCruiser=policeVehicles.some(car=>car.health>0&&Math.hypot(car.x-p.x,car.y-p.y)<30);
      const hitWall=buildings.some(b=>window.ChaosGeometry.circleRect(p.x,p.y,4,b));
      if(hitEnemy||hitCop||hitCruiser||hitWall||p.life<=0||p.x<0||p.y<0||p.x>WORLD.w||p.y>WORLD.h){explodeFlag(p.x,p.y);flagGunShots.splice(i,1);}
    }
    const now=performance.now();for(let i=flagGunBlasts.length-1;i>=0;i--)if(now-flagGunBlasts[i].at>520)flagGunBlasts.splice(i,1);
  }
  function fireVehicleWeapon(){
    if(window.ChaosAudio)window.ChaosAudio.sfx("shot");
    if(!activeVehicle||paused||combat.gameOver||vehicleFireCooldown>0)return;
    vehicleFireCooldown=.28;
    const v=activeVehicle;
    vehicleShots.push({x:v.x+Math.cos(v.angle)*23,y:v.y+Math.sin(v.angle)*23,angle:v.angle,speed:560,life:.85});
  }
  function updateVehicleShots(dt){
    for(let i=vehicleShots.length-1;i>=0;i--){
      const s=vehicleShots[i];s.x+=Math.cos(s.angle)*s.speed*dt;s.y+=Math.sin(s.angle)*s.speed*dt;s.life-=dt;
      let hit=false;
      for(const e of enemies){
        if(e.health>0&&Math.hypot(e.x-s.x,e.y-s.y)<e.r+5){damageEnemy(e,18);e.state="chase";e.alert=4;hit=true;break;}
      }
      if(!hit){
        for(const cop of policeUnits){
          if(cop.health>0&&Math.hypot(cop.x-s.x,cop.y-s.y)<(cop.r||13)+5){damageCop(cop,18);hit=true;break;}
        }
      }
      if(!hit){
        for(const car of policeVehicles){
          if(car.health>0&&Math.hypot(car.x-s.x,car.y-s.y)<30){damagePoliceVehicle(car,24);hit=true;break;}
        }
      }
      if(hit||s.life<=0||s.x<0||s.y<0||s.x>WORLD.w||s.y>WORLD.h||buildings.some(b=>window.ChaosGeometry.circleRect(s.x,s.y,3,b)))vehicleShots.splice(i,1);
    }
  }
  function drawVehicle(v){
    const occupied=v===activeVehicle,health=v.health/v.maxHealth,wrecked=v.health<=0;
    const wreckAge=wrecked&&v.wreckedAt?Date.now()-v.wreckedAt:0;
    const wreckFade=wrecked?clamp((75000-wreckAge)/12000,0,1):1;
    const length=46; // Shared chassis footprint: every civilian car uses the same world scale.
    const half=12;
    const roofLength=19;
    ctx.save();ctx.globalAlpha=wreckFade;ctx.translate(v.x,v.y);ctx.scale(1,1/CAMERA_PITCH);ctx.rotate(projectCameraAngle(v.angle));
    if(!wrecked){
      const beam=ctx.createLinearGradient(length*.35,0,length*2.1,0);
      beam.addColorStop(0,"#ffe6a422");beam.addColorStop(1,"#ffe6a400");
      ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(length*.35,-half*.7);ctx.lineTo(length*2.1,-half*2.2);ctx.lineTo(length*2.1,half*2.2);ctx.lineTo(length*.35,half*.7);ctx.closePath();ctx.fill();
    }
    // Layered chassis shadow: a soft contact pool, a darker sill and four tire contact patches.
    const underShadow=ctx.createRadialGradient(-2,6,5,-2,6,length*.78);
    underShadow.addColorStop(0,"#020308d8");underShadow.addColorStop(.58,"#020308a8");underShadow.addColorStop(1,"#02030800");
    ctx.fillStyle=underShadow;ctx.beginPath();ctx.ellipse(-2,6,length*.72,half*1.62,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#020308c9";ctx.beginPath();ctx.roundRect(-length*.39,half*.48,length*.78,half*.72,4);ctx.fill();
    // Four tires sit outside the chassis; each receives a tight ground-contact shadow.
    const wheelXs=[-length*.34,length*.29];
    wheelXs.forEach(wx=>[-1,1].forEach(side=>{
      const wy=side<0?-half-1:half+4;
      ctx.fillStyle="#010207";ctx.beginPath();ctx.ellipse(wx+1,wy+2,6.2,3.4,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#8794a2";ctx.lineWidth=.65;ctx.beginPath();ctx.ellipse(wx,wy+1.2,4.8,2.5,0,Math.PI*1.05,Math.PI*1.95);ctx.stroke();
    }));
    wheelXs.forEach(wx=>[-1,1].forEach(side=>{
      ctx.fillStyle="#05070b";ctx.strokeStyle="#53606c";ctx.lineWidth=1;
      ctx.beginPath();ctx.roundRect(wx-5,side<0?-half-5:half-1,11,7,2);ctx.fill();ctx.stroke();
      ctx.fillStyle="#8995a3";ctx.beginPath();ctx.arc(wx+.5,side<0?-half-1.5:half+2.5,2.2,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#252d38";ctx.beginPath();ctx.arc(wx+.5,side<0?-half-1.5:half+2.5,.9,0,Math.PI*2);ctx.fill();
       if(!wrecked){
         const wheelSpin=cityClock*Math.abs(v.speed||0)*.055*Math.sign(v.speed||1);
         ctx.save();ctx.translate(wx+.5,side<0?-half-1.5:half+2.5);ctx.rotate(wheelSpin);
         ctx.strokeStyle="#dce6efbb";ctx.lineWidth=.7;ctx.beginPath();
         ctx.moveTo(-2.7,0);ctx.lineTo(2.7,0);ctx.moveTo(0,-2.7);ctx.lineTo(0,2.7);ctx.stroke();ctx.restore();
       }
    }));
    const bodyColor=wrecked?"#29282b":v.color;
    const bodyShade=ctx.createLinearGradient(0,-half,0,half);
    bodyShade.addColorStop(0,wrecked?"#555052":"#ffffff38");
    bodyShade.addColorStop(.24,bodyColor);
    bodyShade.addColorStop(.78,bodyColor);
    bodyShade.addColorStop(1,wrecked?"#171719":"#03060c99");
    ctx.fillStyle=bodyShade;ctx.strokeStyle=wrecked?"#5a5149":occupied?"#39d353":"#aeb8ca";
    ctx.lineWidth=occupied?2:1;ctx.shadowColor=occupied?"#39d353":wrecked?"#f04444":v.color;ctx.shadowBlur=occupied?13:wrecked?7:5;
    ctx.beginPath();ctx.roundRect(-length/2,-half,length,half*2,6);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
    ctx.strokeStyle="#ffffff55";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-length*.39,-half+1.5);ctx.lineTo(length*.37,-half+1.5);ctx.stroke();
    ctx.strokeStyle="#02050aaa";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-length*.36,half-1.2);ctx.lineTo(length*.36,half-1.2);ctx.stroke();
    const cabinShade=ctx.createLinearGradient(-roofLength/2,0,roofLength/2,0);
    cabinShade.addColorStop(0,"#050912");cabinShade.addColorStop(.48,wrecked?"#171719":"#243d50");cabinShade.addColorStop(1,"#080d17");
    ctx.fillStyle=cabinShade;ctx.strokeStyle="#b9d5e755";ctx.lineWidth=.8;
    ctx.beginPath();ctx.roundRect(-roofLength/2,-half+3,roofLength,half*2-6,4);ctx.fill();ctx.stroke();
    ctx.fillStyle=wrecked?"#292323":"#8edcf0";ctx.globalAlpha=.62;
    ctx.fillRect(-roofLength/2+2,-half+4,roofLength-4,5);ctx.fillRect(-roofLength/2+2,2,roofLength-4,5);ctx.globalAlpha=1;
    // Front and rear glass, slim pillars and wiper arms clarify the cabin orientation.
    ctx.fillStyle=wrecked?"#211f21":"#172c3d";ctx.strokeStyle="#a8c7d988";ctx.lineWidth=.8;
    ctx.beginPath();ctx.roundRect(roofLength/2-3,-half+4,4,half*2-8,1.5);ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.roundRect(-roofLength/2-1,-half+4,4,half*2-8,1.5);ctx.fill();ctx.stroke();
    if(!wrecked){
      ctx.strokeStyle="#d9f4ff99";ctx.lineWidth=.8;ctx.beginPath();
      ctx.moveTo(roofLength/2-2.5,-half+5);ctx.lineTo(roofLength/2-.2,-1);
      ctx.moveTo(roofLength/2-2.5,half-5);ctx.lineTo(roofLength/2-.2,1);ctx.stroke();
      ctx.strokeStyle="#a9c7d477";ctx.beginPath();
      ctx.moveTo(-roofLength/2+1,-half+5);ctx.lineTo(-roofLength/2+3,half-5);ctx.stroke();
    }
    ctx.strokeStyle="#e7fbff88";ctx.lineWidth=1.2;ctx.beginPath();
    ctx.moveTo(-roofLength*.34,-half+4);ctx.lineTo(-roofLength*.12,-half+4);
    ctx.moveTo(roofLength*.12,half-4);ctx.lineTo(roofLength*.34,half-4);ctx.stroke();
    ctx.fillStyle="#ffffff22";ctx.fillRect(-roofLength*.22,-1,roofLength*.44,2);
    ctx.fillStyle="#dce8f0";ctx.fillRect(length*.18,-half+3,7,2);ctx.fillRect(length*.18,half-5,7,2);
    // Side mirrors, door shut-lines, handles and registration plates add scale cues.
    ctx.strokeStyle="#080d16bb";ctx.lineWidth=.8;ctx.beginPath();
    ctx.moveTo(-1,-half+1);ctx.lineTo(-1,half-1);ctx.moveTo(length*.2,-half+1);ctx.lineTo(length*.2,half-1);ctx.stroke();
    ctx.fillStyle="#b8c7d4";ctx.fillRect(1,-half+2,4,1.2);ctx.fillRect(1,half-3.2,4,1.2);
    [-1,1].forEach(side=>{
      ctx.fillStyle="#111a27";ctx.beginPath();ctx.roundRect(5,side*(half+1),6,3.5,1.5);ctx.fill();
      ctx.strokeStyle="#aebdca";ctx.lineWidth=.7;ctx.stroke();
    });
    ctx.fillStyle="#d9e1e8";ctx.fillRect(length/2-5,-2.5,4,5);ctx.fillRect(-length/2+1,-2.5,4,5);
    ctx.fillStyle="#435363";ctx.fillRect(length/2-4,-1.5,2,3);ctx.fillRect(-length/2+2,-1.5,2,3);
    if(!wrecked){
      ctx.fillStyle="#f8d88b";ctx.shadowColor="#ffe6a4";ctx.shadowBlur=8;
      ctx.fillRect(length/2-4,-half+3,4,6);ctx.fillRect(length/2-4,half-9,4,6);ctx.shadowBlur=0;
      ctx.fillStyle="#f04444";ctx.fillRect(-length/2,-half+3,3,6);ctx.fillRect(-length/2,half-9,3,6);
      // Active steering flashes the matching side's front and rear amber indicators.
      if(v.turnSignal){
        const blink=(cityClock%1)<.56;
        if(blink){
          const side=v.turnSignal>0?1:-1,signalY=side*(half-2.5);
          ctx.fillStyle="#ffb43b";ctx.shadowColor="#ff9d24";ctx.shadowBlur=9;
          ctx.fillRect(length/2-7,signalY-2,4,4);
          ctx.fillRect(-length/2+3,signalY-2,4,4);
          ctx.shadowBlur=0;
        }
      }
      ctx.fillStyle="#171c25";ctx.fillRect(-3,-half,6,half*2);
      if(v.style==="muscle"){ctx.fillStyle="#ffffff66";ctx.fillRect(-length/2+5,-2,length-10,2);}
      if(v.style==="sport"){ctx.fillStyle="#ffffff55";ctx.fillRect(-length/2+4,-half+2,3,half*2-4);}
    }else{
      ctx.fillStyle="#e6b94b";ctx.globalAlpha=.65;ctx.fillRect(-4,-half+2,8,half*2-4);ctx.globalAlpha=1;
    }
    ctx.restore();
    if(wreckFade<=0)return;
    if(v.health<70){
      const t=performance.now()/260+v.id;
      for(let i=0;i<(wrecked?4:2);i++){
        const rise=(t+i*.7)%1;ctx.globalAlpha=(wrecked?.32:.2)*(1-rise);
        ctx.fillStyle=wrecked?"#9b6542":"#aab3c0";
        ctx.beginPath();ctx.arc(v.x-Math.cos(v.angle)*8+Math.sin(t+i)*4,v.y-Math.sin(v.angle)*8-rise*18,3+rise*5,0,Math.PI*2);ctx.fill();
      }
      if(wrecked){ctx.globalAlpha=.6;ctx.fillStyle="#f07832";ctx.beginPath();ctx.ellipse(v.x,v.y,5,9,0,0,Math.PI*2);ctx.fill();}
      ctx.globalAlpha=1;
    }
    if(v.health>0&&v.health<v.maxHealth){
      ctx.fillStyle="#15121a";ctx.fillRect(v.x-18,v.y-27,36,4);
      ctx.fillStyle=health<.3?"#f04444":"#39d353";ctx.fillRect(v.x-18,v.y-27,36*health,4);
    }
  }
  function updateVehicleHUD(){
    const hud=document.getElementById("vehicle-hud");if(!hud)return;
    if(!activeVehicle){hud.classList.add("hidden");return;}
    hud.classList.remove("hidden");
    const fill=document.getElementById("vehicle-hull-fill"),value=document.getElementById("vehicle-hull-value"),speed=document.getElementById("vehicle-speed");
    const pct=activeVehicle.health/activeVehicle.maxHealth*100;
    if(fill){fill.style.width=pct+"%";fill.style.background=pct<30?"#f04444":pct<60?"#e6b94b":"#39d353";}
    if(value)value.textContent=Math.ceil(activeVehicle.health)+" / "+activeVehicle.maxHealth;
    if(speed)speed.textContent=Math.round(Math.abs(activeVehicle.speed)*.72)+" KM/H · FUEL "+Math.ceil(activeVehicle.fuel??100)+"%";
  }
  function updateMobileInteractionPrompt(){
    const button=document.getElementById("interact-btn");
    if(!button)return;
    let action="";
    const distance=(x,y)=>Math.hypot(player.x-x,player.y-y);
    const nearest=(items,getPoint,range)=>{
      return items.map(item=>({item,d:distance(getPoint(item).x,getPoint(item).y)}))
        .filter(entry=>entry.d<range).sort((a,b)=>a.d-b.d)[0];
    };
    // Mirror interact() priority so the mobile label always names the action
    // that the button will actually perform at overlapping locations.
    if(progressionPanelOpen)action="CLOSE";
    else if(!flagGunFound&&distance(flagGunDrop.x,flagGunDrop.y)<82)action="COLLECT";
    else if(interiorHome||interiorGarage||interiorBuilding)action="EXIT";
    else if(activeContract&&contractCarrierDrop&&distance(contractCarrierDrop.x,contractCarrierDrop.y)<62)action="RECOVER";
    else if(activeContract&&distance(activeContract.x,activeContract.y)<58)action="CLAIM";
    else if(!activeContract&&distance(contractContact.x,contractContact.y)<72)action="JOB";
    else if(encounter&&distance(encounter.x,encounter.y)<62)action="EVENT";
    else if(!tournament.active&&distance(raceStart.x,raceStart.y)<76)action="RACE";
    else if(!specialUnlocked&&distance(packageDrop.x,packageDrop.y)<105)action="PICKUP";
    else{
      const property=nearest(properties,p=>houseEntrance(p),48);
      const fuel=gasStations.map(g=>({g,p:gasStationPump(g)}))
        .map(entry=>({item:entry.g,d:Math.hypot((activeVehicle||player).x-entry.p.x,(activeVehicle||player).y-entry.p.y)}))
        .filter(entry=>entry.d<76).sort((a,b)=>a.d-b.d)[0];
      const market=flagGunFound&&!activeVehicle?buildings.filter(b=>b.type==="shop").map(b=>{
        const dx=Math.max(b.x-player.x,0,player.x-(b.x+b.w));
        const dy=Math.max(b.y-player.y,0,player.y-(b.y+b.h));
        return {b,d:Math.hypot(dx,dy)};
      }).filter(entry=>entry.d<64).sort((a,b)=>a.d-b.d)[0]:null;
      const garage=nearest(publicGarages,b=>garageEntrance(b),42);
      const building=nearest(buildings.filter(b=>b.accessible&&!b.locked&&b.entryPoint),b=>b.entryPoint,38);
      const parkRide=nearest(parkRides,r=>r,68);
      const midwayGame=nearest(carnivalGames,g=>g,54);
      const attraction=nearest(attractionZones,z=>z.entry,76);
      const vehicle=vehicles.filter(v=>v.health>0).map(v=>({v,d:distance(v.x,v.y)}))
        .filter(entry=>entry.d<58).sort((a,b)=>a.d-b.d)[0];
      if(property)action=activeVehicle?"PARK OUTSIDE":property.item.owned?"ENTER":"BUY";
      else if(fuel)action=activeVehicle?"FUEL":"PULL UP";
      else if(market)action="MARKET";
      else if(garage)action=activeVehicle?"PARK OUTSIDE":"ENTER";
      else if(building)action=activeVehicle?"PARK OUTSIDE":"ENTER";
      else if(activeVehicle)action=Math.hypot(activeVehicle.x-homeGarage.x,activeVehicle.y-homeGarage.y)<92?"STORE":"EXIT";
      else if(parkRide)action=parkRide.item.type==="circus"?"SHOW":"RIDE";
      else if(midwayGame)action=midwayGame.item.prompt;
      else if(attraction)action=attraction.item.type==="carnival"?"RIDE":"SHOW";
      else if(distance(safehouse.x,safehouse.y)<76)action="SAFEHOUSE";
      else if(distance(homeGarage.x,homeGarage.y)<82)action="GARAGE";
      else if(vehicle)action="ENTER";
    }
    button.textContent=action||"INTERACT";
    button.classList.toggle("interaction-ready",!!action);
    button.setAttribute("aria-label",action?action+" nearby — tap to interact":"Move close to a doorway or activity, then tap to interact");
    button.title=action?action+" — tap to interact":"Move close to an entrance or activity";
  }
  function updateVehicleButton(){
    const b=document.getElementById("interact-btn");if(b){const nearby=!activeVehicle&&vehicles.some(v=>v.health>0&&Math.hypot(v.x-player.x,v.y-player.y)<58);b.textContent=activeVehicle?"EXIT":nearby?"ENTER":"INTERACT";}
    const fire=document.getElementById("vehicle-fire-btn");if(fire)fire.style.display=activeVehicle?"":"none";
    const brake=document.getElementById("run-btn");if(brake)brake.textContent=activeVehicle?"BRAKE":"RUN";
    const view=document.getElementById("viewport");if(view)view.classList.toggle("vehicle-mode",!!activeVehicle);
    updateVehicleHUD();updateFlagGunButton();
  }
  function renderGangStandings(){
    const list=document.getElementById("gang-standing-list");if(!list)return;
    const colors={velvet:"#b45aff",serpents:"#e6b94b",dust:"#39d353"};
    const standing=value=>value>=60?"RESPECTED":value>=25?"KNOWN":value<=-60?"KOS":value<=-25?"HOSTILE":"NEUTRAL";
    list.innerHTML=gangFactions.map(f=>{
      const value=Math.round(gangReputation[f.id]??-5),width=Math.max(0,Math.min(100,(value+100)/2));
      return '<div class="gang-standing" style="--gang-color:'+colors[f.id]+'"><span class="gang-standing-name">'+f.name+'</span><span class="gang-standing-value">'+(value>0?"+":"")+value+' · '+standing(value)+'</span><span class="gang-standing-track"><i style="width:'+width+'%"></i></span></div>';
    }).join("")+'<span class="gang-standing-note">Earn respect with one crew; rivals will remember it. No faction can favor you all.</span>';
  }
  function togglePause(force) {
    if(progressionPanelOpen)closeProgressionPanel();
    paused = typeof force === "boolean" ? force : !paused;
    pauseOverlay.classList.toggle("hidden", !paused);
    if(paused)renderGangStandings();
    document.getElementById("pause-btn").textContent = paused ? "▶" : "Ⅱ";
    if (paused) saveGame();
  }
  document.getElementById("restart-run-btn").addEventListener("click", () => window.location.reload());
  document.getElementById("pause-btn").addEventListener("click", () => togglePause());
  document.getElementById("camera-btn").addEventListener("click",()=>setCameraMode(cameraMode==="shoulder"?"city":"shoulder"));
  setCameraMode(cameraMode,false);
  document.getElementById("resume-btn").addEventListener("click", () => togglePause(false));
  document.getElementById("reset-save-btn").addEventListener("click", () => {
    const confirmed = window.confirm("Wipe all CHAOS CITY save data on this device and start a completely new game? This cannot be undone.");
    if (!confirmed) return;
    resettingSave = true;
    try { localStorage.removeItem("chaosCityAlpha01"); } catch (_) {}
    window.location.reload();
  });
  document.getElementById("interact-btn").addEventListener("click", interact);
  document.getElementById("progression-close").addEventListener("click",closeProgressionPanel);
  document.getElementById("attack-btn").addEventListener("pointerdown", e=>{e.preventDefault();attack();});
  document.getElementById("vehicle-fire-btn").addEventListener("pointerdown", e=>{e.preventDefault();fireVehicleWeapon();});
  document.getElementById("dodge-btn").addEventListener("pointerdown", e=>{e.preventDefault();dodge();});
  document.getElementById("special-btn").addEventListener("click", useSpecialAbility);
  const flagFireButton=document.getElementById("flag-fire-btn");if(flagFireButton)flagFireButton.addEventListener("pointerdown",e=>{e.preventDefault();fireFlagGun();});
  document.getElementById("run-btn").addEventListener("pointerdown", e => { e.preventDefault(); runTouch = true; });
  ["pointerup", "pointercancel", "pointerleave"].forEach(ev => document.getElementById("run-btn").addEventListener(ev, () => runTouch = false));
  window.addEventListener("keydown", e => {
    const key = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) e.preventDefault();
    keys.add(key);
    if ((key === " " || key === "q") && !e.repeat) attack();
    if (key === "f" && !e.repeat) dodge();
    if (key === "r" && !e.repeat) fireFlagGun();
    if (key === "g" && !e.repeat) useSpecialAbility();
    if (key === "e" && !e.repeat) interact();
    if (key === "escape" && !e.repeat) togglePause();
    if (key === "v" && !e.repeat) setCameraMode(cameraMode==="shoulder"?"city":"shoulder");
  });
  window.addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => { keys.clear(); runTouch = false; });

  const zone = document.getElementById("stick-zone"), stick = document.getElementById("stick");
  let stickPointerId=null, stickTouchId=null;
  function moveStickPoint(clientX,clientY) {
    const r=zone.getBoundingClientRect();
    const cx=r.left+r.width/2,cy=r.top+r.height/2;
    const knobSize=Math.max(stick.offsetWidth,stick.offsetHeight);
    const max=Math.max(1,(Math.min(r.width,r.height)-knobSize)/2-3);
    let x=clientX-cx,y=clientY-cy;
    const len=Math.hypot(x,y);
    if(len>max){x=x/len*max;y=y/len*max;}
    joystick.x=clamp(x/max,-1,1);
    joystick.y=clamp(y/max,-1,1);
    stick.style.transform=`translate(${x}px,${y}px)`;
  }
  function releaseStick(){
    stickPointerId=null;stickTouchId=null;
    joystick.active=false;joystick.pointer=null;
    joystick.x=0;joystick.y=0;
    stick.style.transform="translate(0,0)";
  }
  // iOS Safari uses native Touch Events for reliable movement tracking.
  // Keep the initiating finger ID so other fingers cannot steal/release input.
  zone.addEventListener("touchstart",e=>{
    if(stickTouchId!==null)return;
    const t=e.changedTouches[0];if(!t)return;
    e.preventDefault();stickTouchId=t.identifier;joystick.active=true;
    moveStickPoint(t.clientX,t.clientY);
  },{passive:false});
  document.addEventListener("touchmove",e=>{
    if(stickTouchId===null)return;
    const t=Array.from(e.touches).find(v=>v.identifier===stickTouchId);
    if(!t)return;
    e.preventDefault();moveStickPoint(t.clientX,t.clientY);
  },{passive:false});
  function finishStickTouch(e){
    if(stickTouchId===null)return;
    if(Array.from(e.changedTouches).some(t=>t.identifier===stickTouchId))releaseStick();
  }
  document.addEventListener("touchend",finishStickTouch,{passive:true});
  document.addEventListener("touchcancel",finishStickTouch,{passive:true});
  // Pointer fallback for desktop mouse/pen; touch uses the path above.
  zone.addEventListener("pointerdown",e=>{
    if(e.pointerType==="touch"||stickPointerId!==null||stickTouchId!==null)return;
    e.preventDefault();stickPointerId=e.pointerId;joystick.active=true;
    try{zone.setPointerCapture(e.pointerId);}catch(_){}
    moveStickPoint(e.clientX,e.clientY);
  });
  zone.addEventListener("pointermove",e=>{
    if(e.pointerId!==stickPointerId)return;
    e.preventDefault();moveStickPoint(e.clientX,e.clientY);
  });
  zone.addEventListener("pointerup",e=>{if(e.pointerId===stickPointerId)releaseStick();});
  zone.addEventListener("pointercancel",e=>{if(e.pointerId===stickPointerId)releaseStick();});
  window.addEventListener("blur",releaseStick);


  renderObjective();
  updateHealthUI();
  updateSpecialButton();
  updateVehicleButton();
  updateFlagGunButton();
  showToast("WELCOME — VISIT YOUR SAFEHOUSE AND GARAGE TO BUILD YOUR REP");
  setInterval(() => { if (!resettingSave) saveGame(); }, 15000);
  setInterval(updateSpecialButton,1000);
  // Refresh contextual touch actions as the player approaches usable entrances.
  setInterval(updateMobileInteractionPrompt,120);
  window.addEventListener("beforeunload", () => { if (!resettingSave) saveGame(); });
  // Test-only stress fixture: it is exposed only when runtime diagnostics are
  // explicitly enabled (?debug=1 or the local diagnostics switch).
  if(window.ChaosRuntimeChecks?.enabled){
    window.ChaosCityDiagnostics=Object.freeze({
      triggerBusyCityRegressionScenario(){
        const fireTargets=[];
        for(const building of buildings){
          if(building.onFire||building.facilityId||!Number.isFinite(building.x)||!Number.isFinite(building.y))continue;
          const center={x:building.x+building.w/2,y:building.y+building.h/2};
          if(fireTargets.every(other=>Math.hypot(center.x-(other.x+other.w/2),center.y-(other.y+other.h/2))>=180))fireTargets.push(building);
          if(fireTargets.length===3)break;
        }
        const medicalTargets=pedestrians.filter(p=>!p.dead&&!p.injured&&!p.evacuatingUntil&&!p.roadRageId).slice(0,2);
        let created=0;
        fireTargets.forEach(building=>{
          const before=cityIncidents.length;
          startCityIncident("fire",building.x+building.w/2,building.y+building.h/2,{building});
          if(cityIncidents.length>before)created++;
        });
        medicalTargets.forEach(patient=>{
          const before=cityIncidents.length;
          startCityIncident("medical",patient.x,patient.y,{patient,reason:"BUSY-CITY REGRESSION TEST"});
          if(cityIncidents.length>before)created++;
        });
        wantedLevel=Math.max(wantedLevel,3);policeHeat=0;wantedState="pursuit";lostSightTimer=0;
        lastKnownPlayer={x:player.x,y:player.y};activatePoliceResponse();
        return {
          created,activeIncidents:cityIncidents.filter(i=>i.status!=="resolved").length,
          emergencyVehicles:emergencyVehicles.length,
          sceneSupport:[...policeUnits,...policeVehicles].filter(u=>u.health>0&&
            (u.incidentTarget?.reason==="FIRE SCENE"||u.incidentTarget?.reason==="MEDICAL SCENE")).length,
          pursuitFoot:policeUnits.filter(u=>u.health>0&&u.responding&&!u.incidentTarget).length,
          pursuitCruisers:policeVehicles.filter(u=>u.health>0&&u.responding&&!u.incidentTarget).length
        };
      }
    });
  }

})();