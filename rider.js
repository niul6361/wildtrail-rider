/* The characters face local -Z. Distances are in metres. */
(function () {
  "use strict";

  let coatTexture, grainTexture, vehicleTextures;
  window.makeRider = (vehicle = "classic") => buildCharacter(false, vehicle);
  window.makeBoar = () => buildCharacter(true);

  function buildCharacter(onFoot, vehicle) {
    const T = window.THREE;
    const pi = Math.PI, tau = pi * 2;
    const v = (x, y, z) => new T.Vector3(x, y, z);
    let seed = 764263;
    function random() {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const group = new T.Group();
    const rideNames = { classic: "老式摩托车", modern: "现代机车", bicycle: "自行车", electric: "电动车" };
    group.name = onFoot ? "野猪" : "野猪与" + (rideNames[vehicle] || rideNames.classic);
    function child(parent, name) {
      const g = new T.Group();
      g.name = name;
      parent.add(g);
      return g;
    }
    const chassis = onFoot ? null : child(group, "车架");
    const animal = child(chassis || group, "欧亚野猪");
    const headPivot = onFoot ? child(animal, "颈部") : animal;
    const head = onFoot ? child(headPivot, "头部") : animal;
    const tail = onFoot ? child(animal, "尾部") : animal;
    const legs = [];
    let steering, steeringAxis, front, rear, crank, wheelRadius=.367;
    const ridingContacts=[], pedalPlatforms=[];
    if (onFoot) {
      headPivot.position.set(0, .703, -.333);
      headPivot.scale.set(1.08, 1.0, 1.12);
      headPivot.rotation.x = -.23;
      head.position.set(0, -1.818, .127);
      tail.position.set(0, .723, .573);
    }

    function canvasTexture(size, paint) {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d");
      paint(ctx, size);
      const tex = new T.CanvasTexture(c);
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    }
    // The axial grain follows each profile from shoulder to tail and muzzle to jowl.
    const furTexture = coatTexture || (coatTexture = canvasTexture(512, (c, n) => {
      c.fillStyle = "#48372d";
      c.fillRect(0, 0, n, n);
      for (let i = 0; i < 44000; i++) {
        const x = random() * n, y = random() * n;
        const l = 2 + random() * 17, dx = l * (.07 + .28 * Math.sin(x * tau/n) + (random()-.5)*.23);
        const shade = random();
        c.strokeStyle = shade < .42 ? "rgba(28,23,19,.34)" : shade < .8 ? "rgba(153,129,99,.25)" : "rgba(205,190,157,.36)";
        c.lineWidth = .45 + random() * 1.15;
        for (let k=0; k < (y+l>n ? 2:1); k++) {
          c.beginPath(); c.moveTo(x,y-k*n); c.quadraticCurveTo(x+dx*.3, y+l*.55-k*n, x+dx, y+l-k*n); c.stroke();
        }
      }
    }));
    const leatherTexture = grainTexture || (grainTexture = canvasTexture(128, (c,n) => {
      c.fillStyle="#ede7d6"; c.fillRect(0,0,n,n);
      for(let i=0;i<5800;i++) {
        c.fillStyle = random()<.5 ? "rgba(58,50,39,.27)" : "rgba(254,248,220,.7)";
        c.fillRect(random()*n,random()*n,random()*2.8+.4,random()+.3);
      }
    }));
    function mat(color, roughness, metalness, extra) {
      return new T.MeshStandardMaterial(Object.assign({color, roughness, metalness}, extra));
    }
    const steel=mat(0x929a9c,.29,.68), alloy=mat(0xe0e4dd,.21,.76);
    const dark=mat(0x232828,.63,.32), rubber=mat(0x20211e,.93,.015);
    const tread=mat(0x272723,.88,.02), olive=mat(0xb32913,.245,.44);
    const ink=mat(0x242521,.65,.06), ochre=mat(0xc9af71,.40,.30);
    const saddle=mat(0x633e27,.67,.04,{map:leatherTexture});
    const duffel=mat(0xa88a59,.95,0,{map:leatherTexture});
    const coat=mat(0xffffff,.94,0,{map:furTexture, vertexColors:true});
    const hair=mat(0xffffff,.96,0,{side:T.DoubleSide,vertexColors:true});
    const skin=mat(0x513932,.83,.01,{map:leatherTexture});
    const earPink=mat(0x886657,.92,0,{map:leatherTexture,side:T.DoubleSide});
    const hoof=mat(0x302c25,.62,.04), ivory=mat(0xf3d7a4,.44,.02);
    const eye=mat(0x211910,.22,.03), amber=mat(0x765738,.39,.03);
    const lens=mat(0xffe5a5,.18,.18,{emissive:0xffc865,emissiveIntensity:.47});
    const red=mat(0xcf3e29,.28,.13,{emissive:0x851c10,emissiveIntensity:.4});
    let materialScans;
    if(!onFoot){
      if(!vehicleTextures){
        const loader=new T.TextureLoader();
        function scan(asset,color=false){
          const texture=loader.load('assets/photo-'+asset+'.webp');
          if(color)texture.colorSpace=T.SRGBColorSpace;
          texture.wrapS=texture.wrapT=T.RepeatWrapping;
          texture.anisotropy=6;
          return texture;
        }
        vehicleTextures={
          metal:scan('steel',true), metalNormal:scan('steel-normal'),
          hide:scan('leather',true), hideNormal:scan('leather-normal')
        };
      }
      materialScans=vehicleTextures;
      const {metal,metalNormal,hide,hideNormal}=materialScans;
      for(const part of [steel,alloy,dark]){
        part.map=metal;part.normalMap=metalNormal;part.normalScale.setScalar(.14);
      }
      for(const part of [saddle,ink]){
        part.map=hide;part.normalMap=hideNormal;part.normalScale.setScalar(.49);
      }
      rubber.normalMap=hideNormal;rubber.normalScale.setScalar(.27);
      tread.normalMap=hideNormal;tread.normalScale.setScalar(.24);
      olive.normalMap=metalNormal;olive.normalScale.setScalar(.085);
    }
    const bucket = new Map();
    const unitQ = new T.Quaternion(), up = v(0,1,0);
    function geometry(positions, indices, uvs, colors) {
      const g=new T.BufferGeometry();
      g.setAttribute("position",new T.Float32BufferAttribute(positions,3));
      if(uvs) g.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));
      if(colors) g.setAttribute("color",new T.Float32BufferAttribute(colors,3));
      g.setIndex(indices);
      g.computeVertexNormals();
      return g;
    }
    function add(node, g, m, p, q, scale) {
      if(p || q || scale) g.applyMatrix4(new T.Matrix4().compose(p||v(0,0,0),q||unitQ,scale||v(1,1,1)));
      if(!bucket.has(node)) bucket.set(node,new Map());
      const materials=bucket.get(node);
      if(!materials.has(m)) materials.set(m,{p:[],n:[],uv:[],c:[],idx:[]});
      const b=materials.get(m), at=g.attributes, base=b.p.length/3;
      for(let i=0;i<at.position.count;i++){
        b.p.push(at.position.getX(i),at.position.getY(i),at.position.getZ(i));
        b.n.push(at.normal.getX(i),at.normal.getY(i),at.normal.getZ(i));
        b.uv.push(at.uv?at.uv.getX(i):0,at.uv?at.uv.getY(i):0);
        if(m.vertexColors) b.c.push(at.color?at.color.getX(i):1,at.color?at.color.getY(i):1,at.color?at.color.getZ(i):1);
      }
      if(g.index) for(const i of g.index.array) b.idx.push(base+i);
      else for(let i=0;i<at.position.count;i++) b.idx.push(base+i);
      g.dispose();
    }
    function euler(x=0,y=0,z=0) {return new T.Quaternion().setFromEuler(new T.Euler(x,y,z));}
    function ell(node, m, p, s, rotation, segments=16) {
      add(node,new T.SphereGeometry(1,segments,Math.max(7,Math.round(segments*.64))),m,v(...p),rotation||unitQ,v(...s));
    }
    function box(node, m, p, s, q) {add(node,new T.BoxGeometry(...s),m,v(...p),q);}
    function tube(node,m,a,b,ra,rb=ra,segments=10) {
      const start=v(...a), end=v(...b), delta=end.clone().sub(start);
      add(node,new T.CylinderGeometry(rb,ra,delta.length(),segments,1),m,start.add(end).multiplyScalar(.5),new T.Quaternion().setFromUnitVectors(up,delta.normalize()));
    }
    function path(node,m,points,r,steps=15,sides=6) {
      add(node,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>v(...p))),steps,r,sides,false),m);
    }
    function ringX(n,m,x,R,r,s=40) {add(n,new T.TorusGeometry(R,r,7,s),m,v(x,0,0),euler(0,pi/2,0));}
    function brakeDisc(node,metal,x,radius) {
      const shape=new T.Shape();
      shape.absarc(0,0,radius,0,tau,false);
      function opening(a,b,r){
        const hole=new T.Path();
        hole.absarc(a,b,r,0,tau,true);
        shape.holes.push(hole);
      }
      opening(0,0,radius*.69);
      for(let i=0;i<14;i++){
        const a=i*tau/14;
        opening(radius*.851*Math.cos(a),radius*.851*Math.sin(a),radius*.040);
      }
      const rotor=new T.ExtrudeGeometry(shape,{depth:.004,bevelEnabled:false,curveSegments:7});
      add(node,rotor,metal,v(x,0,0),euler(0,pi/2,0));
      for(let i=0;i<5;i++){
        const a=i*tau/5;
        tube(node,dark,[x,.038*Math.cos(a+.2),.038*Math.sin(a+.2)],
          [x,radius*.722*Math.cos(a),radius*.722*Math.sin(a)],.010,.014,7);
      }
    }
    function mudguard(node,cy,cz,r,w,a0,a1,m) {
      const p=[],idx=[],uv=[],steps=25,cross=7;
      for(let i=0;i<=steps;i++){
        const a=a0+(a1-a0)*i/steps;
        for(let k=0;k<=cross;k++){
          const across=k/cross*2-1,R=r-.022*across*across;
          p.push(across*w,cy+Math.cos(a)*R,cz+Math.sin(a)*R);
          uv.push(k/cross,i/steps);
          if(i && k){
            const d=i*(cross+1)+k,b=d-cross-1;
            idx.push(b-1,d-1,d,b-1,d,b);
          }
        }
      }
      add(node,geometry(p,idx,uv),m);
    }
    // Closed smooth cross-sections, ordered front to back.
    // Subdivide the silhouettes while keeping each measured cross-section.
    function smoothProfile(rows) {
      const curve=new T.CatmullRomCurve3(rows.map(r=>v(r[0],r[1],r[2])));
      return Array.from({length:rows.length*3-2},(_,i)=>{
        const p=curve.getPoint(i/(rows.length*3-3)), j=Math.min(rows.length-2,Math.floor(i/3)),f=i/3-j;
        const r=rows[j],l=rows[j+1],a=rows[Math.max(0,j-1)],b=rows[Math.min(rows.length-1,j+2)];
        return [p.x,p.y,p.z,r[3]+(l[3]-r[3])*f*f*(3-2*f)+.5*f*(1-f)*((1-f)*(l[3]-a[3])-f*(b[3]-r[3]))];
      });
    }
    function loft(node,m,rows,sectors=20,shade) {
      const pos=[], uv=[], idx=[], cols=[];
      rows.forEach(([z,cy,w,h,cx=0],j)=>{
        for(let i=0;i<=sectors;i++){
          const a=tau*i/sectors, cs=Math.cos(a);
          pos.push(cx+Math.sin(a)*w,cy+cs*h,z);
          uv.push(i/sectors,1-j/(rows.length-1));
          if(shade){
            const color=shade(j/(rows.length-1),cs,a);
            cols.push(color[0],color[1],color[2]);
          }
          if(j && i){
            const d=j*(sectors+1)+i, b=d-(sectors+1);
            idx.push(b-1,d-1,d,b-1,d,b);
          }
        }
      });
      for(const row of [0,rows.length-1]){
        const [z,cy,w,h,cx=0]=rows[row], center=pos.length/3;
        pos.push(cx,cy,z);uv.push(.5,.5);
        if(shade)cols.push(...shade(row/(rows.length-1),0,0));
        for(let i=0;i<sectors;i++){
          const a=i*tau/sectors, source=(row*(sectors+1)+i)*3;
          pos.push(cx+Math.sin(a)*w,cy+Math.cos(a)*h,z);
          uv.push(.5+.5*Math.sin(a),.5+.5*Math.cos(a));
          if(shade)cols.push(cols[source],cols[source+1],cols[source+2]);
          const first=center+1+i, next=center+1+(i+1)%sectors;
          if(row===0)idx.push(center,first,next);else idx.push(center,next,first);
        }
      }
      const g=geometry(pos,idx,uv,shade?cols:undefined);
      // Replace the two split seam normals with their average.
      const normals=g.attributes.normal;
      for(let j=0;j<rows.length;j++) {
        const a=j*(sectors+1),b=a+sectors;
        const av=v(normals.getX(a)+normals.getX(b),normals.getY(a)+normals.getY(b),normals.getZ(a)+normals.getZ(b)).normalize();
        normals.setXYZ(a,av.x,av.y,av.z);normals.setXYZ(b,av.x,av.y,av.z);
      }
      add(node,g,m);
    }
    function buildMotorcycle() {
      steering = child(chassis, "转向组件");
      steering.position.set(0, .367, -.82);
      front = child(steering, "前轮");
      rear = child(chassis, "后轮");
      rear.position.set(0, .367, .775);
      function wheel(n,isFront) {
        const wheelW=isFront?.067:.078;
        // A slightly elliptical tyre cross-section, cast-iron disc and laced steel rim.
        add(n,new T.TorusGeometry(.287,.064,12,52),rubber,v(0,0,0),euler(0,pi/2,0),v(1,1,wheelW/.064));
        ringX(n,steel,0,.242,.023,48);
        for(const s of [-1,1]){
          ringX(n,alloy,s*.024,.242,.009,48);
          ringX(n,tread,s*(wheelW*.88),.288,.0035,48);
        }
        tube(n,steel,[-.075,0,0],[.075,0,0],.060,.060,18);
        for(let i=0;i<32;i++){
          const a=tau*i/32, s=i%2?1:-1;
          tube(n,alloy,[s*.051,.052*Math.cos(a),.052*Math.sin(a)],[s*.017,.241*Math.cos(a+s*.39),.241*Math.sin(a+s*.39)],.0031,.0031,5);
        }
        // Alternate the taller centre tread and angled shoulder lugs.
        for(let i=0;i<32;i++){
          for(const lane of [-1,0,1]){
            const a=tau*(i+(lane===0?.46:0))/32, r=lane===0?.354:.340;
            const orient=euler(a,0,0).multiply(euler(0,(i%2?1:-1)*.21+lane*.25,0));
            box(n,tread,[lane*wheelW*.59,Math.cos(a)*r,Math.sin(a)*r],[lane===0?.043:.035,.022,.038],orient);
          }
        }
        brakeDisc(n,alloy,.080,isFront?.153:.119);
        tube(n,dark,[-.091,0,0],[-.079,0,0],isFront?.046:.121,undefined,24);
        for(const s of [-1,1]) tube(n,alloy,[s*.087,0,0],[s*.103,0,0],.022,.018,6);
      }
      wheel(front,true); wheel(rear,false);

      mudguard(steering,0,0,.404,.09,-1.15,1.06,olive);
      mudguard(chassis,.367,.775,.415,.104,-.98,1.27,olive);
      for(const s of [-1,1]){
        const sx=s*.09;
        tube(steering,dark,[sx,-.012,-.008],[sx,.318,.094],.025,.033);
        tube(steering,alloy,[sx,.29,.084],[sx,.656,.182],.017,.017);
        tube(steering,dark,[sx,.40,.114],[sx,.565,.158],.030,.028);
        for(let j=0;j<10;j++){
          const f=j/9;
          tube(steering,rubber,[sx,.396+.164*f,.113+.048*f],[sx,.405+.164*f,.116+.048*f],.035,.035,12);
        }
        tube(chassis,dark,[s*.096,.36,.78],[s*.13,.41,.10],.031,.043);
        tube(chassis,dark,[s*.11,.92,.57],[s*.11,.858,.22],.027);
        tube(chassis,dark,[s*.11,.858,.22],[s*.09,.934,-.56],.037);
        tube(chassis,dark,[s*.10,.884,-.55],[s*.125,.358,-.36],.033);
        tube(chassis,dark,[s*.125,.358,-.36],[s*.15,.335,.166],.035);
        tube(chassis,dark,[s*.15,.335,.166],[s*.11,.858,.22],.037);
        tube(chassis,dark,[s*.11,.90,.54],[s*.15,.37,.19],.026);
        const lo=v(s*.127,.394,.662),hi=v(s*.139,.83,.43),sp=hi.clone().sub(lo);
        tube(chassis,alloy,lo.toArray(),hi.toArray(),.016);
        // Bent wire coil, axis follows the rear shock.
        const springPts=[];
        const forward=v(1,0,0).cross(sp).normalize();
        for(let j=0;j<=90;j++){
          const f=j/90,a=f*8*tau;
          springPts.push(lo.clone().addScaledVector(sp,.12+.76*f).add(v(Math.cos(a)*.036,0,0)).addScaledVector(forward,Math.sin(a)*.036).toArray());
        }
        path(chassis,steel,springPts,.007,90,5);
        tube(chassis,steel,[s*.12,.405,.00],[s*.263,.405,.00],.018);
        box(chassis,rubber,[s*.225,.405,.0],[.091,.04,.064]);
        for(let k=0;k<5;k++) box(chassis,steel,[s*(.19+k*.016),.422,.0],[.005,.008,.059]);
      }
      box(steering,steel,[0,.62,.171],[.248,.042,.067]);
      box(steering,steel,[0,.715,.196],[.247,.035,.060]);
      tube(steering,dark,[-.07,.715,.196],[-.07,.802,.191],.018);
      tube(steering,dark,[.07,.715,.196],[.07,.802,.191],.018);
      path(steering,alloy,[[-.371,.864,.236],[-.248,.861,.200],[-.151,.803,.146],[.151,.803,.146],[.248,.861,.200],[.371,.864,.236]],.014,25);
      for(const s of [-1,1]){
        tube(steering,rubber,[s*.258,.861,.203],[s*.386,.865,.237],.021,.020);
        path(steering,alloy,[[s*.257,.855,.191],[s*.293,.838,.147],[s*.370,.833,.163]],.0056,8);
        path(steering,ink,[[s*.259,.852,.187],[s*.175,.733,.040],[s*.105,.530,.027],[s*.09,.083,.01]],.0048,14);
      }
      // A round headlamp with a ribbed pressed-glass face.
      ell(steering,dark,[0,.603,.045],[.116,.113,.099]);
      tube(steering,alloy,[0,.603,-.024],[0,.603,-.046],.113,.113,28);
      ell(steering,lens,[0,.603,-.046],[.099,.099,.018],undefined,24);
      for(let i=-3;i<=3;i++){
        const y=i*.022, l=Math.sqrt(.091*.091-y*y);
        tube(steering,ochre,[-l,.603+y,-.059],[l,.603+y,-.059],.0015,.0015,4);
      }
      for(const s of [-1,1]){
        tube(steering,dark,[s*.08,.590,.119],[s*.108,.602,.03],.014);
        tube(steering,steel,[s*.092,.604,.077],[s*.16,.604,.077],.0065);
        ell(steering,ochre,[s*.162,.606,.063],[.025,.018,.018]);
      }
      tube(steering,dark,[0,.745,.132],[0,.786,.143],.046,.048,18);
      tube(steering,alloy,[0,.786,.143],[0,.790,.144],.046,.046,18);
      tube(steering,ink,[0,.7905,.144],[0,.792,.144],.040,.040,18);
      path(steering,ochre,[[0,.793,.145],[.022,.793,.126]],.0018,3,4);

      loft(chassis,olive,[
        [-.59,.88,.020,.028],[-.565,.90,.105,.072],[-.495,.922,.162,.130],[-.34,.932,.175,.153],
        [-.18,.932,.166,.149],[-.025,.913,.134,.121],[.05,.910,.085,.066],[.075,.913,.014,.015]
      ],28);
      for(const s of [-1,1]){
        path(chassis,ochre,[[s*.113,.93,-.553],[s*.157,.953,-.495],[s*.174,.965,-.339],[s*.167,.960,-.214],[s*.147,.946,-.11]],.004,24);
        loft(chassis,olive,[
          [.046,.758,.016,.018,s*.105],[.081,.760,.036,.089,s*.105],[.17,.738,.041,.112,s*.105],
          [.341,.732,.038,.077,s*.105],[.386,.744,.027,.036,s*.105],[.395,.744,.012,.012,s*.105]
        ]);
        tube(chassis,alloy,[s*.14,.748,.261],[s*.146,.748,.261],.008,.008,6);
      }
      tube(chassis,alloy,[0,1.07,-.367],[0,1.087,-.367],.033,.032,16);
      loft(chassis,saddle,[[.004,.997,.035,.012],[.035,1,.114,.043],[.14,1.004,.147,.054],[.36,1.011,.15,.059],[.53,1.019,.132,.052],[.645,1.018,.108,.046],[.676,1.02,.015,.02]],22);
      for(const s of [-1,1]) path(chassis,saddle,[[s*.11,.996,.032],[s*.148,.999,.17],[s*.152,1.009,.35],[s*.128,1.013,.55],[s*.081,1.013,.65]],.005,17);
      // Parallel-twin engine with independent finned heads.
      ell(chassis,dark,[0,.532,-.084],[.164,.151,.185]);
      tube(chassis,steel,[-.167,.527,-.072],[.170,.527,-.072],.125,.125,20);
      tube(chassis,alloy,[-.176,.526,-.080],[-.168,.526,-.080],.101,.104,20);
      tube(chassis,dark,[.169,.532,-.083],[.179,.532,-.083],.107,.105,20);
      for(const s of [-1,1]){
        tube(chassis,steel,[s*.073,.577,-.137],[s*.073,.795,-.193],.073,.068,12);
        for(let k=0;k<8;k++){
          const y=.616+k*.022, z=-.146-k*.0054;
          tube(chassis,alloy,[s*.073,y,z],[s*.073,y+.007,z-.0017],.080,.083,12);
        }
        tube(chassis,dark,[s*.075,.783,-.19],[s*.075,.812,-.196],.075,.07,10);
        path(chassis,steel,[[s*.081,.749,-.244],[s*.092,.740,-.344],[s*.105,.626,-.386],[s*.126,.461,-.364],[s*.176,.393,-.234],[s*.181,.417,.135],[s*.161,.524,.337]],.025,28,8);
        for(let j=0;j<6;j++){
          const a=j*tau/6;
          tube(chassis,alloy,[s*.174,.526+.108*Math.cos(a),-.08+.108*Math.sin(a)],[s*.183,.526+.108*Math.cos(a),-.08+.108*Math.sin(a)],.006,.006,6);
        }
      }
      tube(chassis,alloy,[.16,.493,.280],[.169,.714,.771],.043,.061,14);
      tube(chassis,steel,[.169,.714,.771],[.169,.724,.797],.060,.051,14);
      tube(chassis,dark,[.169,.724,.797],[.169,.725,.802],.040,.040,14);
      // Rear rack and rolled canvas bedroll remain visible in the chase view.
      for(const s of [-1,1]){
        path(chassis,steel,[[s*.094,.864,.54],[s*.128,.904,.733],[s*.111,.917,.905]],.011,9);
        tube(chassis,dark,[s*.103,.768,.65],[s*.115,.907,.862],.01);
      }
      for(let j=0;j<4;j++) tube(chassis,steel,[-.111,.916,.70+j*.067],[.111,.916,.70+j*.067],.009);
      tube(chassis,duffel,[-.178,1.003,.765],[.178,1.003,.765],.088,.088,18);
      for(const s of [-1,1]){
        tube(chassis,saddle,[s*.112,1.003,.765],[s*.133,1.003,.765],.092,.092,16);
        add(chassis,new T.TorusGeometry(.053,.004,4,20),duffel,v(s*.178,1.003,.765),euler(0,pi/2,0));
        box(chassis,alloy,[s*.120,1.052,.836],[.021,.022,.006]);
      }
      box(chassis,dark,[0,.835,.949],[.102,.055,.038]);
      box(chassis,red,[0,.840,.970],[.083,.034,.015]);
      path(chassis,dark,[[-.13,.424,.056],[-.139,.467,.14],[-.139,.468,.713],[-.139,.415,.835]],.008,19);
      path(chassis,steel,[[-.137,.464,.105],[-.138,.493,.369],[-.138,.489,.772]],.006,12);
    }
    function buildJet(){
      group.name='野猪与水上摩托';
      chassis.position.y=-.54;
      steering=child(chassis,'转向柱');steering.position.set(0,0,-.82);
      front=child(chassis,'导流罩');rear=child(chassis,'喷射泵');
      const enamel=mat(0x0c6971,.24,.27),stripe=mat(0xfec23a,.31,.24);
      const hull=[[-1.73,.872,.018,.025],[-1.57,.795,.272,.11],[-1.32,.713,.449,.17],
        [-.89,.609,.558,.232],[-.17,.526,.584,.26],[.67,.503,.579,.247],
        [1.15,.51,.533,.202],[1.36,.523,.46,.151]];
      loft(chassis,ink,smoothProfile(hull),36);
      loft(chassis,enamel,smoothProfile(hull.map(([z,y,w,h])=>[z,y+h*.67,w*1.06,h*.52])),34);
      loft(chassis,stripe,smoothProfile(hull.map(([z,y,w,h])=>[z,y+h*.54,w*1.081,.031])),30);
      loft(chassis,enamel,smoothProfile([[-1.52,.858,.07,.046],[-1.27,.934,.246,.109],[-.91,.955,.371,.205],[-.58,.918,.322,.197],[-.31,.817,.206,.139],[.16,.763,.144,.088]]),28);
      loft(chassis,olive,smoothProfile([[-.32,.797,.133,.134],[.16,.835,.204,.163],[.61,.892,.256,.202],[.958,.81,.263,.165],[1.198,.715,.156,.091]]),26);
      loft(chassis,ink,smoothProfile([[-.17,.928,.068,.038],[.078,.974,.141,.075],[.38,.965,.196,.089],[.624,1.02,.216,.106],[.9,1.008,.206,.108],[1.044,.919,.136,.062]]),28);
      tube(chassis,steel,[0,.897,-.789],[0,1.22,-.61],.088,.064);
      tube(steering,steel,[-.381,1.231,.225],[.381,1.231,.225],.022);
      box(steering,ink,[0,1.242,.22],[.19,.087,.089],euler(-.47));
      box(steering,mirrorPanel(),[0,1.269,.255],[.153,.046,.006],euler(-.47));
      function mirrorPanel(){return mat(0x163142,.15,.57);}
      for(const s of [-1,1]){
        box(chassis,rubber,[s*.327,.772,.385],[.291,.053,1.538]);
        for(let j=0;j<15;j++)box(chassis,dark,[s*.34,.802,-.286+j*.095],[.229,.011,.03]);
        path(chassis,alloy,[[s*.221,.803,.994],[s*.303,.876,1.054],[s*.347,.799,1.225]],.018,18);
        for(let j=0;j<4;j++)box(chassis,ink,[s*(.327+j*.008),.991,-.718-j*.049],[.042,.105,.02],euler(.43));
      }
      tube(chassis,alloy,[0,.534,1.295],[0,.534,1.45],.137,.119,24);
      tube(chassis,ink,[0,.534,1.451],[0,.534,1.46],.092,.094,24);
    }

    function buildAlternative() {
      const bicycle=vehicle==="bicycle", electric=vehicle==="electric";
      const paint=mat(bicycle?0xa04835:electric?0x739b8d:0x214f73,.35,.32,
        {normalMap:materialScans.metalNormal,normalScale:new T.Vector2(.083,.083)});
      const brushed=mat(0xa7acaa,.45,.65,{map:materialScans.metal,normalMap:materialScans.metalNormal,normalScale:new T.Vector2(.24,.24)});
      const gasket=mat(0x20292a,.73,.13);
      const white=mat(0xd7e5e4,.29,.24,{emissive:0x98bfc0,emissiveIntensity:.43});
      const bezel=mat(0x203038,.18,.34);
      wheelRadius=bicycle?.335:electric?.275:.327;
      const frontZ=bicycle?-.80:electric?-.83:-.90,rearZ=bicycle?.71:electric?.69:.79;
      const tyre=bicycle?.026:electric?.048:.057;
      steering=child(chassis,"转向组件");
      steering.position.set(0,wheelRadius,frontZ);
      front=child(steering,"前轮");
      rear=child(chassis,"后轮");rear.position.set(0,wheelRadius,rearZ);
      for(const n of [front,rear]) {
        add(n,new T.TorusGeometry(wheelRadius-tyre,tyre,10,44),rubber,v(0,0,0),euler(0,pi/2,0));
        ringX(n,bicycle?alloy:dark,0,wheelRadius-tyre*1.75,.009,36);
        tube(n,steel,[-tyre,0,0],[tyre,0,0],bicycle?.028:.071);
        const spokes=bicycle?26:electric?6:10;
        for(let j=0;j<spokes;j++){
          const a=j*tau/spokes, target=wheelRadius-2*tyre, source=bicycle?.021:.068;
          tube(n,bicycle?steel:alloy,[bicycle?(j%2?.028:-.028):0,source*Math.cos(a+.41),source*Math.sin(a+.41)],
            [0,target*Math.cos(a),target*Math.sin(a)],bicycle?.0028:.016,bicycle?.0025:.011,5);
        }
        if(!bicycle){
          brakeDisc(n,brushed,.063,electric?.111:.144);
          for(let j=0;j<25;j++){
            const a=j*tau/25, y=Math.cos(a)*(wheelRadius-.003), z=Math.sin(a)*(wheelRadius-.003);
            box(n,tread,[0,y,z],[tyre*1.42,.009,.031],euler(a,0,j%2?.16:-.16));
          }
        } else {
          ringX(n,brushed,.021,wheelRadius-.054,.006,36);
          box(n,ochre,[.018,.147,.125],[.032,.054,.019],euler(.55,0,0));
        }
      }
      for(const side of [-1,1]){
        const x=side*(bicycle?.041:.073);
        tube(steering,bicycle?paint:alloy,[x,0,0],[x,1.05-wheelRadius,.224],bicycle?.020:.037);
        tube(steering,paint,[x,.14,.032],[x,.38,.075],bicycle?.021:.047);
      }
      path(steering,alloy,[[-.36,1.228-wheelRadius,-.595-frontZ],[-.24,1.218-wheelRadius,-.595-frontZ],
        [-.09,1.194-wheelRadius,-.73-frontZ],[.09,1.194-wheelRadius,-.73-frontZ],
        [.24,1.218-wheelRadius,-.595-frontZ],[.36,1.228-wheelRadius,-.595-frontZ]],bicycle?.017:.019,32);
      for(const side of [-1,1]){
        tube(steering,rubber,[side*.26,1.228-wheelRadius,-.595-frontZ],[side*.375,1.228-wheelRadius,-.595-frontZ],.022);
        tube(steering,dark,[side*.252,1.221-wheelRadius,-.605-frontZ],[side*.351,1.217-wheelRadius,-.655-frontZ],.007);
        path(steering,gasket,[[side*.247,1.218-wheelRadius,-.622-frontZ],[side*.169,1.08-wheelRadius,-.72-frontZ],
          [side*.112,.86-wheelRadius,-.79-frontZ],[side*.083,.33-wheelRadius,-.846-frontZ],[side*.083,.25-wheelRadius,-.812-frontZ]],.005,22,5);
        if(!bicycle)box(steering,brushed,[side*.087,.081,-.086],[.063,.093,.065],euler(-.34,0,0));
      }
      if(!bicycle){
        mudguard(steering,0,0,wheelRadius+.036,electric?.077:.090,-1.04,1.23,paint);
        const mirror=mat(0x9eafba,.19,.85);
        for(const side of [-1,1]){
          path(steering,dark,[[side*.23,1.22-wheelRadius,-.648-frontZ],[side*.288,1.362-wheelRadius,-.699-frontZ],
            [side*.384,1.416-wheelRadius,-.717-frontZ]],.009,11);
          ell(steering,dark,[side*.398,1.419-wheelRadius,-.718-frontZ],[.068,.034,.016],euler(0,side*.12,side*.20));
          ell(steering,mirror,[side*.398,1.419-wheelRadius,-.706-frontZ],[.060,.027,.008],euler(0,side*.12,side*.20));
        }
      }
      if(bicycle){
        const points=[[0,1.03,-.59],[0,.95,.33],[0,.43,.015],[0,.84,-.65]];
        for(const [a,b] of [[0,1],[1,2],[2,3],[3,0]])tube(chassis,paint,points[a],points[b],a===2?.036:.024);
        for(const side of [-1,1]){
          const end=[side*.035,wheelRadius,rearZ];
          tube(chassis,paint,points[1],end,.016,.011);
          tube(chassis,paint,points[2],end,.018,.012);
          path(chassis,dark,[[side*.128,.44,.015],[side*.118,.446,.27],[side*.073,.354,rearZ]],.005,12);
        }
        tube(chassis,alloy,[0,.88,.34],[0,1.05,.38],.020);
        ell(chassis,ink,[0,1.065,.36],[.15,.038,.185]);
        add(chassis,new T.TorusGeometry(.073,.009,7,24),alloy,v(-.118,.43,.015),euler(0,pi/2,0));
        crank=child(chassis,"脚踏曲柄");crank.position.set(0,.43,.01);
        for(const side of [-1,1]){
          tube(crank,steel,[side*.118,0,0],[side*.162,side*.09,0],.012);
          const platform=child(crank,"水平脚踏");
          platform.position.set(side*.204,side*.09,0);
          box(platform,rubber,[0,0,0],[.094,.021,.066]);
          box(platform,ochre,[0,0,.034],[.068,.012,.004]);
          pedalPlatforms.push(platform);
        }
        box(steering,white,[0,1.11-wheelRadius,-.60-frontZ],[.084,.049,.045]);
        const bottle=mat(0xc6b7a0,.62,.02);
        tube(chassis,bottle,[0,.59,-.20],[0,.728,-.325],.038,.040,14);
        tube(chassis,gasket,[0,.727,-.326],[0,.754,-.349],.026,.026,14);
        path(chassis,brushed,[[-.052,.604,-.234],[-.051,.672,-.273],[.052,.694,-.28],[.053,.618,-.242]],.006,15,6);
        box(chassis,red,[0,.99,.53],[.057,.041,.023]);
      }else if(electric){
        loft(chassis,paint,[[.09,.56,.143,.155],[.22,.64,.218,.250],[.53,.65,.224,.244],[.77,.63,.120,.133],[.86,.62,.034,.077]]);
        loft(chassis,ink,[[.095,.924,.055,.021],[.135,.940,.142,.047],[.31,.949,.197,.048],
          [.47,.970,.194,.044],[.63,1.001,.169,.042],[.730,1.005,.117,.031],[.769,.996,.031,.012]]);
        loft(chassis,dark,[[-.466,.409,.126,.041],[-.395,.411,.199,.064],[-.225,.403,.215,.060],
          [.013,.406,.213,.061],[.151,.408,.188,.066],[.205,.41,.127,.041]]);
        box(chassis,rubber,[0,.467,-.125],[.382,.021,.46]);
        for(let j=0;j<9;j++)box(chassis,ink,[0,.483,-.306+j*.045],[.343,.008,.013]);
        loft(chassis,paint,[[-.72,.69,.045,.115],[-.60,.80,.148,.32],[-.48,.74,.182,.29],[-.34,.64,.156,.23],[-.23,.46,.122,.091]]);
        ell(steering,paint,[0,1.138-wheelRadius,-.704-frontZ],[.169,.086,.122]);
        box(steering,white,[0,1.135-wheelRadius,-.823-frontZ],[.217,.036,.018],euler(-.11,0,0));
        box(chassis,red,[0,.778,.853],[.169,.053,.021]);
        box(chassis,bezel,[0,1.222,-.579],[.136,.023,.084],euler(-.24,0,0));
        mudguard(chassis,.275,.69,.316,.076,-.79,1.63,dark);
        for(const side of [-1,1]){
          for(let j=0;j<8;j++)box(chassis,gasket,[side*.184,.434,.22+j*.034],[.016,.025,.019],euler(-.1,0,0));
          path(chassis,brushed,[[side*.183,.713,.09],[side*.217,.715,.33],[side*.205,.707,.55],[side*.169,.695,.696]],.008,22,5);
          for(let j=0;j<3;j++){
            box(chassis,brushed,[side*(.11+.019*j),.454,-.39-j*.035],[.057,.011,.019]);
          }
        }
        tube(chassis,alloy,[.213,.742,.41],[.228,.742,.41],.041,.041,18);
      }else{
        loft(chassis,paint,[[-.90,.81,.054,.077],[-.76,.89,.148,.159],[-.62,.89,.218,.244],[-.38,.84,.224,.272],
          [-.17,.82,.195,.250],[.016,.82,.117,.174],[.117,.87,.042,.095]]);
        loft(chassis,dark,[[-.64,.52,.066,.21],[-.44,.51,.172,.25],[-.12,.50,.184,.25],[.16,.61,.05,.18]]);
        loft(chassis,paint,[[.14,.9,.074,.065],[.35,.89,.16,.076],[.66,.89,.133,.074],[.88,.91,.067,.055]]);
        ell(chassis,ink,[0,.994,.35],[.151,.049,.273]);
        ell(chassis,bezel,[0,1.093,-.688],[.133,.096,.101],euler(-.45,0,0));
        loft(chassis,bezel,[[-.931,.948,.083,.035],[-.915,.948,.115,.058],
          [-.875,.956,.145,.071],[-.817,.972,.164,.082],[-.761,.974,.139,.074]]);
        const smoked=mat(0x2d5463,.22,.32,{side:T.DoubleSide});
        const cowlPositions=[],cowlUV=[],cowlIndices=[];
        const rows=[[-.788,1.022,.118],[-.741,1.072,.120],[-.679,1.13,.104],[-.610,1.181,.085],[-.556,1.208,.058]];
        for(const [row,[z,y,width]] of rows.entries()){
          for(let i=0;i<9;i++){
            const p=i/4-1;
            cowlPositions.push(p*width,y-.037*p*p,z+.055*p*p);
            cowlUV.push(i/8,row/(rows.length-1));
            if(row&&i){
              const a=row*9+i;
              cowlIndices.push(a-10,a-1,a,a-10,a,a-9);
            }
          }
        }
        add(chassis,geometry(cowlPositions,cowlIndices,cowlUV),smoked);
        for(const side of [-1,1]){
          box(chassis,white,[side*.060,.954,-.928],[.093,.034,.021],euler(0,side*.18,side*.18));
          tube(chassis,dark,[side*.116,.44,.025],[side*.087,.339,rearZ],.037,.029);
          box(chassis,alloy,[side*.224,.414,.02],[.098,.025,.061]);
          path(chassis,alloy,[[side*.16,.479,-.20],[side*.174,.39,.25],[side*.194,.475,.53],[side*.208,.52,.71]],.024,20);
        }
        box(chassis,red,[0,.935,.884],[.123,.026,.025]);
        box(steering,bezel,[0,1.161-wheelRadius,-.638-frontZ],[.181,.026,.093],euler(-.18,0,0));
        const accent=mat(0xc7d9d9,.31,.24);
        for(const side of [-1,1]){
          path(chassis,accent,[[side*.152,1.0,-.673],[side*.197,.97,-.584],[side*.228,.89,-.443],[side*.216,.816,-.292],[side*.170,.741,-.155]],.008,24,5);
          for(let j=0;j<7;j++){
            const y=.414+j*.033;
            box(chassis,brushed,[side*.159,y,-.264],[.048,.010,.188],euler(-.07,0,0));
          }
          for(const z of [-.52,-.31,-.096]){
            tube(chassis,brushed,[side*.185,.787,z],[side*.202,.787,z],.012,.012,9);
          }
          tube(chassis,gasket,[side*.195,.481,.590],[side*.222,.527,.758],.037,.031,14);
          tube(chassis,brushed,[side*.221,.525,.747],[side*.226,.536,.777],.032,.032,14);
        }
      }
    }
    if (!onFoot) {
      if(vehicle==="jet")buildJet();
      else if(vehicle==="classic")buildMotorcycle();
      else buildAlternative();
      // Round glass, stems, control housings and split grips rotate with the front fork.
      const mirror=mat(0xb8d8e4,.085,.92);
      const signal=mat(0xff8a19,.25,.18,{emissive:0xf97405,emissiveIntensity:.35});
      for(const s of [-1,1]){
        const z=-.595-steering.position.z,h=1.231-steering.position.y;
        for(let j=0;j<9;j++)tube(steering,dark,[s*(.28+j*.011),h,z],[s*(.284+j*.011),h,z],.022);
        if(vehicle==="bicycle")continue;
        tube(steering,steel,[s*.236,h,z],[s*.279,h,z],.033,.032,16);
        path(steering,alloy,[[s*.255,h,z],[s*.274,h+.082,z-.025],[s*.39,h+.157,z-.042],[s*.414,h+.167,z-.05]],.009,16,8);
        ell(steering,ink,[s*.424,h+.182,z-.05],[.079,.067,.027],euler(-.16,s*.26),23);
        ell(steering,mirror,[s*.429,h+.185,z-.036],[.071,.06,.016],euler(-.16,s*.26),23);
        if(vehicle==="classic"){
          tube(chassis,ink,[s*.038,.841,.943],[s*.159,.841,.943],.012);
          ell(chassis,signal,[s*.168,.841,.949],[.036,.032,.033]);
          // Curved leather saddle bags with two belts, brass hardware and side pockets.
          const bag=mat(0x984621,.70,.04,{map:materialScans.hide,normalMap:materialScans.hideNormal,normalScale:new T.Vector2(.27,.27)});
          const rows=[[.454,.02,.072],[.47,.064,.124],[.51,.082,.145],[.72,.085,.148],[.837,.08,.137],[.86,.052,.11],[.869,.012,.059]];
          loft(chassis,bag,rows.map(([z,w,h])=>[z,.773,w,h,s*.251]),28);
          loft(chassis,saddle,rows.map(([z,w,h])=>[z,.845,w*1.04,h*.64,s*.251]),26);
          for(const z of [.546,.78]){
            add(chassis,new T.TorusGeometry(1,.064,6,36),ink,v(s*.251,.773,z),undefined,v(.087,.155,.19));
            box(chassis,ochre,[s*.345,.784,z],[.012,.049,.039]);
            box(chassis,ink,[s*.352,.784,z],[.004,.032,.025]);
            tube(chassis,alloy,[s*.356,.784,z-.019],[s*.356,.784,z+.019],.003);
          }
          path(chassis,alloy,[[s*.11,.876,.525],[s*.154,.896,.568],[s*.165,.886,.746],[s*.11,.862,.819]],.011,17);
          for(let j=0;j<12;j++){
            const a=j*tau/12;
            tube(chassis,ochre,[s*.18,.528+.084*Math.cos(a),-.078+.084*Math.sin(a)],[s*.187,.528+.084*Math.cos(a),-.078+.084*Math.sin(a)],.005,.005,6);
          }
          ell(chassis,ochre,[s*.176,.931,-.331],[.011,.046,.077]);
          ell(chassis,ink,[s*.181,.931,-.331],[.009,.035,.066]);
          for(let j=-1;j<2;j++)box(chassis,ochre,[s*.191,.933+.012*j,-.335],[.003,.005,.071-.017*Math.abs(j)],euler(0,0,0));
        }
      }
      if(vehicle!=="bicycle"&&vehicle!=="jet"){
        const z=vehicle==="classic"?1.092:vehicle==="electric"?.913:.994;
        const h=vehicle==="modern"?.77:.693;
        tube(chassis,steel,[0,h+.118,z-.159],[0,h,z],.024);
        box(chassis,ink,[0,h,z],[.239,.128,.019],euler(-.24));
        const id=canvasTexture(256,(c,n)=>{
          c.fillStyle='#ffcc53';c.fillRect(0,0,n,n);c.strokeStyle='#261711';c.lineWidth=6;c.strokeRect(6,7,244,242);
          c.fillStyle='#1b1916';c.textAlign='center';c.font='bold 46px sans-serif';c.fillText('WILDTRAIL',128,64);
          c.scale(1,1.9);c.font='bold 64px sans-serif';c.fillText('WT 25',128,116);
        });
        add(chassis,new T.PlaneGeometry(.228,.119),mat(0xffffff,.39,.1,{map:id}),v(0,h+.003,z+.011),euler(-.24));
      }
      // Folded cotton scarf wraps the sloping neck.
      const scarf=mat(0xc61a04,.82,.01,{normalMap:materialScans.hideNormal,normalScale:new T.Vector2(.15,.15)});
      const hem=mat(0xffb762,.79,0);
      for(let i=0;i<6;i++){
        add(animal,new T.TorusGeometry(.255,.034,10,52),scarf,v(0,1.70+i*.014,-.114-i*.014),euler(.73-.035*i),v(1,1.22,1));
      }
      add(animal,new T.TorusGeometry(.282,.005,6,52),hem,v(0,1.718,-.129),euler(.69),v(1,1.19,1));
      ell(animal,scarf,[-.171,1.958,.032],[.087,.061,.074],euler(.3,.2,.3));
      for(const sign of [-1,1]){
        const cloth=child(animal,'飘带');
        cloth.position.set(-.168,1.956,.012);
        const geo=new T.PlaneGeometry(.117,sign>0?.49:.38,5,18);
        geo.rotateX(-pi/2);geo.translate(0,0,sign>0?.245:.19);
        const clothMat=scarf.clone();clothMat.side=T.DoubleSide;
        const mesh=new T.Mesh(geo,clothMat);cloth.add(mesh);mesh.castShadow=true;
        const pos=geo.attributes.position,orig=pos.array.slice();
        cloth.userData.wave=(t,speed)=>{
          const wind=Math.min(1,Math.abs(speed)*.09);
          for(let i=0;i<pos.count;i++){
            const x=orig[3*i],z=orig[3*i+2],f=z*2;
            pos.setXYZ(i,x+f*(-.186+sign*.071+.03*Math.sin(t*6-z*9)),
              f*(.014+sign*.052+.057*Math.sin(z*17-t*(3+wind*5))-.21*f*(1-wind)+wind*.064)+x*x*4,z+.045*f*Math.sin(35*x));
          }
          pos.needsUpdate=true;geo.computeVertexNormals();
        };
      }

      // The fork turns where it meets the frame. The wheel and handlebars
      // share that pivot, while the original neutral geometry is preserved.
      const offset=vehicle==="classic"?.196:.224;
      steeringAxis=child(chassis,"转向轴");
      steeringAxis.position.copy(steering.position);
      steeringAxis.position.z+=offset;
      steeringAxis.add(steering);
      steering.position.set(0,0,-offset);
    }


    const torso = smoothProfile(onFoot ? [
      [-.499,.692,.059,.072],[-.458,.708,.147,.159],[-.380,.714,.204,.210],
      [-.287,.701,.238,.255],[-.176,.679,.257,.279],[-.060,.649,.269,.284],
      [.080,.621,.263,.264],[.236,.610,.248,.237],[.350,.614,.237,.221],
      [.443,.619,.224,.211],[.524,.628,.201,.193],[.594,.631,.148,.156],
      [.634,.638,.092,.108],[.657,.647,.018,.031]
    ] : [
      [-.344,1.678,.112,.133],[-.265,1.689,.197,.209],[-.196,1.693,.241,.266],
      [-.106,1.668,.274,.324],[.01,1.617,.287,.365],[.119,1.519,.285,.381],
      [.216,1.425,.272,.345],[.327,1.348,.263,.315],[.42,1.31,.247,.281],
      [.508,1.294,.193,.235],[.576,1.296,.136,.157],[.606,1.301,.036,.050]
    ]);
    const face=smoothProfile([
      [-.718,1.738,.071,.055],[-.667,1.736,.089,.076],[-.603,1.742,.100,.093],
      [-.547,1.758,.121,.114],[-.486,1.788,.149,.139],[-.425,1.806,.172,.164],
      [-.348,1.815,.205,.195],[-.265,1.811,.216,.212],[-.191,1.795,.205,.206],
      [-.108,1.766,.172,.171],[-.064,1.752,.104,.114]
    ]);
    function coatShade(t,cs,a) {
      const upper=(cs+1)*.5;
      const value=.43+upper*.61+.10*Math.cos(a*2.6+t*9)*Math.sin(t*pi);
      return [value*1.01,value*.98,value*.95];
    }
    function faceShade(t,cs,a) {
      const snout=.72+.50*t, chin=1+Math.max(-cs,0)*.34;
      const eyeBand=1-.21*Math.exp(-Math.pow((t-.62)*4.4,2))*Math.pow(Math.abs(Math.sin(a)),3);
      return [snout*chin*eyeBand,snout*chin*eyeBand*.98,snout*chin*eyeBand*.95];
    }
    loft(animal,coat,torso,36,coatShade);
    loft(head,coat,face,32,faceShade);
    // Tubes built along anatomical centre-lines taper continuously through joints.
    function tapered(node,m,stations,sectors=12,steps=stations.length*3,shade,contact) {
      const curve=new T.CatmullRomCurve3(stations.map(p=>v(p[0],p[1],p[2])));
      const pos=[],uv=[],idx=[],colors=[];
      for(let j=0;j<=steps;j++){
        const t=j/steps, ft=t*(stations.length-1), i=Math.min(stations.length-2,Math.floor(ft)), f=ft-i;
        const a=stations[i],b=stations[i+1],p=curve.getPoint(t), tangent=curve.getTangent(t).normalize();
        const base=Math.abs(tangent.x)>.95?v(0,1,0):v(1,0,0);
        const u=base.addScaledVector(tangent,-base.dot(tangent)).normalize(),w=tangent.clone().cross(u).normalize();
        const ru=a[3]+(b[3]-a[3])*f, rw=(a[4]||a[3])+((b[4]||b[3])-(a[4]||a[3]))*f;
        for(let k=0;k<=sectors;k++){
          const ang=k*tau/sectors;
          const pp=p.clone().addScaledVector(u,ru*Math.cos(ang)).addScaledVector(w,rw*Math.sin(ang));
          pos.push(pp.x,pp.y,pp.z);uv.push(k/sectors,1-t);
          if(shade){const c=shade(t,ang);colors.push(...c);}
          if(j && k){
            const d=j*(sectors+1)+k, last=d-sectors-1;
            idx.push(last-1,last,d,last-1,d,d-1);
          }
        }
      }
      const g=geometry(pos,idx,uv,shade?colors:undefined);
      if(!contact){
        add(node,g,m);
        return;
      }
      // Each morph channel is one metre of movement at the tip, blending
      // out toward the shoulder. Local offsets keep the limb joined to its
      // hoof without adding per-frame vertex uploads.
      g.morphTargetsRelative=true;
      g.morphAttributes.position=[0,1,2].map(axis=>{
        const offsets=new Float32Array(pos.length);
        for(let j=0;j<=steps;j++){
          const weight=T.MathUtils.smoothstep(j/steps,.08,1);
          for(let k=0;k<=sectors;k++)offsets[(j*(sectors+1)+k)*3+axis]=weight;
        }
        return new T.BufferAttribute(offsets,3);
      });
      const mesh=new T.Mesh(g,m);
      mesh.castShadow=true;mesh.receiveShadow=true;
      node.add(mesh);
      contact.mesh=mesh;
    }
    const legShade=t=>{const a=.85-.57*t;return [a,a*.99,a*.96];};
    if (onFoot) {
      for (const side of [-1, 1]) {
        for (const hind of [false, true]) {
          const hip = child(animal, hind ? "髋关节" : "肩关节");
          hip.position.set(side * (hind ? .15 : .16), hind ? .597 : .615, hind ? .410 : -.276);
          const knee = child(hip, hind ? "膝关节" : "肘关节");
          const ankle = child(knee, "蹄腕");
          const upperLength = hind ? .305 : .309;
          const lowerLength = hind ? .325 : .307;
          knee.position.y = -upperLength;
          ankle.position.y = -lowerLength;
          const upperRows = hind ? [
            [0,.081,-.007,.071,.100], [side*.012,.025,0,.097,.124],
            [side*.025,-.057,.005,.098,.118], [side*.029,-.135,.018,.087,.100],
            [side*.022,-.223,.020,.064,.076], [0,-upperLength,.002,.044,.049],
            [0,-upperLength-.027,-.003,.025,.024]
          ] : [
            [-side*.015,.101,-.004,.066,.103], [0,.032,-.006,.088,.123],
            [side*.018,-.044,-.001,.085,.111], [side*.021,-.132,.014,.067,.095],
            [side*.014,-.212,.017,.050,.071], [0,-upperLength,.003,.040,.049],
            [0,-upperLength-.024,0,.021,.025]
          ];
          tapered(hip, coat, upperRows, 17, 25, t => legShade(.51*t));
          const lowerRows = [
            [0,.033,0,.030,.037], [0,.002,0,.043,.047],
            [side*.005,-.056,hind?.016:.007,.046,hind?.055:.046],
            [side*.003,-.130,hind?.033:.012,.033,.036],
            [0,-.182,hind?.043:.008,.030,hind?.043:.031],
            [0,-.233,hind?.023:.002,.025,.029],
            [0,-lowerLength,0,.025,.025],[0,-lowerLength-.017,-.009,.017,.021]
          ];
          tapered(knee, coat, lowerRows, 14, 24, t => legShade(.48+.52*t));
          for (const split of [-1,1]) {
            ell(ankle, hoof, [split*.014,-.019,-.014], [.017,.023,.042], euler(.10,0,-split*.065), 14);
          }
          ell(ankle, hoof, [side*.013,.009,.016], [.012,.015,.012], euler(-.24), 10);
          legs.push({hip,knee,ankle,upperLength,lowerLength,hind,side});
        }
      }
      tapered(tail,coat,[
        [0,.018,-.009,.028],[-.008,.008,.027,.023],[-.035,-.018,.066,.016],
        [-.067,-.088,.115,.013],[-.072,-.156,.124,.011],[-.059,-.225,.097,.008]
      ],11,22,t=>[.69-.24*t,.63-.22*t,.55-.20*t]);
      tapered(tail,coat,[
        [-.062,-.208,.106,.010],[-.056,-.229,.094,.018],[-.048,-.260,.078,.011],[-.047,-.274,.071,.001]
      ],10,12,()=>[.31,.29,.26]);
    } else {
      for(const s of [-1,1]) {
        const frontHoof=child(animal,"前蹄接触-"+s);
        const rearHoof=child(animal,"后蹄接触-"+s);
        const hand={hoof:frontHoof,side:s,grip:true,reference:v(s*.321,1.231,-.595)};
        const foot={hoof:rearHoof,side:s,grip:false,reference:v(s*.226,.438,.009)};
        ridingContacts.push(hand,foot);
        tapered(animal,coat,[
          [s*.115,1.720,-.165,.095,.122],[s*.191,1.646,-.143,.125,.153],
          [s*.231,1.516,-.083,.104,.111],[s*.245,1.429,-.068,.087,.087],
          [s*.249,1.397,-.108,.077,.076],[s*.265,1.381,-.211,.065,.061],
          [s*.287,1.337,-.405,.041,.039],[s*.301,1.295,-.503,.034,.033],
          [s*.317,1.266,-.553,.035,.036],[s*.321,1.239,-.578,.034,.039]
        ],15,32,legShade,hand);
        tapered(animal,coat,[
          [s*.100,1.364,.37,.104,.149],[s*.181,1.248,.350,.132,.174],
          [s*.222,1.096,.204,.114,.137],[s*.230,1.007,.141,.089,.091],
          [s*.221,.897,.195,.064,.066],[s*.208,.752,.279,.053,.055],
          [s*.212,.676,.286,.042,.049],[s*.218,.635,.250,.038,.040],
          [s*.218,.535,.155,.032,.037],[s*.224,.462,.056,.031,.033],
          [s*.227,.439,.025,.032,.033]
        ],16,32,legShade,foot);
        for(const split of [-1,1]){
          ell(frontHoof,hoof,[s*.321+split*.017,1.231,-.595],[.016,.031,.037],euler(.28,0,split*-.15));
          ell(rearHoof,hoof,[s*.226+split*.015,.438,.009],[.016,.027,.047],euler(.15,0,split*.15));
        }
        ell(frontHoof,hoof,[s*.322,1.266,-.543],[.013,.016,.019]);
        ell(rearHoof,hoof,[s*.224,.477,.073],[.015,.019,.014]);
      }
      tapered(animal,coat,[
        [0,1.400,.538,.031],[-.014,1.370,.587,.024],[-.058,1.283,.650,.016],
        [-.078,1.191,.659,.012],[-.087,1.133,.625,.008]
      ],11,22,t=>[.69-.24*t,.63-.22*t,.55-.20*t]);
      tapered(animal,coat,[[-.083,1.151,.638,.009],[-.087,1.131,.630,.019],[-.095,1.097,.607,.003]],9,8,()=>[.3,.29,.27]);

    }

    // The muzzle inclines slightly upwards, with soft rims around the nostrils.
    ell(head,skin,[0,1.741,-.707],[.092,.071,.039],euler(-.08,0,0),22);
    for(const s of [-1,1]){
      ell(head,ink,[s*.037,1.747,-.741],[.019,.025,.008],euler(-.085,s*-.15,s*.46),16);
      path(head,skin,[[s*.016,1.752,-.735],[s*.024,1.768,-.731],[s*.043,1.765,-.727],[s*.048,1.755,-.727]],.0029,9,5);
      path(head,hoof,[[s*.063,1.704,-.688],[s*.095,1.703,-.617],[s*.112,1.715,-.558],[s*.128,1.711,-.523]],.0039,12,5);
      tapered(head,ivory,[
        [s*.094,1.680,-.529,.030],[s*.126,1.687,-.549,.030],
        [s*.153,1.716,-.562,.024],[s*.162,1.760,-.568,.018],
        [s*.156,1.807,-.559,.009],[s*.143,1.841,-.542,.0007]
      ],15,25);
      tapered(head,ivory,[[s*.128,1.763,-.52,.018],[s*.146,1.737,-.52,.016],[s*.167,1.746,-.516,.010],[s*.175,1.776,-.511,.001]],10,16);
      // Eyelids wrap the small dark eye under a heavy brow.
      const eyeX=s*.170;
      ell(head,skin,[eyeX,1.859,-.409],[.013,.025,.033],euler(0,-s*.28,0),16);
      ell(head,amber,[s*.178,1.859,-.410],[.009,.018,.022],euler(0,-s*.28,0),16);
      ell(head,eye,[s*.184,1.860,-.414],[.005,.014,.013],euler(0,-s*.28,0),16);
      ell(head,ivory,[s*.189,1.867,-.419],[.0019,.0029,.0031],undefined,8);
      path(head,hoof,[[s*.160,1.861,-.438],[s*.172,1.877,-.427],[s*.182,1.881,-.401],[s*.191,1.868,-.379]],.009,10,5);
      path(head,skin,[[s*.148,1.852,-.43],[s*.163,1.844,-.411],[s*.167,1.850,-.391]],.004,8,5);

      // Narrow, pointed ears form a cup with a thick outer fold.
      const e=[
        [.09,1.957,-.318],[.115,2.018,-.305],[.177,2.078,-.285],[.235,2.111,-.247],
        [.281,2.115,-.212],[.286,2.098,-.201],[.274,2.05,-.196],[.253,1.997,-.206],
        [.220,1.946,-.217],[.164,1.913,-.249]
      ];
      const center=v(s*.197,2.01,-.253), n=e.length, ep=[],eu=[],ei=[],ec=[];
      const outer=e.map(p=>v(s*p[0],p[1],p[2]));
      const rings=[{f:.018,z:.015},{f:.56,z:.020},{f:1,z:0},{f:.97,z:-.011},{f:.76,z:-.024}];
      rings.forEach(({f,z},j)=>{
        for(let i=0;i<n;i++){
          const p=center.clone().lerp(outer[i],f); p.z+=z; ep.push(p.x,p.y,p.z);eu.push(i/n,j/4);ec.push(.81,.75,.68);
          if(j){const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n,c=j*n+(i+1)%n,d=j*n+i;
            if(s===1) ei.push(a,b,c,a,c,d);else ei.push(a,c,b,a,d,c);
          }
        }
      });
      const earShell=geometry(ep,ei,eu,ec);
      // Mirrored ear profiles use the same double-sided coat for their rolled edges.
      coat.side=T.DoubleSide;
      add(head,earShell,coat);
      const ip=[center.x,center.y,center.z+.002],ii=[],iu=[.5,.5];
      for(let i=0;i<n;i++){
        const p=center.clone().lerp(outer[i],.765);p.z-=.023;
        ip.push(p.x,p.y,p.z);iu.push((outer[i].x*s-.08)*7,(outer[i].y-1.90)*4);
        ii.push(0,i+1,1+(i+1)%n);
      }
      add(head,geometry(ip,ii,iu),earPink);
      path(head,skin,[[s*.157,1.952,-.288],[s*.166,1.994,-.286],[s*.189,2.032,-.284],[s*.239,2.078,-.263]],.0044,12,5);
    }
    // Distinct guard hairs lift off the crest; shorter directional hairs catch light on the flanks.
    const hairs=[],hairCols=[],hairIdx=[];
    function blade(start,end,normal,width,color) {
      const dir=end.clone().sub(start), side=dir.clone().cross(normal).normalize().multiplyScalar(width);
      const root=start.clone().sub(side),root2=start.clone().add(side),mid=start.clone().lerp(end,.55).addScaledVector(normal,width*.8);
      const i=hairs.length/3;
      hairs.push(...root.toArray(),...root2.toArray(),...mid.clone().addScaledVector(side,.44).toArray(),...end.toArray());
      hairIdx.push(i,i+1,i+2,i,i+2,i+3);
      for(const mult of [.72,.72,.96,1.06]) hairCols.push(color.r*mult,color.g*mult,color.b*mult);
    }
    function profile(rows,z,a) {
      let i=0;
      while(i<rows.length-2 && rows[i+1][0]<z)i++;
      const l=rows[i],r=rows[i+1],f=T.MathUtils.clamp((z-l[0])/(r[0]-l[0]),0,1);
      return v(Math.sin(a)*T.MathUtils.lerp(l[2],r[2],f),T.MathUtils.lerp(l[1],r[1],f)+Math.cos(a)*T.MathUtils.lerp(l[3],r[3],f),z);
    }
    function guardHairs(rows,count,crest,head) {
      const z0=rows[0][0]+.027,z1=rows[rows.length-1][0]-.035;
      const shades=(head?[0x604a38,0x705a44,0x907960,0x3d332c,0x796852]:
                           [0x4b3b2e,0x5a4533,0x846f56,0x604e3c,0x71563c,0x37312b]).map(x=>new T.Color(x));
      for(let i=0;i<count;i++){
        const z=z0+(z1-z0)*random();
        const a=crest?(random()-.5)*1.08:random()*tau;
        const l=crest?(.035+random()*.061):(.023+random()*.039);
        // The snout stays smooth except for tiny whiskers.
        const fraction=(z-z0)/(z1-z0), scale=head?(.25+.72*fraction):1;
        const pos=profile(rows,z,a), tang=profile(rows,z+.001,a).sub(pos).normalize();
        const axis=profile(rows,z,a+.01).sub(pos).normalize(), norm=tang.clone().cross(axis).normalize();
        const end=profile(rows,Math.min(z+l*scale,z1+.018),a+Math.sin(a)*(.05+random()*.09)*scale);
        end.addScaledVector(norm,(crest?.032+random()*.067:.004+random()*.009)*scale);
        pos.addScaledVector(norm,-.002);
        blade(pos,end,norm,(.0011+random()*.002)*scale,shades[(random()*shades.length)|0]);
      }
    }
    guardHairs(torso,4400,false,false);guardHairs(torso,1620,true,false);
    if (onFoot) {
      add(animal, geometry(hairs, hairIdx, null, hairCols), hair);
      hairs.length = hairIdx.length = hairCols.length = 0;
    }
    guardHairs(face,2050,false,true);guardHairs(face,260,true,true);
    for(const s of [-1,1]){
      const whisk=new T.Color(0xa58d70);
      for(let j=0;j<27;j++){
        const z=-.660+random()*.108, a=s*(1.51+random()*.59),p=profile(face,z,a),n=v(s*.9,-.15,-.3).normalize();
        const end=p.clone().add(v(s*(.018+random()*.037),-.013-random()*.017,-.006-random()*.016));
        blade(p,end,n,.0011+random()*.0007,whisk);
      }
    }
    for(const s of [-1,1]) for(let i=0;i<550;i++){
      const z=-.54+random()*.32,a=s*(1.66+random()*.91),p=profile(face,z,a);
      const end=p.clone().add(v(s*(.018+.036*random()),-.018-.056*random(),.023+.04*random()));
      blade(p,end,v(s*.88,-.41,0),.0027,new T.Color([0x715640,0x907457,0x423026][i%3]));
    }
    add(head,geometry(hairs,hairIdx,null,hairCols),hair);

    for (const [node,materials] of bucket) {
      for(const [m,b] of materials){
        const g=new T.BufferGeometry();
        g.setAttribute("position",new T.Float32BufferAttribute(b.p,3));
        g.setAttribute("normal",new T.Float32BufferAttribute(b.n,3));
        g.setAttribute("uv",new T.Float32BufferAttribute(b.uv,2));
        if(b.c.length)g.setAttribute("color",new T.Float32BufferAttribute(b.c,3));
        g.setIndex(b.idx);
        g.computeBoundingSphere();
        const mesh=new T.Mesh(g,m);
        mesh.castShadow=m!==hair;
        mesh.receiveShadow=m!==hair;
        node.add(mesh);
      }
    }
    bucket.clear();
    if (onFoot) {
      const localFoot = v(0,0,0), inverse = new T.Quaternion();
      let previousTime = null, phase = 0, rate = 0;
      function update(t, speed = 0, steer = 0) {
        const dt = previousTime === null ? 0 : T.MathUtils.clamp(t - previousTime, 0, .1);
        previousTime = t;
        rate += (speed - rate) * (1 - Math.exp(-dt * 14));
        const velocity = Math.abs(rate);
        const moving = T.MathUtils.smoothstep(velocity, .025, .50);
        const running = T.MathUtils.smoothstep(velocity, 2.0, 3.65);
        const frequency = Math.min(3.65, .72 + .79 * velocity);
        phase = (phase + dt * frequency * moving) % 1;
        const contact = .65 - running * .34;
        const sweep = Math.min(.52, velocity * contact / frequency);
        const cycle = phase * tau;
        const breathing = Math.sin(t * 1.93);
        animal.position.y = .003*breathing + moving * (.014*Math.cos(2*cycle) + running*.029*Math.cos(cycle));
        animal.rotation.x = moving * (.015*Math.sin(cycle*2) + running*.05*Math.sin(cycle));
        animal.rotation.z = moving * (.009*Math.sin(cycle) + T.MathUtils.clamp(steer,-.5,.5)*.045);
        headPivot.rotation.x = -.23 + (1-moving)*(.025*breathing - .022*Math.cos(t*.73))
          + moving * (.028*Math.cos(2*cycle) - running*.050*Math.sin(cycle));
        headPivot.rotation.y = (1-moving)*.045*Math.sin(t*.63) - .14*T.MathUtils.clamp(steer,-.65,.65);
        tail.rotation.z = .095*Math.sin(t*2.3) + moving*.14*Math.cos(cycle);
        tail.rotation.x = .034*Math.sin(t*1.8) + moving*.11*Math.sin(cycle);

        inverse.copy(animal.quaternion).invert();
        for (const leg of legs) {
          // At a walk the hooves land separately. At speed the hind and front pairs gather into a gallop.
          const walkOffset = leg.hind ? .14 : 0;
          const gallopOffset = leg.hind ? .52 : 0;
          const opposite = leg.side > 0 ? 1 : 0;
          const legPhase = (phase + T.MathUtils.lerp(walkOffset + opposite*.50, gallopOffset + opposite*.095, running)) % 1;
          let dz, lift = 0;
          if (legPhase < contact) {
            dz = (legPhase / contact - .5) * sweep;
          } else {
            const swing = (legPhase - contact) / (1 - contact);
            dz = .5 * sweep * Math.cos(swing*pi);
            lift = moving * (.076 + .077*running) * Math.pow(Math.sin(swing*pi), 1.35);
          }
          const targetZ = leg.hip.position.z + (leg.hind ? .021 : -.020) + (rate < 0 ? -dz : dz);
          localFoot.set(leg.hip.position.x, .044 + lift, targetZ).sub(animal.position).applyQuaternion(inverse);
          const down = leg.hip.position.y - localFoot.y;
          const reach = leg.hip.position.z - localFoot.z;
          const a = leg.upperLength, b = leg.lowerLength;
          const bend = (leg.hind ? -1 : 1) * Math.acos(T.MathUtils.clamp((down*down + reach*reach - a*a - b*b)/(2*a*b), -.999, .9999));
          leg.hip.rotation.x = Math.atan2(reach, down) - Math.atan2(b * Math.sin(bend), a + b * Math.cos(bend));
          leg.knee.rotation.x = bend;
          leg.ankle.rotation.x = -(animal.rotation.x + leg.hip.rotation.x + bend) + lift*.8;
        }
      }
      update(0);
      previousTime = null;
      return {group, update};
    }
    const contactTarget=v(0,0,0), inverseBody=new T.Quaternion();
    let last=null, roll=0, pedalRoll=0;
    function update(t,speed=0,steer=0) {
      const dt=last===null?0:Math.max(0,Math.min(.1,t-last));last=t;
      roll=(roll-speed*dt/wheelRadius)%tau;
      if(crank){
        pedalRoll=(pedalRoll-dt*Math.min(8,Math.abs(speed)*1.09)*Math.sign(speed))%tau;
        crank.rotation.x=pedalRoll;
        for(const platform of pedalPlatforms)platform.rotation.x=-pedalRoll;
      }
      front.rotation.x=rear.rotation.x=roll;
      steeringAxis.rotation.y=-T.MathUtils.clamp(steer,-.65,.65);
      const travel=Math.min(1,Math.abs(speed)/7);
      for(const obj of animal.children)obj.userData.wave?.(t,speed);
      animal.position.y=(vehicle==="electric"?-.046:vehicle==="bicycle"?.053:0)+.004*Math.sin(t*2.1)+travel*.008*Math.sin(t*15.2);
      animal.rotation.x=.003*Math.sin(t*1.75)+travel*.005*Math.sin(t*12.3);
      animal.rotation.z=steer*.11*travel;
      inverseBody.copy(animal.quaternion).invert();
      for(const contact of ridingContacts){
        const {grip,side,reference,hoof,mesh}=contact;
        contactTarget.copy(reference);
        if(grip){
          contactTarget.sub(steeringAxis.position).applyQuaternion(steeringAxis.quaternion).add(steeringAxis.position);
        }else if(crank){
          contactTarget.set(side*.223,.465+side*.09*Math.cos(pedalRoll),.010+side*.09*Math.sin(pedalRoll));
        }else if(vehicle==="jet"){
          contactTarget.set(side*.281,.833,-.023);
        }else if(vehicle==="electric"){
          contactTarget.set(side*.162,.492,-.091);
        }else{
          contactTarget.y=vehicle==="modern"?.453:.449;
        }
        contactTarget.sub(animal.position).applyQuaternion(inverseBody).sub(reference);
        hoof.position.copy(contactTarget);
        contactTarget.toArray(mesh.morphTargetInfluences);
      }
    }
    update(0);
    last=null;
    return {group,update};
  }
})();
