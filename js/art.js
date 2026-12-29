/* CHAOS CITY — detailed, scale-consistent top-down character artwork. */
(() => {
  "use strict";
  const TAU=Math.PI*2;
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
  function drawPlayer(c,p,now){
    const moving=p.moving?Math.sin(now*.013)*1.8:Math.sin(now*.002)*.35;
    const pulse=.75+.25*Math.sin(now*.009);
    c.save();c.translate(p.x,p.y);c.rotate(p.direction);
    // Feet remain anchored to the pavement while the body rises subtly through its stride.
    const ground=c.createRadialGradient(-1,5,2,-1,5,19);
    ground.addColorStop(0,"#020308b8");ground.addColorStop(.52,"#02030870");ground.addColorStop(1,"#02030800");
    c.fillStyle=ground;c.beginPath();c.ellipse(-1,5,19,12,0,0,TAU);c.fill();
    c.fillStyle="#00000035";c.beginPath();c.ellipse(-1,5,10,5,0,0,TAU);c.fill();
    c.save();c.translate(0,-(p.moving?Math.abs(Math.sin(now*.013))*1.7:0));
    // Contact shadow, rim light and compact silhouette (slightly larger than hostiles).
    c.save();glow(c,"#39d353",10);c.strokeStyle="#39d353";c.globalAlpha=.18;c.lineWidth=1;
    c.beginPath();c.ellipse(0,0,12.5,17,0,0,TAU);c.stroke();c.restore();
    c.scale(.84,.84);
    // Split coat tails and articulated legs.
    poly(c,[[-5,-5],[-13,-11],[-12,-4],[-18,0],[-12,5],[-14,13],[-3,8]],"#54208d","#c89aff",.8);
    poly(c,[[-5,1],[-13,4],[-15,12],[-7,10],[-1,6]],"#177b39","#8dff9e",.8);
    rr(c,-11,-7+moving,7,6,2,"#10131c","#596273",.6);
    rr(c,-11,1-moving,7,6,2,"#10131c","#596273",.6);
    poly(c,[[-12,-8+moving],[-4,-8+moving],[-3,-4+moving],[-12,-4+moving]],"#c6c6ce","#fff",.5);
    poly(c,[[-12,4-moving],[-4,4-moving],[-3,8-moving],[-12,8-moving]],"#c6c6ce","#fff",.5);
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
    // Chest wildcard and gold belt buckle.
    poly(c,[[-1,-3],[2,0],[-1,3],[-4,0]],"#f6f1ff","#39d353",.8);
    rr(c,-5,7,7,3,1,"#c99a37","#f4d17a",.5);
    c.fillStyle="#17131c";c.fillRect(-3,8,3,1);
    c.globalAlpha=pulse;c.strokeStyle="#fff";c.lineWidth=.7;c.strokeRect(-15,-2,3,4);c.globalAlpha=1;
    c.restore();
    c.restore();
  }
  function drawEnemy(c,e,now){
    const look=enemyLooks[e.id%enemyLooks.length];
    const step=Math.sin(now*.008+e.id)*.55;
    c.save();c.translate(e.x,e.y);c.rotate(e.facing);
    const ground=c.createRadialGradient(-1,4,1,-1,4,16);
    ground.addColorStop(0,"#020308b0");ground.addColorStop(.55,"#02030868");ground.addColorStop(1,"#02030800");
    c.fillStyle=ground;c.beginPath();c.ellipse(-1,4,16,10,0,0,TAU);c.fill();
    c.save();c.translate(0,-Math.abs(step)*.8);
    c.scale(.84,.84);
    // Boots and leg armor.
    rr(c,-10,-6+step,6,5,1.5,"#10131a","#596273",.5);
    rr(c,-10,1-step,6,5,1.5,"#10131a","#596273",.5);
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
    // Evil Ringmaster identity: porcelain grin mask, mismatched eyes and a black top hat.
    // The face stays aligned to the enemy's facing direction, just like the player art.
    poly(c,[[9,-4],[15,-5],[19,-2],[19,3],[16,6],[10,5],[8,1]],"#d8d0c2","#5a4550",.7);
    poly(c,[[11,-3],[14,-4],[15,-2],[12,-1]],"#130e18",look.trim,.45);
    poly(c,[[16,-3],[18,-2],[18,0],[16,-1]],"#160e18","#b78cff",.4);
    glow(c,look.trim,4);c.fillStyle=look.trim;c.fillRect(13,-3,1.4,1);c.shadowBlur=0;
    poly(c,[[10,1],[18,1],[18,4],[15,6],[11,5]],"#421624","#160b12",.5);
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
    if(e.hitFlash>0){c.globalAlpha=Math.min(.7,e.hitFlash*4);c.fillStyle="#fff";c.beginPath();c.arc(0,0,11,0,TAU);c.fill();}
    c.restore();
    c.restore();
  }
  function drawRingmasterVariant(c,p,now,police=false){
    const v=Math.abs(p.variant||0)%5,walk=p.moving?Math.sin(now*.010+(p.phase||0))*1.8:Math.sin(now*.002)*.25;
    const bob=p.moving?Math.abs(Math.sin(now*.02+(p.phase||0)))*1.25:0;
    const accent=p.accent||["#8529cf","#39d353","#d56cff","#c58b4b","#477e9a"][v];
    const coat=police?"#17263d":["#17131f","#24202c","#25302d","#34202c","#202b3b"][v],trim=police?"#4da6ff":accent;
    c.save();c.translate(p.x,p.y-bob);c.rotate(p.direction||0);
    const sh=c.createRadialGradient(0,5,1,0,5,13);sh.addColorStop(0,"#020308bd");sh.addColorStop(1,"#02030800");
    c.fillStyle=sh;c.beginPath();c.ellipse(0,5,12,6,0,0,TAU);c.fill();
    c.save();c.scale(police?1:.88,police?1:.88);
    poly(c,[[-4,-5],[-11,-10],[-13,-2],[-10,5],[-12,14],[-4,9]],coat,trim,.8);
    poly(c,[[-2,2],[-8,7],[-9,15],[-3,11],[1,7]],coat,trim,.7);
    rr(c,-7,-1+walk,5,8,1.5,"#11131c","#5d6475",.5);rr(c,2,-1-walk,5,8,1.5,"#11131c","#5d6475",.5);
    poly(c,[[-7,-8],[-5,-11],[5,-11],[8,-7],[7,3],[-6,3]],coat,trim,.8);
    if(police){
      poly(c,[[-6,-8],[-3,-12],[3,-12],[7,-8],[5,1],[-5,1]],"#263d5b","#9eb9d9",.8);
      poly(c,[[-7,-9],[-4,-13],[0,-11],[-2,-7]],"#405777","#a9c5e8",.7);
      poly(c,[[7,-9],[4,-13],[0,-11],[2,-7]],"#405777","#a9c5e8",.7);
      rr(c,-6,-2,12,3,1,"#0c1422","#6d88a9",.5);rr(c,-1,-3,3,4,1,"#d9b76b","#fff0b0",.4);
      rr(c,5,-7,3,5,1,"#0b1420","#80b7e8",.4);
      c.strokeStyle="#c6d6e8";c.lineWidth=1;c.beginPath();c.moveTo(-4,-8);c.lineTo(-1,-3);c.lineTo(3,-8);c.stroke();
    }else{
      const palettes=[["#202e3a",trim],["#254633","#8bff9b"],["#34213f","#d56cff"],["#4a3020","#e6bd72"],["#263746","#72c9e9"]];
      const pal=palettes[v];poly(c,[[-7,-8],[-3,-12],[3,-11],[7,-7],[4,1],[-5,1]],pal[0],pal[1],.7);
      if(v===4){c.strokeStyle="#d9b76b";c.lineWidth=2;c.beginPath();c.moveTo(-6,-6);c.lineTo(5,0);c.stroke();}
    }
    c.fillStyle=p.skin||"#e7d7c2";c.beginPath();c.ellipse(0,-14,5.2,6,0,0,TAU);c.fill();
    c.fillStyle="#15111b";c.fillRect(-3,-16,2,1.5);c.fillRect(1,-16,2,1.5);
    glow(c,"#39d353",4);c.fillStyle="#baffc5";c.fillRect(-2.4,-15.8,1.1,1);c.shadowBlur=0;
    glow(c,"#d7b5ff",4);c.fillStyle="#f0dcff";c.fillRect(1.3,-15.8,1.1,1);c.shadowBlur=0;
    poly(c,[[-3,-12],[3,-12],[3,-9],[0,-8],[-3,-9]],"#4b1825","#1b1018",.5);
    c.fillStyle="#f2d17a";for(let i=0;i<4;i++)c.fillRect(-2.4+i*1.25,-11,1,1.6);
    c.fillStyle=police?"#101c31":"#07070d";c.strokeStyle=trim;c.lineWidth=1;
    c.beginPath();c.ellipse(0,-19,8,2.5,0,0,TAU);c.fill();c.stroke();
    if(police){
      poly(c,[[-5,-20],[-4,-26],[0,-28],[4,-26],[5,-20]],"#172d4a","#9fc8ef",.8);
      rr(c,-3,-22,6,1.8,1,"#d9b76b","#fff0b0",.4);c.fillStyle="#4da6ff";c.fillRect(-1,-25,2,1.5);
    }else{
      poly(c,[[-5,-20],[-4,-27],[-1,-30],[4,-28],[5,-20]],"#09090f",trim,.8);
      c.strokeStyle="#d9b76b";c.lineWidth=.8;c.beginPath();c.moveTo(-4,-22);c.lineTo(4,-22);c.stroke();
      if(v===2){c.fillStyle="#d56cff";c.fillRect(-2,-28,4,1.2);}
    }
    if(p.accessory&&!police){c.strokeStyle="#d9b76b";c.lineWidth=1.2;c.beginPath();c.moveTo(8,-5);c.lineTo(10,11);c.stroke();c.beginPath();c.arc(8,-5,2,0,TAU);c.stroke();}
    if(p.hit){c.globalAlpha=.55;c.fillStyle="#fff";c.beginPath();c.arc(0,-8,13,0,TAU);c.fill();}
    c.restore();c.restore();
  }
  function drawCivilian(c,p,now){drawRingmasterVariant(c,p,now,false);}
  function drawPolice(c,p,now){drawRingmasterVariant(c,p,now,true);}
  window.ChaosArt={drawPlayer,drawEnemy,drawCivilian,drawPolice};
})();