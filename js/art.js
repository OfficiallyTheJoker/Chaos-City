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
    // Split high collar and neck.
    poly(c,[[6,-8],[12,-12],[11,-4],[8,-2]],"#d9dce5","#fff",.6);
    poly(c,[[6,8],[12,12],[11,4],[8,2]],"#d9dce5","#fff",.6);
    rr(c,8,-4,5,8,2,"#191827","#8b7aa1",.5);
    // Mask: plated face, cheek guards and central seam.
    c.fillStyle="#090b12";c.beginPath();c.ellipse(14,0,7.5,8,0,0,TAU);c.fill();
    poly(c,[[8,-5],[13,-9],[20,-6],[22,0],[19,7],[13,8],[8,4]],"#29263b","#c4a5e2",1);
    poly(c,[[9,-4],[14,-6],[18,-4],[16,-1],[10,-1]],"#3b3650","#8e7ba8",.5);
    poly(c,[[9,4],[14,6],[18,4],[16,1],[10,1]],"#24283b","#8e7ba8",.5);
    // Twin swept jester points with articulated bands and bells.
    poly(c,[[13,-6],[16,-12],[24,-18],[23,-8],[19,-3]],"#2aa84d","#b5ffc0",.9);
    poly(c,[[13,6],[16,12],[24,18],[23,8],[19,3]],"#7827b4","#e3c5ff",.9);
    c.strokeStyle="#e8e2f0";c.lineWidth=.8;
    c.beginPath();c.moveTo(17,-10);c.lineTo(20,-12);c.moveTo(17,10);c.lineTo(20,12);c.stroke();
    c.fillStyle="#f1d78a";glow(c,"#f1d78a",6);
    c.beginPath();c.arc(24,-18,2,0,TAU);c.arc(24,18,2,0,TAU);c.fill();c.shadowBlur=0;
    // Asymmetric glowing eyes, mask rivets and chest wildcard.
    glow(c,"#39d353",7);poly(c,[[14,-3],[19,-3],[18,-1],[14,-1]],"#39d353");c.shadowBlur=0;
    glow(c,"#d7b5ff",7);poly(c,[[14,1],[18,1],[19,3],[14,3]],"#d7b5ff");c.shadowBlur=0;
    c.fillStyle="#d8d2e3";c.beginPath();c.arc(19,0,1,0,TAU);c.fill();
    poly(c,[[-1,-3],[2,0],[-1,3],[-4,0]],"#f6f1ff","#39d353",.8);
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
    rr(c,-3,-2,7,4,1,"#10151d",look.trim,.5);
    // Shoulder pads, forearms and neck.
    poly(c,[[-6,-9],[-2,-12],[4,-11],[5,-8],[0,-7]],look.armor,look.trim,.6);
    poly(c,[[-6,9],[-2,12],[4,11],[5,8],[0,7]],look.armor,look.trim,.6);
    rr(c,5,-3,5,6,1,"#171923","#687184",.5);
    // Helmet, reinforced brow and visor.
    c.fillStyle="#080b12";c.beginPath();c.ellipse(11,0,6.5,6.5,0,0,TAU);c.fill();
    poly(c,[[6,-5],[10,-8],[16,-5],[18,0],[15,6],[9,7],[6,3]],look.base,look.trim,.8);
    poly(c,[[8,-4],[14,-4],[16,-1],[9,-1]],look.armor,"#8b93a3",.4);
    c.fillStyle=look.visor;glow(c,look.trim,6);c.fillRect(11,-2,6,2);c.shadowBlur=0;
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
  window.ChaosArt={drawPlayer,drawEnemy};
})();