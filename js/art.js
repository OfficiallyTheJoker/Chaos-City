/* CHAOS CITY — detailed, scale-consistent top-down character artwork. */
(() => {
  "use strict";
  const TAU=Math.PI*2;
  // Match main.js: 22-degree downward 2.5D projection, represented as cos(tilt).
  const CAMERA_PITCH=Math.cos(22*Math.PI/180);
  const projectCameraAngle=angle=>Math.atan2(Math.sin(angle)*CAMERA_PITCH,Math.cos(angle));
  const enemyLooks=[
    {base:"#222a35",armor:"#354153",trim:"#f04444",visor:"#ff7782",cloth:"#151b25"},
    {base:"#29243d",armor:"#494064",trim:"#a78bfa",visor:"#e0d1ff",cloth:"#1a1728"},
    {base:"#33271f",armor:"#514033",trim:"#ff9d45",visor:"#ffd09a",cloth:"#201912"},
    {base:"#1d3432",armor:"#31504a",trim:"#42d6c5",visor:"#a4fff0",cloth:"#132322"},
    {base:"#302039",armor:"#4b3155",trim:"#d85cff",visor:"#f4b7ff",cloth:"#201526"}
  ];
  function poly(c,p,fill,stroke,lw=1){
    c.beginPath();c.moveTo(p[0][0],p[0][1]);
    for(let i=1;i<p.length;i++)c.lineTo(p[i][0],p[i][1]);
    c.closePath();c.fillStyle=fill;c.fill();
    if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke();}
  }
  function rr(c,x,y,w,h,r,fill,stroke,lw=1){
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
    if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke();}
  }
  function glow(c,color,blur){c.shadowColor=color;c.shadowBlur=blur;}
  // Shared 2.5D grounding: directional cast shadow, contact occlusion and faction bounce.
  function actorDepth(c,accent,rx=15,ry=9){
    c.save();
    c.globalAlpha=.42;c.fillStyle="#02040a";c.beginPath();c.ellipse(3,9,rx*1.12,ry*1.08,-.12,0,TAU);c.fill();
    c.globalAlpha=.62;c.fillStyle="#010208";c.beginPath();c.ellipse(0,5,rx*.72,ry*.62,0,0,TAU);c.fill();
    const bounce=c.createRadialGradient(0,5,1,0,5,rx*1.35);
    bounce.addColorStop(0,accent+"22");bounce.addColorStop(.55,accent+"0b");bounce.addColorStop(1,accent+"00");
    c.globalAlpha=.9;c.fillStyle=bounce;c.beginPath();c.ellipse(0,5,rx*1.35,ry*1.3,0,0,TAU);c.fill();
    c.globalAlpha=.5;c.strokeStyle=accent;c.lineWidth=.7;c.beginPath();c.ellipse(0,4,rx*.78,ry*.65,0,0,TAU);c.stroke();
    c.restore();
  }
  // Small sole shadows keep each boot visually attached to the pavement during a stride.
  function footContacts(c,feet,accent){
    c.save();
    feet.forEach(([x,y])=>{
      c.globalAlpha=.72;c.fillStyle="#02040a";c.beginPath();c.ellipse(x+1,y+1,5.2,2.9,-.08,0,TAU);c.fill();
      c.globalAlpha=.82;c.fillStyle="#010208";c.beginPath();c.ellipse(x,y,3.1,1.65,0,0,TAU);c.fill();
      c.globalAlpha=.34;c.strokeStyle=accent;c.lineWidth=.65;c.beginPath();c.ellipse(x,y-.15,3.7,2,0,Math.PI*1.08,Math.PI*1.92);c.stroke();
    });
    c.restore();
  }
  function drawPlayer(c,p,now){
    const moving=p.moving?Math.sin(now*.013)*1.8:Math.sin(now*.002)*.35;
    const pulse=.75+.25*Math.sin(now*.009);
    c.save();c.translate(p.x,p.y);c.scale(1,1/CAMERA_PITCH);c.rotate(projectCameraAngle(p.direction));
    // Feet remain anchored to the pavement while the body rises subtly through its stride.
    const ground=c.createRadialGradient(-1,5,2,-1,5,19);
    ground.addColorStop(0,"#020308b8");ground.addColorStop(.52,"#02030870");ground.addColorStop(1,"#02030800");
    c.fillStyle=ground;c.beginPath();c.ellipse(-1,5,19,12,0,0,TAU);c.fill();
    c.fillStyle="#00000035";c.beginPath();c.ellipse(-1,5,10,5,0,0,TAU);c.fill();
    footContacts(c,[[-13+(moving||0),5+(moving||0)],[-13-(moving||0),11-(moving||0)]],"#39d353");
    c.save();c.translate(0,-(p.moving?Math.abs(Math.sin(now*.013))*1.7:0));
    // Contact shadow, rim light and compact silhouette (slightly larger than hostiles).
    c.save();glow(c,"#39d353",10);c.strokeStyle="#39d353";c.globalAlpha=.18;c.lineWidth=1;
    c.beginPath();c.ellipse(0,0,12.5,17,0,0,TAU);c.stroke();c.restore();
    c.scale(.84,.84);
    // Split coat tails and articulated legs.
    poly(c,[[-5,-5],[-13,-11],[-12,-4],[-18,0],[-12,5],[-14,13],[-3,8]],"#54208d","#c89aff",.8);
    poly(c,[[-5,1],[-13,4],[-15,12],[-7,10],[-1,6]],"#177b39","#8dff9e",.8);
    // Articulated boots and trouser legs, with alternating stride and knee bends.
    c.strokeStyle="#111722";c.lineWidth=5;c.lineCap="round";
    c.beginPath();c.moveTo(-8,-3);c.lineTo(-12+moving*.45,-1);c.lineTo(-13+moving,5);
    c.moveTo(-8,3);c.lineTo(-12-moving*.45,5);c.lineTo(-13-moving,11);c.stroke();
    rr(c,-17,3+moving,7,4,1.5,"#171b27","#7e8798",.55);
    rr(c,-17,9-moving,7,4,1.5,"#171b27","#7e8798",.55);
    c.fillStyle="#d4d8e1";c.fillRect(-18,4+moving,2,1);c.fillRect(-18,10-moving,2,1);
    // Sleeves and articulated forearms sit behind the plated chest.
    c.strokeStyle="#171923";c.lineWidth=5.2;c.lineCap="round";
    c.beginPath();c.moveTo(-4,-8);c.lineTo(0,-13);c.lineTo(5,-15);
    c.moveTo(-4,8);c.lineTo(0,13);c.lineTo(5,15);c.stroke();
    c.strokeStyle="#6b4b91";c.lineWidth=2.1;c.beginPath();c.moveTo(0,-13);c.lineTo(5,-15);c.moveTo(0,13);c.lineTo(5,15);c.stroke();
    c.fillStyle="#d8c8b8";c.beginPath();c.arc(6,-15,2,0,TAU);c.arc(6,15,2,0,TAU);c.fill();
    // Tailored armored torso, separate chest plates and waist.
    poly(c,[[-9,-7],[-6,-11],[6,-11],[10,-6],[10,6],[6,11],[-6,11],[-10,6]],"#111522","#d2d5df",.9);
    poly(c,[[-8,-8],[-1,-9],[1,0],[-1,9],[-8,8],[-10,4],[-10,-4]],"#7024b4","#c79aff",.6);
    poly(c,[[1,-9],[6,-8],[10,-4],[10,4],[6,8],[1,9],[3,0]],"#238d43","#a6ffb2",.6);
    // Fine specular edges separate the coat plates from the torso at a glance.
    c.save();c.globalAlpha=.62;c.strokeStyle="#f5f8ff";c.lineWidth=.75;
    c.beginPath();c.moveTo(-6,-10);c.lineTo(5,-10);c.lineTo(9,-6);c.moveTo(3,-8);c.lineTo(7,-5);
    c.stroke();c.globalAlpha=.4;c.strokeStyle="#02050c";c.lineWidth=1.5;
    c.beginPath();c.moveTo(-7,7);c.lineTo(-2,9);c.moveTo(3,9);c.lineTo(7,7);c.stroke();c.restore();
    rr(c,-5,-2,10,4,1,"#171923","#8790a2",.5);
    // Shoulder plates and bracers.
    poly(c,[[-7,-10],[-3,-14],[3,-13],[5,-9],[0,-7]],"#252b3b","#a7b0c2",.7);
    poly(c,[[-7,10],[-3,14],[3,13],[5,9],[0,7]],"#252b3b","#a7b0c2",.7);
    rr(c,-1,-14,7,4,1,"#3c3151","#c89aff",.5);
    rr(c,-1,10,7,4,1,"#244b34","#9cffaa",.5);
    // Tailored seamwork, belt hardware and a compact signal pack.
    c.strokeStyle="#ffffff36";c.lineWidth=.65;
    c.beginPath();c.moveTo(-7,-6);c.lineTo(-4,-2);c.lineTo(-5,5);c.moveTo(5,-6);c.lineTo(7,-2);c.lineTo(6,5);c.stroke();
    rr(c,-4,-3,3,6,1,"#0b1018","#8e9aaa",.5);
    c.fillStyle="#f0cb70";c.beginPath();c.arc(-2,0,1,0,TAU);c.fill();
    poly(c,[[-8,-5],[-12,-2],[-11,4],[-7,6]],"#171c28","#7e8da2",.6);
    c.fillStyle="#39d353";c.fillRect(-10,-2,2,3);
    // High white collar, navy shirt and gold neck detail.
    poly(c,[[6,-8],[12,-12],[11,-4],[8,-2]],"#e5e0d8","#fff",.6);
    poly(c,[[6,8],[12,12],[11,4],[8,2]],"#e5e0d8","#fff",.6);
    rr(c,8,-4,5,8,2,"#101521","#8b7aa1",.5);
    const playerAngle=Number.isFinite(p.direction)?p.direction:0;
    const playerSide=Math.abs(Math.cos(playerAngle))>Math.abs(Math.sin(playerAngle));
    const playerRear=!playerSide&&Math.sin(playerAngle)<-.28;
    if(playerRear){
      c.fillStyle="#05060a";c.beginPath();c.ellipse(13,0,9,11,0,0,TAU);c.fill();
      c.fillStyle="#15131c";c.beginPath();c.ellipse(13,1,7.2,8.8,0,0,TAU);c.fill();
      c.fillStyle="#05060a";c.strokeStyle="#8b6b9d";c.lineWidth=.8;c.beginPath();c.ellipse(11,-1,5,12,-.12,0,TAU);c.fill();c.stroke();
      poly(c,[[8,-7],[9,-12],[14,-14],[18,-11],[18,-5],[13,-4]],"#08090e","#4d3b5e",.9);
      c.strokeStyle="#ffffff44";c.lineWidth=.8;c.beginPath();c.moveTo(10,-11);c.quadraticCurveTo(14,-14,17,-10);c.stroke();
    }else if(playerSide){
      // Horizontal travel uses a true one-eye side profile instead of rotating the front mask.
      c.fillStyle="#05060a";c.beginPath();c.ellipse(14,0,8.7,10,0,0,TAU);c.fill();
      poly(c,[[10,-7],[15,-9],[20,-6],[22,-1],[20,5],[15,8],[10,5]],"#eee5d5","#9d8b79",.9);
      c.fillStyle="#17131b";c.beginPath();c.ellipse(16,-3.2,2.5,1.8,-.12,0,TAU);c.fill();
      glow(c,"#39d353",5);c.fillStyle="#baffc5";c.fillRect(16.4,-3.5,1.4,1.1);c.shadowBlur=0;
      poly(c,[[18,-1],[23,1],[21,3],[18,3]],"#b99c88","#e8d5c3",.4);
      c.strokeStyle="#4b1825";c.lineWidth=1.3;c.beginPath();c.moveTo(16,5);c.quadraticCurveTo(19,7,21,4);c.stroke();
      c.fillStyle="#f2d17a";c.fillRect(18,4,1.2,1.2);c.fillRect(20,3.8,1.1,1.2);
      c.fillStyle="#05060a";c.strokeStyle="#8b6b9d";c.lineWidth=.8;
      c.beginPath();c.ellipse(12,-7,5,12,-.12,0,TAU);c.fill();c.stroke();
      poly(c,[[8,-8],[9,-14],[14,-16],[18,-13],[18,-7],[13,-5]],"#08090e","#4d3b5e",.9);
      c.strokeStyle="#ffffff55";c.lineWidth=.7;c.beginPath();c.moveTo(10,-12);c.quadraticCurveTo(14,-15,17,-11);c.stroke();
      // Cane and coat identity remain visible in profile; the swing still animates in world-facing space.
      if(p.caneSwing>0){
        const progress=1-p.caneSwing/.34,eased=progress*progress*(3-2*progress);
        const sweep=-1.18+eased*2.36,hx=8,hy=9,reach=39;
        const tx=hx+Math.cos(sweep)*reach,ty=hy+Math.sin(sweep)*reach;
        c.save();c.globalAlpha=(1-progress)*.48;c.strokeStyle="#d7b5ff";c.lineWidth=5;c.lineCap="round";c.shadowColor="#a45cff";c.shadowBlur=13;
        c.beginPath();c.arc(2,5,35,sweep-.52,sweep+.52);c.stroke();
        c.globalAlpha=1;c.strokeStyle="#7040a0";c.lineWidth=5.2;c.shadowColor="#d9b76b";c.shadowBlur=10;
        c.beginPath();c.moveTo(hx,hy);c.lineTo(tx,ty);c.stroke();
        c.strokeStyle="#f4d17a";c.lineWidth=2.1;c.shadowBlur=5;c.beginPath();c.moveTo(hx,hy);c.lineTo(tx,ty);c.stroke();c.restore();
      }
    }else{
    // Original Ringmaster of Chaos identity: pale grin, gold teeth and black top hat.
    c.fillStyle="#d8b77c";glow(c,"#d6a64e",4);
    for(let k=0;k<5;k++){c.beginPath();c.arc(8+k*1.5,-7+(k%2)*2,1.15,0,TAU);c.fill();}
    c.shadowBlur=0;
    c.fillStyle="#090a10";c.beginPath();c.ellipse(13,0,8.5,9.5,0,0,TAU);c.fill();
    poly(c,[[8,-6],[13,-9],[20,-6],[22,0],[19,7],[13,8],[8,4]],"#eee5d5","#9d8b79",1);
    // Dark eye sockets and mischievous gold-lit eyes.
    poly(c,[[12,-4],[16,-5],[18,-2],[14,-1]],"#17131b","#806b72",.5);
    poly(c,[[12,3],[16,4],[18,2],[14,1]],"#17131b","#806b72",.5);
    glow(c,"#39d353",5);c.fillStyle="#baffc5";c.fillRect(15,-3,2,1.5);c.shadowBlur=0;
    glow(c,"#d7b5ff",5);c.fillStyle="#f0dcff";c.fillRect(15,2,2,1.5);c.shadowBlur=0;
    // Wide black brim and curved crown; remains aligned with facing direction.
    c.fillStyle="#05060a";c.strokeStyle="#8b6b9d";c.lineWidth=.8;
    c.beginPath();c.ellipse(11,-1,5,12,-.12,0,TAU);c.fill();c.stroke();
    poly(c,[[8,-7],[9,-12],[14,-14],[18,-11],[18,-5],[13,-4]],"#08090e","#4d3b5e",.9);
    c.strokeStyle="#ffffff55";c.lineWidth=.7;c.beginPath();c.moveTo(10,-11);c.quadraticCurveTo(14,-14,17,-10);c.stroke();
    c.strokeStyle="#b88b55";c.lineWidth=.8;c.beginPath();c.moveTo(9,-8);c.quadraticCurveTo(13,-10,17,-7);c.stroke();
    // Broad theatrical grin with individually visible brass teeth.
    poly(c,[[17,-3],[21,-2],[22,1],[20,5],[16,5],[14,2]],"#4b1825","#1b1018",.7);
    c.fillStyle="#f2d17a";c.strokeStyle="#8e6335";c.lineWidth=.35;
    for(let k=0;k<4;k++)c.fillRect(16+k*1.25,-1+(k%2)*.1,1,2.1);
    c.fillStyle="#8f2639";c.fillRect(16,2,4.5,.7);
    // Black coat tails, purple/green piping and brass cane carried at the side.
    poly(c,[[-6,-7],[-13,-12],[-15,-4],[-19,1],[-15,8],[-17,17],[-8,12]],"#101016","#a05bd4",.8);
    poly(c,[[-5,2],[-12,7],[-14,15],[-7,12],[-1,7]],"#11151b","#39d353",.7);
    c.strokeStyle="#8e49cb";c.lineWidth=2.2;c.beginPath();c.moveTo(-10,11);c.lineTo(-22,23);c.stroke();
    c.strokeStyle="#d9b76b";c.lineWidth=1;c.beginPath();c.moveTo(-22,23);c.lineTo(-24,25);c.stroke();
    c.fillStyle="#17131f";c.beginPath();c.arc(-9,10,3.2,0,TAU);c.fill();
    c.strokeStyle="#d0a85e";c.lineWidth=.7;c.beginPath();c.arc(-9,10,3.2,0,TAU);c.stroke();
    // Basic attack: the Ringmaster whips his brass cane through a fast, readable sweep.
    if(p.caneSwing>0){
      const progress=1-p.caneSwing/.34;
      const eased=progress*progress*(3-2*progress);
      const sweep=-1.18+eased*2.36;
      const hx=8,hy=9,reach=39;
      const tx=hx+Math.cos(sweep)*reach,ty=hy+Math.sin(sweep)*reach;
      c.save();
      c.globalAlpha=(1-progress)*.48;
      c.strokeStyle="#d7b5ff";c.lineWidth=5;c.lineCap="round";c.shadowColor="#a45cff";c.shadowBlur=13;
      c.beginPath();c.arc(2,5,35,sweep-.52,sweep+.52);c.stroke();
      c.globalAlpha=1;c.strokeStyle="#7040a0";c.lineWidth=5.2;c.shadowColor="#d9b76b";c.shadowBlur=10;
      c.beginPath();c.moveTo(hx,hy);c.lineTo(tx,ty);c.stroke();
      c.strokeStyle="#f4d17a";c.lineWidth=2.1;c.shadowBlur=5;c.beginPath();c.moveTo(hx,hy);c.lineTo(tx,ty);c.stroke();
      c.fillStyle="#fff0b0";c.beginPath();c.arc(tx,ty,2.4,0,TAU);c.fill();
      c.strokeStyle="#f4d17a";c.lineWidth=2;c.beginPath();c.arc(hx,hy-2,3.2,Math.PI*.9,Math.PI*2.05);c.stroke();
      c.restore();
    }
    // Chest wildcard and gold belt buckle.
    // Chest wildcard and gold belt buckle.
    poly(c,[[-1,-3],[2,0],[-1,3],[-4,0]],"#f6f1ff","#39d353",.8);
    rr(c,-5,7,7,3,1,"#c99a37","#f4d17a",.5);
    c.fillStyle="#17131c";c.fillRect(-3,8,3,1);
    c.globalAlpha=pulse;c.strokeStyle="#fff";c.lineWidth=.7;c.strokeRect(-15,-2,3,4);c.globalAlpha=1;
    }
    c.restore();
    c.restore();
  }
  function drawEnemy(c,e,now){
    const look=enemyLooks[e.id%enemyLooks.length];
    const phase=now*.010+(e.phase||e.id*1.7);
    const step=(e.state==="chase"||e.state==="attack"||e.state==="search")?Math.sin(phase)*2.1:Math.sin(phase*.45)*.65;
    const armStep=Math.sin(phase+Math.PI)*1.6;
    c.save();c.translate(e.x,e.y);c.scale(1,1/CAMERA_PITCH);c.rotate(projectCameraAngle(e.facing));
    actorDepth(c,look.trim,17,10);
    footContacts(c,[[-12+step,6+step],[-12-step,12-step]],look.trim);
    const ground=c.createRadialGradient(-1,4,1,-1,4,16);
    ground.addColorStop(0,"#020308b0");ground.addColorStop(.55,"#02030868");ground.addColorStop(1,"#02030800");
    c.fillStyle=ground;c.beginPath();c.ellipse(-1,4,16,10,0,0,TAU);c.fill();
    c.save();c.translate(0,-Math.abs(step)*.8);
    c.scale(.84,.84);
    // Split armored legs, jointed knees and heavy boots.
    c.strokeStyle="#10131a";c.lineWidth=4.2;c.lineCap="round";
    c.beginPath();c.moveTo(-7,-3);c.lineTo(-10+step*.45,1);c.lineTo(-12+step,6);
    c.moveTo(-7,3);c.lineTo(-10-step*.45,7);c.lineTo(-12-step,12);c.stroke();
    rr(c,-15,4+step,7,4,1.4,"#10131a","#596273",.5);
    rr(c,-15,10-step,7,4,1.4,"#10131a","#596273",.5);
    // Shoulder-to-wrist articulated armor arms, swinging against the stride.
    c.strokeStyle=look.cloth;c.lineWidth=5;c.lineCap="round";
    c.beginPath();c.moveTo(-4,-7);c.lineTo(0,-11+armStep*.3);c.lineTo(4,-14+armStep);
    c.moveTo(-4,7);c.lineTo(0,11-armStep*.3);c.lineTo(4,14-armStep);c.stroke();
    c.strokeStyle=look.trim;c.lineWidth=1.4;c.beginPath();c.moveTo(0,-11+armStep*.3);c.lineTo(4,-14+armStep);c.moveTo(0,11-armStep*.3);c.lineTo(4,14-armStep);c.stroke();
    // Lower offset silhouette adds a solid extruded edge beneath the armor.
    poly(c,[[-8,-6],[-5,-9],[5,-9],[9,-5],[9,5],[5,9],[-5,9],[-8,5]].map(q=>[q[0],q[1]+2]),"#070a11","#02040a",.7);
    // Tactical torso with segmented plates.
    poly(c,[[-8,-6],[-5,-9],[5,-9],[9,-5],[9,5],[5,9],[-5,9],[-8,5]],look.cloth,look.trim,.8);
    poly(c,[[-6,-6],[0,-7],[2,0],[0,7],[-6,6],[-8,3],[-8,-3]],look.armor,"#8992a5",.45);
    poly(c,[[2,-7],[6,-6],[9,-3],[9,3],[6,6],[2,7],[3,0]],look.base,look.trim,.5);
    // Faceted plate lighting: a narrow upper rim and a shaded lower bevel give armor depth.
    c.save();c.globalAlpha=.72;c.strokeStyle="#f1f6ff88";c.lineWidth=.75;
    c.beginPath();c.moveTo(-5,-8);c.lineTo(4,-8);c.lineTo(8,-4);c.stroke();
    c.strokeStyle="#02050c99";c.lineWidth=1.4;c.beginPath();c.moveTo(-6,6);c.lineTo(0,8);c.lineTo(6,6);c.stroke();
    c.globalAlpha=.34;c.fillStyle=look.trim;c.beginPath();c.moveTo(-5,-5);c.lineTo(-1,-6);c.lineTo(1,0);c.lineTo(-1,5);c.closePath();c.fill();
    c.restore();
    rr(c,-3,-2,7,4,1,"#10151d",look.trim,.5);
    // Shoulder pads, forearms and neck.
    poly(c,[[-6,-9],[-2,-12],[4,-11],[5,-8],[0,-7]],look.armor,look.trim,.6);
    poly(c,[[-6,9],[-2,12],[4,11],[5,8],[0,7]],look.armor,look.trim,.6);
    rr(c,5,-3,5,6,1,"#171923","#687184",.5);
    // Helmet, reinforced brow and visor.
    c.fillStyle="#080b12";c.beginPath();c.ellipse(11,0,6.5,6.5,0,0,TAU);c.fill();
    c.strokeStyle="#ffffff66";c.lineWidth=.8;c.beginPath();c.arc(11,0,6.2,-2.35,-.55);c.stroke();
    poly(c,[[6,-5],[10,-8],[16,-5],[18,0],[15,6],[9,7],[6,3]],look.base,look.trim,.8);
    poly(c,[[8,-4],[14,-4],[16,-1],[9,-1]],look.armor,"#8b93a3",.4);
    c.fillStyle=look.visor;glow(c,look.trim,6);c.fillRect(11,-2,6,2);c.shadowBlur=0;
    const enemyAngle=Number.isFinite(e.facing)?e.facing:0;
    const enemySide=Math.abs(Math.cos(enemyAngle))>Math.abs(Math.sin(enemyAngle));
    const enemyRear=!enemySide&&Math.sin(enemyAngle)<-.28;
    if(enemyRear){
      c.fillStyle="#080a10";c.beginPath();c.ellipse(11,0,8.2,8,0,0,TAU);c.fill();
      c.fillStyle="#252b39";c.beginPath();c.ellipse(11,-3.5,5.5,3.2,0,0,TAU);c.fill();
      c.fillStyle="#05050a";c.strokeStyle=look.trim;c.lineWidth=.75;c.beginPath();c.ellipse(12,-7,10,3.1,-.08,0,TAU);c.fill();c.stroke();
      poly(c,[[7,-8],[8,-15],[11,-19],[17,-18],[19,-8]],"#090910","#594267",.8);
      c.strokeStyle=look.trim;c.lineWidth=1;c.beginPath();c.moveTo(8,-10);c.lineTo(18,-10);c.stroke();
    }else if(enemySide){
      // Side-on hostile mask: single visor eye and a forward-projecting profile ridge.
      c.fillStyle="#080a10";c.beginPath();c.ellipse(12,0,7.8,7.2,-.12,0,TAU);c.fill();
      poly(c,[[10,-5],[15,-6],[19,-3],[20,1],[17,5],[12,5],[9,1]],"#d8d0c2","#5a4550",.7);
      poly(c,[[13,-4],[17,-4],[18,-2],[14,-1]],"#130e18",look.trim,.45);
      glow(c,look.trim,4);c.fillStyle=look.trim;c.fillRect(15,-3.4,1.5,1.1);c.shadowBlur=0;
      poly(c,[[18,-1],[22,1],[20,3],[17,2]],"#b99c88","#f4e7d4",.35);
      c.strokeStyle="#421624";c.lineWidth=1.1;c.beginPath();c.moveTo(14,4);c.quadraticCurveTo(17,6,19,3);c.stroke();
      c.fillStyle="#05050a";c.strokeStyle=look.trim;c.lineWidth=.75;
      c.beginPath();c.ellipse(12,-7,10,3.1,-.08,0,TAU);c.fill();c.stroke();
      poly(c,[[7,-8],[8,-15],[11,-19],[17,-18],[19,-8]],"#090910","#594267",.8);
      c.strokeStyle=look.trim;c.lineWidth=1;c.beginPath();c.moveTo(8,-10);c.lineTo(18,-10);c.stroke();
    }else{
    // Evil Ringmaster identity: porcelain grin mask, mismatched eyes and a black top hat.
    // The face stays aligned to the enemy's facing direction, just like the player art.
    // Raised rear skull and top plane establish the same elevated camera angle as the player.
    c.fillStyle="#080a10";c.beginPath();c.ellipse(11,0,7.8,7.2,-.12,0,TAU);c.fill();
    c.globalAlpha=.42;c.fillStyle="#d9e0eb";c.beginPath();c.ellipse(10,-4.2,4.8,2.1,-.18,0,TAU);c.fill();c.globalAlpha=1;
    poly(c,[[9,-4],[15,-5],[19,-2],[19,3],[16,6],[10,5],[8,1]],"#d8d0c2","#5a4550",.7);
    // Mask brow is foreshortened; the near eye is larger and the far eye partly occluded.
    // Both eyes and the mask details sit on the forward (+X) plane; the far eye
    // is compressed by perspective so the mask reads in profile as the actor turns.
    poly(c,[[10,-4.2],[14,-4.6],[15,-2.7],[11.5,-2]],"#130e18",look.trim,.45);
    poly(c,[[16,-2],[18,-1],[18,0],[16,-.6]],"#160e18","#b78cff",.4);
    glow(c,look.trim,4);c.fillStyle=look.trim;c.fillRect(13,-3.4,1.4,1);c.shadowBlur=0;
    poly(c,[[17,-.2],[20,1.1],[18,3.8],[15,5.5],[12,4.6]],"#421624","#160b12",.5);
    poly(c,[[17,-1],[20,0],[19,1.8],[17,1.1]],"#c6b5a0","#f4e7d4",.35);
    c.fillStyle="#f3d27d";c.strokeStyle="#8e6335";c.lineWidth=.25;
    for(let tooth=0;tooth<5;tooth++)c.fillRect(11+tooth*1.35,2+(tooth%2)*.15,1.05,1.8);
    // Hat brim and tall crown create the unmistakable sinister showman silhouette.
    c.fillStyle="#05050a";c.strokeStyle=look.trim;c.lineWidth=.75;
    c.beginPath();c.ellipse(12,-7,10,3.1,-.08,0,TAU);c.fill();c.stroke();
    poly(c,[[7,-8],[8,-15],[11,-19],[17,-18],[19,-8]],"#090910","#594267",.8);
    c.strokeStyle=look.trim;c.lineWidth=1;c.beginPath();c.moveTo(8,-10);c.lineTo(18,-10);c.stroke();
    c.fillStyle="#d9b76b";c.fillRect(9,-11,8,1.2);
    // Split tails and lapels turn the armored uniform into a corrupted ringmaster coat.
    poly(c,[[-6,-7],[-12,-12],[-16,-5],[-14,2],[-10,0],[-8,-3]],"#100d18",look.trim,.8);
    poly(c,[[-6,7],[-12,11],[-15,18],[-9,15],[-5,10]],"#100d18","#39d353",.8);
    poly(c,[[2,-7],[6,-10],[8,-6],[5,-3]],"#17101f","#d9b76b",.6);
    rr(c,-2,6,5,2,1,"#b78b45","#f3d27d",.4);
    // Extra layered utility harness, shoulder fasteners and rear pack vents.
    c.strokeStyle="#dce4f044";c.lineWidth=.7;c.beginPath();c.moveTo(-5,-7);c.lineTo(2,-3);c.lineTo(4,5);c.moveTo(-5,7);c.lineTo(2,3);c.stroke();
    rr(c,-13,-4,4,8,1.2,"#0c1119",look.trim,.6);
    c.fillStyle=look.trim;c.globalAlpha=.8;c.fillRect(-12,-2,2,4);c.globalAlpha=1;
    c.fillStyle="#111722";c.fillRect(-5,-11,7,3);c.fillStyle="#778397";c.fillRect(-4,-10,5,1);
    // Distinct shoulder insignia and equipment pack.
    rr(c,-8,-3,4,6,1,"#161b27",look.trim,.5);
    c.fillStyle=look.trim;c.fillRect(-7,-1,2,2);
    // Silhouette accents identify faction combat roles at a glance.
    if(e.type==="enforcer"){
      rr(c,-13,-8,7,16,2,"#252a35","#e6b94b",.9);
      poly(c,[[-5,-12],[3,-14],[8,-9],[4,-6],[-4,-7]],"#65502b","#f4d17a",.8);
    }else if(e.type==="runner"){
      poly(c,[[-8,-9],[-2,-13],[7,-10],[5,-5],[-4,-5]],"#173c2a","#70ff91",.8);
      c.strokeStyle="#70ff91";c.lineWidth=1;c.beginPath();c.moveTo(-7,8);c.lineTo(-13,12);c.moveTo(-7,-8);c.lineTo(-13,-12);c.stroke();
    }else if(e.type==="scout"){
      poly(c,[[-8,-8],[-2,-13],[8,-10],[6,-5],[-3,-5]],"#153b3b","#72fff0",.8);
      c.fillStyle="#72fff0";c.fillRect(-12,-2,4,4);
    }else if(e.type==="bruiser"){
      poly(c,[[-8,-10],[-2,-15],[7,-13],[11,-7],[6,-4],[-7,-5]],"#55252d","#ff8990",1);
      poly(c,[[-8,10],[-2,15],[7,13],[11,7],[6,4],[-7,5]],"#55252d","#ff8990",1);
    }
    }
    if(e.hitFlash>0){c.globalAlpha=Math.min(.7,e.hitFlash*4);c.fillStyle="#fff";c.beginPath();c.arc(0,0,11,0,TAU);c.fill();}
    c.restore();
    c.restore();
  }
  function drawRingmasterVariant(c,p,now,police=false){
    const v=Math.abs(p.variant||0)%5,phase=now*.010+(p.phase||0);
    const stride=p.moving?Math.sin(phase)*2.2:Math.sin(now*.002)*.18;
    const lift=p.moving?Math.max(0,Math.cos(phase))*1.1:0;
    const bob=p.moving?Math.abs(Math.sin(phase*2))*.5:0;
    const accent=p.accent||["#8529cf","#39d353","#d56cff","#c58b4b","#477e9a"][v];
    const coat=police?"#17263d":["#17131f","#24202c","#25302d","#34202c","#202b3b"][v];
    const trim=police?"#65b9ff":accent;
    const skin=p.skin||"#e7d7c2";
    c.save();c.translate(p.x,p.y-bob);c.scale(1,1/CAMERA_PITCH);c.rotate(projectCameraAngle(p.direction||0));c.rotate(Math.PI/2); // Normalize pedestrian local -Y forward to the same local +X forward used by player and enemies.
    actorDepth(c,trim,police?15:14,9);
    c.save();c.translate(0,bob);footContacts(c,[[-6.5,12+stride-lift],[6.5,12-stride-lift]],trim);c.restore();
    const sh=c.createRadialGradient(0,6,1,0,6,14);sh.addColorStop(0,"#020308d0");sh.addColorStop(1,"#02030800");
    c.fillStyle=sh;c.beginPath();c.ellipse(-1,6,13,7,0,0,TAU);c.fill();
    c.save();c.scale(police?1:.9,police?1:.9);
    // Legs have separate thigh, knee and boot shapes so the walk reads at small scale.
    c.strokeStyle="#10131c";c.lineWidth=4;c.lineCap="round";
    // The civilian/police body faces local -Y, so leg swing must travel along Y,
    // not sideways across X. Alternating feet now stride in the actual travel axis.
    c.beginPath();c.moveTo(-5,1);c.lineTo(-6,6+stride*.45+lift*.2);c.lineTo(-7,12+stride-lift);
    c.moveTo(4,1);c.lineTo(5,6-stride*.45+lift*.2);c.lineTo(6,12-stride-lift);c.stroke();
    rr(c,-10,10+stride-lift,7,4,1.5,"#080c14","#657184",.6);
    rr(c,3,10-stride-lift,7,4,1.5,"#080c14","#657184",.6);
    // Coat tails flare behind the body; piping and layered hems define the silhouette.
    poly(c,[[-4,-5],[-10,-10],[-14,-4],[-11,4],[-13,14],[-5,10]],coat,trim,1);
    poly(c,[[-1,2],[-8,7],[-10,15],[-4,12],[2,7]],coat,police?"#9ab8d9":"#d9b76b",.8);
    // Arms swing opposite the legs and finish in visible hands.
    c.strokeStyle=coat;c.lineWidth=4.5;c.lineCap="round";
    c.beginPath();c.moveTo(-5,-7);c.lineTo(-8,-3+armStride(stride)*.35);c.lineTo(-9,1+armStride(stride));
    c.moveTo(5,-7);c.lineTo(8,-3-armStride(stride)*.35);c.lineTo(9,1-armStride(stride));c.stroke();
    c.fillStyle=skin;c.beginPath();c.arc(-9,1.5+armStride(stride),1.7,0,TAU);c.arc(9,1.5-armStride(stride),1.7,0,TAU);c.fill();
    // Lower offset silhouette gives the tailored coat visible physical thickness.
    poly(c,[[-6,-10],[-4,-12],[4,-12],[7,-9],[7,2],[4,5],[-5,5],[-7,2]].map(q=>[q[0],q[1]+2]),"#080b13","#02040a",.8);
    // Tailored torso, collar, layered lapels and belt.
    poly(c,[[-6,-10],[-4,-12],[4,-12],[7,-9],[7,2],[4,5],[-5,5],[-7,2]],coat,trim,1);
    poly(c,[[-5,-9],[-2,-12],[0,-8],[-2,0],[-5,1]],police?"#314b6d":["#4a2367","#315a3e","#4c2b5b","#60412a","#304c61"][v],police?"#b9d8f5":trim,.7);
    poly(c,[[5,-9],[2,-12],[0,-8],[2,0],[5,1]],police?"#263e5b":["#1a1c27","#1b2a22","#271b31","#2d2119","#1b2732"][v],police?"#b9d8f5":"#aeb8c8",.6);
    rr(c,-5,2,10,2.5,1,"#0c1420",police?"#7898bc":"#9a7a4b",.6);
    rr(c,-1,1.5,2.5,3,0.6,"#d9b76b","#fff0b0",.4);
    if(police){
      // Blue-black duty harness, radio, shoulder patches and unmistakable shield.
      rr(c,-7,-9,3,5,1,"#101b2b","#7397bd",.6);rr(c,4,-9,3,5,1,"#101b2b","#7397bd",.6);
      c.strokeStyle="#c4d8ed";c.lineWidth=1;c.beginPath();c.moveTo(-4,-9);c.lineTo(0,-3);c.lineTo(4,-9);c.stroke();
      poly(c,[[-2,-9],[0,-11],[2,-9],[1,-6],[-1,-6]],"#e2c36f","#fff0b0",.5);
      rr(c,5,-6,2,4,1,"#091321","#6bbcff",.4);
      c.fillStyle="#65b9ff";c.fillRect(5.5,-7,1,1);
    }else{
      // Each civilian gets a different scarf, sash or lapel accent.
      if(v===1){rr(c,-1,-10,3,11,1,"#39d353","#b4ffbd",.5);}
      else if(v===2){poly(c,[[-4,-10],[0,-12],[4,-10],[2,-7],[-2,-7]],"#d56cff","#f4c8ff",.5);}
      else if(v===3){rr(c,-1,-10,3,10,1,"#b98745","#f4d17a",.5);}
      else if(v===4){c.strokeStyle="#d9b76b";c.lineWidth=1.4;c.beginPath();c.moveTo(-5,-8);c.lineTo(5,1);c.stroke();}
    }
    const facingAngle=Number.isFinite(p.direction)?p.direction:0;
    const facingX=Math.cos(facingAngle),facingY=Math.sin(facingAngle);
    // Pick the view from world-space travel: north = back, south = front,
    // east/west = a real side profile. This avoids rotating a front face sideways.
    const sideProfile=Math.abs(facingX)>Math.abs(facingY);
    const rearProfile=!sideProfile&&facingY<-.28;
    if(rearProfile){
      // Rear view: no eyes or facial features; show the back of the head and hat.
      c.fillStyle="#090c14";c.beginPath();c.ellipse(0,-15,6.4,8.3,0,0,TAU);c.fill();
      c.fillStyle=police?"#101c31":"#08090f";c.beginPath();c.ellipse(0,-19,8.8,2.7,0,0,TAU);c.fill();
      if(police){poly(c,[[-6,-19],[-5,-24],[-2,-27],[3,-27],[6,-23],[6,-19]],"#172d4a","#9fc8ef",.8);}
      else{poly(c,[[-5,-20],[-5,-26],[-2,-30],[3,-30],[5,-26],[5,-20]],"#09090f",trim,.8);}
      c.globalAlpha=.35;c.fillStyle="#fff";c.beginPath();c.ellipse(-1.5,-20.5,3,1.5,-.12,0,TAU);c.fill();c.globalAlpha=1;
    }else if(sideProfile){
      // Side profile faces local -Y, the forward axis after the pedestrian/police transform.
      // The nose projects along that axis; this is what makes east/west travel read correctly.
      c.fillStyle="#090c14";c.beginPath();c.ellipse(0,-15.5,6.3,8.1,0,0,TAU);c.fill();
      const profileFace=c.createLinearGradient(-5,-20,5,-10);
      profileFace.addColorStop(0,"#fff0dd");profileFace.addColorStop(.48,skin);profileFace.addColorStop(1,"#80675f");
      c.fillStyle=profileFace;
      c.beginPath();c.moveTo(-4.7,-19.5);c.quadraticCurveTo(-4.2,-23.5,0,-24);
      c.quadraticCurveTo(3.4,-23.7,4.6,-20.5);c.quadraticCurveTo(5.2,-16.5,3.5,-12.5);
      c.quadraticCurveTo(1.5,-9.8,-2,-10.4);c.quadraticCurveTo(-5.2,-12.5,-4.7,-19.5);c.fill();
      // One near-side eye, a brow ridge and a nose bridge point in the direction of travel.
      c.strokeStyle="#33232a";c.lineWidth=1.2;c.beginPath();c.moveTo(.1,-18.4);c.quadraticCurveTo(2.1,-19.5,3.7,-18.2);c.stroke();
      c.fillStyle="#17131b";c.fillRect(1.6,-18.25,1.8,1.35);
      c.fillStyle="#c7ffd0";c.fillRect(2.15,-18.05,.65,.65);
      poly(c,[[-1.6,-19.3],[1.4,-23.2],[3.4,-22.4],[2.3,-19.2]],"#b99c88","#e8d5c3",.35);
      c.strokeStyle="#421824";c.lineWidth=1.1;c.beginPath();c.moveTo(-1.8,-11.7);c.quadraticCurveTo(.8,-10.5,2.4,-11.7);c.stroke();
      c.fillStyle=police?"#101c31":"#07070d";c.strokeStyle=trim;c.lineWidth=1;
      c.beginPath();c.ellipse(0,-20,8.8,2.7,0,0,TAU);c.fill();c.stroke();
      if(police){
        poly(c,[[-5,-20],[-4,-25],[-1,-27],[4,-25],[5,-20]],"#172d4a","#9fc8ef",.8);
        c.fillStyle="#e8c66b";c.fillRect(1,-23,2,2);
      }else{
        poly(c,[[-4,-21],[-4,-27],[-1,-30],[4,-27],[4,-21]],"#09090f",trim,.9);
        c.strokeStyle="#d9b76b";c.lineWidth=.8;c.beginPath();c.moveTo(-3,-23);c.lineTo(4,-23);c.stroke();
      }
    }else{
    // Shaded head edge separates the face from the coat in depth.
    c.fillStyle="#090c14";c.beginPath();c.ellipse(0,-13,5.8,6.4,0,0,TAU);c.fill();
    // Overhead 3/4 head: rear cranium, brow ridge, one nearer eye and a forward cheek plane.
    c.fillStyle="#090c14";c.beginPath();c.ellipse(0,-15.5,6.2,8.2,0,0,TAU);c.fill();
    const face=c.createLinearGradient(-5,-21,5,-9);
    face.addColorStop(0,"#fff1df");face.addColorStop(.42,skin);face.addColorStop(1,"#8d7569");
    c.fillStyle=face;c.beginPath();c.ellipse(0,-16.2,5.2,7.2,0,0,TAU);c.fill();
    // Top-plane highlight and far-side shadow make the head read as a volume viewed from above.
    c.globalAlpha=.38;c.fillStyle="#fff8e9";c.beginPath();c.ellipse(-1.1,-20.2,3.4,2.1,-.12,0,TAU);c.fill();
    c.globalAlpha=.34;c.fillStyle="#392b34";c.beginPath();c.ellipse(3.2,-14.3,1.9,4.1,.12,0,TAU);c.fill();c.globalAlpha=1;
    // The facial plane is deliberately yawed toward local -Y (the direction of travel):
    // the far eye is smaller/recessed, while the near eye and cheek lead the silhouette.
    c.strokeStyle="#33232a";c.lineWidth=1.5;c.beginPath();c.moveTo(-4.1,-18.8);c.quadraticCurveTo(-1.1,-20.4,1.8,-18.1);c.stroke();
    c.fillStyle="#17131b";c.fillRect(-2.7,-18.8,2.3,1.5);c.fillRect(1.4,-18.1,1.05,1.05);
    glow(c,"#39d353",5);c.fillStyle="#c7ffd0";c.fillRect(-2,-18.55,1.15,.9);c.shadowBlur=0;
    glow(c,"#d7b5ff",3);c.fillStyle="#bda9d2";c.fillRect(1.65,-17.95,.55,.65);c.shadowBlur=0;
    // Nose bridge projects toward the leading edge; the grin turns into a foreshortened profile.
    poly(c,[[-.6,-18],[1.1,-16.5],[.1,-14.2],[-1.2,-15.4]],"#b99c88","#e8d5c3",.35);
    poly(c,[[-2.6,-13.2],[2.2,-12.7],[1.8,-10.1],[-.5,-9.6],[-2.9,-10.5]],"#421824","#1b1018",.55);
    c.fillStyle="#f2d17a";for(let i=0;i<4;i++)c.fillRect(-2.1+i*1.02,-11.8+(i%2)*.15,.8,1.25);
    // Broad brim and crown; police use a peaked service hat with a visible badge.
    c.fillStyle=police?"#101c31":"#07070d";c.strokeStyle=trim;c.lineWidth=1;
    c.beginPath();c.ellipse(0,-20,8.8,2.7,0,0,TAU);c.fill();c.stroke();
    if(police){
      poly(c,[[-6,-20],[-5,-25],[-2,-28],[3,-28],[6,-24],[6,-20]],"#172d4a","#9fc8ef",.9);
      poly(c,[[-4,-23],[0,-25],[4,-23],[2,-21],[-3,-21]],"#263f61","#8eb8e0",.5);
      poly(c,[[-1,-24],[0,-25],[1,-24],[0,-22]],"#e8c66b","#fff0b0",.4);
    }else{
      poly(c,[[-5,-21],[-5,-27],[-2,-31],[3,-31],[5,-27],[5,-21]],"#09090f",trim,1);
      c.strokeStyle="#d9b76b";c.lineWidth=.8;c.beginPath();c.moveTo(-4,-23);c.lineTo(4,-23);c.stroke();
      if(v===2){c.fillStyle="#d56cff";c.fillRect(-2,-29,4,1.2);}
    }
    }
    if(p.accessory&&!police){c.strokeStyle="#d9b76b";c.lineWidth=1.3;c.beginPath();c.moveTo(8,-5);c.lineTo(10,12);c.stroke();c.beginPath();c.arc(8,-5,2,0,TAU);c.stroke();}
    if(p.hit){c.globalAlpha=police?.72:.5;c.fillStyle="#fff";c.beginPath();c.arc(0,police?-19:-8,police?4.2:14,0,TAU);c.fill();if(police){c.strokeStyle="#dcecff";c.lineWidth=1.2;c.beginPath();c.moveTo(-7,-19);c.lineTo(-4,-19);c.moveTo(4,-19);c.lineTo(7,-19);c.stroke();}}
    c.restore();c.restore();
  }
  function armStride(stride){return stride*1.05;}
  function drawCivilian(c,p,now){drawRingmasterVariant(c,p,now,false);}
  function drawPolice(c,p,now){drawRingmasterVariant(c,p,now,true);}
  window.ChaosArt={drawPlayer,drawEnemy,drawCivilian,drawPolice};
})();