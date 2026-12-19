/* OpenStreetMap footprints and roads in metres over a measured elevation grid. */
(() => {
  'use strict';
  const halfSize=3500, cell=150, district=350;
  const definitions={
    taipei:{latitude:25.040,longitude:121.534,title:'台北市中心',points:[
      ['臺北車站',25.0478,121.5170],['西門紅樓',25.0420,121.5069],
      ['中正紀念堂',25.0346,121.5218],['大安森林公園',25.0328,121.5353],
      ['華山1914文化創意產業園區',25.0442,121.5293],['台北101',25.03397,121.56453],
      ['迪化街',25.0553,121.5101],['臺北市政府',25.0375,121.5637],
      ['北門',25.0478,121.5111],['古亭河濱公園',25.01918,121.5220]],start:[25.0340,121.5572]},
    hongkong:{latitude:22.292,longitude:114.165,title:'香港維多利亞港',points:[
      ['中環碼頭',22.2865,114.1604],['香港會議展覽中心',22.2821,114.1731],
      ['中銀大廈',22.2792,114.1616],['國際金融中心二期',22.28517,114.15946],
      ['尖沙咀鐘樓',22.29357,114.16917],['香港文化中心',22.2940,114.1700],
      ['西九文化區',22.3015,114.1567],['太平山山頂',22.2759,114.14545],
      ['星光大道',22.2934,114.1745]], start:[22.28061,114.16076]}
  };
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const key=(x,z)=>x+':'+z;
  function bounds(p){
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
    for(let i=0;i<p.length;i+=2){
      const x=p[i],z=p[i+1];
      x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z);
    }
    return {x0,z0,x1,z1};
  }
  function inside(x,z,p){
    let hit=false;
    for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
      if((p[i+1]>z)!==(p[j+1]>z)&&x<(p[j]-p[i])*(z-p[i+1])/(p[j+1]-p[i+1])+p[i])hit=!hit;
    }
    return hit;
  }
  function area(p){
    let value=0;
    for(let i=0,j=p.length-2;i<p.length;j=i,i+=2)value+=p[j]*p[i+1]-p[i]*p[j+1];
    return Math.abs(value*.5);
  }
  function spatialIndex(){
    const grid=new Map(),wide=[];
    return {
      add(item,b,padding=0){
        const x0=Math.floor((b.x0-padding)/cell),x1=Math.floor((b.x1+padding)/cell);
        const z0=Math.floor((b.z0-padding)/cell),z1=Math.floor((b.z1+padding)/cell);
        if((x1-x0+1)*(z1-z0+1)>60){wide.push(item);return;}
        for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
          const id=key(x,z);
          if(!grid.has(id))grid.set(id,[]);
          grid.get(id).push(item);
        }
      },
      get(x,z){const nearby=grid.get(key(Math.floor(x/cell),Math.floor(z/cell)))||[];return wide.length?[...nearby,...wide]:nearby;}
    };
  }

  function terrain(id){
    const cfg=definitions[id],hk=id==='hongkong';
    let bIndex,wIndex,pIndex,roadIndex,dem,ranges;
    const t={id,title:cfg.title,city:true,realCity:true,hongKong:hk,endless:false,halfSize,attribution:'© OpenStreetMap contributors',
      buildings:[],roads:[],water:[],parks:[],segments:[],districts:new Map(),poi:[],maxY:hk?760:650};
    function project(lat,lon){
      const [xScale,zScale]=ranges||[111319.491*Math.cos(cfg.latitude*Math.PI/180),110850];
      return [(lon-cfg.longitude)*xScale,(cfg.latitude-lat)*zScale];
    }
    function elevation(x,z){
      if(!dem)return 0;
      const a=clamp((x-dem.minX)/dem.stepX,0,dem.width-1.001),b=clamp((z-dem.minZ)/dem.stepZ,0,dem.height-1.001);
      const i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j, at=j*dem.width+i;
      const a0=dem.data[at],a1=dem.data[at+1],b0=dem.data[at+dem.width],b1=dem.data[at+dem.width+1];
      const value=u+v<1?a0*(1-u-v)+a1*u+b0*v:b1*(u+v-1)+a1*(1-v)+b0*(1-u);
      return Math.max(-4,value);
    }
    function findPolygon(index,x,z){
      if(!index)return null;
      for(const feature of index.get(x,z)){
        const b=feature.b;
        if(x>=b.x0&&x<=b.x1&&z>=b.z0&&z<=b.z1&&inside(x,z,feature.p)&&
          !feature.holes?.some(ring=>inside(x,z,ring)))return feature;
      }
      return null;
    }
    function snapSegment(s,x,z){
      const k=clamp(((x-s.ax)*s.dx+(z-s.az)*s.dz)/s.length2,0,1),px=s.ax+k*s.dx,pz=s.az+k*s.dz;
      return {k,x:px,z:pz,distance2:(px-x)**2+(pz-z)**2};
    }
    function deck(x,z){
      let best=null;
      for(const s of roadIndex?.get(x,z)||[]){
        if(!s.bridge)continue;
        const hit=snapSegment(s,x,z);
        if(hit.distance2<=(s.width*.5+.45)**2&&(best===null||hit.distance2<best.d)){
          best={d:hit.distance2,height:s.ay+(s.by-s.ay)*hit.k};
        }
      }
      return best;
    }
    function ground(x,z){
      const broad=elevation(x,z),lake=findPolygon(wIndex,x,z);
      return lake?Math.min(broad,lake.y-.24):broad;
    }
    function surface(x,z){const spanning=deck(x,z);return spanning?Math.max(ground(x,z),spanning.height):ground(x,z);}
    function nearestRoad(x,z,limit=120,walking=false){
      const sx0=Math.floor((x-limit)/cell),sx1=Math.floor((x+limit)/cell);
      const sz0=Math.floor((z-limit)/cell),sz1=Math.floor((z+limit)/cell);
      let best=null,dist=limit**2;
      for(let sz=sz0;sz<=sz1;sz++)for(let sx=sx0;sx<=sx1;sx++){
        for(const s of roadIndex?.get(sx*cell+1,sz*cell+1)||[]){
          if(s.tunnel||(!walking&&s.foot))continue;
          const hit=snapSegment(s,x,z);
          if(hit.distance2<dist&&!findPolygon(bIndex,hit.x,hit.z)&&(!findPolygon(wIndex,hit.x,hit.z)||s.bridge)){
            dist=hit.distance2;best={x:hit.x,z:hit.z,heading:Math.atan2(s.dx,-s.dz),road:s};
          }
        }
      }
      return best;
    }
    function districtAt(x,z){
      const id=key(Math.floor(x/district),Math.floor(z/district));
      let value=t.districts.get(id);
      if(!value){
        value={x:(Math.floor(x/district)+.5)*district,z:(Math.floor(z/district)+.5)*district,buildings:[],roads:[],parks:[]};
        t.districts.set(id,value);
      }
      return value;
    }
    function polygon(source,kind,levels){
      return source.flatMap((item,i)=>{
        const p=Array.isArray(item)?item:item.p;
        if(!p||p.length<6)return [];
        const b=bounds(p),a=area(p);
        if(a<2||!Number.isFinite(a))return [];
        const y0=Number.isFinite(levels?.[i])?levels[i]:item.y;
        const y=Number.isFinite(y0)?y0:hk&&kind==='water'&&a>130000?.12:
          Math.max(.08,Math.min(elevation(b.x0,b.z0),elevation(b.x1,b.z1),elevation((b.x0+b.x1)*.5,(b.z0+b.z1)*.5))+.08);
        return [{p,b,y,kind:item.kind||kind,name:item.name,holes:item.holes||[]}];
      });
    }
    function hydrate(raw){
      if(t.ready)return;
      if(!raw?.dem?.data||!raw.buildings?.length||!raw.roads?.length)throw Error(cfg.title+'地图数据不完整');
      const calibrated=raw.project||raw.projection||raw.origin||{};
      if(Number.isFinite(calibrated.lonScale)&&Number.isFinite(calibrated.latScale))
        ranges=[calibrated.lonScale,calibrated.latScale];
      if(Number.isFinite(calibrated.metresPerDegreeX)&&Number.isFinite(calibrated.metresPerDegreeZ))
        ranges=[calibrated.metresPerDegreeX,calibrated.metresPerDegreeZ];
      if(Number.isFinite(calibrated.scaleX)&&Number.isFinite(calibrated.scaleZ))
        ranges=[calibrated.scaleX,calibrated.scaleZ];
      dem=raw.dem;
      t.dem=dem;
      bIndex=spatialIndex();wIndex=spatialIndex();pIndex=spatialIndex();roadIndex=spatialIndex();
      t.water=polygon(raw.water||[],'water',raw.waterLevels);
      t.parks=polygon(raw.parks||[],'park');
      t.treePoints=raw.trees||[];
      t.streams=raw.waterLines||[];
      t.rail=raw.rail||[];
      for(const w of t.water)wIndex.add(w,w.b);
      for(const park of t.parks){
        pIndex.add(park,park.b);
        districtAt((park.b.x0+park.b.x1)/2,(park.b.z0+park.b.z1)/2).parks.push(park);
      }
      t.buildings=raw.buildings.flatMap((item,i)=>{
        const p=item.p;
        if(!p||p.length<6||!Number.isFinite(item.height)||item.height<=0)return [];
        const b=bounds(p),x=(b.x0+b.x1)/2,z=(b.z0+b.z1)/2;
        const building={...item,p,b,x,z,base:elevation(x,z),area:area(p),seed:i};
        building.tower=/台北101|臺北101|Taipei 101/i.test(item.name||'')&&building.height>100?'taipei101':
          /國際金融中心二期|Two International Finance/i.test(item.name||'')?'ifc':
          /中銀大廈|Bank of China Tower/i.test(item.name||'')&&building.height>150?'bank':
          /尖沙咀鐘樓|Former Kowloon.Canton Railway Clock Tower/i.test(item.name||'')&&building.height>20?'clock':'';
        if(id==='hongkong'&&item.name==='中銀大廈'&&Math.abs(x+350)<85&&Math.abs(z-1440)<85&&building.area>750){
          building.height=367.4;building.tower='bank';
        }
        if(building.tower&&item.architecturalHeight>building.height)building.height=item.architecturalHeight;
        if(building.area<1.25)return [];
        bIndex.add(building,b);
        districtAt(x,z).buildings.push(building);
        return [building];
      });
      t.roads=raw.roads;
      for(const road of t.roads){
        const p=road.p;if(!p||p.length<4)continue;
        const kind=road.kind||'residential',level=Number(road.level)||0;
        const foot=/footway|cycleway|steps|path|pedestrian|bridleway/.test(kind);
        const tunnel=road.tunnel===true||road.tunnel==='yes'||level<0;
        const bridge=road.bridge===true||road.bridge==='yes'||level>0;
        const width=clamp(Number(road.width)||4,1,40),last=p.length-2;
        const startGround=elevation(p[0],p[1]),endGround=elevation(p[last],p[last+1]);
        for(let j=0;j<p.length-2;j+=2){
          const dx=p[j+2]-p[j],dz=p[j+3]-p[j+1],length=Math.hypot(dx,dz);
          if(length<.12)continue;
          const pieces=Math.ceil(length/19);
          for(let i=0;i<pieces;i++){
            const s0=i/pieces,s1=(i+1)/pieces;
            const ax=p[j]+dx*s0,az=p[j+1]+dz*s0,bx=p[j]+dx*s1,bz=p[j+1]+dz*s1;
            const water=findPolygon(wIndex,(ax+bx)/2,(az+bz)/2);
            const raised=bridge||Boolean(water&&road.bridge);
            const over=Math.max(2.8,2.6*level);
            function height(x,z,step){
              const fraction=(j/2+step)/(p.length/2-1);
              const floatLevel=startGround+(endGround-startGround)*fraction;
              if(!raised)return ground(x,z)+.1;
              return Math.max(ground(x,z),floatLevel+(water?over:over*Math.sin(Math.PI*fraction)))+.18;
            }
            const s={ax,az,bx,bz,dx:bx-ax,dz:bz-az,length2:(bx-ax)**2+(bz-az)**2,
              ay:height(ax,az,s0),by:height(bx,bz,s1),width,foot,bridge:raised,tunnel,kind,name:road.name};
            if(!tunnel){
              t.segments.push(s);
              roadIndex.add(s,{x0:Math.min(ax,bx),x1:Math.max(ax,bx),z0:Math.min(az,bz),z1:Math.max(az,bz)},width*.55+1);
              districtAt((ax+bx)/2,(az+bz)/2).roads.push(s);
            }
          }
        }
      }
      t.poi=cfg.points.map(([name,lat,lon],i)=>{
        const [x,z]=project(lat,lon);
        const landing=nearestRoad(x,z,220,true);
        return {name,lat,lon,x,z,landing,i};
      });
      const [x,z]=project(...cfg.start);
      t.spawn=nearestRoad(x,z,315)||nearestRoad(0,0,250,true)||{x,z,heading:0};
      const look=t.poi.find(p=>p.name===(hk?'中銀大廈':'台北101'));
      if(look&&t.spawn){
        const aim=Math.atan2(look.x-t.spawn.x,-(look.z-t.spawn.z));
        if(Math.cos(aim-t.spawn.heading)<0)t.spawn.heading+=Math.PI;
      }
      t.source=raw.source||raw.metadata||{};
      t.ready=true;
    }
    function region(x,z){
      if(findPolygon(wIndex,x,z))return hk?'維多利亞港':'河道';
      let close=null,d=590**2;
      for(const poi of t.poi){
        const next=(poi.x-x)**2+(poi.z-z)**2;
        if(next<d){close=poi;d=next;}
      }
      if(close)return close.name+'附近';
      const park=findPolygon(pIndex,x,z);
      return park?.name||cfg.title;
    }
    return Object.assign(t,{hydrate,project,region,surface,ground,elevation,nearestRoad,
      bounds(x,z){return Math.abs(x)<=halfSize&&Math.abs(z)<=halfSize;},
      roadX(){return t.spawn?.x||0;},
      roofAt(x,z){
        let y=0;
        for(const b of bIndex?.get(x,z)||[]){
          if(x<b.b.x0||x>b.b.x1||z<b.b.z0||z>b.b.z1||!inside(x,z,b.p))continue;
          if(!b.parts){y=Math.max(y,b.base+b.height);continue;}
          for(const part of b.parts)if(inside(x,z,part.p))y=Math.max(y,b.base+part.height);
        }
        return y;
      },
      waterAt(x,z){return findPolygon(wIndex,x,z);},
      parkAt(x,z){return findPolygon(pIndex,x,z);},
      buildingAt(x,z){return findPolygon(bIndex,x,z);},
      blocked(x,z){
        if(Math.abs(x)>halfSize-3||Math.abs(z)>halfSize-3)return true;
        if(findPolygon(bIndex,x,z))return true;
        return Boolean(findPolygon(wIndex,x,z)&&!deck(x,z));
      }});
  }
  window.CityTrail=terrain('taipei');
  window.HongKongTrail=terrain('hongkong');
  window.prepareRealCity=(terrain)=>{
    if(!terrain?.realCity)return;
    terrain.hydrate(window.WildtrailGeo?.[terrain.id]);
  };
})();

