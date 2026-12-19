/* Tropical flora uses a single cutout atlas and instanced, distance-selected plant meshes. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  function randomSource(s) {
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let a = Math.imul(s ^ (s >>> 15), s | 1);
      a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
      return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
    };
  }
  function stir(x, z, seed) {
    return Math.imul(x ^ (seed * 61), 73856093) ^ Math.imul(z ^ (seed * 47), 19349663);
  }
  const hs = (h,s,l) => 'hsl(' + Math.round(h) + ',' + Math.round(s) + '%,' + Math.round(l) + '%)';
  const V = (x,y,z) => new THREE.Vector3(x,y,z);

  function makeAtlas(low) {
    const size = low ? 256 : 512;
    const atlas = document.createElement('canvas');
    atlas.width = atlas.height = size * 4;
    const all = atlas.getContext('2d');
    const r = randomSource(918245);
    for (let k = 0; k < 16; k++) {
      const cell = document.createElement('canvas');
      cell.width = cell.height = size;
      const c = cell.getContext('2d');
      c.scale(size / 256, size / 256);
      function stroke(points, width, color) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(points[0], points[1]);
        if (points.length === 4) c.lineTo(points[2], points[3]);
        else c.quadraticCurveTo(points[2], points[3], points[4], points[5]);
        c.stroke();
      }
      function blade(x, y, dx, dy, w, sag, col, rib) {
        const mag = Math.hypot(dx,dy) || 1;
        const nx = -dy / mag * w, ny = dx / mag * w;
        const mx = x + dx * .5, my = y + dy * .5 + sag;
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(x,y);
        c.quadraticCurveTo(mx+nx,my+ny,x+dx,y+dy);
        c.quadraticCurveTo(mx-nx*.62,my-ny*.62,x,y);
        c.fill();
        if (rib) stroke([x,y,mx,my,x+dx,y+dy],w*.10+.12,rib);
      }
      function palmFrond(fern) {
        const count = fern ? 24 : 44;
        for (let i = count; i >= 1; i--) for (const side of [-1,1]) {
          const t = (i - .1 + r()*.18) / (count+1);
          const len = Math.pow(Math.sin(Math.PI*t),.66) * (fern ? 114 : 111) * (.88+r()*.12);
          const bx = 128 + side*1.5, by = 250 - t*244;
          const dx = side*len, dy = -len*(.22+t*.39) + (r()-.5)*5;
          const light = 22+14*t+7*r()+(side===1?6:0);
          if (!fern) blade(bx,by,dx,dy,2.8+4*Math.sin(Math.PI*t),5.5,hs(84+r()*12,42,light),hs(79,39,light+12));
          else {
            stroke([bx,by,bx+dx*.52,by+dy*.35,bx+dx,by+dy],.9,hs(84,48,light+3));
            for(let j=0;j<12;j++) {
              const a = j/12;
              const fx = bx + dx*a, fy = by+dy*(a*.7+a*a*.3);
              const l = Math.sin(Math.PI*(a*.82+.09))*Math.sin(Math.PI*t)*9.5;
              blade(fx,fy,side*l*.92,-l,1.2+l*.21,0,hs(85+8*r(),47,light+r()*7));
              blade(fx,fy,side*l*1.35,l*.58,1.1+l*.2,0,hs(87+7*r(),43,light-2+r()*6));
            }
          }
        }
        stroke([128,251,126,132,128,5],fern?1.25:2,hs(77,36,47));
        stroke([127,244,126,135,128,19],.48,hs(62,40,62));
      }
      if(k===0 || k===3) palmFrond(k===3);
      if(k===1) {
        // The natural splits of a banana blade leave irregular finger-like edges.
        for (const side of [-1,1]) {
          const steps=68;
          for(let j=0;j<steps;j++) {
            const t=j/steps, u=(j+1.15)/steps;
            const split=(j%17===6 || j%23===12) ? .82 : 1;
            const wid=v=>Math.pow(Math.max(0,Math.sin(Math.PI*v)),.74)*(100+5*Math.sin(v*24+side))*split;
            const bx=128, y=v=>248-242*v;
            const p=wid(t), q=wid(Math.min(1,u));
            const ll=side>0?37:29;
            const g=c.createLinearGradient(bx,0,bx+side*112,0);
            g.addColorStop(0,hs(89,43,ll+7+3*r()));
            g.addColorStop(.35,hs(94,49,ll+2+r()*5));
            g.addColorStop(.83,hs(97,43,ll-4+r()*5));
            g.addColorStop(1,hs(79,40,ll+3));
            c.fillStyle=g;
            c.beginPath(); c.moveTo(bx,y(t)); c.quadraticCurveTo(bx+side*p*.55,y(t)-p*.21,bx+side*p,y(t)-p*.59);
            c.lineTo(bx+side*q,y(u)-q*.59);
            c.quadraticCurveTo(bx+side*q*.55,y(u)-q*.21,bx,y(u)); c.closePath(); c.fill();
            stroke([bx,y(t),bx+side*p*.5,y(t)-p*.18,bx+side*p,y(t)-p*.6],.39,'rgba(193,211,112,.32)');
          }
        }
        stroke([128,250,127,130,128,6],2.2,'#bbbc69');
      }
      if(k===2 || k===7) {
        // A real branching twig, with separated pairs of elliptical or lanceolate leaves.
        const bamboo = k===7;
        stroke([129,249,117,154,126,12],bamboo?1.5:3,'#766b45');
        for(let j=0;j<12;j++) for(const side of [-1,1]) {
          const t=(j+.25+((side+1)*.26))/13;
          const y=229-t*203, x=125;
          const length=(.36+.64*Math.pow(Math.sin(Math.PI*t),.64))*(83+r()*16);
          stroke([x,y,x+side*length*.52,y-9,x+side*length,y-36],1.25,'#747447');
          for(let n=0;n<(bamboo?5:7);n++) {
            const sub=(n+.1)/7;
            const ox=x+side*length*sub, oy=y-sub*(16+sub*18);
            const scale=(10+r()*12)*(1-sub*.2);
            const light=24+r()*16+(t*5)+(side<0?3:0);
            const dx=(.25+r()*.95)*scale*side;
            const dy=(n%2?1:-1)*(bamboo?1.68:.97)*scale;
            blade(ox,oy,dx,dy,scale*(bamboo?.13:.48),1,hs(89+r()*20,36+r()*13,light),hs(83,37,light+6));
          }
        }
      }
      if (k===4 || k===5) {
        const palm=k===5;
        c.fillStyle=palm?'#88816b':'#685e50';
        c.fillRect(0,0,256,256);
        for(let i=0;i<2400;i++){
          const x=r()*256,y=r()*256,l=1+r()*(palm?9:60);
          stroke([x,y,x+(r()-.5)*3,y+l],r()*2+.15,r()>.48?'rgba(25,27,18,.14)':'rgba(202,196,155,.15)');
        }
        if(palm) for(let j=0;j<15;j++) {
          const y=j*18-1+r()*2;
          stroke([-4,y,102,y+4,260,y-1],2+r()*2,'rgba(40,45,29,.5)');
          stroke([-4,y+3,102,y+6,260,y+1],1.2,'rgba(219,206,163,.53)');
        }
        for(let i=0;i<190;i++){
          const x=r()*256,y=r()*256, f=r()*9+1;
          c.fillStyle=r()>.5?'rgba(98,109,66,.16)':'rgba(187,181,145,.23)';
          c.beginPath();c.ellipse(x,y,f,f*(.2+r()),r()*2,0,TAU);c.fill();
        }
      }
      if(k===6) {
        for(let j=0;j<70;j++){
          const a=r()*2-1, x=128+(r()-.5)*90, l=65+r()*155;
          blade(x,247+4*r(),a*(32+96*r()),-l*(1-Math.abs(a)*.33),2.5+r()*3.8,-r()*33,hs(66+r()*27,38+r()*19,25+r()*22));
        }
      }
      function drawDistantBroadleaf(kind) {
        const start=V(125+r()*9,249,0), trunk=V(125+r()*14,112,0);
        stroke([start.x,start.y,128,157,trunk.x,trunk.y],kind===2?8:6,'#615d4c');
        stroke([start.x-1,start.y,125,161,trunk.x-1,trunk.y],1.5,'#99937b');
        const crown=[];
        for(let i=0;i<25;i++){
          const a=i*2.4+r()*.6, u=Math.sqrt((i+.3)/25);
          const xx=128+Math.cos(a)*u*(kind===2?91:80), yy=67+Math.sin(a)*u*(kind===1?47:43)+u*7;
          stroke([128,142+r()*31,xx*.55+128*.45,yy+43,xx,yy+9],2+4*(1-u),'#5a5748');
          crown.push({x:xx,y:yy,s:19+r()*15});
        }
        crown.sort((a,b)=>a.y-b.y);
        for(const cl of crown){
          for(let n=0;n<120;n++){
            const a=r()*TAU, d=Math.sqrt(r()), dx=Math.cos(a)*cl.s*d, dy=Math.sin(a)*cl.s*d*.70;
            const x=cl.x+dx,y=cl.y+dy;
            const lum=clamp(24+(-dy*.45-dx*.16)+r()*11+(cl.y<68?3:0),15,51);
            const sl=1.8+r()*3.2;
            c.fillStyle=hs(89+r()*20-(lum>42?10:0),27+r()*17,lum);
            c.beginPath(); c.ellipse(x,y,sl*1.3,sl*.62,(r()-.5)*2.1,0,TAU); c.fill();
          }
        }
      }
      function drawDistantPalm(banana) {
        const x=128+(r()-.5)*16,y=banana?120:77;
        stroke([111,250,112,174,x,y],banana?8:5,'#797963');
        stroke([109.8,249,111,172,x-1.3,y],1.65,'#b0a58a');
        for(let i=0;i<12;i++) {
          const a=(i+.25)*TAU/12;
          const dx=Math.cos(a)*(89+r()*23),dy=Math.sin(a)*24+20+r()*18;
          for(let j=0;j<29;j++) {
            const t=(j+.3)/30, sag=-51*Math.sin(Math.PI*t),px=x+dx*t,py=y+dy*t+sag;
            const l=Math.sin(Math.PI*t)*22+3;
            if(banana) {
              blade(px,py,dx*.05-Math.sign(dx)*l*.46,l*.7,l*.43,1,hs(94+5*r(),42,29+r()*10));
              blade(px,py,dx*.08+Math.sign(dx)*l*.5,-l*.8,l*.46,0,hs(84+5*r(),40,33+r()*10));
            } else {
              blade(px,py,Math.sign(dx)*l*.7,l+5,1.6,1,hs(91+r()*13,36,23+r()*11));
              blade(px,py,Math.sign(dx)*l*.8,l*.35+8,1.3,0,hs(84+r()*14,36,32+r()*12));
            }
          }
          stroke([x,y,x+dx*.53,y+dy*.5-95,x+dx,y+dy],.95,'#7d864e');
        }
      }
      if(k>=8 && k<=10 || k===15) drawDistantBroadleaf(k===15?2:k-8);
      if(k===11 || k===12 || k===14) drawDistantPalm(k===14);
      if(k===13){
        for(let i=0;i<19;i++){
          const x=128+(r()-.5)*27, y=20+r()*100,dx=(r()-.5)*136;
          stroke([x,249,x+dx*.25,144,x+dx,y],1.7,'#66774e');
          for(let j=0;j<48;j++){
            const t=r(),px=x+dx*(t*.5+t*t*.5),py=249-(249-y)*t, lx=(r()-.5)*53;
            if(t<.3) continue;
            stroke([px,py,px+lx,py-10],.55,'#70814d');
            for(let b=0;b<6;b++) blade(px+lx*(b/6),py-10*b/6,(r()-.5)*16,5+r()*10,1.6,0,hs(88+r()*15,40,24+r()*19));
          }
        }
      }
      all.drawImage(cell,(k%4)*size,Math.floor(k/4)*size);
    }
    const tex = new THREE.CanvasTexture(atlas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = low ? 2 : 4;
    return tex;
  }

  // All parts of one species share an indexed mesh and one atlas material.
  class Model {
    constructor() { this.p=[]; this.n=[]; this.uv=[]; this.ix=[]; this.wind=[]; }
    vert(x,y,z,nx,ny,nz,slot,u,v,w) {
      const i=this.p.length/3;
      this.p.push(x,y,z); this.n.push(nx,ny,nz);
      this.uv.push(((slot%4)+.005+u*.99)/4,(3-Math.floor(slot/4)+.005+v*.99)/4);
      this.wind.push(w || 0); return i;
    }
    quad(a,b,c,d) {this.ix.push(a,b,d,b,c,d);}
    tube(points,radii,slot,sides) {
      const base=this.p.length/3;
      let prev=null;
      for(let j=0;j<points.length;j++){
        const p=points[j];
        const dir=points[Math.min(j+1,points.length-1)].clone().sub(points[Math.max(0,j-1)]).normalize();
        let side=prev ? prev.clone().addScaledVector(dir,-prev.dot(dir)).normalize() : V(0,0,1).cross(dir).normalize();
        if(side.lengthSq()<.1) side=V(1,0,0).cross(dir).normalize();
        prev=side;
        const side2=dir.clone().cross(side).normalize();
        for(let i=0;i<=sides;i++){
          const a=i*TAU/sides, normal=side.clone().multiplyScalar(Math.cos(a)).addScaledVector(side2,Math.sin(a));
          const off=normal.clone().multiplyScalar(radii[j]);
          this.vert(p.x+off.x,p.y+off.y,p.z+off.z,normal.x,normal.y,normal.z,slot,i/sides,j/(points.length-1),0);
          if(i>0 && j>0){
            const q=base+j*(sides+1)+i;
            this.quad(q,q-1,q-sides-2,q-sides-1);
          }
        }
      }
    }
    ribbon(slot,x,y,z,a,len,rise,drop,width,steps,tilt=0) {
      const ca=Math.cos(a),sa=Math.sin(a),base=this.p.length/3;
      for(let j=0;j<=steps;j++){
        const t=j/steps, w=width*(.65+.35*Math.sin(t*Math.PI));
        const yy=y+rise*Math.sin(t*Math.PI*.88)+drop*t;
        const wi=t*t*.75+t*.25;
        const edge=.075*w*Math.sin(t*Math.PI);
        for(const s of [-1,0,1]){
          const offset=s*w*.5;
          const ox=x+ca*len*t - sa*offset, oz=z+sa*len*t + ca*offset;
          this.vert(ox,yy+offset*tilt+(s===0?edge:0),oz,-.08*ca,.994,-.08*sa,slot,(s+1)/2,t,wi);
        }
        if(j>0) for(let q=0;q<2;q++) {const k=base+j*3+q;this.quad(k-3,k-2,k+1,k);}
      }
    }
    billboard(slot,width,height) {
      const v=(x,y,u,v)=>this.vert(x,y,0,0,1,0,slot,u,v,0);
      this.quad(v(-width*.5,0,0,0),v(width*.5,0,1,0),v(width*.5,height,1,1),v(-width*.5,height,0,1));
    }
    finish(){
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
      g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
      g.setAttribute('leafMotion',new THREE.Float32BufferAttribute(this.wind,1));
      g.setIndex(this.ix); g.computeBoundingSphere(); return g;
    }
  }

  const dimensions=[[17,20],[14,19],[21,22],[18,20],[14,16],[10,14],[10,8]];
  function treeModel(kind,low) {
    const mdl=new Model(), r=randomSource(67000+kind*140);
    if(kind<=2) {
      const height=dimensions[kind][1], span=dimensions[kind][0];
      const p=[V(0,0,0),V(.2,height*.28,-.1),V(-.23,height*.51,.22),V(.24,height*.72,.15)];
      mdl.tube(p,[.5,.33,.25,.13],4,7);
      for(let j=0;j<6;j++){
        const a=j*TAU/6+r()*.6;
        mdl.tube([V(Math.cos(a)*1.1,0,Math.sin(a)*1.1),V(Math.cos(a)*.51,.32,Math.sin(a)*.51),V(.1,1.2,0)],[.27,.22,.13],4,4);
      }
      const crowns=low?12:17;
      for(let j=0;j<crowns;j++){
        const a=j*2.401+r()*.58, k=Math.sqrt((j+.25)/crowns);
        const d=(.6+.4*r())*k*span*.42;
        const bx=Math.cos(a)*d,bz=Math.sin(a)*d,by=height*(.88-.25*k+.07*r());
        const y0=height*(.41+r()*.19);
        mdl.tube([V(-.12,y0,.12),V(bx*.54,by-.65,bz*.5),V(bx,by,bz)],[.18*(1-k*.35),.105,.035],4,low?4:5);
        const count=low?6:8;
        for(let n=0;n<count;n++){
          const b=a+n*2.4+r()*.6, l=(2.0+r()*1.75)*span/17, h=.48+r()*1.3;
          mdl.ribbon(2,bx,by+(r()-.5)*.65,bz,b,l,h,-.45-r()*.57,1.75+r()*1.3,2,(r()-.5)*.8);
          if(!low && n%2===0) mdl.ribbon(2,bx+Math.cos(b)*l*.38,by+h*.62,bz+Math.sin(b)*l*.38,b+.92,l*.77,.55,-.78,1.8,2,.35);
        }
      }
    } else if(kind===3 || kind===4){
      const h=dimensions[kind][1]*.74, l=kind===3?2.2:-1.5;
      const crown=V(l,h,-.46);
      mdl.tube([V(0,0,0),V(l*.05,h*.22,.1),V(l*.3,h*.48,-.15),V(l*.8,h*.78,-.54),crown],[.34,.28,.24,.22,.26],5,8);
      for(let j=0;j<12;j++){
        const a=j*2.399+r()*.2, upper=j>7;
        const len=(upper?3.3:4.1)+r()*(kind===3?2.8:1.9);
        const rise=upper?1.8+r()*.8:1+r()*.7, dr=upper?.5+r():-1.4-r();
        mdl.ribbon(0,crown.x,crown.y+(upper?.18:0),crown.z,a,len,rise,dr,1.7+len*.13,low?5:7,(r()-.5)*.5);
        if(j<7) mdl.tube([crown,V(crown.x+Math.cos(a)*.27,h+.18,crown.z+Math.sin(a)*.27),V(crown.x+Math.cos(a)*.53,h-.3,crown.z+Math.sin(a)*.53)],[.14,.11,.10],5,4);
      }
    } else if(kind===5){
      for(let j=0;j<(low?6:9);j++){
        const a=j*2.4, len=r()*.9+.24, dx=Math.cos(a),dz=Math.sin(a),h=8.6+r()*4.8;
        const ox=dx*len,oz=dz*len;
        mdl.tube([V(ox,0,oz),V(ox+dx*.4,h*.55,oz+dz*.4),V(ox+dx*1.7,h,oz+dz*1.7)],[.115,.078,.025],5,5);
        for(let b=0;b<6;b++){
          const t=.48+b*.095;
          mdl.ribbon(7,ox+dx*1.7*t*t,h*t,oz+dz*1.7*t*t,a+b*2.28,1.2+r()*1.4,.74,-.46,1.45+r()*.55,2,(r()-.5)*.8);
        }
      }
    } else {
      for(let n=0;n<2;n++){
        const x=n*.91,z=-n*.52,h=n?2.4:3.25;
        mdl.tube([V(x,0,z),V(x+.1,h*.5,z),V(x+.22,h,z-.1)],[.24,.19,.115],5,6);
        for(let j=0;j<(n?6:10);j++){
          const a=j*2.4+.3*n,l=1.35+r()*2.05;
          mdl.ribbon(1,x+.22,h,z-.1,a,l,.75+r()*1.4,(j<5?-1:.4)+r()*.4,.63+r()*.8,5,(r()-.5)*.55);
        }
      }
    }
    return mdl.finish();
  }
  function understoryModel(kind,low) {
    if(kind===3){
      const m=new Model(),r=randomSource(1821);
      for(let i=0;i<(low?7:12);i++){
        const a=i*2.399, h=.62+r()*1.01, length=.34+r()*.54;
        m.tube([V(0,0,0),V(Math.cos(a)*.08,h*.58,Math.sin(a)*.08),V(Math.cos(a)*.24,h,Math.sin(a)*.24)],[.027,.019,.006],5,4);
        m.ribbon(6,Math.cos(a)*.14,h*.7,Math.sin(a)*.14,a,length,.13,.27,.7,3,.18);
      }
      return m.finish();
    }
    const m=new Model(),r=randomSource(670+kind);
    for(let u=0;u<(kind===1?2:1);u++){
      const x=u*.42,z=-u*.33;
      for(let j=0;j<(kind===2?6:(low?8:11));j++){
        const a=j*2.4+r()*.3, l=.46+r()*.73;
        if(kind===2) {
          m.ribbon(6,x,.03,z,a,l*.72,l*.16,l*.67,.95,2,(r()-.5)*.32);
        } else if(kind===1){
          m.ribbon(1,x,.13,z,a,l*.91,l*.46,l*(.17+r()*.4),.34+r()*.22,3,.27*Math.sin(a));
        } else {
          m.ribbon(3,x,.09,z,a,l*1.4,l*.58,l*(.04+r()*.23),.56+r()*.4,4,.22*Math.sin(a));
        }
      }
    }
    return m.finish();
  }

  // An elevated camera sees the tops of crowns. Each textured shell has two
  // sloping rings so its profile also holds up at a shallow viewing angle.
  function aerialCrown(kind, material) {
    const palm=kind===1, bamboo=kind===2;
    const random=randomSource(521+kind*97), side=256;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=side;
    const c=canvas.getContext('2d');
    const drawLeaf=(x,y,rx,ry,angle,color)=>{
      c.fillStyle=color;
      c.beginPath();c.ellipse(x,y,rx,ry,angle,0,TAU);c.fill();
    };
    if (palm) {
      for(let n=0;n<17;n++){
        const angle=n*2.4+.12*random(), len=68+random()*55;
        const curve=(random()-.5)*.65;
        const point=t=>[128+Math.cos(angle+curve*t)*t*len,128+Math.sin(angle+curve*t)*t*len];
        c.beginPath();c.moveTo(128,128);
        for(let j=1;j<=9;j++) c.lineTo(...point(j/9));
        c.strokeStyle=hs(66,32,32+n*.44);c.lineWidth=1.6;c.stroke();
        for(let j=1;j<38;j++)for(const sign of [-1,1]){
          const t=j/39,[x,y]=point(t), leafAngle=angle+curve*t+sign*(.67+.58*(1-t));
          const blade=(1.5+15*Math.sin(Math.PI*t)**.72)*(.84+.3*random());
          const dx=Math.cos(leafAngle),dy=Math.sin(leafAngle);
          const light=24+6*t+n*.48+(sign>0?5:0)+random()*5;
          c.fillStyle=hs(83+random()*16,41,light);
          c.beginPath();c.moveTo(x,y);
          c.quadraticCurveTo(x+blade*.48*dx-2.2*dy,y+blade*.48*dy+2.2*dx,x+blade*dx,y+blade*dy);
          c.quadraticCurveTo(x+blade*.58*dx+1.3*dy,y+blade*.58*dy-1.3*dx,x,y);c.fill();
        }
      }
      drawLeaf(128,128,5,4.8,.4,'#7c9348');
    } else {
      const lobes=bamboo?34:27;
      for(let n=0;n<lobes;n++){
        const a=n*2.4+.42*random(), r=(1-(n+.3)/lobes)**.52;
        const x=128+Math.cos(a)*r*(bamboo?89:91), y=128+Math.sin(a)*r*(bamboo?94:85);
        const span=(bamboo?18:25)+random()*(bamboo?8:13);
        drawLeaf(x,y,span*.79,span*.7,random(),hs(117,31,18+7*(1-r)));
        for(let i=0;i<(bamboo?110:165);i++){
          const angle=random()*TAU, d=Math.sqrt(random());
          const dx=Math.cos(angle)*d,dy=Math.sin(angle)*d;
          const length=(bamboo?2.4:2.6)+2.9*random();
          const light=24+11*(1-r)+5*(1-d)-4.8*(dx+dy)+random()*9;
          drawLeaf(x+dx*span,y+dy*span*.90,length*(bamboo?1.66:1.2),length*(bamboo?.37:.74),
            angle+random()*.6,hs((bamboo?94:101)+random()*16-.36*(light-20),32+random()*12,light));
        }
      }
    }
    const tex=new THREE.CanvasTexture(canvas);
    tex.colorSpace=THREE.SRGBColorSpace;
    material.map=tex;
    const coordinates=[], uv=[], indices=[], rims=10;
    const yEdge=palm?.61:bamboo?.51:.55, yTop=palm?.89:bamboo?.93:.96;
    coordinates.push(0,yTop,0);uv.push(.5,.5);
    for(const radius of [.54,1]){
      for(let i=0;i<rims;i++){
        const a=i*TAU/rims, x=Math.cos(a)*radius, z=Math.sin(a)*radius;
        coordinates.push(x*.5,yTop-(yTop-yEdge)*radius**1.65,z*.5);
        uv.push(.5+x*.5,.5-z*.5);
      }
    }
    for(let i=0;i<rims;i++){
      const a=1+i,b=1+(i+1)%rims;
      indices.push(0,b,a,a,b,b+rims,a,b+rims,a+rims);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(coordinates,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    return geometry;
  }

  window.makeForest = function(scene,quality,trail=window.Trail) {
    const low=quality==='low';
    const atlas=makeAtlas(low);
    const mat=new THREE.MeshLambertMaterial({map:atlas,side:THREE.DoubleSide,alphaTest:.43,color:0xb4ccaf});
    const distantMaterial=new THREE.MeshBasicMaterial({map:atlas,side:THREE.DoubleSide,alphaTest:.38,color:0xc4ccbd});
    const clock={value:0};
    mat.onBeforeCompile=shader=>{
      shader.uniforms.leafTime=clock;
      shader.vertexShader='attribute float leafMotion;\nuniform float leafTime;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec3 leafPos = (instanceMatrix * vec4(position, 1.)).xyz;
        float wind = sin(leafPos.x*.084+leafPos.z*.093+leafTime*1.14) + .44*sin(leafPos.z*.31+leafTime*1.83);
        transformed.x += wind*.060*leafMotion;
        transformed.y += wind*.027*leafMotion;`);
    };
    const temp=new THREE.Object3D(), tint=new THREE.Color();
    function batch(geo,material,cap,shadows) {
      const b=new THREE.InstancedMesh(geo,material,cap);
      b.name='Rainforest vegetation'; b.frustumCulled=false;
      b.count=0; b.castShadow=shadows; b.receiveShadow=shadows;
      b.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      b.setColorAt(0,new THREE.Color(1,1,1));
      b.instanceColor.setUsage(THREE.DynamicDrawUsage);
      scene.add(b); return b;
    }
    const treeMeshes=[],sprites=[],groundPlants=[];
    for(let k=0;k<7;k++){
      treeMeshes[k]=batch(treeModel(k,low),mat,260,true);
      const m=new Model(); m.billboard(8+k,...dimensions[k]);
      sprites[k]=batch(m.finish(),distantMaterial,2800,false);
    }
    for(let k=0;k<4;k++) groundPlants[k]=batch(understoryModel(k,low),mat,low?380:670,false);
    function put(b,x,y,z,a,scale,tone) {
      if(b.count>=b.instanceMatrix.count) return;
      temp.position.set(x,y,z);temp.rotation.set(0,a,0);temp.scale.setScalar(scale);temp.updateMatrix();
      b.setMatrixAt(b.count,temp.matrix);
      tint.setRGB(tone*.97,tone,tone*.94+.035);
      b.setColorAt(b.count,tint); b.count++;
    }
    // GLTF positions, normals and UVs packed once at build time. No external loader.
    const detailMaterials=[], detailTextures=[];
    const detail=Object.entries(window.trailMeshes).map(([name,[n,raw]],i)=>{
      const buf=Uint8Array.from(atob(raw),c=>c.charCodeAt(0)).buffer;
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(buf,0,3*n),3));
      g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(buf,12*n,3*n),3));
      g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(buf,24*n,2*n),2));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf,32*n),1));
      function load(suffix){
        const t=new THREE.TextureLoader().load('assets/'+name+suffix+'.jpg');
        t.flipY=false;t.anisotropy=low?2:4;detailTextures.push(t);return t;
      }
      const map=load('_diff_1k');map.colorSpace=THREE.SRGBColorSpace;
      const m=new THREE.MeshLambertMaterial({map,side:THREE.DoubleSide,alphaMap:i===3?null:load('_alpha'),alphaTest:i===3?0:.44});
      detailMaterials.push(m);
      const b=batch(g,m,(low?[15,7,95,3]:[40,20,300,7])[i],i!==2&&!low);
      b.receiveShadow=true;
      return b;
    });
    function undergrowth(cx,cz){
      const reach=low?14:23;
      for(let g=Math.floor(cz-reach);g<cz+reach;g++){
        for(const s of [-1,1]){
          const r=randomSource(stir(g,s,4025));
          const bank=r()<.48;
          const z=g+r(),x=bank?trail.riverX(z)+s*(trail.riverWidth(z)*.5+.74+r()*1.12):trail.roadX(z)+s*(trail.roadWidth(z)*.5+.64+r()*2.38);
          if(Math.abs(cx-x)>reach||trail.bridgeAt(x,z,1.7))continue;
          const y=trail.ground(x,z);
          if(bank&&y>-.24&&r()<.47)put(detail[3],x,y-.22,z,r()*TAU,.42+r()*.89,.61+r()*.23);
          if(!valid(x,z,.08,-2)||y<.07)continue;
          const k=r()<.65?0:1;
          put(detail[k],x,y-.04,z,r()*TAU,(k===1?4.6:2.37)*(.77+r()*.58),.6+r()*.38);
        }
      }
      for(let g=Math.floor(cz-reach);g<cz+reach;g++)for(const side of [-1,1]){
        const r=randomSource(stir(g,side,377));
        for(let n=0;n<(low?3:6);n++){
          const z=g+r(),x=trail.roadX(z)+side*(trail.roadWidth(z)*.5-.14+r()*1.24);
          if(Math.abs(cx-x)>reach||!valid(x,z,-.25,-2))continue;
          put(detail[2],x,trail.ground(x,z)-.017,z,r()*TAU,1.08+r()*1.68,.55+r()*.39);
        }
      }
    }
    const spacing=8.75, cache=new Map(), sectorSize=16, huts=trail.huts || [];
    function valid(x,z,extra, hutPadding=0) {
      if(!trail.endless&&(Math.abs(x)>trail.halfSize-2||Math.abs(z)>trail.halfSize-2))return false;
      if(trail.bridgeAt(x,z,extra+1.4) || Math.abs(x-trail.roadX(z))<trail.roadWidth(z)*.5+extra ||
         Math.abs(x-trail.riverX(z))<trail.riverWidth(z)*.5+extra*.42+.7) return false;
      for(const h of huts) {
        const rad=(h.scale || 1)*7+hutPadding;
        if(Math.abs(h.z-z)<rad && Math.abs(h.x-x)<rad && (h.x-x)**2+(h.z-z)**2<rad*rad) return false;
      }
      return true;
    }
    function loadCell(gx,gz){
      const sx=Math.floor(gx/sectorSize),sz=Math.floor(gz/sectorSize);
      const sector=sx+':'+sz;
      let cells=cache.get(sector);
      if(!cells){
        if(cache.size>=96)cache.delete(cache.keys().next().value);
        cells=new Map();cache.set(sector,cells);
      }
      const id=(gz-sz*sectorSize)*sectorSize+gx-sx*sectorSize;
      if(cells.has(id))return cells.get(id);
      const r=randomSource(stir(gx,gz,73)), x=(gx+r()*.9+.05)*spacing,z=(gz+r()*.9+.05)*spacing;
      let plant=null;
      const habitat=trail.habitat(x,z);
      if(valid(x,z,2.2,1) && r()>(habitat.id==='gap'?.46:habitat.id==='wetland'?.30:.10)){
        const bank=habitat.edge;
        const selector=r(); let k;
        if(habitat.id==='bamboo') k=selector<.76?5:3;
        else if(selector<(bank<32?.43:.24)) k=r()<.56?3:4;
        else if(selector<.49) k=bank<70?6:0;
        else if(selector<.58) k=5;
        else k=Math.floor(r()*3);
        const h=trail.ground(x,z);
        if(h>.16) plant={x,z,h,k,s:(.72+r()*.61)*(habitat.id==='upland'?1.28:1),a:r()*TAU,v:.78+r()*.30};
      }
      cells.set(id,plant); return plant;
    }
    const allBatches=[...treeMeshes,...sprites,...groundPlants,...detail];
    // Trim only close foreground vegetation between the chase lens and subject.
    const clearLens={value:0};
    for(const m of [mat,...detailMaterials.slice(0,3)]){
      const compile=m.onBeforeCompile;
      m.onBeforeCompile=shader=>{
        compile.call(m,shader);
        shader.uniforms.clearLens=clearLens;
        shader.vertexShader='varying vec3 lensPosition;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nlensPosition=mvPosition.xyz;');
        shader.fragmentShader='varying vec3 lensPosition;uniform float clearLens;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
          if(-lensPosition.z<clearLens && length(lensPosition.xy)<.63+.29*abs(lensPosition.z))discard;`);
      };
      m.customProgramCacheKey=()=>m===mat?'moving-leaves':'field-plants';
    }
    let aerialMeshes=null, overhead=false;
    function createAerialForest() {
      const groups=[[],[],[]],step=low?47:35,edge=Math.ceil(trail.halfSize/step);
      for(let gz=-edge;gz<edge;gz++)for(let gx=-edge;gx<edge;gx++){
        const r=randomSource(stir(gx,gz,1882));
        const x=(gx+.1+r()*.8)*step,z=(gz+.1+r()*.8)*step;
        if(Math.abs(x)>trail.halfSize-2||Math.abs(z)>trail.halfSize-2||!valid(x,z,3))continue;
        const habitat=trail.habitat(x,z);
        if(habitat.id==='gap'&&r()<.65)continue;
        const k=habitat.id==='bamboo'?5:Math.floor(r()*dimensions.length);
        groups[k<3?0:k===5?2:1].push({x,z,h:trail.ground(x,z),k,s:(low?1.86:1.5)+r()*.75,a:r()*TAU,v:.75+r()*.34});
      }
      const meshes=[];
      const stemGeo=new THREE.CylinderGeometry(.065,.19,1,4,1,true);
      stemGeo.translate(0,.5,0);
      const stems=new THREE.InstancedMesh(stemGeo,new THREE.MeshLambertMaterial({color:0x686754}),
        groups.reduce((count,plants)=>count+plants.length,0));
      stems.name='Aerial tree trunks';
      let stemIndex=0;
      for(const [kind,plants] of groups.entries()){
        const material=new THREE.MeshLambertMaterial({color:0xffffff,side:THREE.DoubleSide,alphaTest:.24});
        const mesh=new THREE.InstancedMesh(aerialCrown(kind,material),material,plants.length);
        mesh.name='Aerial tree crowns';
        for(const [i,p] of plants.entries()){
          const [width,height]=dimensions[p.k], scale=p.s;
          const variation=Math.sin(p.x*.019+p.z*.012)*.045;
          temp.position.set(p.x,p.h,p.z);temp.rotation.set(0,p.a,0);
          temp.scale.set(width*scale,height*scale,width*(.93+.09*Math.cos(p.a))*scale);
          temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);
          tint.setRGB(p.v*(.9+variation),p.v*.95,p.v*(.85-variation));
          mesh.setColorAt(i,tint);
          temp.scale.set(scale,height*.85*scale,scale);
          temp.updateMatrix();stems.setMatrixAt(stemIndex++,temp.matrix);
        }
        mesh.computeBoundingSphere();
        scene.add(mesh);meshes.push(mesh);
      }
      stems.computeBoundingSphere();
      scene.add(stems);meshes.push(stems);
      return meshes;
    }
    let lastX=Infinity,lastZ=Infinity;
    function update(t,camera) {
      clock.value=t;
      const pos=camera.position, cx=pos.x, cz=pos.z;
      const mode=camera.userData.explorationMode;
      clearLens.value=(mode==="bike"||mode==="boar")&&camera.fov<70?Math.min(3.4,pos.distanceTo(camera.userData.focusPoint)-.9):0;
      const altitude=pos.y-trail.ground(cx,cz);
      const flyover=(mode==='overview'||mode==='free')&&altitude>(overhead?54:64);
      scene.userData.aerialForest=flyover;
      if(flyover!==overhead){
        overhead=flyover;
        if(flyover && !aerialMeshes) aerialMeshes=createAerialForest();
        for(const b of aerialMeshes) b.visible=flyover;
        for(const b of allBatches) b.visible=!flyover && b.count>0;
        lastX=Infinity;
      }
      if(flyover){
        aerialMeshes[aerialMeshes.length-1].visible=altitude<(low?180:290);
        return;
      }
      if(Math.abs(cx-lastX)+Math.abs(cz-lastZ)<(low?6.2:4.15))return;
      lastX=cx;lastZ=cz;
      allBatches.forEach(b=>b.count=0);
      const radius=low?250:355, near=low?37:55, underRadius=low?36:53;
      const gx0=Math.floor(cx/spacing),gz0=Math.floor(cz/spacing);
      const gridRadius=Math.ceil(radius/spacing);
      for(let gz=gz0-gridRadius;gz<=gz0+gridRadius;gz++){
        for(let gx=gx0-gridRadius;gx<=gx0+gridRadius;gx++){
          if((gx*spacing-cx)**2+(gz*spacing-cz)**2>(radius+spacing)**2) continue;
          const p=loadCell(gx,gz); if(!p) continue;
          const dx=cx-p.x,dz=cz-p.z,d=dx*dx+dz*dz;
          if(d>radius*radius) continue;
          if(d<near*near) put(treeMeshes[p.k],p.x,p.h-.055,p.z,p.a,p.s,p.v);
          else put(sprites[p.k],p.x,p.h-.13,p.z,Math.atan2(dx,dz),p.s,p.v);
        }
      }
      undergrowth(cx,cz);
      // Secondary crowns and shrub layers fill the understory on exposed hillsides.
      for(let j=Math.floor(cz/5)-22;j<cz/5+22;j++)for(let i=Math.floor(cx/5)-22;i<cx/5+22;i++){
        const r=randomSource(stir(i,j,774)),x=(i+r())*5,z=(j+r())*5;
        if(!valid(x,z,1)||Math.hypot(cx-x,cz-z)<12)continue;
        const y=trail.ground(x,z);
        if(y>0)put(sprites[r()<.5?1:6],x,y-.21,z,Math.atan2(cx-x,cz-z),.17+r()*.37,.52+r()*.29);
      }
      const floorStep=low?3.6:2.95;
      const span=Math.ceil(underRadius/floorStep),i0=Math.floor(cx/floorStep),j0=Math.floor(cz/floorStep);
      for(let j=j0-span;j<=j0+span;j++) for(let i=i0-span;i<=i0+span;i++) {
        const r=randomSource(stir(i,j,399));
        const x=(i+r())*floorStep,z=(j+r())*floorStep;
        const d=(x-cx)**2+(z-cz)**2;
        if(d>underRadius*underRadius) continue;
        if(valid(x,z,.16,-1.5)){
          const habitat=trail.habitat(x,z);
          const k=habitat.id==='wetland'?3:habitat.id==='gap'?(r()<.64?1:2):r()<.62?0:1;
          const h=trail.ground(x,z);
          if(h>.1) put(groundPlants[k],x,h-.045,z,r()*TAU,.68+r()*1.56,.7+r()*.37);
        }
      }
      // Cluster emergent reeds along damp banks and keep crossings open.
      const bankStart=Math.floor((cz-underRadius)/2.8),bankEnd=Math.ceil((cz+underRadius)/2.8);
      for(let i=bankStart;i<=bankEnd;i++)for(const side of [-1,1]){
        const r=randomSource(stir(i,side,787)),z=(i+r())*2.8;
        const bank=trail.riverX(z)+side*(trail.riverWidth(z)*.5+1.3);
        const patch=(Math.sin(i*.38+side)+Math.cos(i*.17))*.27+.54;
        if(r()>patch||Math.abs(cx-bank)>underRadius||trail.bridgeAt(bank,z,2.8))continue;
        for(let j=0;j<4;j++){
          const x=bank+side*r()*3.8,pz=z+(r()-.5)*3.2,y=trail.ground(x,pz);
          if(y>0.25&&valid(x,pz,-.1,-2))put(groundPlants[3],x,y-.05,pz,r()*TAU,.6+r()*1.1,.68+r()*.29);
        }
      }
      // Small grasses make a soft, continuous transition at the edges of the trail.
      const start=Math.floor((cz-underRadius)/2.45),end=Math.ceil((cz+underRadius)/2.45);
      for(let g=start;g<=end;g++) for(const side of [-1,1]){
        const r=randomSource(stir(g,side,24)),z=g*2.45+r();
        const x=trail.roadX(z)+side*(trail.roadWidth(z)*.5+.12+r()*1.65);
        if(Math.abs(cx-x)>underRadius || !valid(x,z,-.05,-2)) continue;
        const h=trail.ground(x,z);
        if(h>.1) put(groundPlants[2],x,h-.035,z,r()*TAU,.42+r()*.83,.78+r()*.26);
      }
      for(const b of allBatches){
        b.visible=b.count>0;
        if(!b.visible)continue;
        b.instanceMatrix.updateRange.count=b.count*16;
        b.instanceMatrix.needsUpdate=true;
        b.instanceColor.updateRange.count=b.count*3;
        b.instanceColor.needsUpdate=true;
      }
    }
    function dispose(){
      for(const batch of allBatches.concat(aerialMeshes||[])){
        batch.removeFromParent();
        batch.geometry.dispose();
      }
      for(const batch of aerialMeshes||[])batch.material.dispose();
      mat.dispose();distantMaterial.dispose();atlas.dispose();
      for(const item of [...detailTextures,...detailMaterials])item.dispose();
      cache.clear();
    }
    return {update,dispose};
  };
})();
