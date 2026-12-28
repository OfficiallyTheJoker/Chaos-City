/* CHAOS CITY — readable top-down character art: THE JESTER / WILDCARD. */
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
  function poly(c,p,fill,stroke,lw=1){
    c.beginPath();c.moveTo(p[0][0],p[0][1]);
    for(let i=1;i<p.length;i++)c.lineTo(p[i][0],p[i][1]);
    c.closePath();c.fillStyle=fill;c.fill();
    if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke();}
  }
  function rr(c,x,y,w,h,r,color){
    c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
  }
  function glow(c,color,blur){c.shadowColor=color;c.shadowBlur=blur;}
  function drawJester(ctx,player,now){
    const stride=player.moving?Math.sin(now/1000*13)*2.5:0;
    const pulse=.72+.28*Math.sin(now/230);
    ctx.save();
    ctx.translate(player.x,player.y);
    ctx.rotate(player.direction);
    // Enlarge the complete figure so its identity survives the overhead camera.
    ctx.scale(1.48,1.48);
    // Ground shadow and neon silhouette
    ctx.fillStyle="#000b";ctx.beginPath();ctx.ellipse(-1,7,18,12,0,0,TAU);ctx.fill();
    ctx.save();glow(ctx,"#39d353",17);ctx.strokeStyle="#39d353";ctx.globalAlpha=.28;ctx.lineWidth=1.5;
    ctx.beginPath();ctx.ellipse(0,0,16,23,0,0,TAU);ctx.stroke();ctx.restore();
    // Split coat tails trail behind the character
    poly(ctx,[[-7,-7],[-19,-14],[-17,-4],[-23,0],[-16,7],[-19,16],[-5,9]],"#8529cf","#d9a8ff",1.1);
    poly(ctx,[[-7,1],[-19,4],[-21,14],[-11,12],[-3,8]],"#39d353","#baffc4",1.1);
    // Boots and articulated legs
    rr(ctx,-13,-7+stride,9,7,2,"#090c14");
    rr(ctx,-13,1-stride,9,7,2,"#090c14");
    poly(ctx,[[-14,-8+stride],[-4,-8+stride],[-3,-4+stride],[-14,-4+stride]],"#c6c6ce");
    poly(ctx,[[-14,4-stride],[-4,4-stride],[-3,8-stride],[-14,8-stride]],"#c6c6ce");
    // Fitted armored torso with a sharp split-color coat
    poly(ctx,[[-12,-8],[-7,-12],[7,-12],[13,-7],[13,7],[7,12],[-7,12],[-12,7]],"#111522","#c6c6ce",1);
    poly(ctx,[[-9,-9],[0,-10],[2,0],[0,10],[-9,9],[-12,4],[-12,-4]],"#8529cf","#b98aff",.8);
    poly(ctx,[[1,-10],[8,-9],[13,-5],[13,5],[8,9],[1,10],[3,0]],"#39d353","#baffc4",.8);
    // Shoulder armor and forearm guards
    rr(ctx,-4,-17,12,7,3,"#25283a");
    rr(ctx,-4,10,12,7,3,"#25283a");
    poly(ctx,[[-2,-16],[5,-16],[8,-11],[1,-10]],"#8529cf","#d9a8ff");
    poly(ctx,[[-2,16],[5,16],[8,11],[1,10]],"#39d353","#baffc4");
    // High split collar
    poly(ctx,[[8,-9],[15,-13],[13,-5],[9,-2]],"#d6d3df","#fff",.8);
    poly(ctx,[[8,9],[15,13],[13,5],[9,2]],"#d6d3df","#fff",.8);
    // Neck and unmistakable masked face, at the FRONT (+X)
    rr(ctx,10,-5,8,10,3,"#171421");
    ctx.fillStyle="#090b12";ctx.beginPath();ctx.ellipse(17,0,8,8.5,0,0,TAU);ctx.fill();
    poly(ctx,[[10,-6],[16,-10],[23,-6],[25,0],[22,7],[15,9],[10,5]],"#222033","#a98acb",1.2);
    // Two long, swept jester horns fan out from the head
    poly(ctx,[[16,-6],[19,-13],[29,-22],[27,-9],[22,-3]],"#39d353","#baffc4",1.2);
    poly(ctx,[[16,6],[19,13],[29,22],[27,9],[22,3]],"#8529cf","#e1c3ff",1.2);
    // Bell tips
    ctx.fillStyle="#f1d78a";glow(ctx,"#f1d78a",8);
    ctx.beginPath();ctx.arc(29,-22,2.5,0,TAU);ctx.arc(29,22,2.5,0,TAU);ctx.fill();ctx.shadowBlur=0;
    // Angular eye slits and mask seam
    ctx.save();glow(ctx,"#39d353",9);
    poly(ctx,[[18,-4],[23,-3],[22,-1],[18,-1]],"#39d353");
    ctx.restore();
    ctx.save();glow(ctx,"#d7b5ff",8);
    poly(ctx,[[18,1],[22,1],[23,3],[18,4]],"#d7b5ff");
    ctx.restore();
    // Wildcard diamond on the chest and card sigil on the back
    poly(ctx,[[-2,-3],[2,0],[-2,3],[-6,0]],"#f5f0ff","#39d353",.9);
    ctx.globalAlpha=pulse;ctx.strokeStyle="#fff";ctx.lineWidth=1;
    ctx.strokeRect(-17,-2,4,5);ctx.globalAlpha=1;
    ctx.restore();
  }
  function drawEnemy(ctx,e,now){
    const look=enemyLooks[e.id%enemyLooks.length];
    const step=Math.sin(now/1000*8+e.id)*.8;
    ctx.save();ctx.translate(e.x,e.y);ctx.rotate(e.facing);ctx.scale(1.12,1.12);
    ctx.fillStyle="#000a";ctx.beginPath();ctx.ellipse(-1,6,14,10,0,0,TAU);ctx.fill();
    rr(ctx,-12,-7+step,8,6,2,"#11131b");rr(ctx,-12,1-step,8,6,2,"#11131b");
    poly(ctx,[[-12,-8],[-7,-11],[6,-10],[12,-5],[12,5],[6,10],[-7,10],[-12,5]],look.base,look.trim,1.2);
    rr(ctx,-2,-15,12,7,2,look.base);rr(ctx,-2,8,12,7,2,look.base);
    poly(ctx,[[-4,-7],[2,-4],[7,-7],[7,7],[1,8],[-4,5]],"#424657",look.trim,.8);
    ctx.fillStyle="#090b12";ctx.beginPath();ctx.ellipse(13,0,7,7,0,0,TAU);ctx.fill();
    ctx.fillStyle=look.visor;glow(ctx,look.trim,7);ctx.fillRect(13,-3,5,2);ctx.shadowBlur=0;
    if(e.hitFlash>0){ctx.globalAlpha=.8;ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(0,0,13,0,TAU);ctx.fill();}
    ctx.restore();
  }
  window.ChaosArt={drawPlayer:drawJester,drawEnemy};
})();