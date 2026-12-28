/* CHAOS CITY character art layer — original procedural top-down sprites. */
(() => {
  "use strict";
  const TAU = Math.PI * 2;
  const palette = {
    player: { coat:"#171b28", trim:"#39d353", shirt:"#c6c6ce", skin:"#b88d78", pants:"#10131c" },
    enemies: [
      { coat:"#321522", trim:"#f04444", skin:"#a87968", pants:"#171019" },
      { coat:"#20243a", trim:"#a78bfa", skin:"#b98d79", pants:"#111522" },
      { coat:"#30251b", trim:"#ff9d45", skin:"#98715e", pants:"#19140f" },
      { coat:"#202b2a", trim:"#42d6c5", skin:"#a77b69", pants:"#111b1a" },
      { coat:"#29202f", trim:"#d85cff", skin:"#bb907a", pants:"#17121c" }
    ]
  };
  function rounded(ctx,x,y,w,h,r,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
  }
  function drawPerson(ctx, outfit, time, moving, hostile) {
    const stride = moving ? Math.sin(time*11)*2.4 : 0;
    ctx.save();
    // Ground shadow and soft faction glow
    ctx.fillStyle="#0009";ctx.beginPath();ctx.ellipse(1,7,13,8,0,0,TAU);ctx.fill();
    ctx.globalAlpha=.22;ctx.fillStyle=outfit.trim;ctx.shadowColor=outfit.trim;ctx.shadowBlur=18;
    ctx.beginPath();ctx.ellipse(0,1,11,13,0,0,TAU);ctx.fill();ctx.shadowBlur=0;ctx.globalAlpha=1;
    // Legs and boots
    ctx.save();ctx.translate(0,3);
    rounded(ctx,-7,-1+stride,5,10,2,outfit.pants);
    rounded(ctx,2,-1-stride,5,10,2,outfit.pants);
    rounded(ctx,-8,6+stride,7,4,2,"#080a10");
    rounded(ctx,1,6-stride,7,4,2,"#080a10");
    ctx.restore();
    // Torso / jacket
    rounded(ctx,-9,-8,18,17,5,outfit.coat);
    rounded(ctx,-9,-3,3,9,1,outfit.trim);
    rounded(ctx,6,-3,3,9,1,outfit.trim);
    // Shoulder plates and arms
    ctx.fillStyle=outfit.coat;
    ctx.beginPath();ctx.ellipse(-9,-4,4,5,-.25,0,TAU);ctx.fill();
    ctx.beginPath();ctx.ellipse(9,-4,4,5,.25,0,TAU);ctx.fill();
    ctx.strokeStyle=outfit.trim;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-7,-5);ctx.lineTo(-7,1);ctx.moveTo(7,-5);ctx.lineTo(7,1);ctx.stroke();
    // Collar / chest insignia
    ctx.fillStyle=outfit.shirt;ctx.beginPath();ctx.moveTo(-3,-7);ctx.lineTo(0,-2);ctx.lineTo(3,-7);ctx.closePath();ctx.fill();
    ctx.fillStyle=outfit.trim;ctx.fillRect(-2,1,4,2);
    // Head and hair / hood
    ctx.fillStyle=outfit.skin;ctx.beginPath();ctx.arc(0,-11,6.2,0,TAU);ctx.fill();
    ctx.fillStyle=hostile?"#0b0b12":"#11131b";
    ctx.beginPath();ctx.arc(0,-13,6.3,Math.PI,TAU);ctx.lineTo(5,-10);ctx.lineTo(-5,-10);ctx.closePath();ctx.fill();
    // Eye visor / face direction
    ctx.fillStyle=outfit.trim;ctx.shadowColor=outfit.trim;ctx.shadowBlur=6;
    ctx.fillRect(1,-12,4,2);ctx.shadowBlur=0;
    if(hostile){
      ctx.strokeStyle=outfit.trim;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-4,-15);ctx.lineTo(4,-15);ctx.stroke();
    }
    ctx.restore();
  }
  function drawPlayer(ctx, player, now) {
    ctx.save();ctx.translate(player.x,player.y);ctx.rotate(player.direction);
    drawPerson(ctx,palette.player,now/1000,player.moving,false);
    // Distinctive neon back tab / silhouette marker
    ctx.fillStyle="#39d353";ctx.shadowColor="#39d353";ctx.shadowBlur=9;
    ctx.fillRect(-8,-2,3,4);ctx.shadowBlur=0;
    ctx.restore();
  }
  function drawEnemy(ctx, enemy, now) {
    const outfit=palette.enemies[enemy.id%palette.enemies.length];
    ctx.save();ctx.translate(enemy.x,enemy.y);ctx.rotate(enemy.facing);
    if(enemy.hitFlash>0){ctx.globalAlpha=.75;ctx.filter="brightness(2)";}
    drawPerson(ctx,outfit,now/1000,false,true);
    ctx.filter="none";ctx.globalAlpha=1;
    // Threat marker on the sprite's shoulder
    if(enemy.state==="chase"||enemy.state==="attack"){
      ctx.fillStyle="#f04444";ctx.shadowColor="#f04444";ctx.shadowBlur=10;
      ctx.beginPath();ctx.arc(0,-21,2.5,0,TAU);ctx.fill();ctx.shadowBlur=0;
    }
    ctx.restore();
  }
  window.ChaosArt={drawPlayer,drawEnemy};
})();