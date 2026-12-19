(() => {
  'use strict';
  window.makeWatercraft=()=>{
    const T=window.THREE, jet=window.makeRider('jet');
    const foam=new T.Group(), wakes=[];
    // Tapered wake with broken, scrolling crests at each chine.
    const noise=document.createElement('canvas');noise.width=128;noise.height=256;
    const ctx=noise.getContext('2d');
    for(let i=0;i<3500;i++){
      const x=Math.random()*128,y=Math.random()*256;
      ctx.fillStyle='rgba(223,248,243,'+Math.pow(Math.sin(Math.PI*x/128),3)*Math.random()+')';
      ctx.beginPath();ctx.ellipse(x,y,Math.random()*4,1+Math.random()*7,.33,0,Math.PI*2);ctx.fill();
    }
    const map=new T.CanvasTexture(noise);map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;
    const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide});
    for(const side of [-1,1]){
      const g=new T.PlaneGeometry(1,1,1,16),p=g.attributes.position;
      for(let i=0;i<p.count;i++){
        const t=.5-p.getY(i);
        p.setXYZ(i,side*(.47+t*.97)+p.getX(i)*(.18+t*.82),.034,t*4.1);
      }
      const ribbon=new T.Mesh(g,mat);ribbon.position.z=.41;
      foam.add(ribbon);wakes.push(ribbon);
    }
    return {group:jet.group,foam,update(time,speed,steer){
      jet.update(time,speed,steer);
      const thrust=Math.min(1,Math.abs(speed)*.09);
      mat.opacity=.83*thrust;map.offset.y=time*1.5;
      for(const ribbon of wakes)ribbon.scale.z=.27+.74*thrust;
    }};
  };
})();
