/* Tropical valley. Ground and sky photography are bundled CC0 Poly Haven scans. */
(function () {
  'use strict';

  function randomSequence(seed) {
    return function () {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function loadImage(name, repeat, color) {
    const texture = new THREE.TextureLoader().load('assets/' + name + '.webp');
    if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  const colorOutput = THREE.ShaderChunk.colorspace_fragment ? 'colorspace_fragment' : 'encodings_fragment';

  // Share geometry and sampling with the streamed world. Adjacent tiles use
  // the same metre coordinates, lighting normals and photographed surfaces.
  function groundGrid(trail,x0,x1,z0,z1,lite,aerial) {
    const rows=Math.ceil((z1-z0)/(aerial?14:lite?7.5:6)),columns=aerial?22:lite?13:17;
    const roadOffsets=[-5,-3,-2,-1.4,-1.15,-1,-.78,-.42,0,.42,.78,1,1.15,1.4,2,3,5];
    const bankOffsets=[-2,-1.6,-1.32,-1.15,-1.06,-1,-.94,-.86,-.70,-.42,0,.42,.70,.86,.94,1,1.06,1.15,1.32,1.6,2];
    const section=[];
    let track=false,bank=false;
    for(let row=0;row<=rows;row++){
      const z=row===rows?z1:z0+(z1-z0)*row/rows;
      const road=trail.roadX(z),rw=trail.roadWidth(z)*.5;
      const river=trail.riverX(z),bw=trail.riverWidth(z)*.5;
      track=track||(road-rw*5<=x1&&road+rw*5>=x0);
      bank=bank||(river-bw*2<=x1&&river+bw*2>=x0);
      section.push({z,road,rw,river,bw});
    }
    const points=[],normals=[],features=[],indices=[];
    const addSamples=(values,center,halfWidth,offsets)=>{
      for(const v of offsets)values.push(Math.min(x1,Math.max(x0,center+halfWidth*v)));
    };
    const getHeight=trail.ground;
    for(const [i,{z,road,rw,river,bw}] of section.entries()){
      const values=[];
      for(let j=0;j<=columns;j++)values.push(j===columns?x1:x0+(x1-x0)*j/columns);
      if(track)addSamples(values,road,rw,roadOffsets);
      if(bank)addSamples(values,river,bw,bankOffsets);
      values.sort((a,b)=>a-b);
      for(const [j,x] of values.entries()){
        points.push(x,getHeight(x,z),z);
        const dx=getHeight(x-.5,z)-getHeight(x+.5,z);
        const dz=getHeight(x,z-.5)-getHeight(x,z+.5);
        const length=Math.hypot(dx,1,dz);
        normals.push(dx/length,1/length,dz/length);
        features.push((x-road)/rw,Math.abs(x-river)-bw);
        if(i<rows&&j<values.length-1){
          const a=i*values.length+j,b=a+values.length;
          indices.push(a,b,a+1,b,b+1,a+1);
        }
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    geo.setAttribute('trailZones',new THREE.Float32BufferAttribute(features,2));
    geo.setIndex(indices);
    return geo;
  }

  function groundMaterial(maps,lite) {
    const mat = new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,metalness:0});
    mat.onBeforeCompile = shader => {
      for (const [k,value] of Object.entries(maps)) shader.uniforms[k] = {value};
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 trailZones; varying vec2 vZones; varying vec2 vGround;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZones=trailZones; vGround=position.xz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
        #include <common>
        varying vec2 vZones;
        varying vec2 vGround;
        uniform sampler2D mossColor, earthColor, gravelColor, mossNormal, earthNormal, gravelNormal;
        float fieldHash(vec2 p){
          vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z);
        }
        float fieldNoise(vec2 p){
          vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(fieldHash(i),fieldHash(i+vec2(1.,0.)),f.x),mix(fieldHash(i+vec2(0.,1.)),fieldHash(i+1.),f.x),f.y);
        }
      `).replace('#include <map_fragment>', `
        #include <map_fragment>
        vec2 p=vGround;
        float large=fieldNoise(p*.074);
        float fine=fieldNoise(p*1.36);
        float edge=abs(vZones.x)+(large-.5)*.19+(fine-.5)*.1;
        float road=1.-smoothstep(.83,1.12,edge);
        float bank=1.-smoothstep(.15,3.9,vZones.y+(large-.5)*3.+(fine-.5)*.85);
        float rutOffset=(abs(vZones.x)-.33-(large-.5)*.08)*11.;
        float ruts=exp(-rutOffset*rutOffset);
        float wet=road*ruts*smoothstep(.31,.81,fieldNoise(vec2(vZones.x*3.,p.y*.22)));
        vec2 mossUV=p*.23;
        vec2 earthUV=vec2(p.x*.26+p.y*.045,p.y*.26-p.x*.045);
        vec2 gravelUV=p*.38;
        vec3 moss=texture2D(mossColor,mossUV).rgb*vec3(.28,.46,.29);
        vec3 earth=texture2D(earthColor,earthUV).rgb*vec3(1.13,.91,.73);
        vec3 gravel=texture2D(gravelColor,gravelUV).rgb*vec3(1.28,1.27,1.1);
        vec3 ground=mix(moss,gravel,bank);
        ground=mix(ground,earth*(1.+.24*ruts),road);
        float canopy = smoothstep(.30,.70,fieldNoise(p*.17)+.27*fieldNoise(p*.72)+.13*fine);
        float shade = mix(.38,1.,canopy);
        ground*=mix(.60,1.08,large)*(1.-.36*wet)*mix(shade,.65+.35*shade,road);
        diffuseColor.rgb*=ground;
      `).replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.34,wet*.8+bank*.15);
      `).replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec2 bump=mix(texture2D(mossNormal,mossUV).xy,texture2D(gravelNormal,gravelUV).xy,bank);
        bump=mix(bump,texture2D(earthNormal,earthUV).xy,road)*2.-1.;
        normal=normalize(normal + mat3(viewMatrix)*vec3(bump.x,0.,bump.y)*.55);
      `);
    };
    if(lite){
      const compile=mat.onBeforeCompile;
      mat.onBeforeCompile=shader=>{
        compile(shader);
        shader.fragmentShader=shader.fragmentShader.replace(
          'float fine=fieldNoise(p*1.36);',
          'float fine=.5;'
        );
      };
    }
    return mat;
  }

  function createSky(scene) {
    const sky = loadImage('cloud-sky',false,true);
    sky.wrapS=THREE.RepeatWrapping;
    const haze = scene.fog ? scene.fog.color.clone() : new THREE.Color(0xadbda9);
    const sun = new THREE.Vector3(-46,62,-76).normalize();
    const photoAz = (.59473-.5)*2*Math.PI, photoEl = (.5-.2334)*Math.PI;
    const photoSun = new THREE.Vector3(Math.cos(photoEl)*Math.cos(photoAz),Math.sin(photoEl),Math.cos(photoEl)*Math.sin(photoAz));
    const rotation = new THREE.Quaternion().setFromUnitVectors(sun,photoSun);
    const skyRotation = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(rotation));
    const shader = new THREE.ShaderMaterial({
      side:THREE.BackSide, depthWrite:false, fog:false, toneMapped:false,
      uniforms:{skyMap:{value:sky}, skyRotation:{value:skyRotation}, haze:{value:haze}},
      vertexShader:`
        varying vec3 vDirection;
        void main(){ vDirection=position; vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=clip.xyww; }
      `,
      fragmentShader:`
        varying vec3 vDirection;
        uniform sampler2D skyMap; uniform mat3 skyRotation; uniform vec3 haze;
        float ridge(vec2 p,float phase){
          return .058 + .031*sin(p.x*5.+phase)*cos(p.y*3.-phase)
            +.015*sin(12.*p.y+6.*p.x+phase)+.009*sin(24.*p.x-11.*p.y+phase)
            +.004*sin(44.*p.x+32.*p.y+phase)+.0015*sin(119.*p.y-58.*p.x);
        }
        void main(){
          vec3 d=normalize(vDirection);
          vec3 s=skyRotation*d;
          vec2 uv=vec2(atan(s.z,s.x)/6.2831853+.5,asin(clamp(s.y,-1.,1.))/3.14159265+.5);
          vec3 color=texture2D(skyMap,uv).rgb;
          color=mix(haze*1.2,color,smoothstep(-.12,.45,d.y)*.80+.2);
          vec2 az=normalize(d.xz);
          float farR=ridge(az,3.2)+.064;
          float nearR=ridge(az,.5);
          vec3 farHill=mix(haze,vec3(.26,.39,.36),.29+.17*smoothstep(.0,.16,d.y));
          vec3 nearHill=mix(haze,vec3(.095,.19,.155),.33+.22*smoothstep(.0,.12,d.y));
          float folds=.024*sin(37.*az.x+24.*az.y+d.y*30.)+.015*sin(81.*az.x-54.*az.y);
          color=mix(color,farHill+folds*.45,1.-smoothstep(farR-.002,farR+.002,d.y));
          color=mix(color,nearHill+folds,1.-smoothstep(nearR-.0015,nearR+.0015,d.y));
          color=mix(haze,color,smoothstep(-.025,.038,d.y));
          gl_FragColor=vec4(color,1.);
          #include <${colorOutput}>
        }`
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(10,32,18),shader);
    mesh.renderOrder=-1000;
    mesh.frustumCulled=false;
    scene.add(mesh);
    return {sky,skyRotation};
  }

  function scatterStones(scene, maps, lite, trail) {
    const rng=randomSequence(882156);
    const extent=trail.halfSize || 820;
    const geometry = new THREE.IcosahedronGeometry(1,1);
    const positions=geometry.attributes.position;
    const rockColors=[];
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
      const jitter=1+.09*Math.sin(9*x+z*3)*Math.cos(5*y-2*x)+.055*Math.sin(7*z+3*y);
      positions.setXYZ(i,x*jitter,y*jitter,z*jitter);
      const moss=Math.min(1,Math.max(0,(y+.15)*1.1));
      rockColors.push(1.20-.25*moss,1.18+.09*moss,1.12-.30*moss);
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(rockColors,3));
    // Spherical base normals keep river-worn stones rounded after the outline is displaced.
    const mat=new THREE.MeshStandardMaterial({map:maps.gravelColor, color:0xffffff,vertexColors:true,roughness:.78});
    const count=lite?1300:2200, temp=new THREE.Object3D();
    const groups=new Map();
    let i=0;
    while(i<count){
      const z=(rng()*2-1)*(extent-2);
      const alongRiver=rng()<.78;
      const side=rng()<.5?-1:1;
      const offset=alongRiver?trail.riverWidth(z)*.5+(rng()-.45)*6:trail.roadWidth(z)*(.40+rng()*.33);
      const x=(alongRiver?trail.riverX(z):trail.roadX(z))+side*offset;
      const big=alongRiver&&rng()<.22;
      const scale=big?.40+Math.pow(rng(),2)*2.1:.035+Math.pow(rng(),2)*(alongRiver?.47:.19);
      const clusterSize=1+Math.floor(rng()*5);
      for(let j=0;j<clusterSize&&i<count;j++){
        const px=x+(rng()-.5)*scale*5, pz=z+(rng()-.5)*scale*8;
        const r=scale*(j===0?1:.13+rng()*.56);
        temp.position.set(px,trail.ground(px,pz)+r*.1,pz);
        temp.scale.set(r*(.95+rng()*.50),r*(.38+rng()*.36),r*(.81+rng()*.50));
        temp.rotation.set((rng()-.5)*.4,rng()*6.28,(rng()-.5)*.37);
        temp.updateMatrix();
        const sector=Math.floor(pz/180);
        if(!groups.has(sector))groups.set(sector,[]);
        groups.get(sector).push(temp.matrix.clone());
        i++;
      }
    }
    for(const rocks of groups.values()){
      const mesh=new THREE.InstancedMesh(geometry,mat,rocks.length);
      rocks.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix));
      mesh.name='Riverbank stones';
      mesh.receiveShadow=true;
      mesh.computeBoundingSphere();
      mesh.computeBoundingBox();
      scene.add(mesh);
    }
  }

  function createRiver(scene,lite,trail,{sky,skyRotation}) {
    const pieces=new Set();
    function tile(x0,x1,z0,z1){
      const positions=[], indices=[], coords=[];
      const rows=Math.ceil((z1-z0)/(lite?5:3.7)),cols=4;
      let visible=false;
      for(let i=0;i<=rows;i++){
        const z=i===rows?z1:z0+(z1-z0)*i/rows;
        const rx=trail.riverX(z),half=trail.riverWidth(z)*.5;
        const lo=Math.min(x1,Math.max(x0,rx-half-1.2));
        const hi=Math.min(x1,Math.max(x0,rx+half+1.2));
        visible=visible||hi>lo;
        for(let j=0;j<cols;j++){
          const x=j===cols-1?hi:lo+(hi-lo)*j/(cols-1);
          positions.push(x,.014,z);
          coords.push(x-rx,half);
          if(i<rows&&j<cols-1){
            const a=i*cols+j,b=a+cols;
            indices.push(a,b,a+1,b,b+1,a+1);
          }
        }
      }
      if(!visible)return null;
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geo.setAttribute('riverZone',new THREE.Float32BufferAttribute(coords,2));
      geo.setIndex(indices);
      const river=new THREE.Mesh(geo,mat);
      river.name='Rainforest river';
      river.onBeforeRender=reflect;
      pieces.add(river);
      return river;
    }
    const projection=new THREE.Matrix4();
    const texSize=lite?256:512;
    const target=new THREE.WebGLRenderTarget(texSize,texSize,{minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter, depthBuffer:true, stencilBuffer:false});
    target.texture.generateMipmaps=false;
    const mat=new THREE.ShaderMaterial({
      fog:true, side:THREE.FrontSide,
      uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{
        elapsed:{value:0}, reflectionMap:{value:null}, reflectionMatrix:{value:null},
        skyMap:{value:sky},skyRotation:{value:skyRotation},planarWeight:{value:0},
        sunDirection:{value:new THREE.Vector3(-46,62,-76).normalize()},
      }]),
      vertexShader:`
        uniform float elapsed; uniform mat4 reflectionMatrix; attribute vec2 riverZone;
        varying vec4 vProject; varying vec3 vWater; varying vec2 vEdge;
        #include <fog_pars_vertex>
        void main(){
          vec3 pos=position;
          pos.y+=.014*sin(pos.x*.61+pos.z*.36+elapsed*.85)+.011*sin(pos.z*.63-elapsed*1.28);
          vWater=(modelMatrix*vec4(pos,1.)).xyz; vEdge=riverZone;
          vProject=reflectionMatrix*vec4(vWater,1.);
          vec4 mvPosition=viewMatrix*vec4(vWater,1.);
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader:`
        varying vec4 vProject; varying vec3 vWater; varying vec2 vEdge;
        uniform sampler2D reflectionMap,skyMap;
        uniform mat3 skyRotation;
        uniform vec3 sunDirection;
        uniform float elapsed,planarWeight;
        #include <fog_pars_fragment>
        float flowNoise(vec2 p){
          vec2 ip=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          vec4 r=fract(sin(vec4(dot(ip,vec2(13.3,71.1)))+vec4(0.,13.3,71.1,84.4))*43758.5453);
          return mix(mix(r.x,r.y,f.x),mix(r.z,r.w,f.x),f.y);
        }
        void main(){
          vec2 p=vWater.xz; float t=elapsed;
          float distanceFromEye=length(cameraPosition-vWater);
          float nearD=1.-smoothstep(24.,125.,distanceFromEye);
          float flows=flowNoise(p*.18+vec2(0.,t*.07));
          vec2 n=.055*cos(p.x*.87+p.y*.42+t*1.14+2.*flows)*vec2(.9,.4);
          n+=.048*cos(p.y*1.57-p.x*.6-t*1.62+3.*flows)*vec2(-.46,1.);
          n+=.045*cos(p.x*3.54+p.y*2.4+t*2.37+flows*4.)*vec2(.83,.58)*nearD;
          n+=.028*cos(p.y*7.5+p.x*4.89-t*2.12+flows*5.)*vec2(.56,.83)*nearD;
          vec3 N=normalize(vec3(n.x,1.,n.y));
          vec3 V=normalize(cameraPosition-vWater);
          vec3 direction=normalize(skyRotation*reflect(-V,N));
          vec2 skyUV=vec2(atan(direction.z,direction.x)/6.2831853+.5,asin(clamp(direction.y,-1.,1.))/3.14159265+.5);
          vec3 reflection=texture2D(skyMap,skyUV).rgb*.57;
          float usePlanar=planarWeight*(1.0-smoothstep(95.,185.,distanceFromEye));
          if(usePlanar>.001){
            vec2 uv=vProject.xy/max(.0001,vProject.w)+n*.035*(.5+nearD);
            float inside=smoothstep(0.,.045,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
            reflection=mix(reflection,texture2D(reflectionMap,clamp(uv,.002,.998)).rgb,usePlanar*inside);
          }
          float facing=clamp(dot(N,V),0.,1.);
          float fresnel=.20+.72*pow(1.-facing,2.15);
          float shore=1.-smoothstep(0.,3.,vEdge.y-abs(vEdge.x));
          vec3 bed=mix(vec3(.019,.078,.066),vec3(.14,.158,.095),shore*.68);
          bed+=vec3(.004,.014,.009)*(flows-.3);
          vec3 color=mix(bed,reflection,fresnel);
          vec3 halfLight=normalize(V+sunDirection);
          float glint=pow(max(0.,dot(halfLight,N)),260.);
          color+=vec3(2.7,2.46,1.84)*glint;
          float bankWave=.5+.5*cos((vEdge.y-abs(vEdge.x))*12.-t*.95+3.7*flows);
          color+=vec3(.15,.18,.15)*pow(bankWave,11.)*shore*nearD*.22;
          gl_FragColor=vec4(color,1.);
          #include <tonemapping_fragment>
          #include <${colorOutput}>
          #include <fog_fragment>
        }`
    });
    mat.uniforms.reflectionMatrix.value=projection;
    mat.uniforms.reflectionMap.value=target.texture;
    // Mirror the real scene across the river plane. An oblique near plane clips
    // the submerged terrain before it reaches the reflection texture.
    const mirrorCamera=new THREE.PerspectiveCamera();
    const up=new THREE.Vector3(), eye=new THREE.Vector3(), direction=new THREE.Vector3(), look=new THREE.Vector3();
    const plane=new THREE.Plane(),clip=new THREE.Vector4(),q=new THREE.Vector4();
    const bias=new THREE.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1);
    const lastEye=new THREE.Vector3(Infinity,0,0);
    let lastTime=-10,activeWeight=0;
    function reflect(renderer,scene,camera){
      if(camera===mirrorCamera||!camera.isPerspectiveCamera||activeWeight<=0)return;
      const time=mat.uniforms.elapsed.value;
      const stale=time-lastTime;
      // A fast vehicle or several visible river chunks must still pay for
      // at most one reflection pass per interval.
      if(stale>=0&&stale<(lite?.22:.105))return;
      camera.getWorldPosition(eye);camera.getWorldDirection(direction);
      if(eye.y<.02)return;
      mirrorCamera.position.copy(eye);
      mirrorCamera.position.y=.028-eye.y;
      look.copy(direction); look.y*=-1;
      look.add(mirrorCamera.position);
      up.copy(camera.up).applyQuaternion(camera.getWorldQuaternion(mirrorCamera.quaternion));up.y*=-1;
      mirrorCamera.up.copy(up);mirrorCamera.lookAt(look);
      mirrorCamera.near=camera.near;mirrorCamera.far=camera.far;
      mirrorCamera.updateMatrixWorld();
      mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);
      projection.copy(bias).multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);
      plane.normal.set(0,1,0);plane.constant=-.014;
      plane.applyMatrix4(mirrorCamera.matrixWorldInverse);
      clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
      const e=mirrorCamera.projectionMatrix.elements;
      q.set((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
      const denominator=clip.dot(q);
      if(Math.abs(denominator)<.00001)return;
      clip.multiplyScalar(2/denominator);
      e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1.-.002;e[14]=clip.w;
      mirrorCamera.projectionMatrixInverse.copy(mirrorCamera.projectionMatrix).invert();
      const originalTarget=renderer.getRenderTarget(),shadow=renderer.shadowMap.autoUpdate;
      const shadowPending=renderer.shadowMap.needsUpdate,xr=renderer.xr.enabled;
      const shown=[];
      for(const piece of pieces)if(piece.visible){shown.push(piece);piece.visible=false;}
      renderer.xr.enabled=false;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;
      try {
        renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,mirrorCamera);
        lastTime=time;lastEye.copy(eye);
        mat.uniforms.planarWeight.value=activeWeight;
      } finally {
        renderer.shadowMap.autoUpdate=shadow;renderer.shadowMap.needsUpdate=shadowPending;
        renderer.xr.enabled=xr;renderer.setRenderTarget(originalTarget);
        for(const piece of shown)piece.visible=true;
      }
    }
    return {
      tile,
      release(mesh){pieces.delete(mesh);},
      update(t,camera){
        mat.uniforms.elapsed.value=t;
        const position=camera.position;
        const reach=Math.abs(position.x-trail.riverX(position.z));
        const height=position.y;
        activeWeight=height<.02?0:(1-THREE.MathUtils.smoothstep(height,35,95))*(1-THREE.MathUtils.smoothstep(reach,66,145));
        const age=t-lastTime;
        mat.uniforms.planarWeight.value=age>=0&&age<.7&&lastEye.distanceToSquared(position)<340?activeWeight:0;
      },
      dispose(){pieces.clear();target.dispose();}
    };
  }

  function showWithinFog(object,position,reach2) {
    const bounds=object.isInstancedMesh?object.boundingBox:object.geometry.boundingBox;
    const dx=Math.max(0,bounds.min.x-position.x,position.x-bounds.max.x);
    const dz=Math.max(0,bounds.min.z-position.z,position.z-bounds.max.z);
    object.visible=dx*dx+dz*dz<reach2;
  }

  window.makeLandscape=function makeLandscape(scene,quality,trail=window.Trail){
    const lite=quality==='low'||quality==='mobile'||Boolean(quality&&quality.mobile);
    const maps={mossColor:loadImage('moss-color',true,true),earthColor:loadImage('trail-color',true,true),
      gravelColor:loadImage('gravel-color',true,true),mossNormal:loadImage('moss-normal',true,false),
      earthNormal:loadImage('trail-normal',true,false),gravelNormal:loadImage('gravel-normal',true,false)};
    const material=groundMaterial(maps,lite), sky=createSky(scene);
    const river=createRiver(scene,lite,trail,sky);
    const size=trail.halfSize||820, tileSize=492;
    function terrainTile(x0,x1,z0,z1,aerial=false){
      const ground=new THREE.Mesh(groundGrid(trail,x0,x1,z0,z1,lite,aerial),material);
      ground.name='Rainforest terrain';
      ground.receiveShadow=true;
      ground.geometry.computeBoundingBox();
      const wet=river.tile(x0,x1,z0,z1);
      if(wet)wet.geometry.computeBoundingBox();
      return wet?[ground,wet]:[ground];
    }
    function buildScenery(step,aerial=false){
      const start=scene.children.length;
      for(let z=-size;z<size;z+=step){
        for(let x=-size;x<size;x+=step)scene.add(...terrainTile(x,Math.min(x+step,size),z,Math.min(z+step,size),aerial));
      }
      return scene.children.slice(start);
    }
    const scenery=buildScenery(tileSize);
    const firstStone=scene.children.length;
    scatterStones(scene,maps,lite,trail);
    const stones=scene.children.slice(firstStone);
    let wideView,wide=false;
    const cull=(object,position,reach2)=>{
      if(object.name==='Rainforest terrain'||object.name==='Rainforest river')showWithinFog(object,position,reach2);
    };
    scene.userData.forestTerrain={tile:terrainTile,release:river.release,cull};
    return {
      update(time,camera){
        river.update(time,camera);
        const {position}=camera;
        const reach=2.08/(scene.fog?.density||.000001),reach2=reach*reach;
        const wideRequested=lite&&position.y>(wide?800:1050);
        if(wideRequested!==wide){
          wide=wideRequested;
          if(wideRequested&&!wideView)wideView=buildScenery(size/2,true);
          for(const object of (wide?scenery:wideView))object.visible=false;
        }
        for(const object of (wide?wideView:scenery))showWithinFog(object,position,reach2);
        for(const rock of stones){
          if(position.y>175)rock.visible=false;
          else showWithinFog(rock,position,reach2);
        }
      },
      dispose(){river.dispose();for(const texture of Object.values(maps))texture.dispose();}
    };
  };
})();
