(() => {
  'use strict';

  const sheets = new WeakMap();
  const pointerSize = 7.6;

  function landRelief(x, z, terrain) {
    // Fine-scale undulations articulate shallow ground in the river valley.
    const a = x * 0.047 + Math.sin(z * 0.028) * 1.16;
    const b = z * 0.040 + Math.sin(x * 0.032 + z * 0.011) * 1.48;
    return terrain.ground(x,z) + 1.14 * Math.sin(a) + 0.95 * Math.cos(b)
      + 0.67 * Math.sin(a * 0.63 + b * 0.83) + 0.15 * Math.sin(a * 2.4 - b * 0.7);
  }

  function contours(ctx, width, height, fromPixel, scale, terrain, expanded) {
    const pitch = expanded ? 5 : 4.2;
    const nx = Math.ceil(width / pitch) + 1;
    const ny = Math.ceil(height / pitch) + 1;
    const samples = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const point = fromPixel(i * pitch, j * pitch);
        const value = landRelief(point.x, point.z, terrain);
        samples[j*nx+i] = value;
      }
    }
    // Index every fifth contour, using larger vertical intervals at map scale.
    const interval = expanded ? Math.max(1.3, 1.0 / scale) : Math.max(0.34,0.45 / scale);
    const paths = [new Path2D(),new Path2D()];
    const yLine = (u,v,level) => (level-u)/(v-u);
    for (let j = 0; j < ny-1; j++) {
      for (let i = 0; i < nx-1; i++) {
        const k = j*nx+i;
        const a=samples[k], b=samples[k+1], c=samples[k+nx+1], d=samples[k+nx];
        const first=Math.ceil(Math.min(a,b,c,d)/interval);
        const last=Math.floor(Math.max(a,b,c,d)/interval);
        const x = i*pitch, y = j*pitch;
        for (let index=first; index<=last; index++) {
          const level=index*interval;
          // Cells are small compared with a bend. Link crossings in clockwise order.
          const crossed=[];
          if ((a>level)!==(b>level)) crossed.push([x+pitch*yLine(a,b,level),y]);
          if ((b>level)!==(c>level)) crossed.push([x+pitch,y+pitch*yLine(b,c,level)]);
          if ((d>level)!==(c>level)) crossed.push([x+pitch*yLine(d,c,level),y+pitch]);
          if ((a>level)!==(d>level)) crossed.push([x,y+pitch*yLine(a,d,level)]);
          const path=paths[index%5===0?1:0];
          for (let m=0;m+1<crossed.length;m+=2) {
            path.moveTo(...crossed[m]);
            path.lineTo(...crossed[m+1]);
          }
        }
      }
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(153,166,111,.43)';
    ctx.lineWidth = .62;
    ctx.stroke(paths[0]);
    ctx.strokeStyle = 'rgba(182,185,126,.61)';
    ctx.lineWidth = .85;
    ctx.stroke(paths[1]);
  }

  function paintBase(width,height,dpr,cx,cz,scale,terrain,expanded) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width*dpr));
    canvas.height = Math.max(1, Math.round(height*dpr));
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const px=x=>(x-cx)*scale+width/2;
    const py=z=>(z-cz)*scale+height/2;
    const world=(x,y)=>({x:(x-width/2)/scale+cx,z:(y-height/2)/scale+cz});
    ctx.fillStyle='#24342d';
    ctx.fillRect(0,0,width,height);

    if(terrain.realCity) {
      const min=world(0,0),max=world(width,height),half=terrain.halfSize;
      const visible=b=>b.x0<=max.x&&b.x1>=min.x&&b.z0<=max.z&&b.z1>=min.z;
      function pathRing(path,points){
        path.moveTo(px(points[0]),py(points[1]));
        for(let i=2;i<points.length;i+=2)path.lineTo(px(points[i]),py(points[i+1]));
        path.closePath();
      }
      function polygons(features,color){
        const paths=new Path2D();
        for(const shape of features)if(visible(shape.b)){
          pathRing(paths,shape.p);
          for(const hole of shape.holes||[])pathRing(paths,hole);
        }
        ctx.fillStyle=color;ctx.fill(paths);
      }
      ctx.fillStyle='#172420';ctx.fillRect(0,0,width,height);
      ctx.fillStyle='#626954';ctx.fillRect(px(-half),py(-half),half*2*scale,half*2*scale);
      if(!terrain.ready)return canvas;
      polygons(terrain.parks,'#395340');
      if(terrain.hongKong)contours(ctx,width,height,world,scale,terrain,expanded);
      polygons(terrain.water,'#345f6c');
      polygons(terrain.buildings,expanded?'#b4af95':'#a6a289');
      const local=new Path2D(),arterials=new Path2D(),bridges=new Path2D();
      for(const s of terrain.segments){
        if(s.foot&&expanded)continue;
        if(Math.max(s.ax,s.bx)<min.x||Math.min(s.ax,s.bx)>max.x||Math.max(s.az,s.bz)<min.z||Math.min(s.az,s.bz)>max.z)continue;
        const primary=/motorway|trunk|primary|secondary|tertiary/.test(s.kind);
        if(expanded&&!primary&&!s.bridge)continue;
        const path=s.bridge?bridges:primary?arterials:local;
        path.moveTo(px(s.ax),py(s.az));path.lineTo(px(s.bx),py(s.bz));
      }
      ctx.lineJoin='round';ctx.lineCap='round';
      ctx.lineWidth=expanded?.8:2;ctx.strokeStyle='#868875';ctx.stroke(local);
      ctx.lineWidth=expanded?.8:3.1;ctx.strokeStyle='#d1be8a';ctx.stroke(arterials);
      ctx.lineWidth=expanded?1.3:2.6;ctx.strokeStyle='#f1d4a0';ctx.stroke(bridges);
      if(expanded){
        ctx.strokeStyle='#a7bba789';ctx.lineWidth=1;
        ctx.strokeRect(px(-half),py(-half),half*2*scale,half*2*scale);
        for(const poi of terrain.poi){
          const x=px(poi.x),z=py(poi.z);
          ctx.beginPath();ctx.arc(x,z,5.5,0,Math.PI*2);
          ctx.fillStyle='#23362c';ctx.fill();ctx.strokeStyle='#e4d1a1';ctx.stroke();
          ctx.fillStyle='#faf1da';ctx.font='8px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.fillText(String(poi.i+1),x,z+.3);
        }
      }
      return canvas;
    }

    // Soft relief tint sits beneath the elevation lines.
    const tile=7;
    const shade=document.createElement('canvas');
    shade.width=Math.ceil(width/tile);
    shade.height=Math.ceil(height/tile);
    const tint=shade.getContext('2d');
    const pixels=tint.createImageData(shade.width,shade.height);
    const step=tile/scale;
    for(let y=0;y<shade.height;y++) for(let x=0;x<shade.width;x++) {
      const p=world(x*tile,y*tile);
      const h=landRelief(p.x,p.z,terrain);
      const grad=(h-landRelief(p.x-step,p.z-step,terrain))/step;
      const soft=Math.sin(p.x*.007+p.z*.015)*2+Math.cos(p.z*.038)*1.4;
      const s=Math.max(-12,Math.min(20,grad*18))+soft;
      const i=4*(y*shade.width+x);
      pixels.data[i]=34+s;
      pixels.data[i+1]=49+s;
      pixels.data[i+2]=41+s*.65;
      pixels.data[i+3]=255;
    }
    tint.putImageData(pixels,0,0);
    ctx.drawImage(shade,0,0,width,height);

    contours(ctx,width,height,world,scale,terrain,expanded);

    // Grid is anchored to world coordinates and stays fixed as the map scrolls.
    const origin=world(0,0);
    const far=world(width,height);
    const grid=expanded?500:50;
    ctx.beginPath();
    for(let x=Math.ceil(origin.x/grid)*grid;x<=far.x;x+=grid){ctx.moveTo(px(x),0);ctx.lineTo(px(x),height);}
    for(let z=Math.ceil(origin.z/grid)*grid;z<=far.z;z+=grid){ctx.moveTo(0,py(z));ctx.lineTo(width,py(z));}
    ctx.lineWidth=.6;
    ctx.strokeStyle='rgba(192,210,181,.15)';
    ctx.stroke();

    const half=terrain.halfSize||820;
    const minZ=terrain.endless?origin.z-10/scale:Math.max(-half,origin.z-10/scale);
    const maxZ=terrain.endless?far.z+10/scale:Math.min(half,far.z+10/scale);
    const path=new Path2D();
    const eastBank=[], westBank=[];
    const zStep=Math.max(1.0,Math.min(expanded?8:3,2.0/scale));
    for(let z=minZ;z<=maxZ+zStep*.99;z+=zStep) {
      const zz=Math.min(z,maxZ);
      const river=terrain.riverX(zz);
      const radius=terrain.riverWidth(zz)*.5;
      eastBank.push([px(river+radius),py(zz)]);
      westBank.push([px(river-radius),py(zz)]);
      if(z===minZ) path.moveTo(px(terrain.roadX(zz)),py(zz));
      else path.lineTo(px(terrain.roadX(zz)),py(zz));
    }
    if (eastBank.length) {
      ctx.beginPath();
      eastBank.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));
      for(let i=westBank.length-1;i>=0;i--) ctx.lineTo(...westBank[i]);
      ctx.closePath();
      ctx.fillStyle='#406866';
      ctx.fill();
      ctx.strokeStyle='rgba(134,180,162,.74)';
      ctx.lineWidth=expanded?.7:1.1;
      ctx.stroke();
      ctx.strokeStyle='rgba(31,39,30,.85)';
      ctx.lineWidth=expanded?3.4:4;
      ctx.stroke(path);
      ctx.lineWidth=expanded?1.65:2.05;
      ctx.strokeStyle='#e3b87d';
      ctx.setLineDash(expanded?[4,2.7]:[4,3.6]);
      ctx.stroke(path);
      ctx.setLineDash([]);
    }

    const crossings=[...(terrain.bridges||[])];
    if(terrain.extraBridge){
      const interval=terrain.expansionBridgeStep;
      for(let z=Math.ceil(minZ/interval)*interval;z<=maxZ;z+=interval){
        const bridge=terrain.extraBridge(z);
        if(bridge)crossings.push(bridge);
      }
    }
    for(const bridge of crossings) {
      const y=py(bridge.z);
      if(y<-6 || y>height+6) continue;
      ctx.beginPath();
      ctx.moveTo(px(bridge.start),y);
      ctx.lineTo(px(bridge.end),y);
      ctx.lineWidth=expanded?3:4.2;
      ctx.strokeStyle='#283025';
      ctx.stroke();
      ctx.lineWidth=expanded?1.5:2.4;
      ctx.strokeStyle='#ffe0a2';
      ctx.stroke();
    }

    // Buildings share the same positions and orientation as their 3D meshes.
    for (const hut of terrain.huts||[]) {
      const x=px(hut.x), y=py(hut.z);
      if(x < -8 || x > width+8 || y < -8 || y > height+8) continue;
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(-(hut.rot||0));
      const size=Math.max(expanded?2.7:3.7,3.0*(hut.scale||1)*scale);
      ctx.fillStyle='#c2b797';
      ctx.strokeStyle='#324334';
      ctx.lineWidth=.9;
      ctx.fillRect(-size*.85,-size*.50,size*1.7,size);
      ctx.strokeRect(-size*.85,-size*.50,size*1.7,size);
      ctx.restore();
    }

    if(expanded&&!terrain.endless) {
      ctx.strokeStyle='rgba(187,205,172,.33)';
      ctx.lineWidth=.8;
      ctx.setLineDash([3,4]);
      ctx.strokeRect(px(-half),py(-half),2*half*scale,2*half*scale);
      ctx.setLineDash([]);
    }
    return canvas;
  }

  function drawTrailMap(canvas,state,expanded=false,terrain=window.Trail) {
    if (!canvas || !terrain) return;
    const width=canvas.clientWidth || 226, height=canvas.clientHeight || 115;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    const pixelW=Math.round(width*dpr), pixelH=Math.round(height*dpr);
    if(canvas.width!==pixelW) canvas.width=pixelW;
    if(canvas.height!==pixelH) canvas.height=pixelH;
    const x=Number.isFinite(state?.x)?state.x:0;
    const z=Number.isFinite(state?.z)?state.z:0;
    const angle=Number.isFinite(state?.heading)?state.heading:0;
    const half=terrain.halfSize||820;
    const scale=expanded?expandedScale(width,height,terrain):height/155;
    const margin=expanded?0:96;
    const remote=expanded&&terrain.endless&&(Math.abs(x)>half*.86||Math.abs(z)>half*.86);
    const cx=expanded?(remote?Math.round(x/half)*half:0):Math.round(x/(margin/scale))*(margin/scale);
    const cz=expanded?(remote?Math.round(z/half)*half:0):Math.round(z/(margin/scale))*(margin/scale);
    const key=[width,height,dpr,expanded,cx,cz,terrain.ready].join('|');
    let saved=sheets.get(canvas);
    if(!saved || saved.key!==key || saved.terrain!==terrain) {
      const base=paintBase(width+margin*2,height+margin*2,dpr,cx,cz,scale,terrain,expanded);
      saved={base,key,terrain,cx,cz};
      sheets.set(canvas,saved);
    }
    const dx=(x-saved.x)*scale,dz=(z-saved.z)*scale;
    const angular=Math.atan2(Math.sin(angle-saved.angle),Math.cos(angle-saved.angle));
    // Avoid compositing the cached terrain again when the marker hasn't moved
    // by even a fraction of a screen pixel.
    if(dx*dx+dz*dz<.04&&Math.abs(angular)<.018)return;
    saved.x=x;saved.z=z;saved.angle=angle;
    const ctx=canvas.getContext('2d');
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const offsetX=expanded?0:(x-cx)*scale;
    const offsetZ=expanded?0:(z-cz)*scale;
    ctx.drawImage(saved.base,-margin-offsetX,-margin-offsetZ,width+margin*2,height+margin*2);

    const mx=expanded?width/2+(x-cx)*scale:width/2;
    const my=expanded?height/2+(z-cz)*scale:height/2;
    const halo=ctx.createRadialGradient(mx,my,0,mx,my,14);
    halo.addColorStop(0,'rgba(213,253,118,.49)');
    halo.addColorStop(1,'rgba(213,253,118,0)');
    ctx.fillStyle=halo;
    ctx.fillRect(mx-14,my-14,28,28);
    ctx.save();
    ctx.translate(mx,my);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0,-pointerSize);
    ctx.lineTo(pointerSize*.66,pointerSize*.76);
    ctx.lineTo(0,pointerSize*.40);
    ctx.lineTo(-pointerSize*.66,pointerSize*.76);
    ctx.closePath();
    ctx.fillStyle='#e3ff8d';
    ctx.strokeStyle='#344332';
    ctx.lineWidth=1.3;
    ctx.fill(); ctx.stroke();
    ctx.restore();

    ctx.font='600 10px ui-monospace,monospace';
    ctx.textAlign='center';
    ctx.fillStyle='#e3ebd9';
    ctx.shadowColor='#25342c';
    ctx.shadowBlur=3;
    ctx.fillText('N',width-13,15);
    ctx.shadowBlur=0;
    if(expanded) {
      const bar=scale*500>=25?500:1000;
      const left=15, y=height-12, length=bar*scale;
      ctx.strokeStyle='#d4dfc7';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(left,y-4);ctx.lineTo(left,y);ctx.lineTo(left+length,y);ctx.lineTo(left+length,y-4);ctx.stroke();
      ctx.fillStyle='#d4dfc7';ctx.textAlign='left';ctx.fillText(bar+' m',left,y-7);
    }
  }

  function expandedScale(width,height,terrain){return .9*Math.min(width,height)/(2*terrain.halfSize);}
  window.trailPointFromMap=(canvas,clientX,clientY,terrain)=>{
    const rect=canvas.getBoundingClientRect();
    const scale=expandedScale(rect.width,rect.height,terrain);
    if(!scale)return null;
    const origin=sheets.get(canvas);
    return {x:(clientX-rect.left-rect.width/2)/scale+(origin?.cx||0),z:(clientY-rect.top-rect.height/2)/scale+(origin?.cz||0)};
  };
  window.drawTrailMap=drawTrailMap;
})();
