/* CHAOS CITY — deterministic mixed-use city blocks and pedestrian alley generation. */
(() => {
  "use strict";
  function generateBaseCityGeometry({WORLD,buildings,props,makeBuilding,clamp,seeded}) {
    let id=0;
    const styles=5;
    for(let y=0;y<WORLD.h;y+=WORLD.block){
      for(let x=0;x<WORLD.w;x+=WORLD.block){
        const blockId=++id;
        const inset=WORLD.road/2+WORLD.sidewalk+12;
        const bx=x+inset,by=y+inset;
        const bw=WORLD.block-inset*2,bh=WORLD.block-inset*2;
        if(seeded(blockId)>.12){
          const pattern=Math.floor(seeded(blockId*73.17)*3);
          let lots=[];
          if(pattern===0){
            const alley=Math.min(24,bh*.25),lotH=(bh-alley-8)/2;
            lots=[{x:bx,y:by+4,w:bw,h:lotH},{x:bx,y:by+4+lotH+alley,w:bw,h:lotH}];
            props.push({x:bx,y:by+4+lotH,w:bw,h:alley,type:"alley",axis:"horizontal",id:blockId*10});
          }else if(pattern===1){
            const alley=Math.min(24,bw*.25),lotW=(bw-alley-8)/2;
            lots=[{x:bx+4,y:by,w:lotW,h:bh},{x:bx+4+lotW+alley,y:by,w:lotW,h:bh}];
            props.push({x:bx+4+lotW,y:by,w:alley,h:bh,type:"alley",axis:"vertical",id:blockId*10});
          }else{
            const alleyX=Math.min(20,bw*.23),alleyY=Math.min(20,bh*.23);
            const lotW=(bw-alleyX-8)/2,lotH=(bh-alleyY-8)/2;
            lots=[
              {x:bx+4,y:by+4,w:lotW,h:lotH},
              {x:bx+4+lotW+alleyX,y:by+4,w:lotW,h:lotH},
              {x:bx+4,y:by+4+lotH+alleyY,w:lotW,h:lotH},
              {x:bx+4+lotW+alleyX,y:by+4+lotH+alleyY,w:lotW,h:lotH}
            ];
            props.push({x:bx+4+lotW,y:by+4,w:alleyX,h:bh-8,type:"alley",axis:"vertical",id:blockId*10+1});
            props.push({x:bx+4,y:by+4+lotH,w:bw-8,h:alleyY,type:"alley",axis:"horizontal",id:blockId*10+2});
          }
          const chosen=[];
          lots.forEach((lot,index)=>{
            const adjacent=[];
            chosen.forEach((entry,j)=>{
              const a=entry.lot,b=lot;
              const verticalTouch=Math.abs((a.x+a.w/2)-(b.x+b.w/2))<Math.max(a.w,b.w)*.6 &&
                (Math.abs(a.y+a.h-(b.y))<28||Math.abs(b.y+b.h-a.y)<28);
              const horizontalTouch=Math.abs((a.y+a.h/2)-(b.y+b.h/2))<Math.max(a.h,b.h)*.6 &&
                (Math.abs(a.x+a.w-b.x)<28||Math.abs(b.x+b.w-a.x)<28);
              if(verticalTouch||horizontalTouch)adjacent.push(entry.style);
            });
            const start=Math.floor(seeded(blockId*191+index*37)*styles);
            let style=start;
            for(let offset=0;offset<styles;offset++){
              const candidate=(start+offset)%styles;
              if(!adjacent.includes(candidate)){style=candidate;break;}
            }
            chosen.push({lot,style});
            const building=makeBuilding(lot.x,lot.y,lot.w,lot.h,blockId*10+index,style);
            building.accessible=true;
            building.locked=false;
            building.alleyAccess=lots.length>2||pattern!==2;
            building.entryPoint={x:lot.x+lot.w*.5,y:lot.y+lot.h+22};
            buildings.push(building);
          });
        }else{
          props.push({x:bx,y:by,type:"park",w:bw,h:bh});
          const parkTrees=[[28,28],[bw-28,28],[28,bh-28],[bw-28,bh-28],[bw*.25,28],[bw*.75,bh-28],[28,bh*.72],[bw-28,bh*.28]];
          parkTrees.forEach(([tx,ty],i)=>props.push({x:bx+clamp(tx,25,bw-25),y:by+clamp(ty,25,bh-25),type:"tree",parkTree:true,id:blockId*20+i}));
        }
      }
    }
    // Deterministic street furniture remains on sidewalks, clear of alley corridors.
    for(let y=0;y<WORLD.h;y+=WORLD.block)for(let x=0;x<WORLD.w;x+=WORLD.block){
      const fixtures=[
        {x:x+WORLD.road/2+WORLD.sidewalk/2,y:y+WORLD.block*.53,type:"bench",id:y*WORLD.w+x+1},
        {x:x+WORLD.block-WORLD.road/2-WORLD.sidewalk/2,y:y+WORLD.block*.29,type:"bin",id:y*WORLD.w+x+2},
        {x:x+WORLD.block-WORLD.road/2-WORLD.sidewalk/2,y:y+WORLD.block*.72,type:"utility",id:y*WORLD.w+x+3}
      ];
      fixtures.forEach(p=>{if(seeded(p.id*13.7)>.24)props.push(p);});
    }
    // Street signs are retained at block corners for consistent city wayfinding.
    for(let y=0;y<WORLD.h;y+=WORLD.block)for(let x=0;x<WORLD.w;x+=WORLD.block){
      const signSeed=seeded((y*WORLD.w+x+17)*5.3);
      if(signSeed<=.72)props.push({x:x+WORLD.road/2+WORLD.sidewalk/2,y:y+WORLD.road/2+WORLD.sidewalk/2,type:"streetSign",id:y*WORLD.w+x+17,variant:Math.floor(signSeed*4)});
      props.push({x:x+WORLD.road/2+WORLD.sidewalk/2,y:y+WORLD.road/2+WORLD.sidewalk/2,type:"lamp",id:y*WORLD.w+x});
    }
  }
  function clearCityGeometryFromReservedParcels({zones,buildings,props}) {
    const overlapsParcel=(x,y,w=0,h=0,pad=0)=>zones.some(z=>x+w+pad>z.x&&x-pad<z.x+z.w&&y+h+pad>z.y&&y-pad<z.y+z.h);
    const buildingsBefore=buildings.length,propsBefore=props.length;
    for(let i=buildings.length-1;i>=0;i--){const b=buildings[i];if(overlapsParcel(b.x,b.y,b.w,b.h,8))buildings.splice(i,1);}
    for(let i=props.length-1;i>=0;i--){const p=props[i],pad=p.type==="tree"?30:p.type==="lamp"?24:p.type==="streetSign"?20:16;if(overlapsParcel(p.x,p.y,p.w||0,p.h||0,pad))props.splice(i,1);}
    return {buildingsRemoved:buildingsBefore-buildings.length,propsRemoved:propsBefore-props.length};
  }
  window.ChaosWorldGeneration=Object.freeze({generateBaseCityGeometry,clearCityGeometryFromReservedParcels});
})();