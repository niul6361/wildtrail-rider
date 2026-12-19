/* Timber crossings and wildlife share the same positions as the route map. */
(function () {
  'use strict';
  const T=THREE, trail=window.RainforestTrail||Trail;
  const material=(color,roughness=.84)=>new T.MeshStandardMaterial({color,roughness});
  const cube=new T.BoxGeometry(1,1,1);
  const oval=new T.SphereGeometry(1,12,8);
  const pole=new T.CylinderGeometry(1,1,1,7);
  const up=new T.Vector3(0,1,0);
  const scale=(object,x,y,z)=>{object.scale.set(x,y,z);return object;};
  function shape(parent,geo,mat,x,y,z,sx,sy,sz) {
    const mesh=new T.Mesh(geo,mat);
    mesh.position.set(x,y,z);
    scale(mesh,sx,sy,sz);
    mesh.castShadow=true;
    parent.add(mesh);
    return mesh;
  }
  function member(parent,geom,mat,a,b,wide,deep=wide) {
    const delta=new T.Vector3().subVectors(b,a);
    const mesh=shape(parent,geom,mat,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,wide,delta.length(),deep);
    mesh.quaternion.setFromUnitVectors(up,delta.normalize());
    return mesh;
  }
  const vec=(x,y,z)=>new T.Vector3(x,y,z);

  function batchChildren(group) {
    const batches=new Map();
    for(const mesh of group.children) {
      if(mesh.isInstancedMesh)continue;
      const key=mesh.geometry.id+':'+mesh.material.id;
      if(!batches.has(key))batches.set(key,[]);
      batches.get(key).push(mesh);
    }
    for(const meshes of batches.values()){
      const first=meshes[0];
      const batch=new T.InstancedMesh(first.geometry,first.material,meshes.length);
      meshes.forEach((mesh,index)=>{mesh.updateMatrix();batch.setMatrixAt(index,mesh.matrix);});
      batch.castShadow=true;batch.receiveShadow=true;
      group.remove(...meshes);group.add(batch);
    }
  }

  function woodMaterial() {
    const canvas=document.createElement('canvas');
    canvas.width=256;canvas.height=64;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#927455';ctx.fillRect(0,0,256,64);
    for(let i=0;i<125;i++){
      const y=(i*11.83)%64, depth=Math.sin(i*4.19)*.5+.5;
      ctx.strokeStyle=i%2?'rgba(45,29,19,'+(.03+depth*.17)+')':'rgba(215,171,116,'+(.038+depth*.12)+')';
      ctx.lineWidth=i%4===0?1.4:.6;
      ctx.beginPath();ctx.moveTo(0,y);
      ctx.quadraticCurveTo(117,y+Math.sin(i*1.8)*3.5,256,y);
      ctx.stroke();
    }
    const bark=new T.CanvasTexture(canvas);
    bark.colorSpace=T.SRGBColorSpace;
    return new T.MeshStandardMaterial({map:bark,roughness:.93});
  }

  function buildBridges(scene) {
    const planks=woodMaterial(), cedar=material(0x624b38), rock=material(0x716c55);
    const signs=material(0xc69d55), brace=material(0x413225);
    for(const bridge of trail.bridges) {
      const {start,end,z,width,flatStart,flatEnd}=bridge;
      const platform=new T.Group();
      platform.name='Timber crossing';
      scene.add(platform);
      const num=Math.ceil((end-start)/.62), step=(end-start)/num;
      const surface=new T.InstancedMesh(cube,planks,num);
      const placement=new T.Object3D(), tint=new T.Color();
      for(let i=0;i<num;i++) {
        const x=start+(i+.5)*step;
        const slope=(trail.deckHeight(bridge,x+.18,z)-trail.deckHeight(bridge,x-.18,z))/.36;
        placement.position.set(x,trail.deckHeight(bridge,x,z)-.105,z);
        placement.rotation.set(0,0,Math.atan(slope));
        placement.scale.set(step*.982,.21,width);
        placement.updateMatrix();
        surface.setMatrixAt(i,placement.matrix);
        const value=.77+.22*(Math.sin(i*4.612)*.5+.5);
        surface.setColorAt(i,tint.setRGB(value,value*.98,value*.93));
      }
      surface.castShadow=true;surface.receiveShadow=true;
      platform.add(surface);
      for(const side of [-1,1]){
        const edge=z+side*(width/2-.23);
        let previous=null;
        const supports=Math.ceil((flatEnd-flatStart)/4.2);
        for(let i=0;i<=supports;i++){
          const x=flatStart+(flatEnd-flatStart)*i/supports;
          const h=trail.deckHeight(bridge,x,z);
          const point=vec(x,h+.98,edge);
          member(platform,cube,cedar,vec(x,h-.40,edge),point,.24,.24);
          if(previous){
            member(platform,cube,cedar,previous,point,.13,.17);
            member(platform,cube,cedar,previous.clone().add(vec(0,-.48,0)),point.clone().add(vec(0,-.48,0)),.09,.12);
            if(i%2===0){
              const bed=trail.ground(x,edge)-.3;
              member(platform,cube,brace,vec(x,bed,edge),vec(x,h,edge),.37,.37);
              member(platform,cube,brace,vec(x,Math.max(bed,-.55),edge),vec(previous.x,h-.25,edge),.15,.19);
            }
          }
          previous=point;
        }
      }
      for(const x of [flatStart-1,flatEnd+1]) {
        const h=trail.deckHeight(bridge,x,z);
        shape(platform,cube,rock,x,h-.45,z,1.5,.66,width+.25).receiveShadow=true;
      }
      for(const x of [start+1.8,end-1.8]) {
        const edge=z-width/2-.7, y=trail.ground(x,edge);
        shape(platform,pole,cedar,x,y+.78,edge,.08,1.56,.08);
        shape(platform,cube,signs,x,y+1.37,edge,.14,.28,.73);
      }
      batchChildren(platform);
    }
  }

  function deer() {
    const g=new T.Group(), brown=material(0x93603e), back=material(0x71472f), cream=material(0xe1c9a2);
    const black=material(0x30241b), horn=material(0xac8e64);
    shape(g,oval,brown,0,.92,.08,.236,.34,.61);
    shape(g,oval,back,0,1.09,.08,.21,.22,.55);
    member(g,oval,brown,vec(0,1.04,-.29),vec(0,1.55,-.61),.156,.15);
    shape(g,oval,brown,0,1.48,-.62,.137,.24,.196).rotation.x=.63;
    shape(g,oval,cream,0,1.4,-.78,.095,.073,.18);
    shape(g,oval,black,0,1.407,-.937,.062,.046,.033);
    shape(g,oval,cream,0,1,.60,.11,.15,.055);
    const tail=shape(g,oval,brown,0,1.03,.66,.066,.124,.035);
    const legs=[];
    for(const side of [-1,1]) {
      shape(g,oval,black,side*.11,1.545,-.727,.026,.027,.025);
      shape(g,oval,brown,side*.14,1.642,-.57,.152,.045,.042).rotation.z=side*.40;
      shape(g,oval,cream,side*.162,1.652,-.596,.105,.028,.019).rotation.z=side*.40;
      const start=vec(side*.078,1.60,-.61), fork=vec(side*.125,1.86,-.53), tip=vec(side*.205,2.04,-.39);
      member(g,pole,horn,start,fork,.016);
      member(g,pole,horn,fork,tip,.012);
      member(g,pole,horn,fork,vec(side*.145,1.976,-.62),.009);
      for(let i=0;i<7;i++){
        const z=-.27+i*.109, y=.99+.11*Math.sin(i*.85);
        shape(g,oval,cream,side*(.215+.01*Math.sin(i)),y,z,.01,.019,.029);
      }
      for(const front of [true,false]) {
        const leg=new T.Group();
        leg.position.set(side*.142,.9,front?-.32:.43);
        g.add(leg);
        shape(leg,oval,brown,0,-.17,0,front?.047:.073,.243,.067);
        const shin=new T.Group();shin.position.set(0,-.38,front?0:.044);leg.add(shin);
        shape(shin,pole,brown,0,-.22,0,.023,.41,.024);
        shape(shin,oval,black,0,-.45,-.027,.029,.061,.059);
        legs.push({leg,shin,phase:(front===(side>0))?0:Math.PI});
      }
    }
    return {g,move(t,speed){tail.rotation.z=Math.sin(t*2.1)*.58;
      for(const {leg,shin,phase} of legs) {
        const step=t*5.3+phase;
        leg.rotation.x=Math.sin(step)*.31*speed;
        shin.rotation.x=Math.max(0,Math.cos(step))*.55*speed;
      }
    }};
  }

  function parrot() {
    const g=new T.Group(), red=material(0xb3372b), blue=material(0x28568c),
      ochre=material(0xd39632), beak=material(0xe5c9a1), dark=material(0x291b18);
    shape(g,oval,red,0,0,.014,.104,.115,.265);
    shape(g,oval,red,0,.08,-.191,.093,.099,.102);
    shape(g,oval,beak,0,.052,-.273,.057,.052,.093);
    shape(g,oval,dark,0,.018,-.32,.033,.045,.034);
    for(const side of [-1,1]) {
      const plume=shape(g,oval,blue,side*.033,-.02,.32,.032,.031,.31);
      plume.rotation.y=side*.07;
      shape(g,oval,dark,side*.08,.103,-.209,.014,.021,.019);
    }
    const wings=[-1,1].map(side=>{
      const wing=new T.Group();g.add(wing);
      shape(wing,oval,red,side*.22,0,.036,.259,.034,.111);
      shape(wing,oval,ochre,side*.32,0,.067,.21,.024,.079);
      for(let f=0;f<6;f++){
        const feather=shape(wing,oval,blue,side*(.28+.053*f),-.008,.125-.017*f,.025,.015,.132+.008*f);
        feather.rotation.y=-side*(.24+.06*f);
      }
      return wing;
    });
    return {g,move(t){const flap=Math.sin(t*10.4)*.73;wings[0].rotation.z=-flap;wings[1].rotation.z=flap;}};
  }

  function buildFlowersAndLilyPads(scene,near) {
    const leaf=material(0x467847), stem=material(0x506d3b), scarlet=material(0xc7522f);
    const gold=material(0xf1b547), pad=material(0x4e703d,.59), white=material(0xf3d6d8);
    pad.side=T.DoubleSide;
    const disk=new T.CircleGeometry(1,13,0,Math.PI*1.86);
    for(const crossing of trail.bridges){
      const flora=new T.Group();
      const {z,start,end}=crossing;
      scene.add(flora);
      near.push({group:flora,x:(start+end)/2,z,radius:150});
      for(let i=0;i<8;i++){
        const x=i%2===0?start+2+i*.8:end-i*.61;
        const dz=z+(i%4<2?-1:1)*(crossing.width*.5+2.1+(i%3)*1.35);
        const h=trail.ground(x,dz), height=.52+.23*(i%3);
        member(flora,pole,stem,vec(x,h,dz),vec(x,h+height,dz),.018);
        for(let k=0;k<4;k++){
          const angle=i*.8+k*2.4, dx=Math.cos(angle),dy=Math.sin(angle);
          const blade=shape(flora,oval,leaf,x+dx*.2,h+.26+k*.078,dz+dy*.2,.11,.021,.32);
          blade.rotation.set(.25+k*.12,angle,0,'YXZ');
          const bloom=shape(flora,oval,k%2?scarlet:gold,x+(k%2?.084:-.084),h+height+(k-1)*.07,dz,.135,.027,.028);
          bloom.rotation.z=k%2?.38:-.38;
        }
      }
      for(let i=0;i<15;i++){
        const pz=z+13+i*.68, px=trail.riverX(pz)+trail.riverWidth(pz)*.5-1.1-2*Math.sin(i*6.3);
        const size=.17+.21*(Math.sin(i*7.31)*.5+.5);
        const lily=shape(flora,disk,pad,px,.060,pz,size,size,1);
        lily.rotation.set(-Math.PI/2,0,i*1.7);
        if(i%4===0){
          for(let k=0;k<5;k++){
            const a=k*Math.PI*.4;
            shape(flora,oval,white,px+Math.sin(a)*.063,.098,pz+Math.cos(a)*.063,.045,.026,.044);
          }
          shape(flora,oval,gold,px,.126,pz,.034,.026,.034);
        }
      }
      batchChildren(flora);
    }
  }

  window.makeWildlife=function(scene,quality) {
    const near=[], actors=[];
    const low=quality==='low';
    buildBridges(scene);
    buildFlowersAndLilyPads(scene,near);
    for(const [i,b] of trail.bridges.entries()) {
      const deerZ=b.z+17;
      for(let k=0;k<(low?1:2);k++){
        const animal=deer();
        scene.add(animal.g);
        actors.push({...animal,bird:false,z:deerZ+6*k,x:trail.roadX(deerZ)-7-4*k,phase:i*1.4+k});
      }
      for(let k=0;k<(low?2:4);k++){
        const animal=parrot();
        scene.add(animal.g);
        actors.push({...animal,bird:true,z:b.z+5*k,x:trail.riverX(b.z)-9,phase:i+k*1.2});
      }
    }
    return {update(t,camera) {
      const p=camera.position, show=p.y<140;
      for(const {group,x,z,radius} of near) group.visible=show&&(p.x-x)**2+(p.z-z)**2<radius*radius;
      for(const a of actors){
        const range=a.bird?120:76;
        a.g.visible=show && (p.x-a.x)**2+(p.z-a.z)**2<range*range;
        if(!a.g.visible)continue;
        const dt=t*(a.bird?.41:.29)+a.phase, tilt=Math.sin(dt);
        const x=a.x+Math.cos(dt)*(a.bird?16:3.1);
        const z=a.z+tilt*(a.bird?24:3.7);
        const y=a.bird?9.6+Math.sin(dt*1.7)*3+Math.sin(t*5.2)*.13:trail.ground(x,z)+.033;
        a.g.position.set(x,y,z);
        a.g.rotation.y=-Math.atan2(-tilt*(a.bird?16:3.1),-Math.cos(dt)*(a.bird?24:3.7));
        if(a.bird)a.g.rotation.z=Math.sin(dt)*.22;
        a.move(t+a.phase,1);
      }
    }};
  };
})();