/* Fixed, spatially batched city geometry. No districts exist outside the surveys. */
window.makeCity = function makeCity(scene, quality, terrain) {
  'use strict';
  const T=window.THREE, high=quality==='high', loader=new T.TextureLoader();
  const root=new T.Group();
  const textures=new Set(),materials=new Set(),geometries=new Set();
  const half=terrain.halfSize, span=2*half, tiles=[];
  scene.add(root);
  function texture(path, repeat=false, data=false) {
    const tex=loader.load('assets/'+path);
    if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping;
    if(!data)tex.colorSpace=T.SRGBColorSpace;
    tex.anisotropy=high?8:4;
    textures.add(tex);
    return tex;
  }
  function material(definition){
    const mat=new T.MeshStandardMaterial(definition);
    materials.add(mat);
    return mat;
  }
  function add(g,mat,parent=root,shadow=false){
    geometries.add(g);
    const mesh=new T.Mesh(g,mat);
    mesh.receiveShadow=true;
    mesh.castShadow=shadow;
    parent.add(mesh);
    return mesh;
  }
  function buffer(){
    const xyz=[],normal=[],uv=[],rgb=[];
    return {
      triangle(a,b,c,n,col,au,bu,cu){
        xyz.push(...a,...b,...c);normal.push(...n,...n,...n);
        uv.push(...au,...bu,...cu);rgb.push(col.r,col.g,col.b,col.r,col.g,col.b,col.r,col.g,col.b);
      },
      quad(a,b,c,d,n,col,u=1,v=1){
        this.triangle(a,b,c,n,col,[0,0],[u,0],[u,v]);
        this.triangle(a,c,d,n,col,[0,0],[u,v],[0,v]);
      },
      geometry(){
        if(!xyz.length)return null;
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
        g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
        g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
        return g;
      }
    };
  }
  function mesh(batch,mat,parent,shadow){
    const g=batch.geometry();
    return g?add(g,mat,parent,shadow):null;
  }
  const aerial=window.makeAerialTiles?.(terrain,quality,texture);
  const satellite=aerial?.overview||texture('satellite-'+terrain.id+'.webp');
  const sky=texture('cloud-sky.webp');
  sky.mapping=T.EquirectangularReflectionMapping;
  const asphalt=texture('photo-asphalt.webp',true);
  const asphaltN=texture('photo-asphalt-normal.webp',true,true);
  const roofTex=texture('photo-stucco.webp',true);
  const roofNormal=texture('photo-stucco-normal.webp',true,true);
  function makeGroundGeometry(x0,z0,tileWidth,columns,rows) {
    const geo=new T.PlaneGeometry(tileWidth,tileWidth,columns,rows);
    geo.rotateX(-Math.PI/2);
    geo.translate(x0+tileWidth*.5,0,z0+tileWidth*.5);
    const position=geo.attributes.position,uv=geo.attributes.uv;
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),z=position.getZ(i);
      position.setY(i,terrain.ground(x,z)-.095);
      uv.setXY(i,(x+half)/span,(half-z)/span);
    }
    return geo;
  }
  const groundMat=material({color:0xf8f8ee,map:satellite,roughness:1});
  groundMat.onBeforeCompile=(shader)=>{
    shader.uniforms.floorDetail={value:asphalt};
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 where;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nwhere = position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 where; uniform sampler2D floorDetail;')
      .replace('#include <map_fragment>',`#include <map_fragment>
        float relief = texture2D(floorDetail, where.xz * .21).r;
        float closeDetail=1.-smoothstep(22.,190.,distance(cameraPosition,where));
        diffuseColor.rgb *= mix(1., .72 + relief * .55, closeDetail);`);
  };
  const ground=makeGroundGeometry(-half,-half,span,terrain.dem.width-1,terrain.dem.height-1);
  ground.computeVertexNormals();
  add(ground,groundMat);

  if(aerial){
    const segments=(terrain.dem.width-1)/aerial.count;
    const count=aerial.count;
    const normal=ground.attributes.normal;
    for(let row=0;row<count;row++)for(let col=0;col<count;col++){
      const cell=aerial.createCell(row,col);
      if(!cell)continue;
      const g=makeGroundGeometry(cell.x,cell.z,aerial.width,segments,segments);
      const n=g.attributes.normal;
      for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){
        const dest=j*(segments+1)+i;
        const src=(row*segments+j)*terrain.dem.width+col*segments+i;
        n.setXYZ(dest,normal.getX(src),normal.getY(src),normal.getZ(src));
      }
      const m=material({
        color:0xf8f8ee,map:satellite,roughness:1,
        polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
      });
      aerial.material(m,cell,asphalt);
      cell.mesh=add(g,m);
      cell.mesh.visible=false;
    }
  }

  function windowTile(glass){
    const canvas=document.createElement('canvas');
    canvas.width=128;canvas.height=128;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=glass?'#96a9ab':'#d2cec2';
    ctx.fillRect(0,0,128,128);
    ctx.fillStyle=glass?'#bac8c8':'#e3dfd4';
    ctx.fillRect(0,14,128,7);ctx.fillRect(1,0,5,128);
    const light=ctx.createLinearGradient(0,19,0,105);
    light.addColorStop(0,glass?'#527f92':'#52666d');
    light.addColorStop(.45,glass?'#92afbb':'#64797e');
    light.addColorStop(1,glass?'#4a6774':'#354950');
    ctx.fillStyle='#777e7b';ctx.fillRect(glass?6:21,glass?20:34,glass?117:87,glass?106:70);
    ctx.fillStyle=light;ctx.fillRect(glass?9:25,glass?23:39,glass?109:78,glass?99:59);
    ctx.fillStyle=glass?'#a9babd':'#9d9e91';
    ctx.fillRect(glass?63:62,22,4,glass?100:78);
    ctx.fillRect(glass?9:24,76,glass?108:79,3);
    ctx.fillStyle='#eeeeea28';ctx.fillRect(glass?12:28,44,glass?106:74,14);
    ctx.fillStyle='#282a2b44';ctx.fillRect(0,109,128,5);
    const tex=new T.CanvasTexture(canvas);
    tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;
    textures.add(tex);
    return tex;
  }
  const dwelling=material({map:windowTile(false),vertexColors:true,roughness:.86,side:T.DoubleSide});
  const glass=material({map:windowTile(true),vertexColors:true,roughness:.48,metalness:.20,envMap:sky,envMapIntensity:.48,side:T.DoubleSide});
  const roofMat=material({map:roofTex,normalMap:roofNormal,normalScale:new T.Vector2(.4,.4),vertexColors:true,roughness:.92,side:T.DoubleSide});
  const spireMat=material({color:0x8b999b,metalness:.58,roughness:.35,envMap:sky});
  const lining=material({map:asphalt,normalMap:asphaltN,normalScale:new T.Vector2(.4,.4),vertexColors:true,roughness:.97,side:T.DoubleSide});
  const markings=material({vertexColors:true,roughness:.92,side:T.DoubleSide});
  const facadeDark=new T.Color(0x758c96), concrete=new T.Color(0xc6c9c3);
  const greyRoof=new T.Color(0x8d8c84), ceramic=new T.Color(0x815f50);
  const street=new T.Color(0x88878a), arterial=new T.Color(0x7a7b7b), sidewalk=new T.Color(0xbdb7a8);
  const stripe=new T.Color(0xd6d7c6), yellow=new T.Color(0xe7b052), pale=new T.Color(0xb0ada7);
  const up=[0,1,0];
  function ring(p) {
    const result=[];
    for(let i=0;i<p.length;i+=2){
      if(i&&p[i]===p[i-2]&&p[i+1]===p[i-1])continue;
      result.push(new T.Vector2(p[i],p[i+1]));
    }
    if(result.length>3&&result[0].equals(result[result.length-1]))result.pop();
    return result;
  }
  function triangulate(p,holes=[]){
    const outline=ring(p),interiors=holes.map(ring).filter(r=>r.length>=3);
    if(outline.length<3)return {pts:[],faces:[]};
    return {faces:T.ShapeUtils.triangulateShape(outline,interiors),pts:outline.concat(...interiors)};
  }
  function horizontal(batch,points,faces,y,color,scale=4){
    for(const face of faces){
      const [a,b,c]=face.map(i=>points[i]);
      batch.triangle([a.x,y,a.y],[c.x,y,c.y],[b.x,y,b.y],up,color,[a.x/scale,a.y/scale],[c.x/scale,c.y/scale],[b.x/scale,b.y/scale]);
    }
  }
  const rippleUniforms={clock:{value:0},clouds:{value:sky},deep:{value:new T.Color(terrain.hongKong?0x204957:0x476e62)}};
  const waterSurface=new T.ShaderMaterial({
    uniforms:rippleUniforms,side:T.DoubleSide,
    vertexShader:`
      varying vec3 wp;
      void main(){wp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec3 wp;
      uniform float clock; uniform sampler2D clouds; uniform vec3 deep;
      vec2 skyuv(vec3 d){return vec2(atan(d.z,d.x)*.159155+.5,asin(clamp(d.y,-1.,1.))*.31831+.5);}
      void main(){
        vec3 v=normalize(cameraPosition-wp);vec2 q=wp.xz;
        float fade=1.-smoothstep(110.,1900.,distance(cameraPosition,wp));
        float a=dot(q,vec2(.62,.27))-clock*1.92,b=dot(q,vec2(-.25,.83))+clock*1.37, c=dot(q,vec2(2.46,1.86))-clock*3.6;
        vec3 n=normalize(vec3((cos(a)*.087+cos(b)*.041+sin(c)*.032)*fade,1.,(cos(a)*.033+cos(b)*.105+cos(c)*.031)*fade));
        vec3 r=reflect(-v,n);vec3 cloud=texture2D(clouds,skyuv(r)).rgb;
        float f=pow(1.-max(0.,dot(n,v)),4.);
        vec3 sun=normalize(vec3(-.38,.62,-.68));
        float s=pow(max(0.,dot(sun,r)),36.)*.45+pow(max(0.,dot(sun,r)),130.)*.65;
        vec3 rgb=mix(deep,cloud*.59,.19+f*.53)+vec3(1.,.87,.62)*s;
        gl_FragColor=vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }
    `
  });
  materials.add(waterSurface);
  const waterBatch=buffer();
  const railBatch=buffer();
  for(const [lines,output,isWater] of [[terrain.rail,railBatch,false],[terrain.streams,waterBatch,true]]){
    for(const line of lines){
      if(line.tunnel||line.level<0)continue;
      const p=line.p, width=line.width||2.8;
      for(let i=0;i<p.length-2;i+=2){
        const ax=p[i],az=p[i+1],bx=p[i+2],bz=p[i+3],dx=bx-ax,dz=bz-az;
        const length2=dx*dx+dz*dz;
        if(length2<.04)continue;
        const ay=terrain.ground(ax,az),by=terrain.ground(bx,bz);
        const s={ax,az,bx,bz,dx,dz,ay,by,length2};
        if(isWater){
          const m=width*.5;
          ribbon(output,s,0,1,-m,m,pale,.12);
        }else{
          ribbon(output,s,0,1,-.98,-.87,pale,.16);
          ribbon(output,s,0,1,.87,.98,pale,.16);
        }
      }
    }
  }
  mesh(railBatch,markings,root);
  for(const w of terrain.water){
    const {pts,faces}=triangulate(w.p,w.holes);
    horizontal(waterBatch,pts,faces,w.y+.028,pale);
  }
  mesh(waterBatch,waterSurface,root);
  const paint=new T.Color(),roofColor=new T.Color();
  const photographLayers=new Map();

  // Only georeferenced photographs of surveyed structures are projected.
  const catalog=window.WildtrailPhotoCatalog?.[terrain.id]||[];
  const photos=new Map();
  for(const photo of catalog){
    if(photo.kind!=='facade')continue;
    const [x,z]=terrain.project(photo.lat,photo.lon);
    let best=null,closest=28**2;
    for(const building of terrain.buildings){
      if(building.height<3||building.height>56||building.area<30)continue;
      const delta=(building.x-x)**2+(building.z-z)**2;
      const b=building.b;
      const inBounds=x>=b.x0&&x<=b.x1&&z>=b.z0&&z<=b.z1;
      const distance=inBounds?delta*.05:delta;
      if(distance<closest){best=building;closest=distance;}
    }
    if(best&&!photos.has(best)){photos.set(best,photo);}
  }
  function photoMaterial(photo){
    if(!photographLayers.has(photo)){
      photographLayers.set(photo,material({map:texture(photo.file.replace(/^assets\//,'')),color:0xf5f4ed,roughness:.9,side:T.DoubleSide}));
      const map=photographLayers.get(photo).map;
      if(photo.crop){
        const [x,y,w,h]=photo.crop;
        map.offset.set(x,1-y-h);
        map.repeat.set(w,h);
      }
    }
    return photographLayers.get(photo);
  }
  function edgeNormal(a,b) {
    const dx=b.x-a.x,dz=b.y-a.y,m=Math.hypot(dx,dz)||1;
    return [-dz/m,0,dx/m];
  }
  function section(base,b,c,k,y){
    return base.map(p=>[b.x+(p.x-b.x)*k,y,b.z+(p.y-b.z)*k+c]);
  }
  function towerBands(b,out,facade,cap){
    const y=b.base,h=b.height,shape=b.tower;
    const sequence=shape==='taipei101'&&b.height===386?[[0,1],[.173,.81],
      ...Array.from({length:8},(_,i)=>[[.174+i*.102,.81],[.269+i*.102,1],[.275+i*.102,.96]]).flat(),[1,.81]]:
      shape==='taipei101'?[[0,1],[.13,.75],[.16,.68],
      ...Array.from({length:8},(_,i)=>[[.16+i*.083,.68],[.237+i*.083,.91],[.243+i*.083,.86]]).flat(),[.84,.64],[.90,.59],[.905,.21],[.957,.15],[1,.025]]:
      shape==='bank'?[[0,1],[.46,1],[.65,.67],[.79,.48],[.86,.25],[.9,.19],[1,.025]]:
      shape==='clock'?[[0,1],[.1,.91],[.77,.77],[.805,1],[.86,.89],[.96,.28],[1,.09]]:
      [[0,1],[.78,.94],[.91,.84],[.985,.65],[1,.47]];
    for(let row=0;row<sequence.length-1;row++){
      const [f,k]=sequence[row], [g,l]=sequence[row+1];
      const slide=shape==='bank'?Math.max(0,f-.48)*28:0;
      const nextSlide=shape==='bank'?Math.max(0,g-.48)*28:0;
      const lower=section(out,b,slide,k,y+h*f), upper=section(out,b,nextSlide,l,y+h*g);
      for(let i=0;i<out.length;i++){
        const j=(i+1)%out.length, width=out[i].distanceTo(out[j])*k;
        const stone=shape==='clock'||(g-f<.01);
        const target=stone?cap:facade;
        target.quad(lower[i],lower[j],upper[j],upper[i],edgeNormal(out[i],out[j]),
          stone?(shape==='clock'?ceramic:concrete):facadeDark,Math.max(1,width/2.6),Math.max(.25,h*(g-f)/3.8));
      }
    }
    const [f,k]=sequence[sequence.length-1];
    const crown=section(out,b,shape==='bank'?14.56:0,k,y+h*f).map(p=>new T.Vector2(p[0],p[2]));
    horizontal(cap,crown,T.ShapeUtils.triangulateShape(crown,[]),b.base+h,concrete);
  }
  function drawMappedParts(b,batches,group) {
    for(const part of b.parts){
      const vertices=ring(part.p);
      if(vertices.length<3)continue;
      const xs=vertices.map(v=>v.x),zs=vertices.map(v=>v.y);
      const x=(Math.min(...xs)+Math.max(...xs))*.5,z=(Math.min(...zs)+Math.max(...zs))*.5;
      const roofHeight=Number(part.roofHeight)||0;
      const gradient=part.roofShape==='skillion'&&roofHeight>0;
      const peak=part.roofShape==='pyramidal';
      if(b.tower==='taipei101'&&part.height===386){
        const main={...b,x,z,base:b.base,height:part.height};
        towerBands(main,vertices,batches.glass,batches.roof);
        continue;
      }
      if(!gradient&&!peak){
        parcel({...part,base:b.base,x,z,seed:b.seed},batches,group);
        continue;
      }
      const maxRise=peak?(roofHeight||part.height-part.minHeight):roofHeight;
      const floor=b.base+Math.max(part.minHeight||0,part.height-maxRise);
      const bottom=b.base+(part.minHeight||0),ceil=b.base+part.height;
      const angle=(Number(part.roofDirection)||0)*Math.PI/180;
      const dots=vertices.map(v=>v.x*Math.sin(angle)-v.y*Math.cos(angle));
      const max=Math.max(...dots),min=Math.min(...dots);
      const heights=vertices.map((_,i)=>gradient?ceil-maxRise*(dots[i]-min)/Math.max(.1,max-min):floor);
      const hue=new T.Color(part.roofColor==='blue'?0x203967:gradient?0x7692a0:0x9c9a8b);
      const batch=gradient?batches.glass:batches.roof;
      for(let i=0;i<vertices.length;i++){
        const j=(i+1)%vertices.length,a=vertices[i],c=vertices[j];
        const ax=[a.x,heights[i],a.y],cx=[c.x,heights[j],c.y];
        const n=edgeNormal(a,c);
        batch.quad([a.x,bottom,a.y],[c.x,bottom,c.y],cx,ax,n,hue,a.distanceTo(c)/2.4,(floor-bottom)/3.2);
        if(peak)batch.triangle(ax,cx,[x,ceil,z],n,hue,[0,0],[1,0],[.5,1]);
      }
      if(gradient){
        const triangles=T.ShapeUtils.triangulateShape(vertices,[]);
        for(const [i,j,k] of triangles){
          const a=vertices[i],c=vertices[j],d=vertices[k];
          batch.triangle([a.x,heights[i],a.y],[c.x,heights[j],c.y],[d.x,heights[k],d.y],up,hue,[a.x*.3,a.y*.3],[c.x*.3,c.y*.3],[d.x*.3,d.y*.3]);
        }
      }
    }
    if(b.spire){
      const foot=b.base+b.spire.base,height=b.height-b.spire.base;
      const antenna=new T.CylinderGeometry(.48,2.7,height,8);
      antenna.translate(b.spire.x,foot+height*.5,b.spire.z);
      add(antenna,spireMat,group,true);
    }
  }
  function parcel(b,batches,group){
    if(b.parts){drawMappedParts(b,batches,group);return;}
    const outline=ring(b.p);
    if(outline.length<3)return;
    const holes=(b.holes||[]).map(ring).filter(r=>r.length>=3);
    const faces=T.ShapeUtils.triangulateShape(outline,holes);
    if(!faces.length)return;
    const tall=b.height>=35||b.kind==='office'||b.tower&&b.tower!=='clock';
    const walls=tall?batches.glass:batches.walls;
    if(b.tower){towerBands(b,outline,walls,batches.roof);return;}
    const levels=Number(b.minHeight)||0;
    const top=b.base+b.height, base=levels?b.base+Math.min(levels,b.height*.88):b.base;
    const points=outline.concat(...holes);
    const temple=/temple|shrine|religious/.test(b.kind);
    const masonry=/shed|garage|hut|industrial|warehouse|roof|service/.test(b.kind);
    paint.copy(tall?concrete:temple?ceramic:concrete).multiplyScalar(.67+((b.seed*97)%71)/156);
    roofColor.copy(temple?ceramic:greyRoof).multiplyScalar(.73+((b.seed*31)%67)/165);
    horizontal(batches.roof,points,faces,top,roofColor);
    const photo=photos.get(b);
    let photoFace=-1;
    if(photo){
      let length=0;
      for(let i=0;i<outline.length;i++){
        const next=outline[i].distanceTo(outline[(i+1)%outline.length]);
        if(next>length){length=next;photoFace=i;}
      }
    }
    for(const boundary of [outline,...holes]){
      for(let i=0;i<boundary.length;i++){
        const a=boundary[i],b=boundary[(i+1)%boundary.length],length=a.distanceTo(b);
        if(length<.08)continue;
        const n=edgeNormal(a,b);
        const ba=levels?base:Math.min(base,terrain.elevation(a.x,a.y))-.27;
        const bb=levels?base:Math.min(base,terrain.elevation(b.x,b.y))-.27;
        const points=[[a.x,ba,a.y],[b.x,bb,b.y],[b.x,top,b.y],[a.x,top,a.y]];
        if(boundary===outline&&i===photoFace){
          const panel=buffer();
          panel.quad(...points,n,concrete);
          mesh(panel,photoMaterial(photo),group,true);
        }else{
          const target=masonry||temple?batches.roof:walls;
          target.quad(...points,n,paint,Math.max(1,Math.round(length/(tall?2.9:3.8))),Math.max(1,Math.round((top-base)/3.25)));
        }
      }
    }
  }
  function ribbon(batch,s,start,end,from,to,col,rise=0,meters=4){
    const l=Math.sqrt(s.length2),nx=-s.dz/l,nz=s.dx/l;
    function point(t,offset){
      const x=s.ax+s.dx*t+nx*offset,z=s.az+s.dz*t+nz*offset;
      const base=s.bridge===false?terrain.ground(x,z)+.11:s.ay+(s.by-s.ay)*t;
      return [x,base+rise,z];
    }
    batch.quad(point(start,to),point(end,to),point(end,from),point(start,from),up,col,l*(end-start)/meters,(to-from)/meters);
  }
  function streetSection(s,batches) {
    const w=s.width*.5,len=Math.sqrt(s.length2);
    const traffic=!s.foot,main=/primary|secondary|trunk|motorway|tertiary/.test(s.kind);
    const plaza=/pedestrian/.test(s.kind);
    const steps=Math.ceil(len/7.5);
    for(let step=0;step<steps;step++){
      ribbon(batches.asphalt,s,step/steps,(step+1)/steps,-w,w,traffic?(main?arterial:street):sidewalk,.06);
    }
    if(s.bridge){
      ribbon(batches.lines,s,0,1,-w-.12,-w+.08,pale,.62);
      ribbon(batches.lines,s,0,1,w-.08,w+.12,pale,.62);
    }
    if(traffic&&w>=3){
      for(const side of [-1,1]){
        if(main)ribbon(batches.asphalt,s,0,1,side*w-.28,side*w+.32,sidewalk,.12);
        if(main&&w>4.5)ribbon(batches.lines,s,0,1,side*(w-.42)-.058,side*(w-.42)+.058,stripe,.085);
      }
      const phase=((s.ax+s.az)*.31%5+5)%5;
      for(let a=-phase;a<len;a+=6){
        const start=Math.max(0,a),end=Math.min(len,a+2.75);
        if(end-start>.12)ribbon(batches.lines,s,start/len,end/len,-.065,.065,terrain.hongKong?yellow:stripe,.091);
      }
    }
    if(plaza&&w>2.2){
      ribbon(batches.lines,s,0,1,-w,-w+.15,pale,.09);
      ribbon(batches.lines,s,0,1,w-.15,w,pale,.09);
    }
  }
  function generate(tile){
    const group=new T.Group(),batches={walls:buffer(),glass:buffer(),roof:buffer(),asphalt:buffer(),lines:buffer()};
    for(const b of tile.buildings)parcel(b,batches,group);
    for(const s of tile.roads)streetSection(s,batches);
    mesh(batches.walls,dwelling,group,true);mesh(batches.glass,glass,group,true);
    mesh(batches.roof,roofMat,group,true);mesh(batches.asphalt,lining,group);
    mesh(batches.lines,markings,group);
    root.add(group);
    tile.group=group;
  }

  function actualTrees(){
    if(!terrain.treePoints.length)return;
    const trunkGeo=new T.CylinderGeometry(.12,.23,1,7), crownGeo=new T.IcosahedronGeometry(1,1);
    geometries.add(trunkGeo);geometries.add(crownGeo);
    const wood=material({color:0x72644d,roughness:1}),leaf=material({color:0x546d38,roughness:1});
    const trunk=new T.InstancedMesh(trunkGeo,wood,terrain.treePoints.length);
    const crown=new T.InstancedMesh(crownGeo,leaf,terrain.treePoints.length);
    const tmp=new T.Object3D();
    let count=0;
    for(const [x,z] of terrain.treePoints){
      if(terrain.blocked(x,z))continue;
      const y=terrain.ground(x,z),variation=(Math.abs(x*11+z*29)%23)/22;
      const h=3.4+variation*4.2;
      tmp.position.set(x,y+h*.36,z);tmp.scale.set(1,h*.72,1);tmp.updateMatrix();trunk.setMatrixAt(count,tmp.matrix);
      tmp.position.set(x,y+h*.78,z);tmp.scale.set(h*.31,h*.46,h*.28);tmp.updateMatrix();crown.setMatrixAt(count++,tmp.matrix);
    }
    trunk.count=crown.count=count;trunk.receiveShadow=crown.receiveShadow=true;
    root.add(trunk,crown);
  }
  actualTrees();

  const pedestrians=[];
  const cloth=[0x9a7456,0x5a787a,0xa4a69a,0x564a61,0x8a5c57].map(color=>material({color,roughness:.95}));
  const skin=material({color:0x9e7259,roughness:.95}),pants=material({color:0x37434a,roughness:.96});
  const bodyGeo=new T.CapsuleGeometry(.16,.39,3,6),headGeo=new T.SphereGeometry(.108,7,5),legGeo=new T.CapsuleGeometry(.065,.36,3,5);
  for(const g of [bodyGeo,headGeo,legGeo])geometries.add(g);
  for(let i=0;i<(high?28:15);i++){
    const person=new T.Group();
    const torso=new T.Mesh(bodyGeo,cloth[i%cloth.length]);torso.scale.z=.69;torso.position.y=1.17;
    const head=new T.Mesh(headGeo,skin);head.position.y=1.62;
    const limbs=[new T.Mesh(legGeo,pants),new T.Mesh(legGeo,pants)];
    for(let j=0;j<2;j++)limbs[j].position.set(j?.091:-.091,.47,0);
    person.add(torso,head,...limbs);person.visible=false;root.add(person);
    pedestrians.push({person,limbs,path:null});
  }
  const pedestriansAt={x:Infinity,z:Infinity};
  function walk(time,x,z,overhead){
    if(Math.hypot(x-pedestriansAt.x,z-pedestriansAt.z)>105){
      pedestriansAt.x=x;pedestriansAt.z=z;
      const route=[];
      for(const tile of tiles){
        if(Math.hypot(x-tile.x,z-tile.z)>430)continue;
        for(const s of tile.roads){
          const len=Math.sqrt(s.length2);
          const d=Math.hypot(x-(s.ax+s.bx)*.5,z-(s.az+s.bz)*.5);
          if(d<245&&len>9&&d>6&&s.kind!=='steps'&&!s.bridge&&(s.foot||s.width>=6))route.push(s);
        }
      }
      route.sort((a,b)=>(a.ax-x)**2+(a.az-z)**2-(b.ax-x)**2-(b.az-z)**2);
      pedestrians.forEach((p,i)=>{p.path=route[i*3]||null;});
    }
    for(const [i,p] of pedestrians.entries()){
      const s=p.path;
      p.person.visible=!overhead&&Boolean(s);
      if(!p.person.visible)continue;
      const l=Math.sqrt(s.length2);
      const f=(time*(.78+i%4*.13)/l+i*.37)%2, t=f<=1?f:2-f;
      const o=s.foot?.2:s.width*.49+.23;
      const px=s.ax+s.dx*t-s.dz/l*o,pz=s.az+s.dz*t+s.dx/l*o;
      if(terrain.blocked(px,pz)){p.person.visible=false;continue;}
      p.person.position.set(px,terrain.surface(px,pz)+.13,pz);
      p.person.rotation.y=Math.atan2(s.dx,s.dz)+(f>1?Math.PI:0);
      const stride=.59*Math.sin(time*(6.9+i%4*.27)+i);
      p.limbs[0].rotation.x=stride;p.limbs[1].rotation.x=-stride;
    }
  }
  tiles.push(...terrain.districts.values());
  function active(camera,first=false){
    const mode=camera?.userData.explorationMode,overview=mode==='overview', pos=camera?.userData.focusPoint||terrain.spawn;
    const rx=pos.x,rz=pos.z, air=mode==='free'||overview;
    const radius=overview?Infinity:air?(high?2200:1400):(high?1200:860);
    const pending=[];
    for(const tile of tiles){
      const d=Math.hypot(rx-tile.x,rz-tile.z);
      const visible=(d<radius||(d<2400&&tile.buildings.some(b=>b.height>135)))&&
        (!overview||!camera||camera.position.y-pos.y<2600||tile.buildings.some(b=>b.height>128));
      if(tile.group){
        tile.group.visible=visible;
        for(const part of tile.group.children)if(part.material!==lining&&part.material!==markings)part.castShadow=!overview&&d<340;
      }else if(visible)pending.push([d,tile]);
    }
    pending.sort((a,b)=>a[0]-b[0]);
    const budget=first?7:overview?11:4;
    for(let i=0;i<Math.min(budget,pending.length);i++)generate(pending[i][1]);
  }
  active(null,true);
  let last=-Infinity;
  return {
    update(time,camera){
      rippleUniforms.clock.value=time;
      aerial?.update(camera);
      if(time-last>.08){active(camera);last=time;}
      const look=camera.userData.focusPoint||camera.position;
      walk(time,look.x,look.z,camera.userData.explorationMode==='overview'||camera.position.y-terrain.ground(look.x,look.z)>80);
    },
    dispose(){
      aerial?.dispose();
      root.removeFromParent();
      for(const g of geometries)g.dispose();
      for(const m of materials)m.dispose();
      for(const t of textures)t.dispose();
      for(const tile of tiles)tile.group=null;
    }
  };
};
