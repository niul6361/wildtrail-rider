/* Tropical river hamlet. The walls, fibre thatch and weathered timber use tiled
   procedural surface maps, shared by all buildings. Each building can be culled. */
(function () {
  'use strict';

  function rng(seed) {
    return function () {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function surfaceTexture(kind, T) {
    const side = 512;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const c = canvas.getContext('2d');
    const rand = rng({ timber: 57173, wall: 3266, thatch: 84322 }[kind]);
    function stroke(x, y, dx, dy, width, color, wobble) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + dx * .5 + wobble, y + dy * .5, x + dx, y + dy);
      c.stroke();
    }
    c.fillStyle = {timber:'#8e7254', wall:'#ae9064', thatch:'#9c804d'}[kind];
    c.fillRect(0, 0, side, side);
    if (kind === 'thatch') {
      for (let j = 0; j < 250; j++) {
        const x = rand() * side;
        const light = rand() > .46;
        c.fillStyle = light ? 'rgba(244,214,140,.075)' : 'rgba(45,40,24,.1)';
        c.fillRect(x, 0, 2 + 20 * rand(), side);
      }
      // Courses contain many different broken palm-leaf strips, with individual
      // cast lines beneath the weathered golden ends.
      const rows = 6, pitch = side / rows;
      for (let row = -1; row <= rows; row++) {
        for (let i = 0; i < 350; i++) {
          const x = rand() * (side + 16) - 8;
          const y = row * pitch - rand() * pitch * .42;
          const l = pitch * (.85 + rand() * .82), dx = rand() * 10 - 5;
          const k = 78 + Math.floor(rand() * 99);
          const tint = Math.floor(rand() * 13);
          stroke(x + 1, y + 2, dx, l, 2 + rand() * 2.6, 'rgba(45,35,20,.43)', 2);
          stroke(x, y, dx, l - rand() * 5, 1 + rand() * 2, 'rgb(' +
            (k + 23) + ',' + (k + tint) + ',' + (k - 34) + ')', 1);
          if (rand() > .58) stroke(x, y + l * .62, dx * .5, l * .29, .75,
            'rgba(247,219,159,.5)', 1);
        }
      }
    }
    if (kind === 'timber') {
      for (let j = 0; j < 1400; j++) {
        const x = rand() * side, y = rand() * (side * 1.7) - side * .7;
        const k = 52 + Math.floor(rand() * 113);
        stroke(x, y, rand() * 3 - 1.5, 12 + rand() * 450, .5 + rand() * 4.2,
          'rgba(' + (k + 25) + ',' + (k + 7) + ',' + (k - 17) + ',.48)', rand() * 6 - 3);
      }
      for (let j = 0; j < 11; j++) {
        const x = rand() * side, y = rand() * side, w = 1 + rand() * 3;
        for (let i = 4; i > 0; i--) {
          c.strokeStyle = 'rgba(55,38,26,' + (.12 + .05 * (4-i)) + ')';
          c.lineWidth = 1.4;
          c.beginPath();
          c.ellipse(x, y, w * i, w * (i + 2) * 3.4, -.04, 0, Math.PI * 2);
          c.stroke();
        }
      }
    }
    if (kind === 'wall') {
      // The diagonal basket-weave alternates which split cane passes on top.
      c.fillStyle = '#71593f';
      c.fillRect(0, 0, side, side);
      c.save();
      c.translate(side / 2, side / 2);
      c.rotate(Math.PI / 4);
      const s = 11.3;
      for (let j = -33; j < 34; j++) for (let i = -33; i < 34; i++) {
        const x = i*s, y = j*s, k = 146 + Math.floor(rand()*23);
        c.fillStyle = 'rgb('+(k+20)+','+k+','+(k-40)+')';
        const across = (i+j)%2 === 0;
        c.fillRect(x+(across?0:1), y+(across?1:0), s-(across?0:2), s-(across?2:0));
        const grad = across ? c.createLinearGradient(x,y,x,y+s) : c.createLinearGradient(x,y,x+s,y);
        grad.addColorStop(0,'rgba(42,37,25,.35)');
        grad.addColorStop(.27,'rgba(255,228,171,.25)');
        grad.addColorStop(.64,'rgba(231,201,141,.05)');
        grad.addColorStop(1,'rgba(55,43,24,.35)');
        c.fillStyle = grad;
        c.fillRect(x, y, s, s);
        c.fillStyle='rgba(69,55,37,.16)';
        if(across)c.fillRect(x,y+s*.64,s,.8); else c.fillRect(x+s*.64,y,.8,s);
      }
      c.restore();
    }
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  function materials(T) {
    const timber = surfaceTexture('timber',T), wall = surfaceTexture('wall',T), thatch = surfaceTexture('thatch',T);
    const fibre = (map, bump) => new T.MeshStandardMaterial({
      map, bumpMap:map, bumpScale:bump, side:T.DoubleSide, vertexColors:true, roughness:1
    });
    return {
      timber: fibre(timber, .025), wall: fibre(wall,.016), thatch:fibre(thatch,.046),
      detail:new T.MeshStandardMaterial({side:T.DoubleSide, vertexColors:true, roughness:.88}),
      lamp:new T.MeshStandardMaterial({side:T.DoubleSide, vertexColors:true,
        color:0xffbf60, emissive:0xff9737, emissiveIntensity:1.9, roughness:.45})
    };
  }
  const add = (a,b) => a.map((v,i)=>v+b[i]);
  const sub = (a,b) => a.map((v,i)=>v-b[i]);
  const mul = (a,k) => a.map(v=>v*k);
  const length = a => Math.hypot(a[0],a[1],a[2]);
  const unit = a => mul(a,1/Math.max(.00001,length(a)));
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const mix = (a,b,k) => add(a,mul(sub(b,a),k));
  const gray = k => [k,k,k];

  function builder(T, mats) {
    const batches = {};
    for (const key of Object.keys(mats)) batches[key] = {p:[], uv:[], c:[], ix:[]};
    function vertex(batch, p, uv, col) {
      batch.p.push(...p);
      batch.uv.push(...uv);
      batch.c.push(...col);
    }
    function tri(key, p, uv, col) {
      const b=batches[key], n=b.p.length/3;
      for(let i=0;i<3;i++)vertex(b,p[i],uv[i],col);
      b.ix.push(n,n+1,n+2);
    }
    function quad(key,p,w,h,col,uvs) {
      const b=batches[key], n=b.p.length/3;
      const uv=uvs||[[0,0],[w,0],[w,h],[0,h]];
      for(let i=0;i<4;i++)vertex(b,p[i],uv[i],col);
      b.ix.push(n,n+1,n+2,n,n+2,n+3);
    }
    function pole(a,b,r0,r1,col,key='timber',sides=7) {
      const axis = unit(sub(b,a)), ref = Math.abs(axis[1])>.88 ? [0,0,1] : [0,1,0];
      const u = unit(cross(axis,ref)), v = cross(u,axis), len=length(sub(a,b));
      const ring=(base,r,ang)=>add(base,add(mul(u,Math.cos(ang)*r),mul(v,Math.sin(ang)*r)));
      const ends=[];
      for(let j=0;j<sides;j++){
        const t=2*Math.PI*j/sides, t2=2*Math.PI*(j+1)/sides;
        const p0=ring(a,r0,t),p1=ring(a,r0,t2),p2=ring(b,r1,t2),p3=ring(b,r1,t);
        const ua=j/sides,ub=(j+1)/sides;
        quad(key,[p0,p3,p2,p1],1,1,col,[[ua,0],[ua,len*.62],[ub,len*.62],[ub,0]]);
        ends.push([p0,p1,p2,p3]);
      }
      for(const e of ends){
        tri(key,[a,e[0],e[1]],[[.5,.5],[0,0],[1,0]],col);
        tri(key,[b,e[2],e[3]],[[.5,.5],[0,0],[1,0]],col);
      }
    }
    function slab(x,y,z,dx,dy,dz,col,key='timber') {
      const x0=x-dx/2,x1=x+dx/2,y0=y-dy/2,y1=y+dy/2,z0=z-dz/2,z1=z+dz/2;
      const p=[ [x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],
        [x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1] ];
      const faces=[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]];
      faces.forEach((indices,i)=>{
        const pts=indices.map(n=>p[n]);
        const uv=pts.map(([a,b,c])=>i<2 ? (dx>dy?[b*.8,a*.6]:[a*.8,b*.6]) :
          i<4 ? (dy>dz?[c*.8,b*.6]:[b*.8,c*.6]) :
          (dx>dz?[c*.8,a*.6]:[a*.8,c*.6]));
        quad(key,pts,1,1,col,uv);
      });
    }
    function lathe(x,y,z,profile,col,key,sides=14) {
      for(let i=1;i<profile.length;i++){
        const p=profile[i-1],q=profile[i];
        const pt=(a,r,h)=>[x+Math.cos(a)*r,y+h,z+Math.sin(a)*r];
        for(let j=0;j<sides;j++) {
          const a=j*Math.PI*2/sides,b=(j+1)*Math.PI*2/sides;
          quad(key,[pt(a,p[1],p[0]),pt(a,q[1],q[0]),pt(b,q[1],q[0]),pt(b,p[1],p[0])],
            .12,.2,col);
        }
      }
    }
    function finish(group, shadow) {
      for(const k of Object.keys(batches)) {
        const b=batches[k];
        if(!b.ix.length)continue;
        const geom = new T.BufferGeometry();
        geom.setAttribute('position',new T.Float32BufferAttribute(b.p,3));
        geom.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
        geom.setAttribute('color',new T.Float32BufferAttribute(b.c,3));
        geom.setIndex(b.ix);
        geom.computeVertexNormals();
        geom.computeBoundingSphere();
        const mesh=new T.Mesh(geom,mats[k]);
        mesh.castShadow=shadow&&k!=='lamp'; mesh.receiveShadow=k!=='lamp';
        mesh.name='hut-'+k;
        group.add(mesh);
      }
    }
    return {tri,quad,pole,slab,lathe,finish};
  }

  function buildHut(T, mats, seed, quality) {
    const frame=new T.Group(), b=builder(T,mats), rand=rng(seed*19777+4435);
    const tint=(min,span)=>gray(min+span*rand());
    const wood=gray(.82), shadeWood=gray(.48), cane=gray(.91);
    const x=1.61+rand()*.42,z=2.12+rand()*.45;
    const floor=1.14+rand()*.34, eave=floor+2.15, top=eave+1.63+rand()*.38;
    const front=x+1.23;
    // Splayed and cross-braced stilts support a deck of separate planks.
    for(const xx of [-x,-.03,x,front-.13]) for(const zz of [-z+.1,z-.1]) {
      const lean=(rand()-.5)*.14;
      b.pole([xx+lean,-1.9,zz-lean],[xx,floor-.1,zz],.135,.116,tint(.52,.27));
    }
    for(const xx of [-x,x,front-.1]){
      b.pole([xx,floor-.15,-z-.12],[xx,floor-.15,z+.12],.136,.129,shadeWood);
      b.pole([xx,.05,-z],[xx,floor-.23,.01],.065,.077,shadeWood);
    }
    for(const zz of [-z-.035,z+.035]){
      b.pole([-x-.1,floor-.16,zz],[front+.05,floor-.16,zz],.14,.12,wood);
      b.pole([-x+.05,floor-.26,zz],[.04,-.16,zz],.075,.063,shadeWood);
      b.pole([.04,-.16,zz],[x-.01,floor-.26,zz],.064,.075,shadeWood);
    }
    const planks=Math.ceil(2*z/.225), pitch=2*z/planks;
    for(let i=0;i<planks;i++)b.slab((front-x)/2,floor+rand()*.018,-z+(i+.5)*pitch,
      front+x+.19+rand()*.055,.092,pitch-.013,tint(.59,.37));

    // Interior wall sections are separate, leaving a real doorway and a window.
    function wall(x0,z0,x1,z1,y0,y1,col) {
      const w=Math.hypot(x1-x0,z1-z0), h=y1-y0;
      b.quad('wall',[[x0,y0,z0],[x1,y0,z1],[x1,y1,z1],[x0,y1,z0]],w*.68,h*.68,col);
    }
    const bot=floor+.07, walltop=eave+.03, door=-z*.4, doorW=.79, win=z*.42, winW=.91;
    wall(-x,-z,-x,z,bot,walltop,cane);
    wall(-x,-z,x,-z,bot,walltop,tint(.80,.12));
    wall(-x,z,x,z,bot,walltop,tint(.81,.12));
    wall(x,-z,x,door-doorW/2,bot,walltop,cane);
    wall(x,door+doorW/2,x,win-winW/2,bot,walltop,cane);
    wall(x,win+winW/2,x,z,bot,walltop,cane);
    wall(x,door-doorW/2,x,door+doorW/2,bot+1.74,walltop,cane);
    wall(x,win-winW/2,x,win+winW/2,bot,bot+.88,cane);
    wall(x,win-winW/2,x,win+winW/2,bot+1.66,walltop,cane);
    b.slab(x-.63,bot+.85,door,.06,1.7,.91,gray(.065),'detail');
    b.slab(x-.37,bot+1.26,win,.035,.78,.95,gray(.07),'detail');
    for(const xx of [-x,x])for(const zz of [-z,z]){
      b.pole([xx,bot-.05,zz],[xx+.015,eave+.19,zz+.02],.103,.079,tint(.62,.2));
    }
    for(const zz of [-z,z]){
      b.pole([-x-.08,bot+.025,zz],[x+.02,bot+.025,zz],.069,.073,wood);
      b.pole([-x-.08,eave,zz],[x+.03,eave,zz],.084,.092,wood);
      for(let j=1;j<4;j++){
        const a=-x+2*x*j/4;
        b.pole([a,bot,zz],[a+.015,eave,zz],.031,.029,wood);
      }
    }
    for(const xx of [-x-.02,x+.02]){
      b.pole([xx,eave,-z-.13],[xx,eave,z+.13],.088,.081,wood);
    }
    for(const off of [-doorW/2,doorW/2])
      b.slab(x+.02,bot+.88,door+off,.092,1.83,.078,wood);
    b.slab(x+.03,bot+1.76,door,.092,.09,doorW+.15,wood);
    for(const off of [-winW/2,winW/2])
      b.slab(x+.025,bot+1.26,win+off,.092,.84,.066,wood);
    for(const yy of [.86,1.67])b.slab(x+.035,bot+yy,win,.104,.075,winW+.14,wood);
    for(let j=1;j<=4;j++){
      const zz=win-winW/2+winW*j/5;
      b.pole([x,bot+.91,zz],[x,bot+1.64,zz],.019,.018,cane);
    }
    // Small extended veranda, tapering stair boards and simple bamboo rails.
    for(const zz of [-z+.065,z-.065]){
      b.pole([front,floor-.05,zz],[front-.045,eave-.32,zz],.077,.061,wood);
      b.pole([x,floor+.77,zz],[front+.06,floor+.77,zz],.049,.046,wood);
    }
    for(const pair of [[-z,door-.60],[door+.60,z]]){
      b.pole([front,floor+.72,pair[0]],[front,floor+.72,pair[1]],.054,.052,wood);
      b.pole([front,floor+.32,pair[0]],[front,floor+.32,pair[1]],.033,.03,wood);
      b.pole([front,floor,pair[1]],[front,floor+.79,pair[1]],.054,.045,wood);
    }
    const nSteps=Math.ceil(floor/.225), run=nSteps*.255;
    for(const zz of [door-.46,door+.46])
      b.pole([front-.1,floor-.115,zz],[front+run+.07,-.09,zz],.073,.072,shadeWood);
    for(let j=1;j<=nSteps;j++){
      const xx=front+j*.255, yy=floor-j*(floor/nSteps);
      b.slab(xx,yy,door,.295,.08,1.09+.04*rand(),tint(.68,.27));
    }

    // Four hipped thatch panels with a softly bowed profile. Each course
    // finishes in irregular, tapered palm-leaf fringes visible at grazing angles.
    const rx=x+.72, rz=z+.82, ridge=z-.67;
    const edges=[
      [[rx,-rz],[rx,rz],[0,-ridge],[0,ridge]],
      [[-rx,rz],[-rx,-rz],[0,ridge],[0,-ridge]],
      [[rx,rz],[-rx,rz],[0,ridge],[0,ridge]],
      [[-rx,-rz],[rx,-rz],[0,-ridge],[0,-ridge]]
    ];
    function point(edge,u,v,raise) {
      const lo=mix(edge[0],edge[1],u),hi=mix(edge[2],edge[3],u);
      const yz=top+(eave-.32-top)*v-.17*Math.sin(Math.PI*v);
      const slight=.026*Math.sin(13*u+.6)*v+.018*Math.sin(23*u+1.4)*v;
      return [hi[0]*(1-v)+lo[0]*v,yz+raise+slight,
        hi[1]*(1-v)+lo[1]*v];
    }
    for(const edge of edges) {
      const width=length2(edge[0],edge[1]);
      const strips=Math.ceil(width/.46), tiers=6;
      for(let j=0;j<tiers;j++)for(let i=0;i<strips;i++){
        const a=i/strips, d=(i+1)/strips, v0=j/tiers,
          v1=(j+1)/tiers+.025;
        const col=tint(.78,.14);
        const p=[point(edge,a,v0,.015),point(edge,d,v0,.015),
          point(edge,d,v1,.065),point(edge,a,v1,.065)];
        const uv=[[a*width*.75,1-v0*2.3],[d*width*.75,1-v0*2.3],
          [d*width*.75,1-v1*2.3],[a*width*.75,1-v1*2.3]];
        b.quad('thatch',p,1,1,col,uv);
      }
      for(let j=1;j<=tiers;j++){
        const v=j/tiers, stripN=Math.ceil(width*(quality==='low'?5.7:8.9));
        for(let i=0;i<stripN;i++){
          const a=i/stripN,d=(i+.82+rand()*.35)/stripN,
            ext=.021+.038*rand()+(j===tiers?.015:0);
          const p0=point(edge,a,v-.04,.082),p1=point(edge,d,v-.04,.082);
          const q=point(edge,(a+d)/2+(rand()-.5)*.01,v+ext,.041);
          b.tri('thatch',[p0,p1,q],[[a*width,1],[d*width,1],[d*width,.82]],tint(.69,.37));
        }
      }
      const lo=point(edge,0,.998,-.02),hi=point(edge,1,.998,-.02);
      b.pole(lo,hi,.084,.077,shadeWood);
    }
    function length2(a,b){return Math.hypot(b[0]-a[0],b[1]-a[1]);}
    b.pole([0,top+.014,-ridge-.12],[0,top+.014,ridge+.12],.119,.105,tint(.8,.1),'thatch',10);
    for(const sign of [-1,1]){
      b.pole([-.06,eave+.22,sign*z],[0,top-.11,sign*ridge],.089,.078,wood);
      for(const xx of [-x,x])b.pole([xx,eave,sign*z],[0,top-.11,sign*ridge],.063,.061,wood);
    }

    const leanL=x+.28,leanR=front+.39,low=eave-.45,high=eave+.19;
    const leanPoint=(u,v,dy)=>[leanL+(leanR-leanL)*v,
      high+(low-high)*v+dy,-z-.29+(2*z+.58)*u];
    for(let row=0;row<3;row++)for(let i=0;i<14;i++) {
      const a=i/14,d=(i+1)/14,v0=row/3,v1=(row+1)/3+.036;
      b.quad('thatch',[leanPoint(a,v0,.01),leanPoint(d,v0,.01),leanPoint(d,v1,.04),leanPoint(a,v1,.04)],
        1,1,tint(.68,.16),[[a*3,1-v0],[d*3,1-v0],[d*3,1-v1],[a*3,1-v1]]);
    }
    for(let i=0;i<55;i++){
      const p=leanPoint((i+.5)/55,1.055+rand()*.045,-.04);
      b.tri('thatch',[leanPoint(i/55,.955,.047),leanPoint((i+1)/55,.955,.047),p],
        [[0,1],[.1,1],[.05,.45]],tint(.67,.25));
    }
    b.pole([front+.04,low-.015,-z-.24],[front+.04,low-.015,z+.24],.064,.064,wood);

    // Hanging glass hurricane lantern and hand-thrown earthenware water vessels.
    const lampX=front-.18,lampZ=door+.68,lampY=low-.48;
    const trim=[.125,.106,.075];
    b.pole([lampX,low+.06,lampZ],[lampX,lampY+.18,lampZ],.011,.011,trim,'detail');
    b.lathe(lampX,lampY,lampZ,[[0,.095],[.03,.104],[.07,.072],[.11,.056]],trim,'detail',9);
    b.lathe(lampX,lampY,lampZ,[[.08,.048],[.105,.069],[.19,.053],[.22,.047]],[.94,.82,.61],'lamp',10);
    b.lathe(lampX,lampY,lampZ,[[.204,.055],[.227,.091],[.245,.065],[.28,.027]],trim,'detail',9);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      b.pole([lampX+Math.cos(a)*.078,lampY+.046,lampZ+Math.sin(a)*.078],
        [lampX+Math.cos(a)*.069,lampY+.222,lampZ+Math.sin(a)*.069],.009,.009,trim,'detail',4);
    }
    function jar(xx,zz,s,col){
      const pot=[[0,.16],[.08,.22],[.27,.30],[.46,.29],[.58,.19],[.62,.155],
        [.66,.16],[.69,.177],[.715,.173],[.715,.135],[.675,.12],[.6,.12]];
      b.lathe(xx,floor+.06,zz,pot.map(p=>[p[0]*s,p[1]*s]),col,'detail');
      b.lathe(xx,floor+.06,zz,[[.6*s,.12*s],[.60*s,.001]],gray(.04),'detail');
    }
    jar(x+.41,z-.41,.9,[.31,.135,.072]);
    jar(x+.63,z-.91,.61,[.225,.115,.062]);
    // A small slatted bench nestled under the porch.
    for(const zz of [-z+.32,-z+.91])for(const xx of [x+.26,x+.58])
      b.pole([xx,bot,zz],[xx,bot+.36,zz],.041,.038,shadeWood);
    for(let j=0;j<3;j++)b.slab(x+.24+j*.145,bot+.37,-z+.6,.133,.046,.86,tint(.62,.2));
    b.finish(frame,true);

    // A few planks and four roof slopes retain each hut's silhouette at map scale.
    const far=new T.Group(), shell=builder(T,mats);
    shell.slab(0,(floor+eave)/2,0,x*2,eave-floor,z*2,gray(.78),'wall');
    for(const edge of edges){
      shell.quad('thatch',[point(edge,0,0,0),point(edge,1,0,0),
        point(edge,1,1,0),point(edge,0,1,0)],3,1.6,gray(.83));
    }
    shell.quad('thatch',[leanPoint(0,0,0),leanPoint(1,0,0),leanPoint(1,1,0),leanPoint(0,1,0)],
      2.2,1,gray(.79));
    shell.finish(far,false);
    return {near:frame,far};
  }

  function buildLanding(T, mats, trail, h, seed) {
    if(typeof trail.roadX!=='function'||typeof trail.roadWidth!=='function')return null;
    const rz=h.z+7+(seed%5), rx=trail.riverX(rz),half=trail.riverWidth(rz)*.5;
    const side=h.x<rx?-1:1, bx=rx+side*(half-.8);
    if(Math.abs(bx-h.x)>23||Math.abs(bx-trail.roadX(rz))<trail.roadWidth(rz)*.5+4)return null;
    const b=builder(T,mats), frame=new T.Group(), rand=rng(seed*299+17);
    const start=bx+side*2.8,end=bx-side*2.5, deck=.92;
    for(let j=0;j<3;j++)for(const zz of [-.82,.82]){
      const xx=start+(end-start)*j/2;
      b.pole([xx,-2.2,rz+zz],[xx,deck+(j===2?.35:.12),rz+zz],.095,.079,gray(.62+.1*rand()));
    }
    for(const zz of [-.7,.7])b.pole([start,deck-.12,rz+zz],[end,deck-.12,rz+zz],.11,.09,gray(.54));
    const n=22;
    for(let j=0;j<n;j++){
      const xx=start+(end-start)*(j+.5)/n;
      b.slab(xx,deck+rand()*.016,rz,.224,.074,1.9+.08*rand(),gray(.58+.27*rand()));
    }
    b.finish(frame,true);
    return frame;
  }

  window.makeVillage=function(scene, quality) {
    const T=window.THREE, trail=window.Trail, mats=materials(T), group=new T.Group();
    group.name='River hamlet';
    const sections=[];
    for(let i=0;i<trail.huts.length;i++){
      const h=trail.huts[i],hut=buildHut(T,mats,i+1,quality);
      const frame=new T.Group(), base=trail.ground(h.x,h.z);
      frame.add(hut.near,hut.far);
      frame.position.set(h.x,base,h.z);
      frame.rotation.y=h.rot||0;
      frame.scale.setScalar(h.scale||1);
      hut.far.visible=false;
      group.add(frame);
      sections.push({object:hut.near,far:hut.far,x:h.x,y:base,z:h.z});
      const landing=buildLanding(T,mats,trail,h,i);
      if(landing){ group.add(landing); sections.push({object:landing,x:h.x,y:base,z:h.z}); }
    }
    scene.add(group);
    const radius=quality==='low'?330:485;
    return {group,update:function(time,camera){
      const pos=camera.position,mode=camera.userData.explorationMode;
      const aerial=mode==='overview' || (mode==='free' && pos.y-trail.ground(pos.x,pos.z)>54);
      for(const section of sections){
        const dx=pos.x-section.x,dy=pos.y-section.y,dz=pos.z-section.z;
        const near=aerial ? dx*dx+dy*dy+dz*dz<110*110 : dx*dx+dz*dz<radius*radius;
        section.object.visible=near || (aerial && !section.far);
        if(section.far)section.far.visible=aerial && !near;
      }
    }};
  };
})();
