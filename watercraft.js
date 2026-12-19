/* Small personal watercraft and a floating wake aligned with the rider. */
(() => {
  'use strict';
  window.makeWatercraft=()=>{
    const T=window.THREE;
    const group=new T.Group();
    const boar=window.makeBoar();
    const shell=new T.MeshStandardMaterial({color:0xdf6030,metalness:.18,roughness:.33});
    const trim=new T.MeshStandardMaterial({color:0x242528,roughness:.78});
    const metal=new T.MeshStandardMaterial({color:0x9ea9ad,metalness:.65,roughness:.31});
    function part(material,x,y,z,sx,sy,sz){
      const mesh=new T.Mesh(new T.SphereGeometry(1,16,10),material);
      mesh.position.set(x,y,z);
      mesh.scale.set(sx,sy,sz);
      mesh.castShadow=true;
      group.add(mesh);
      return mesh;
    }
    part(trim,0,-.06,.08,.57,.28,1.46);
    part(shell,0,.13,-.12,.63,.3,1.61);
    part(trim,0,.39,.38,.3,.14,.77);
    part(shell,0,.47,-.71,.38,.26,.56);
    part(metal,0,.69,-.55,.24,.065,.075);
    boar.group.scale.setScalar(.8);
    boar.group.position.set(0,.39,.17);
    group.add(boar.group);
    const foam=new T.Group(), wakes=[];
    for(const side of [-1,1]){
      const ribbon=new T.Mesh(new T.PlaneGeometry(.21,3),new T.MeshBasicMaterial({
        color:0xd3eddf,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide
      }));
      ribbon.rotation.x=-Math.PI/2;
      ribbon.rotation.z=side*.24;
      ribbon.position.set(side*.47,0,2.55);
      foam.add(ribbon);
      wakes.push(ribbon);
    }
    return {group,foam,update(time,speed,steer){
      boar.update(time,0,steer);
      for(const ribbon of wakes){
        ribbon.material.opacity=Math.min(.32,Math.abs(speed)*.029)*(.88+.12*Math.sin(time*7));
        ribbon.scale.y=1+Math.min(1,Math.abs(speed)*.045);
      }
    }};
  };
})();
