/* Shared metre-based coordinates for simulation, scenery and navigation. */
(function () {
  'use strict';
  const halfSize = 2460;
  const { abs, sin, cos, min, max } = Math;
  function smooth(a,b,t) {
    const f = max(0,min(1,(t-a)/(b-a)));
    return f*f*(3-2*f);
  }
  const riverX = z => 79*sin(z/144-.3)+38*sin(z/65+.22)+16*sin(z/36-.6);
  const riverWidth = z => 37+5*sin(z/63)+3.4*cos(z/29);
  const roadWidth = z => 6.1+.65*sin(z/43)+.32*cos(z/22);
  const roadX = z => riverX(z)-riverWidth(z)*.5-10.5-4.5*cos(z/50)-2.6*sin(z/26);
  function ground(x,z) {
    const center = riverX(z);
    const bank = abs(x-center) - riverWidth(z)*.5;
    const trail = abs(x-roadX(z));
    if(bank<-1.8) return -1.1-min(4,-bank*.45);
    const roadLevel = 2.25+.45*sin(z/40)+.22*sin(z/15);
    const floodplain = roadLevel*smooth(-.3,6,bank) - (1-smooth(-1.8,.4,bank))*.8;
    const margin=smooth(roadWidth(z)*.52,25,trail);
    const hill=smooth(19,135,bank);
    const rough=sin(x*.044+sin(z*.043))*.68+cos(z*.057-x*.031)*.46+sin(x*.19+z*.082)*.1;
    const upland=11+9*sin(x*.017+z*.010)+6*sin(z*.031-x*.008)+10*smooth(125,330,bank);
    return floodplain+margin*smooth(1,11,bank)*rough + margin*hill*upland;
  }
  const habitatLabels={
    water:'河道',wetland:'河岸湿地',gap:'林窗与林缘',bamboo:'湿润竹林',canopy:'低地常绿雨林',upland:'坡地雨林'
  };
  function habitat(x,z){
    const edge=abs(x-riverX(z))-riverWidth(z)*.5;
    const canopy=.53+.24*sin(x*.013+z*.011)+.15*cos(x*.027-z*.018)+.08*sin(z*.054+x*.015);
    const id=edge<0?'water':edge<9?'wetland':canopy<.25?'gap':
      edge<90&&sin(x*.027+z*.016)+cos(z*.015)>.87?'bamboo':edge>96&&ground(x,z)>17?'upland':'canopy';
    return {id,label:habitatLabels[id],edge,canopy};
  }
  const huts=[];
  function add(z,side,offset,rot,scale) {
    const x=side==='trail'?roadX(z)-offset:riverX(z)+riverWidth(z)*.5+offset;
    huts.push({x,z,rot,scale});
  }
  add(62,'trail',12.2,-.05,1);
  add(31,'far',7.4,3.2,1.15);
  add(13,'far',8.2,3.06,.88);
  add(-10,'trail',13,-.32,.88);
  add(-192,'trail',14,.18,1.08);
  add(-222,'far',8,3.08,1.04);
  add(-385,'trail',15,.2,.91);
  add(-518,'far',9,3.2,1.1);
  add(-536,'far',7,3.18,.92);
  add(-695,'trail',15,-.26,1.05);
  add(271,'trail',13,.05,1.07);
  add(410,'far',7.6,3.04,1);
  add(429,'far',9,3.15,.86);
  add(625,'trail',14,-.14,1.07);
  for (const z of [-2260,-1930,-1510,-949,986,1435,1770,2180]) {
    add(z,'trail',12.5,.06,1.03);
    add(z+16,'far',9,3.1,1.13);
    add(z-9,'far',10,3.16,.89);
  }

  function buildBridge(z,width=6.3) {
    const samples=[z-width/2,z,z+width/2];
    const west=min(...samples.map(p=>riverX(p)-riverWidth(p)/2));
    const east=max(...samples.map(p=>riverX(p)+riverWidth(p)/2));
    return {z,width,start:min(roadX(z)-4,west-12),end:east+14,
      flatStart:west-4,flatEnd:east+4,height:3.35};
  }
  const bridges=[-2175,-1650,-1120,-615,-280,72,515,1050,1550,2050].map(z=>buildBridge(z,z===72?7:6.3));
  // Small riverside settlements sit behind the walkable bank and outside bridge approaches.
  for(const [centre,shore] of [[-720,'far'],[-360,'trail'],[180,'far'],[730,'trail'],[1320,'far'],[-1330,'trail']]){
    for(const [delta,offset,rotation,scale] of [[-17,12,.16,.84],[5,20,-.23,1.13],[26,15,.41,.94]]){
      const z=centre+delta;
      const x=shore==='trail'?roadX(z)-offset:riverX(z)+riverWidth(z)*.5+offset;
      if(huts.some(h=>Math.hypot(h.x-x,h.z-z)<12)||bridges.some(b=>abs(b.z-z)<15))continue;
      add(z,shore,offset,rotation+(shore==='far'?Math.PI:0),scale);
    }
  }
  const expansionBridgeStep=492;
  function extraBridge(z){
    const center=Math.round(z/expansionBridgeStep)*expansionBridgeStep;
    return abs(center)>halfSize?buildBridge(center):null;
  }
  function bridgeAt(x,z,padding=0) {
    const match=b=>abs(z-b.z)<=b.width/2+padding&&x>=b.start-padding&&x<=b.end+padding;
    if(abs(z)<=halfSize)return bridges.find(match);
    if(abs(z-Math.round(z/expansionBridgeStep)*expansionBridgeStep)>3.2+padding)return;
    const candidate=extraBridge(z);
    if(candidate&&match(candidate))return candidate;
  }
  function deckHeight(b,x,z) {
    const level=ground(x,z);
    const blend=smooth(b.start,b.flatStart,x)*(1-smooth(b.flatEnd,b.end,x));
    return level+(b.height-level)*blend+.035;
  }
  function surface(x,z) {
    const bridge=bridgeAt(x,z);
    return bridge?deckHeight(bridge,x,z):ground(x,z);
  }
  window.Trail=window.RainforestTrail={endless:true,halfSize,riverX,riverWidth,roadX,roadWidth,ground,habitat,huts,bridges,bridgeAt,deckHeight,surface,extraBridge,expansionBridgeStep};
})();
