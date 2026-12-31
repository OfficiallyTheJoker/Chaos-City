/* CHAOS CITY · Freeway traffic routing state machine
 * Advances ambient traffic through connected entrance, deck and exit segments.
 */
(()=>{
  "use strict";
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function advance(car,ramps,segments,worldWidth,dt){
    if(!car||!Array.isArray(ramps)||!(segments instanceof Map))throw new TypeError("Invalid freeway traffic state");
    if(!Number.isFinite(worldWidth)||worldWidth<=0||!Number.isFinite(dt))throw new TypeError("Invalid freeway traffic time or world width");
    if(car.dir!==1&&car.dir!==-1)throw new RangeError("Freeway traffic direction must be 1 or -1");
    dt=Math.max(0,dt);
    if(car.hidden){
      car.respawnTimer=Math.max(0,(car.respawnTimer||0)-dt);
      if(car.respawnTimer>0)return car;
      const entry=ramps.find(r=>r.role==="on"&&r.dir===car.dir);
      if(!entry)throw new Error("No matching freeway entrance ramp for recycled traffic");
      car.rampId=entry.id;car.rampProgress=0;car.elevation=0;car.laneOffset=entry.laneY-620;car.exitEnabled=true;car.hidden=false;
    }
    if(car.rampId){
      const ramp=ramps.find(r=>r.id===car.rampId),segment=segments.get(car.rampId);
      if(!ramp||!segment)throw new Error("Freeway traffic references an unknown ramp: "+car.rampId);
      car.rampProgress=clamp((car.rampProgress||0)+Math.max(0,car.speed||0)*dt/segment.length,0,1);
      const p=segment.sample(car.rampProgress);
      car.x=p.x;car.y=p.y;car.angle=Math.atan2(p.dy,p.dx);car.elevation=clamp(p.elevation||0,0,24);
      if(car.rampProgress>=1){
        if(ramp.role==="on"){
          car.rampId=null;car.x=ramp.x2;car.y=ramp.y2;car.elevation=24;car.laneOffset=ramp.laneY-620;
          car.angle=ramp.dir>0?0:Math.PI;
        }else{
          car.rampId=null;car.elevation=0;car.hidden=true;car.respawnTimer=2.2;
        }
      }
      return car;
    }
    const exit=ramps.find(r=>r.role==="off"&&r.dir===car.dir);
    if(!exit)throw new Error("No matching freeway exit ramp for traffic direction "+car.dir);
    const nextX=car.x+car.dir*car.speed*dt;
    const reachesExit=car.exitEnabled&&(car.dir>0?(car.x<exit.x1&&nextX>=exit.x1):(car.x>exit.x1&&nextX<=exit.x1));
    if(reachesExit){
      car.rampId=exit.id;car.rampProgress=0;
      const p=segments.get(exit.id)?.start;
      if(!p)throw new Error("Freeway exit ramp has no road geometry: "+exit.id);
      car.x=p.x;car.y=p.y;car.angle=Math.atan2(p.dy,p.dx);car.elevation=24;
    }else{
      car.x=nextX;car.y=620+car.laneOffset;car.angle=car.dir>0?0:Math.PI;car.elevation=24;
      if(car.x>worldWidth+110)car.x=-110;
      if(car.x< -110)car.x=worldWidth+110;
    }
    return car;
  }
  window.ChaosRoadTraffic=Object.freeze({advance});
})();
