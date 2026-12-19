/* Keep a low-resolution overview on the GPU, then page in native-resolution tiles around the camera. */
(() => {
  'use strict';
  const taipeiBounds=[121.49931815386996,25.008403986556754,121.56868184613005,25.071596013443244];
  window.hasOnlineTaipei=()=>location.protocol==='https:'&&(location.hostname.endsWith('.chatgpt.site')||location.hostname.endsWith('.github.io'));
  window.makeAerialTiles=function makeAerialTiles(terrain, quality, loadImage){
    const cfg=window.WildtrailAerial?.[terrain.id];
    if(!cfg)return null;
    const T=window.THREE, high=quality==='high';
    const live=terrain.id==='taipei'&&window.hasOnlineTaipei();
    let overviewRequested=false, liveReady=false, lastRemote=-Infinity;
    const half=terrain.halfSize;
    const width=2*half/cfg.count;
    const limit=high?20:10;
    const store=new Map();
    const fallback=new T.DataTexture(new Uint8Array([0,0,0,0]),1,1);
    fallback.needsUpdate=true;
    const path=(name)=>'aerial/'+terrain.id+'/'+name;
    let pending=0, disposed=false, frame=0;
    const loader=new T.TextureLoader();
    const overview=loadImage(path('overview.webp'));
    function mapUrl(row,col,count,pixels){
      const [west,south,east,north]=taipeiBounds;
      const dx=(east-west)/count,dz=(north-south)/count;
      const bbox=[west+col*dx,north-(row+1)*dz,west+(col+1)*dx,north-row*dz];
      const query=new URLSearchParams({
        SERVICE:'WMS',VERSION:'1.1.1',REQUEST:'GetMap',LAYERS:'PHOTO2',STYLES:'',
        SRS:'EPSG:4326',BBOX:bbox.join(','),WIDTH:pixels,HEIGHT:pixels,FORMAT:'image/jpeg'
      });
      return 'https://wms.nlsc.gov.tw/wms?'+query;
    }
    function announceLive(){
      if(liveReady)return;
      liveReady=true;
      window.dispatchEvent(new Event('wildtrail-taipei-aerial'));
    }
    function createCell(row,col){
      const key=row*cfg.count+col;
      const local=cfg.tiles.includes(key);
      if(!local&&!live)return null;
      const cell={
        x:-half+col*width,z:-half+row*width,
        row,col,local,visible:0,loaded:null,wanted:false,busy:false,failed:false,
        opacity:{value:0},image:{value:fallback}
      };
      store.set(key,cell);
      return cell;
    }
    function unload(cell){
      cell.loaded?.dispose();
      cell.loaded=null;
      if(cell.mesh)cell.mesh.visible=false;
      cell.visible=0;
      cell.image.value=fallback;
      cell.opacity.value=0;
    }
    function material(m,cell,detail){
      m.customProgramCacheKey=()=> 'wildtrail-aerial-ground-v1';
      m.onBeforeCompile=shader=>{
        shader.uniforms.floorDetail={value:detail};
        shader.uniforms.aerialBounds={value:new T.Vector3(cell.x,cell.z,width)};
        shader.uniforms.aerialTile=cell.image;
        shader.uniforms.aerialOpacity=cell.opacity;
        shader.vertexShader=shader.vertexShader
          .replace('#include <common>','#include <common>\nvarying vec3 groundPoint;')
          .replace('#include <begin_vertex>','#include <begin_vertex>\ngroundPoint = position;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
          varying vec3 groundPoint;
          uniform sampler2D floorDetail, aerialTile;
          uniform float aerialOpacity;
          uniform vec3 aerialBounds;`)
          .replace('#include <map_fragment>',`#include <map_fragment>
            if (aerialOpacity > .001) {
              vec2 cell = (groundPoint.xz - aerialBounds.xy) / aerialBounds.z;
              vec4 aerialPhoto = texture2D(aerialTile, vec2(cell.x, 1. - cell.y));
              diffuseColor.rgb = mix(diffuseColor.rgb, aerialPhoto.rgb * diffuse, aerialOpacity * aerialPhoto.a);
            }
            float relief = texture2D(floorDetail, groundPoint.xz * .21).r;
            float near = 1.-smoothstep(22.,190.,distance(cameraPosition,groundPoint));
            diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.86,.88,.87)*relief*1.84,near*.91);`);
      };
    }
    function update(camera){
      if(disposed)return;
      if(live&&!overviewRequested&&overview.image){
        overviewRequested=true;
        loader.load(mapUrl(0,0,1,2048),texture=>{
          if(!disposed){
            overview.image=texture.image;
            overview.needsUpdate=true;
            announceLive();
          }
          texture.dispose();
        });
      }
      const focus=camera.userData.focusPoint||camera.position;
      const distance=(x,z)=>Math.hypot(focus.x-x,focus.z-z);
      const altitude=Math.max(0,camera.position.y - focus.y);
      if(frame++%6===0){
        const next=[...store.values()].filter(c=>!c.failed);
        next.sort((a,b)=>distance(a.x+width/2,a.z+width/2)-distance(b.x+width/2,b.z+width/2));
        const threshold=width*(high?4.1:3.1);
        const candidates=altitude<(high?1150:850)?next.filter(c=>distance(c.x+width/2,c.z+width/2)<threshold).slice(0,limit):[];
        const wanted=new Set(candidates);
        for(const c of store.values()){
          c.wanted=wanted.has(c);
          if(!c.wanted&&c.loaded)unload(c);
        }
        for(const c of candidates){
          if(pending>=3)break;
          if(c.loaded||c.busy)continue;
          const now=performance.now();
          if(!c.local&&now-lastRemote<350)continue;
          if(!c.local)lastRemote=now;
          const source=c.local?'assets/'+path(c.row+'-'+c.col+'.webp'):mapUrl(c.row,c.col,cfg.count,high?1024:768);
          ++pending;c.busy=true;
          loader.load(source,image=>{
            --pending;c.busy=false;
            if(!disposed&&!c.local)announceLive();
            if(disposed||!c.wanted){image.dispose();return;}
            image.colorSpace=T.SRGBColorSpace;
            image.anisotropy=high?8:4;
            c.loaded=image;
            c.image.value=image;
            c.mesh.visible=true;
          },undefined,()=>{
            --pending;c.busy=false;
            c.failed=true;
          });
        }
      }
      for(const c of store.values()){
        if(!c.loaded)continue;
        c.visible=Math.min(1,c.visible+.12);
        c.opacity.value=c.visible;
      }
    }
    return {
      count:cfg.count,width,
      overview,
      createCell,material,update,
      dispose(){
        disposed=true;
        for(const c of store.values())unload(c);
        fallback.dispose();
        store.clear();
      }
    };
  };
})();
