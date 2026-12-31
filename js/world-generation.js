/* CHAOS CITY — deterministic city and reserved-parcel generation. */
(() => {
  "use strict";
  function generateBaseCityGeometry({WORLD,buildings,props,makeBuilding,clamp,seeded}) {
    let id = 0;
    for (let y = 0; y < WORLD.h; y += WORLD.block) {
      for (let x = 0; x < WORLD.w; x += WORLD.block) {
        const inset = WORLD.road / 2 + WORLD.sidewalk + 12;
        const bx = x + inset, by = y + inset;
        const bw = WORLD.block - inset * 2, bh = WORLD.block - inset * 2;
        if (seeded(++id) > .12) {
          const centerX=bx+bw*.5,centerY=by+bh*.5;
          const downtown=centerX<WORLD.w*.5&&centerY<WORLD.h*.5;
          const industrial=centerX>=WORLD.w*.5&&centerY<WORLD.h*.5;
          if(downtown){
            const gap=7,lotW=(bw-gap*2)/3;
            for(let lot=0;lot<3;lot++)buildings.push(makeBuilding(bx+lot*(lotW+gap),by,lotW,bh,id+lot*31));
          }else if(industrial){
            const gap=9,lotW=(bw-gap)/2;
            buildings.push(makeBuilding(bx,by,lotW,bh,id));
            buildings.push(makeBuilding(bx+lotW+gap,by,lotW,bh,id+80));
          }else{
            // Residential and mixed-use blocks use side-by-side frontage lots.
            // Every entrance opens onto the public south-side sidewalk, not a rear-lot gap.
            const gap=12,lotW=(bw-gap)/2;
            buildings.push(makeBuilding(bx,by,lotW,bh,id));
            buildings.push(makeBuilding(bx+lotW+gap,by,lotW,bh,id+80));
          }
        } else {
          // Dedicated park parcel; keep landscaping inside its own block.
          props.push({ x: bx, y: by, type: "park", w: bw, h: bh });
          const parkTrees = [[28,28],[bw-28,28],[28,bh-28],[bw-28,bh-28],[bw*.25,28],[bw*.75,bh-28],[28,bh*.72],[bw-28,bh*.28]];
          parkTrees.forEach(([tx,ty],i)=>props.push({x:bx+clamp(tx,25,bw-25),y:by+clamp(ty,25,bh-25),type:"tree",parkTree:true,id:id*20+i}));
        }
      }
    }
    // Deterministic sidewalk furniture: paired curbside benches, waste bins and utility cabinets.
    for(let y=0;y<WORLD.h;y+=WORLD.block)for(let x=0;x<WORLD.w;x+=WORLD.block){
      const fixtures=[
        {x:x+WORLD.road/2+WORLD.sidewalk/2,y:y+WORLD.block*.53,type:"bench",id:y*WORLD.w+x+1},
        {x:x+WORLD.block-WORLD.road/2-WORLD.sidewalk/2,y:y+WORLD.block*.29,type:"bin",id:y*WORLD.w+x+2},
        {x:x+WORLD.block-WORLD.road/2-WORLD.sidewalk/2,y:y+WORLD.block*.72,type:"utility",id:y*WORLD.w+x+3}
      ];
      fixtures.forEach(p=>{if(seeded(p.id*13.7)>.24)props.push(p);});
    }
    // Street-name and wayfinding posts occupy the sidewalk corners, not the traffic lanes.
    for(let y=0;y<WORLD.h;y+=WORLD.block)for(let x=0;x<WORLD.w;x+=WORLD.block){
      const signSeed=seeded((y*WORLD.w+x+17)*5.3);
      if(signSeed>.72)continue;
      props.push({x:x+WORLD.road/2+WORLD.sidewalk/2,y:y+WORLD.road/2+WORLD.sidewalk/2,type:"streetSign",id:y*WORLD.w+x+17,variant:Math.floor(signSeed*4)});
    }
    // Street lamps sit on the curb corners and break up long, empty road runs.
    for(let y=0;y<WORLD.h;y+=WORLD.block)for(let x=0;x<WORLD.w;x+=WORLD.block){
      props.push({x:x+WORLD.road/2+WORLD.sidewalk/2,y:y+WORLD.road/2+WORLD.sidewalk/2,type:"lamp",id:y*WORLD.w+x});
    }
  }

  function clearCityGeometryFromReservedParcels({zones,buildings,props}) {
    const overlapsParcel=(x,y,w=0,h=0,pad=0)=>zones.some(z=>
      x+w+pad>z.x&&x-pad<z.x+z.w&&y+h+pad>z.y&&y-pad<z.y+z.h
    );
    const buildingsBefore=buildings.length,propsBefore=props.length;
    for(let i=buildings.length-1;i>=0;i--){
      const b=buildings[i];
      if(overlapsParcel(b.x,b.y,b.w,b.h,8))buildings.splice(i,1);
    }
    for(let i=props.length-1;i>=0;i--){
      const p=props[i],pad=p.type==="tree"?30:p.type==="lamp"?24:p.type==="streetSign"?20:16;
      if(overlapsParcel(p.x,p.y,p.w||0,p.h||0,pad))props.splice(i,1);
    }
    return {buildingsRemoved:buildingsBefore-buildings.length,propsRemoved:propsBefore-props.length};
  }

  window.ChaosWorldGeneration = Object.freeze({
    generateBaseCityGeometry,
    clearCityGeometryFromReservedParcels
  });
})();
