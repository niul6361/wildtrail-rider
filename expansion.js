/* Deterministic terrain beyond the opening survey area. Only nearby tiles stay resident. */
(() => {
  'use strict';
  window.makeExpansion=(scene,quality,terrain)=>{
    const T=THREE, low=quality==='low', size=492, half=terrain.halfSize;
    const forestTerrain=scene.userData.forestTerrain;
    const cube=new T.BoxGeometry(), crown=new T.IcosahedronGeometry(1,1);
    const trunk=new T.CylinderGeometry(.50,.72,1,6);
    const loader=new T.TextureLoader(), textures=[], owned=new Set();
    const mat=(color,extra)=>new T.MeshStandardMaterial({color,roughness:.9,...extra});
    function photo(name,repeat=1){
      const texture=loader.load('assets/'+name+'.webp');
      texture.colorSpace=T.SRGBColorSpace;
      texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.setScalar(repeat);
      texture.anisotropy=low?2:6;textures.push(texture);
      return texture;
    }
    const land=terrain.city?mat(0xb1b2aa,{map:photo('photo-asphalt',size/6)}):null;
    const wall=mat(0xd3cec4,{map:terrain.city?photo('photo-stucco',2):null});
    const glass=mat(0x536970,{roughness:.51});
    const leaves=mat(0x526b38), bark=mat(0x6c5c4a);
    const pavement=mat(0xa39e90);
    const bridge=mat(0x757772);
    const line=mat(0xdace9c);
    const seaClock={value:0};
    const sky=terrain.city?loader.load('assets/cloud-sky.webp'):null;
    if(sky){
      sky.mapping=T.EquirectangularReflectionMapping;
      sky.colorSpace=T.SRGBColorSpace;
      textures.push(sky);
    }
    const water=mat(terrain.city?0x41665d:0x3c6556,{roughness:.24,metalness:.34,envMap:sky,envMapIntensity:.89});
    water.onBeforeCompile=shader=>{
      shader.uniforms.flowClock=seaClock;
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vStream;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvStream=position.xz;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float flowClock; varying vec2 vStream;')
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          float rippleA=sin(dot(vStream,vec2(.81,.43))+flowClock*1.55)*.105;
          float rippleB=cos(dot(vStream,vec2(.31,1.21))-flowClock*1.12)*.079;
          normal=normalize(normal+mat3(viewMatrix)*vec3(rippleA,0.,rippleB));
        `);
    };
    const dummy=new T.Object3D(), tint=new T.Color(), current=new Map();
    let lastKey='',todo=[],aerial=false;
    function randoms(x,z){
      let n=(Math.imul(x,682101)^Math.imul(z,182381)^6768)>>>0;
      return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
    }
    function mesh(parent,geo,material){
      const m=new T.Mesh(geo,material);
      m.receiveShadow=true;parent.add(m);owned.add(geo);
      return m;
    }
    function box(records,x,y,z,w,h,d,color=null){
      records.push({x,y,z,w,h,d,color});
    }
    function batch(parent,geo,material,records,cast=false){
      if(!records.length)return;
      const m=new T.InstancedMesh(geo,material,records.length);
      records.forEach(({x,y,z,w,h,d,color},i)=>{
        dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,0,0);dummy.updateMatrix();
        m.setMatrixAt(i,dummy.matrix);
        if(color!==null)m.setColorAt(i,tint.set(color));
      });
      m.castShadow=cast;m.receiveShadow=true;m.computeBoundingSphere();parent.add(m);
    }
    function ribbon(parent,x0,x1,z0,z1,span,height,material){
      const columns=9,rows=Math.ceil((z1-z0)/5);
      const points=[],uv=[],indices=[];
      for(let i=0;i<=rows;i++){
        const z=z0+(z1-z0)*i/rows;
        const [left,right]=span(z);
        // Outside the strip's tile, collapse this segment to an edge.
        const l=Math.max(x0,Math.min(x1,left)),r=Math.max(x0,Math.min(x1,right));
        for(let j=0;j<=columns;j++){
          const x=l+(r-l)*j/columns;
          points.push(x,height(x,z),z);
          uv.push(j/columns,z/4);
          if(i&&j){
            const k=i*(columns+1)+j,b=k-columns-1;
            indices.push(b-1,k-1,b,b,k-1,k);
          }
        }
      }
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
      geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geometry.setIndex(indices);geometry.computeVertexNormals();mesh(parent,geometry,material);
    }
    function trees(tx,tz,x0,x1,z0,z1,group){
      const canopy=[],stems=[],r=randoms(tx,tz);
      const count=terrain.city?(low?130:215):(low?370:550);
      const shade=[0x8bb063,0x6c9d60,0x7c9556,0x88a66b,0x689257];
      for(let n=0;n<count;n++){
        const x=x0+r()*(x1-x0),z=z0+r()*(z1-z0);
        if(terrain.city){
          const b=terrain.blockAt(x,z);
          if(!b?.green||x<b.x0+4||x>b.x1-4||z<b.z0+4||z>b.z1-4||terrain.creekWater(x,z))continue;
        }else if(Math.abs(x-terrain.riverX(z))<terrain.riverWidth(z)*.5+2||
          Math.abs(x-terrain.roadX(z))<terrain.roadWidth(z)*.5+2)continue;
        const floor=terrain.surface(x,z);
        if(floor<.1)continue;
        const height=(terrain.city?5.3:8.7)+r()*5.6,w=2.1+r()*2.2;
        box(stems,x,floor+height*.32,z,.41,height*.65,.41);
        const color=shade[Math.floor(r()*shade.length)];
        box(canopy,x,floor+height*.72,z,w,height*.33,w,color);
        if(!low)box(canopy,x+w*.42,floor+height*.83,z+w*.19,w*.67,height*.22,w*.7,color);
      }
      batch(group,trunk,bark,stems);
      batch(group,crown,leaves,canopy);
    }
    function cityTile(group,tx,tz,x0,x1,z0,z1,outside){
      const solid=[],cladding=[],floor=[],marks=[],decks=[];
      if(outside){
        const ground=mesh(group,new T.PlaneGeometry(size,size),land);
        ground.rotation.x=-Math.PI/2;ground.position.set(x0+size/2,-.015,z0+size/2);
        for(let i=tx*3;i<tx*3+3;i++)for(let j=tz*3;j<tz*3+3;j++){
          const b=terrain.getBlock(i,j);
          const streetX=i*terrain.step,streetZ=j*terrain.step;
          box(marks,streetX,.018,streetZ+terrain.step/2,.12,.026,terrain.step-.6);
          box(marks,streetX+terrain.step/2,.018,streetZ,terrain.step-.6,.026,.12);
          if(!b)continue;
          const w=b.x1-b.x0,d=b.z1-b.z0;
          box(floor,(b.x0+b.x1)/2,.079,(b.z0+b.z1)/2,w,.198,d,b.green?0x879f6b:0xbdb7ab);
          for(const q of b.lots){
            const tones=[0xb7aa96,0x9eaaa3,0xb2a295,0xadb7b6,0x969d99], tone=tones[q.tone];
            box(solid,q.x,q.h/2,q.z,q.w,q.h,q.d,tone);
            const floors=Math.min(low?3:7,Math.max(2,Math.floor(q.h/4)));
            for(let f=1;f<=floors;f++){
              const y=f/(floors+1)*q.h;
              for(const side of [-1,1]){
                box(cladding,q.x,y,q.z+side*(q.d/2+.04),q.w*.81,1.45,.10);
                box(cladding,q.x+side*(q.w/2+.04),y,q.z,.10,1.45,q.d*.81);
              }
            }
          }
        }
      }
      const creekTouches=[z0,z0+size*.25,z0+size*.5,z0+size*.75,z1].some(z=>terrain.creekX(z)+45>=x0&&terrain.creekX(z)-45<=x1);
      const [harbourNorth,harbourSouth]=terrain.harbour||[Infinity,Infinity];
      if(creekTouches){
        const span=z=>[terrain.creekX(z)-terrain.creekHalf(z),terrain.creekX(z)+terrain.creekHalf(z)];
        const sedges=[],shrubs=[],nature=randoms(tx+764,tz-108);
        for(let i=0;i<(low?45:82);i++){
          const z=z0+nature()*size;
          if(z>=harbourNorth&&z<=harbourSouth||terrain.creekCrossing(z))continue;
          const [l,r]=span(z), sign=nature()<.5?-1:1;
          const x=(sign<0?l:r)+sign*(1.05+nature()*3.5);
          if(x<x0||x>=x1)continue;
          const h=.38+nature()*.74;
          for(let stem=0;stem<3;stem++)box(sedges,x+(nature()-.5)*.3,h*.51,z+(nature()-.5)*.36,.055,h,.06,0x90a95b);
          if(i%4===0)box(shrubs,x+sign*2.3,.67,z,.65,.64,.62,0x86a75d);
        }
        batch(group,trunk,leaves,sedges);
        batch(group,crown,leaves,shrubs);
        const northEnd=Math.min(z1,harbourNorth);
        if(northEnd>z0)ribbon(group,x0,x1,z0,northEnd,span,()=>.206,water);
        const southStart=terrain.harbour?Math.max(z0,harbourSouth):z1;
        if(z1>southStart)ribbon(group,x0,x1,southStart,z1,span,()=>.206,water);
        for(let j=Math.ceil(z0/terrain.step);j<Math.ceil(z1/terrain.step);j++){
          const z=j*terrain.step;
          if(z>=harbourNorth&&z<=harbourSouth)continue;
          const [a,b]=span(z);
          if(a<x0||a>=x1)continue;
          const width=terrain.roadHalf(j)*1.5;
          box(decks,(a+b)/2,.188,z,b-a+7,.15,width);
          for(const side of [-1,1])box(decks,(a+b)/2,.48,z+side*(width/2-.10),b-a+3,.52,.23);
        }
      }
      if(outside&&terrain.harbour&&z1>harbourNorth&&z0<harbourSouth){
        const top=Math.max(z0,harbourNorth),end=Math.min(z1,harbourSouth);
        ribbon(group,x0,x1,top,end,()=>[x0,x1],()=>.208,water);
        for(let j=Math.ceil(x0/(terrain.step*5));j<Math.ceil(x1/(terrain.step*5));j++){
          const x=j*terrain.step*5,w=terrain.bridgeWidth;
          box(decks,x,.198,(top+end)/2,w,.16,end-top);
          for(const side of [-1,1])box(decks,x+side*(w/2-.15),.61,(top+end)/2,.2,.81,end-top);
        }
      }
      batch(group,cube,wall,solid,true);batch(group,cube,glass,cladding);
      batch(group,cube,pavement,floor);batch(group,cube,line,marks);batch(group,cube,bridge,decks,true);
      if(outside)trees(tx,tz,x0,x1,z0,z1,group);
    }
    function forestCrossing(group,x0,x1,z0,z1){
      const planks=[],posts=[];
      for(let z=z0;z<z1;z+=size){
        const b=terrain.extraBridge(z);
        if(!b||b.start<x0||b.start>=x1)continue;
        const pieces=Math.ceil((b.end-b.start)/.68);
        const length=(b.end-b.start)/pieces;
        for(let i=0;i<pieces;i++){
          const x=b.start+(i+.5)*length;
          box(planks,x,terrain.deckHeight(b,x,z)-.09,z,length*.98,.18,b.width);
          if(i%7===0&&x>b.flatStart&&x<b.flatEnd){
            for(const side of [-1,1])
              box(posts,x,b.height+.23,z+side*(b.width/2-.15),.31,1.38,.29);
          }
        }
        for(const side of [-1,1])box(posts,(b.flatStart+b.flatEnd)/2,b.height+.76,
          z+side*(b.width/2-.15),b.flatEnd-b.flatStart,.15,.16);
      }
      batch(group,cube,bark,planks,true);batch(group,cube,bark,posts,true);
    }
    function forestTile(group,tx,tz,x0,x1,z0,z1){
      if(!forestTerrain)return;
      for(const piece of forestTerrain.tile(x0,x1,z0,z1)){
        group.add(piece);owned.add(piece.geometry);
      }
      forestCrossing(group,x0,x1,z0,z1);
      const distant=new T.Group();
      distant.name='Streamed forest crowns';
      group.add(distant);
      trees(tx,tz,x0,x1,z0,z1,distant);
      distant.visible=Boolean(scene.userData.aerialForest);
    }
    function load(tx,tz){
      const x0=tx*size,z0=tz*size,x1=x0+size,z1=z0+size;
      const outside=x0< -half||z0< -half||x1>half||z1>half;
      const group=new T.Group();
      group.name=outside?'Streamed district':'City river corridor';
      if(terrain.city)cityTile(group,tx,tz,x0,x1,z0,z1,outside);
      else if(outside)forestTile(group,tx,tz,x0,x1,z0,z1);
      scene.add(group);return group;
    }
    function unload(g){
      scene.remove(g);
      g.traverse(item=>{
        if(item.isInstancedMesh)item.dispose();
        else if(owned.delete(item.geometry)){
          forestTerrain?.release(item);
          item.geometry.dispose();
        }
      });
    }
    function update(t,camera){
      seaClock.value=t;
      const wasAerial=aerial;
      aerial=Boolean(scene.userData.aerialForest);
      if(wasAerial!==aerial){
        for(const group of current.values()){
          const crowns=group.getObjectByName('Streamed forest crowns');
          if(crowns)crowns.visible=aerial;
        }
      }
      const overhead=camera.userData.explorationMode==='overview';
      const p=overhead?(camera.userData.focusPoint||camera.position):camera.position;
      const x=Math.floor(p.x/size),z=Math.floor(p.z/size),radius=overhead?5:low&&terrain.city?1:2;
      const key=x+':'+z+':'+radius;
      if(key!==lastKey){
        lastKey=key;
        const required=new Set();todo=[];
        for(let dz=-radius;dz<=radius;dz++)for(let dx=-radius;dx<=radius;dx++){
          const tx=x+dx,tz=z+dz,id=tx+':'+tz;
          const exterior=tx< -5||tx>=5||tz< -5||tz>=5;
          if(!exterior&&!(terrain.city&&tx>=1&&tx<=2))continue;
          required.add(id);
          if(!current.has(id))todo.push([tx,tz,id,dx*dx+dz*dz]);
        }
        todo.sort((a,b)=>a[3]-b[3]);
        for(const [id,g] of current)if(!required.has(id)){unload(g);current.delete(id);}
      }
      for(let n=0;n<(low?2:3)&&todo.length;n++){
        const [tx,tz,id]=todo.shift();
        current.set(id,load(tx,tz));
      }
      if(forestTerrain){
        const reach=2.08/(scene.fog?.density||.000001),reach2=reach*reach;
        for(const g of current.values()){
          for(const object of g.children)forestTerrain.cull(object,camera.position,reach2);
        }
      }
    }
    return {update,dispose(){
      for(const group of current.values())unload(group);
      current.clear();cube.dispose();crown.dispose();trunk.dispose();
      for(const m of [land,wall,glass,leaves,bark,pavement,bridge,line,water])m?.dispose();
      textures.forEach(texture=>texture.dispose());
    }};
  };
})();
