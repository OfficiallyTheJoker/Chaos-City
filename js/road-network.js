/* CHAOS CITY · Continuous road-network geometry
 * Geometry-only foundation shared by vehicle physics, collision and rendering.
 * No browser globals are read until the frozen API is exported.
 */
(()=>{
  "use strict";
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const finite=(v,name)=>{if(!Number.isFinite(v))throw new TypeError(name+" must be finite");return v;};
  const point=(p,name)=>({x:finite(p.x,name+".x"),y:finite(p.y,name+".y")});
  const bezier=(p0,p1,p2,p3,t)=>{
    const u=1-t;
    return {x:u*u*u*p0.x+3*u*u*t*p1.x+3*u*t*t*p2.x+t*t*t*p3.x,
      y:u*u*u*p0.y+3*u*u*t*p1.y+3*u*t*t*p2.y+t*t*t*p3.y};
  };
  const derivative=(p0,p1,p2,p3,t)=>{
    const u=1-t;
    return {x:3*u*u*(p1.x-p0.x)+6*u*t*(p2.x-p1.x)+3*t*t*(p3.x-p2.x),
      y:3*u*u*(p1.y-p0.y)+6*u*t*(p2.y-p1.y)+3*t*t*(p3.y-p2.y)};
  };
  function createSegment(spec){
    if(!spec||typeof spec.id!=="string"||!spec.id)throw new TypeError("Road segment requires an id");
    const p0=point(spec.p0,"p0"),p1=point(spec.p1,"p1"),p2=point(spec.p2,"p2"),p3=point(spec.p3,"p3");
    const width=finite(spec.width??72,"width"),lanes=Math.floor(finite(spec.lanes??2,"lanes"));
    const z0=finite(spec.z0??0,"z0"),z1=finite(spec.z1??0,"z1");
    const samples=Math.max(32,Math.min(512,Math.floor(spec.samples??128)));
    if(width<24||lanes<1||lanes>8||lanes*2>width)throw new RangeError("Invalid road width or lane count");
    const table=[{t:0,s:0,p:p0}];let length=0,prev=p0;
    for(let i=1;i<=samples;i++){const t=i/samples,p=bezier(p0,p1,p2,p3,t);length+=Math.hypot(p.x-prev.x,p.y-prev.y);table.push({t,s:length,p});prev=p;}
    if(length<1)throw new RangeError("Road segment is too short");
    const atDistance=d=>{
      const s=clamp(d,0,length);let lo=0,hi=table.length-1;
      while(lo<hi){const mid=(lo+hi)>>1;if(table[mid].s<s)lo=mid+1;else hi=mid;}
      const b=table[lo],a=table[Math.max(0,lo-1)],f=(s-a.s)/Math.max(1e-9,b.s-a.s),t=a.t+(b.t-a.t)*f;
      const pos=bezier(p0,p1,p2,p3,t),tan=derivative(p0,p1,p2,p3,t),mag=Math.max(1e-9,Math.hypot(tan.x,tan.y));
      const u=s/length,smooth=u*u*(3-2*u);
      return {segmentId:spec.id,distance:s,progress:u,x:pos.x,y:pos.y,dx:tan.x/mag,dy:tan.y/mag,
        nx:-tan.y/mag,ny:tan.x/mag,elevation:z0+(z1-z0)*smooth,width,lanes,
        grade:(z1-z0)*6*u*(1-u)/length};
    };
    const project=(x,y)=>{
      finite(x,"x");finite(y,"y");let best=null,bestDistance=Infinity;
      for(let i=1;i<table.length;i++){
        const a=table[i-1],b=table[i],vx=b.p.x-a.p.x,vy=b.p.y-a.p.y;
        const f=clamp(((x-a.p.x)*vx+(y-a.p.y)*vy)/(vx*vx+vy*vy||1),0,1);
        const px=a.p.x+vx*f,py=a.p.y+vy*f,dist=Math.hypot(x-px,y-py);
        if(dist<bestDistance){bestDistance=dist;const q=atDistance(a.s+(b.s-a.s)*f);best={...q,distanceToCenter:dist,lateral:(x-q.x)*q.nx+(y-q.y)*q.ny};}
      }
      return best;
    };
    return Object.freeze({id:spec.id,length,width,lanes,z0,z1,start:atDistance(0),end:atDistance(length),
      sample:progress=>atDistance(clamp(progress,0,1)*length),
      sampleDistance:atDistance,project,
      contains:(x,y,margin=0)=>{const q=project(x,y);return q.distanceToCenter<=width/2-margin;},
      laneCenter:(progress,laneIndex,direction=1)=>{
        if(!Number.isInteger(laneIndex)||laneIndex<0||laneIndex>=lanes)throw new RangeError("Lane index out of range");
        const q=atDistance(clamp(progress,0,1)*length),laneWidth=width/lanes;
        const lateral=(-width/2)+(laneIndex+.5)*laneWidth;
        const side=direction>=0?1:-1;
        return {...q,x:q.x+q.nx*lateral*side,y:q.y+q.ny*lateral*side,lateral:lateral*side};
      }});
  }
  function tangentContinuity(a,b,tolerance=.08){
    const dot=a.end.dx*b.start.dx+a.end.dy*b.start.dy;
    return dot>=1-tolerance;
  }
  function connectedPosition(a,b,tolerance=2){
    return Math.hypot(a.end.x-b.start.x,a.end.y-b.start.y)<=tolerance;
  }
  window.ChaosRoadNetwork=Object.freeze({createSegment,tangentContinuity,connectedPosition});
})();
