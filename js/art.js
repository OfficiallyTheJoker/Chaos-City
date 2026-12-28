/* CHAOS CITY — sleek original character silhouettes + the Jester wildcard. */
(() => {
  "use strict";
  const TAU=Math.PI*2;
  const enemyLooks=[
    {base:"#202432",trim:"#f04444",visor:"#ff6874"},
    {base:"#24213a",trim:"#a78bfa",visor:"#d8c4ff"},
    {base:"#30251d",trim:"#ff9d45",visor:"#ffd09a"},
    {base:"#192d2b",trim:"#42d6c5",visor:"#a4fff0"},
    {base:"#2c1e32",trim:"#d85cff",visor:"#f4b7ff"}
  ];
  function path(ctx,points,fill,stroke){
    ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
    for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
  }
  function capsule(ctx,x,y,w,h,r,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
  }
  function shadow(ctx,color){
    ctx.fillStyle="#000a";ctx.beginPath();ctx.ellipse(1,7,12,7,0,0,TAU);ctx.fill();
    ctx.globalAlpha=.18;ctx.fillStyle=color;ctx.shadowColor=color;ctx.shadowBlur=15;
    ctx.beginPath();ctx.ellipse(0,1,10,12,0,0,TAU);ctx.fill();
    ctx.shadowBlur=0;ctx.globalAlpha=1;
  }
  function drawJester(ctx,player,now){
    const step=player.moving?Math.sin(now/1000*13)*2.1:0;
    const pulse=.75+.25*Math.sin(now/260);
    ctx.save();ctx.translate(player.x,player.y);ctx.rotate(player.direction);
    shadow(ctx,"#39d353");
    // Slim legs and angular boots
    capsule(ctx,-6,-1+step,4,10,2,"#111522");
    capsule(ctx,2,-1-step,4,10,2,"#111522");
    path(ctx,[[-7,6+step],[-1,6+step],[-1,10+step],[-8,10+step]],"#080b12");
    path(ctx,[[1,6-step],[7,6-step],[8,10-step],[1,10-step]],"#080b12");
    // Tailored, tapered split-tail coat
    path(ctx,[[-7,-7],[-5,-10],[4,-10],[7,-6],[6,3],[10,10],[4,8],[0,3],[-4,9],[-10,10],[-6,2]],"#171a29","#39d353");
    // Purple/green split panels
    path(ctx,[[-1,-8],[5,-9],[6,4],[3,8],[0,2]],"#8529cf");
    path(ctx,[[-6,-6],[-2,-8],[0,2],[-4,8],[-7,9]],"#39d353");
    // Shoulder guards and fitted sleeves
    capsule(ctx,-10,-6,4,8,2,"#24243a");
    capsule(ctx,6,-6,4,8,2,"#24243a");
    ctx.strokeStyle="#c6c6ce";ctx.lineWidth=1.1;
    ctx.beginPath();ctx.moveTo(-8,-5);ctx.lineTo(-7,1);ctx.moveTo(8,-5);ctx.lineTo(7,1);ctx.stroke();
    // High collar and diamond insignia
    path(ctx,[[-4,-9],[0,-5],[4,-9],[2,-3],[-2,-3]],"#c6c6ce");
    path(ctx,[[-2,0],[0,-2],[2,0],[0,2]],"#39d353");
    // Face mask, no recognizable existing character likeness
    ctx.fillStyle="#b58a79";ctx.beginPath();ctx.ellipse(0,-12,5.2,5.7,0,0,TAU);ctx.fill();
    path(ctx,[[-5,-15],[0,-18],[5,-15],[4,-9],[0,-7],[-4,-9]],"#11121c","#8529cf");
    // Twin swept jester points trail behind the head; split colors identify wildcard
    path(ctx,[[-3,-16],[-10,-23],[-9,-14],[-5,-11]],"#39d353","#baffc4");
    path(ctx,[[3,-16],[10,-23],[9,-14],[5,-11]],"#8529cf","#d9a8ff");
    // Bell tips
    ctx.fillStyle="#e8d58a";ctx.shadowColor="#e8d58a";ctx.shadowBlur=7;
    ctx.beginPath();ctx.arc(-9,-23,2,0,TAU);ctx.arc(9,-23,2,0,TAU);ctx.fill();ctx.shadowBlur=0;
    // Angular luminous eyes / wildcard mask
    ctx.fillStyle="#39d353";ctx.shadowColor="#39d353";ctx.shadowBlur=7;
    path(ctx,[[-3,-13],[0,-14],[0,-12],[-3,-11]],"#39d353");
    ctx.fillStyle="#d7b5ff";path(ctx,[[1,-14],[4,-13],[3,-11],[1,-12]],"#d7b5ff");
    ctx.shadowBlur=0;
    // A small animated playing-card glint on the back
    ctx.globalAlpha=pulse;ctx.strokeStyle="#c6c6ce";ctx.lineWidth=1;
    ctx.strokeRect(-9,-2,3,5);ctx.globalAlpha=1;
    ctx.restore();
  }
  function drawEnemy(ctx,e,now){
    const look=enemyLooks[e.id%enemyLooks.length];
    const step=Math.sin(now/1000*8+e.id)*.8;
    ctx.save();ctx.translate(e.x,e.y);ctx.rotate(e.facing);
    shadow(ctx,look.trim);
    // Streamlined armored legs
    capsule(ctx,-6,-1+step,4,9,2,"#11131b");
    capsule(ctx,2,-1-step,4,9,2,"#11131b");
    // Narrow tactical silhouette
    path(ctx,[[-6,-8],[-4,-10],[4,-10],[7,-6],[6,5],[3,8],[-4,8],[-7,4]],look.base,look.trim);
    capsule(ctx,-9,-6,3,7,2,look.base);capsule(ctx,6,-6,3,7,2,look.base);
    // Faction stripe and armored chest
    ctx.fillStyle=look.trim;ctx.fillRect(-6,-2,12,2);
    path(ctx,[[-3,-7],[0,-4],[3,-7],[2,1],[-2,1]],"#424657");
    // Hooded helmet / narrow visor
    ctx.fillStyle="#090b12";ctx.beginPath();ctx.ellipse(0,-12,5.5,6,0,0,TAU);ctx.fill();
    ctx.fillStyle=look.visor;ctx.shadowColor=look.trim;ctx.shadowBlur=7;
    ctx.fillRect(1,-14,4,2);ctx.shadowBlur=0;
    if(e.hitFlash>0){ctx.globalAlpha=.8;ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(0,0,10,0,TAU);ctx.fill();}
    ctx.restore();
  }
  window.ChaosArt={drawPlayer:drawJester,drawEnemy};
})();