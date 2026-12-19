/* Rainforest wildlife of Southeast Asia. Meshes are in metres and face -Z. */
(function () {
  'use strict';

  window.makeRainforestFauna = function (scene, quality, trail) {
    const T = window.THREE;
    const reduced = quality === 'low' || quality === 'mobile';
    const tau = 2 * Math.PI;
    const { abs, atan2, cos, floor, max, min, sin, sqrt } = Math;
    const loader = new T.TextureLoader();
    const textures = new Set();
    const materials = new Set();
    const geometries = new Set();
    const group = new T.Group();
    group.name = 'Southeast Asian rainforest wildlife';
    scene.add(group);

    function texture(file) {
      const image = loader.load('assets/fauna-' + file + '.webp');
      image.colorSpace = T.SRGBColorSpace;
      image.anisotropy = reduced ? 2 : 4;
      textures.add(image);
      return image;
    }

    function material(color, options = {}) {
      const value = new T.MeshStandardMaterial({color, roughness: .86, ...options});
      materials.add(value);
      return value;
    }

    const eye = material(0x161116, {roughness: .27});
    const charcoal = material(0x242024);
    const darkHide = material(0xd0cacd, {map: texture('tapir-hide')});
    const paleHide = material(0xfff1e8, {map: texture('tapir-saddle')});
    const innerEar = material(0x51403a);
    const hornDark = material(0xcbcbcd, {map: texture('hornbill-feather')});
    const feather = material(0x252422);
    const featherLight = material(0xe3d8bc);
    const gold = material(0xf2b459, {roughness: .49});
    const casque = material(0xdc510e, {roughness: .59});
    const iris = material(0x972f16);
    const pelt = material(0xede4ce, {map: texture('otter-fur')});
    const cream = material(0xaa8f6f);
    const muzzle = material(0x736655);
    const whisker = material(0xe0cdb4);
    const macaqueFur = material(0xcbbb9e, {map: texture('macaque-fur')});
    const macaqueChest = material(0x8c7d69, {vertexColors: true});
    const macaqueFace = material(0xa48372);
    const wingPhoto = material(0xffffff, {map: texture('birdwing'), side: T.DoubleSide, roughness: .68});
    const solidSurface = material(0xffffff, {vertexColors:true, roughness:.80});

    const scale = new T.Vector3(1, 1, 1);
    const translation = new T.Vector3();
    const rotation = new T.Quaternion();
    const matrix = new T.Matrix4();
    const ball = new T.SphereGeometry(1, reduced ? 10 : 14, reduced ? 7 : 10);
    const petal = new T.SphereGeometry(1, 6, 4);
    const cylinder = new T.CylinderGeometry(1, 1, 1, 6);
    const up = new T.Vector3(0, 1, 0);

    // Each animated joint uses one mesh per material. All agents of one species share buffers.
    function build(parent, draw) {
      const parts = new Map();
      function append(geometry, surface, transform) {
        const batch = surface.map || surface===eye ? surface : solidSurface;
        let part = parts.get(batch);
        if (!part) {
          part = {p: [], n: [], uv: [], i: [], c: []};
          parts.set(batch, part);
        }
        const copy = geometry.clone();
        if (transform) copy.applyMatrix4(transform);
        const {position, normal, uv: coordinates} = copy.attributes;
        const start = part.p.length / 3;
        for (let i = 0; i < position.count; i++) {
          part.p.push(position.getX(i), position.getY(i), position.getZ(i));
          part.n.push(normal.getX(i), normal.getY(i), normal.getZ(i));
          part.uv.push(coordinates ? coordinates.getX(i) : 0, coordinates ? coordinates.getY(i) : 0);
          if (batch.vertexColors) {
            const value = surface.vertexColors ? .74 + .26 * (.5 + .5 * sin(position.getY(i) * 101 + position.getX(i) * 223) *
              cos(position.getZ(i) * 159 + position.getY(i) * 227)) : 1;
            part.c.push(surface.color.r*value, surface.color.g*value, surface.color.b*value);
          }
        }
        if (copy.index) {
          for (let i = 0; i < copy.index.count; i++) part.i.push(start + copy.index.getX(i));
        } else {
          for (let i = 0; i < position.count; i++) part.i.push(start + i);
        }
        copy.dispose();
      }

      function ellipsoid(surface, x, y, z, sx, sy, sz, pitch=0, yaw=0, roll=0, simple=false) {
        translation.set(x, y, z);
        rotation.setFromEuler(new T.Euler(pitch, yaw, roll));
        scale.set(sx, sy, sz);
        append(simple ? petal : ball, surface, matrix.compose(translation, rotation, scale));
      }

      function stem(surface, from, to, radius) {
        const start = new T.Vector3(...from);
        const difference = new T.Vector3(...to).sub(start);
        const length = difference.length();
        translation.copy(start).addScaledVector(difference, .5);
        rotation.setFromUnitVectors(up, difference.divideScalar(length));
        scale.set(radius, length, radius);
        append(cylinder, surface, matrix.compose(translation, rotation, scale));
      }

      // Cross sections are [centre z, centre y, horizontal radius, vertical radius].
      function loft(surface, spans, sectors = reduced ? 12 : 20) {
        const position = [], uv = [], indices = [];
        const ring = sectors + 1;
        spans.forEach(([z, y, rx, ry], section) => {
          for (let i = 0; i <= sectors; i++) {
            const angle = i / sectors * tau;
            position.push(rx * cos(angle), y + ry * sin(angle), z);
            uv.push(i / sectors, section / (spans.length - 1));
            if (section > 0 && i < sectors) {
              const a = (section - 1) * ring + i;
              indices.push(a, a + 1, a + ring, a + 1, a + ring + 1, a + ring);
            }
          }
        });
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        g.setIndex(indices);
        g.computeVertexNormals();
        const normal = g.getAttribute('normal');
        for (let i = 0; i < spans.length; i++) {
          const a = i * ring, b = a + sectors;
          const merged = new T.Vector3(normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)).normalize();
          normal.setXYZ(a, merged.x, merged.y, merged.z);
          normal.setXYZ(b, merged.x, merged.y, merged.z);
        }
        append(g, surface);
        g.dispose();
      }

      draw({ellipsoid, stem, loft, append});
      for (const [surface, data] of parts) {
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.Float32BufferAttribute(data.p, 3));
        geometry.setAttribute('normal', new T.Float32BufferAttribute(data.n, 3));
        geometry.setAttribute('uv', new T.Float32BufferAttribute(data.uv, 2));
        if (surface.vertexColors) geometry.setAttribute('color', new T.Float32BufferAttribute(data.c, 3));
        geometry.setIndex(data.i);
        geometry.computeBoundingSphere();
        geometries.add(geometry);
        const mesh = new T.Mesh(geometry, surface);
        parent.add(mesh);
      }
    }

    function joint(parent, name, x, y, z) {
      const group = new T.Group();
      group.name = name;
      group.position.set(x, y, z);
      parent.add(group);
      return group;
    }

    function makeHornbill() {
      const root = new T.Group();
      build(root, ({ellipsoid: e, loft}) => {
        loft(hornDark, [[-.34,.01,.04,.045],[-.25,0,.115,.145],[-.1,-.02,.16,.155],
          [.12,-.026,.142,.116],[.33,-.016,.10,.079],[.41,-.012,.028,.016]]);
        e(hornDark,0,.095,-.29,.10,.125,.147,.25);
        e(hornDark,0,.155,-.4,.090,.096,.115,-.08);
        // Deep, down-curved beak and the tall red-orange bony casque.
        loft(gold, [[-.685,.114,.003,.003],[-.638,.153,.031,.020],[-.556,.173,.047,.042],
          [-.473,.167,.055,.055],[-.407,.145,.049,.046],[-.379,.135,.026,.023]]);
        loft(casque, [[-.612,.254,.004,.008],[-.567,.260,.026,.029],[-.503,.253,.043,.042],
          [-.418,.235,.052,.046],[-.366,.199,.030,.012]]);
        for (const side of [-1,1]) {
          e(charcoal,side*.057,.182,-.447,.007,.006,.028,.19);
          e(iris,side*.081,.175,-.418,.012,.014,.015);
          e(eye,side*.089,.175,-.419,.009,.009,.01);
          e(feather,side*.058,-.13,.176,.024,.028,.076);
        }
      });
      const tail = joint(root,'tail',0,-.02,.30);
      build(tail, ({ellipsoid: e}) => {
        for (let i = -2; i <= 2; i++) {
          const z = .221 - abs(i) * .019;
          e(featherLight,i*.039,0,z,.036,.009,.228);
          e(feather,i*.039,.004,z+.102,.034,.008,.063);
        }
      });
      for (const side of [-1,1]) {
        const wing = joint(root,'wing'+side,side*.115,.022,-.062);
        build(wing, ({ellipsoid: e}) => {
          e(hornDark,side*.224,.008,.084,.280,.039,.132,0,side*-.27);
          e(feather,side*.444,.003,.053,.239,.026,.097,0,side*-.14);
          for (let i = 0; i < 9; i++) {
            const sweeps = [.33,.35,.41,.49,.66,.90,1.11,1.25,1.43];
            const reach = .218 + i*.061;
            const back = .213 - i*.012;
            const span = .146 + i*.007;
            const angle = sweeps[i] * side;
            e(feather,side*reach,-i*.002,back,.035,.013,span,0,angle);
            e(featherLight,side*reach + sin(angle)*span*.59,-i*.002+.005,back+cos(angle)*span*.59,
              .032,.009,span*.41,0,angle);
          }
        });
      }
      return root;
    }

    function makeTapir() {
      const root = new T.Group();
      build(root, ({ellipsoid: e, loft}) => {
        loft(darkHide, [[-.76,.80,.11,.17],[-.63,.87,.25,.31],[-.45,.83,.32,.43],
          [-.23,.79,.34,.49],[-.12,.79,.345,.495]]);
        loft(paleHide, [[-.12,.79,.345,.495],[.1,.80,.362,.505],[.35,.83,.387,.49],
          [.59,.85,.39,.425],[.74,.83,.322,.326],[.86,.80,.202,.223],[.92,.76,.062,.097]]);
        e(darkHide,0,.72,-.76,.223,.298,.287,-.4);
        e(darkHide,0,.61,-.94,.185,.206,.194,-.33);
        for (const side of [-1,1]) {
          e(darkHide,side*.148,.977,-.762,.067,.144,.048,-.19,0,-side*.34);
          e(paleHide,side*.170,1.053,-.759,.053,.061,.037,-.19,0,-side*.34);
          e(innerEar,side*.154,1.007,-.785,.047,.083,.013,-.19,0,-side*.34);
          e(charcoal,side*.178,.784,-.912,.028,.04,.058,.11);
          e(eye,side*.196,.799,-.917,.016,.018,.022);
        }
        e(darkHide,0,.682,.918,.043,.063,.088,.48);
      });
      const snout = joint(root,'snout',0,.57,-1.01);
      build(snout, ({ellipsoid: e, loft}) => {
        loft(darkHide,[[-.212,-.095,.029,.026],[-.168,-.055,.084,.051],[-.105,-.003,.113,.090],
          [-.054,.042,.130,.113],[.065,.074,.139,.141]]);
        for (const side of [-1,1]) e(eye,side*.036,-.070,-.179,.022,.015,.017,-.35);
      });
      for (let i=0;i<4;i++) {
        const front=i<2, side=i%2?1:-1;
        const leg=joint(root,'leg'+i,side*(front?.238:.273),front?.675:.693,front?-.388:.616);
        build(leg, ({ellipsoid: e}) => {
          e(darkHide,0,-.149,.019,front?.116:.161,.272,front?.127:.170,front?.09:-.27);
          e(darkHide,0,-.403,.012,.082,.211,.088,front?.08:-.2);
          e(darkHide,0,-.605,-.007,.076,.069,.132);
          for (let toe=-1;toe<=1;toe++) e(charcoal,toe*.044,-.637,-.07,.025,.036,.062);
        });
      }
      return root;
    }

    function makeOtter() {
      const root = new T.Group();
      build(root, ({ellipsoid: e, loft}) => {
        loft(pelt, [[-.39,.17,.055,.06],[-.28,.162,.095,.091],[-.13,.158,.116,.105],
          [.10,.151,.114,.108],[.30,.119,.099,.081],[.42,.093,.039,.028]]);
        e(cream,0,.112,-.253,.076,.058,.186,-.05);
      });
      const head = joint(root,'head',0,.20,-.323);
      build(head, ({ellipsoid: e, stem}) => {
        e(pelt,0,.026,-.054,.105,.090,.122,.14);
        e(cream,0,-.025,-.104,.079,.045,.083);
        e(muzzle,0,.006,-.141,.080,.043,.067);
        e(eye,0,.027,-.197,.044,.027,.019,-.1);
        for (const side of [-1,1]) {
          e(pelt,side*.087,.055,.009,.035,.047,.026,0,0,-side*.19);
          e(innerEar,side*.091,.060,-.010,.019,.028,.014,0,0,-side*.19);
          e(eye,side*.071,.064,-.118,.012,.013,.012);
          for (let k=0;k<(reduced?2:4);k++) stem(whisker,[side*.065,-.007,-.167+k*.013],
            [side*(.125+k*.007),-.016+k*.006,-.183+k*.028],.00085);
        }
      });
      const tail=joint(root,'tail',0,.098,.36);
      build(tail, ({loft}) => loft(pelt, [[-.034,0,.039,.040],[.06,-.006,.056,.043],
        [.214,-.017,.037,.030],[.375,-.02,.020,.023],[.49,-.004,.002,.004]]));
      for (let i=0;i<4;i++) {
        const side=i%2?1:-1, front=i<2;
        const leg=joint(root,'leg'+i,side*.077,.116,front?-.19:.24);
        build(leg, ({ellipsoid: e}) => {
          e(pelt,side*.011,-.047,.002,front?.035:.043,.071,.045,front?.38:-.45);
          e(muzzle,side*.014,-.093,-.035,.035,.021,.062);
        });
      }
      return root;
    }

    function makeMacaque() {
      const root = new T.Group();
      build(root, ({ellipsoid: e, loft}) => {
        loft(macaqueFur, [[-.31,.33,.051,.055],[-.24,.319,.101,.107],[-.115,.322,.121,.123],
          [.09,.344,.133,.118],[.231,.336,.105,.094],[.30,.323,.031,.032]]);
        e(macaqueChest,0,.27,-.14,.104,.079,.167,.22);
        e(macaqueFur,0,.376,-.226,.103,.135,.125,-.50);
      });
      const head=joint(root,'head',0,.430,-.282);
      build(head, ({ellipsoid: e}) => {
        e(macaqueFur,0,.050,-.026,.102,.111,.106);
        e(macaqueFur,0,.031,-.058,.095,.081,.071);
        e(macaqueFace,0,.019,-.101,.072,.075,.05);
        e(macaqueFace,0,-.022,-.135,.056,.035,.035,-.06);
        e(muzzle,0,-.040,-.163,.043,.006,.010);
        e(muzzle,0,.010,-.149,.028,.030,.018,-.32);
        for (const side of [-1,1]) {
          e(macaqueFur,side*.073,-.006,-.064,.026,.048,.035,0,0,side*.3);
          e(macaqueFace,side*.102,.027,-.024,.024,.039,.030,0,0,-side*.3);
          e(innerEar,side*.112,.024,-.035,.014,.024,.019);
          e(macaqueFur,side*.048,.059,-.125,.034,.015,.024,0,0,side*.17);
          e(eye,side*.040,.044,-.142,.014,.009,.011);
          e(innerEar,side*.011,-.006,-.165,.005,.004,.006);
        }
      });
      const tail=joint(root,'tail',0,.342,.270);
      const mid=joint(tail,'tailMid',0,.075,.347);
      build(tail, ({loft}) => loft(macaqueFur, [[-.01,-.005,.032,.033],[.08,.021,.03,.031],[.20,.069,.022,.022],[.347,.075,.017,.017]]));
      build(mid, ({loft}) => loft(macaqueFur, [[0,0,.017,.017],[.10,-.014,.015,.015],[.24,-.06,.011,.012],[.33,-.127,.002,.003]]));
      for (let i=0;i<4;i++) {
        const side=i%2?1:-1, front=i<2;
        const leg=joint(root,'leg'+i,side*.083,.318,front?-.174:.173);
        const lower=joint(leg,'lower',side*.022,-.146,front?.018:-.065);
        build(leg, ({ellipsoid: e}) => {
          e(macaqueFur,side*.014,-.070,front?.013:-.048,front?.044:.070,.112,front?.052:.062,front?-.1:.46);
        });
        build(lower, ({ellipsoid: e}) => {
          e(macaqueChest,0,-.069,.012,.029,.096,.039,front?-.15:-.37);
          e(muzzle,0,-.153,-.011,.034,.022,.054);
          if (!reduced) for (let toe=-1;toe<=1;toe++) e(muzzle,toe*.019,-.156,-.047,.009,.011,.030);
        });
      }
      return root;
    }

    function makeBirdwing() {
      const root = new T.Group();
      build(root, ({ellipsoid: e, stem}) => {
        e(charcoal,0,0,0,.006,.007,.039);
        e(gold,0,-.001,.025,.005,.006,.017);
        e(charcoal,0,0,-.028,.007,.006,.009);
        if (!reduced) for (const side of [-1,1]) {
          stem(charcoal,[side*.003,.002,-.031],[side*.022,.012,-.049],.0007);
          stem(charcoal,[side*.022,.012,-.049],[side*.032,.019,-.059],.00055);
        }
      });
      // The UV boundary follows the photographed wing edge and excludes the leaf.
      const outline = [[211,108],[225,111],[250,115],[280,122],[306,134],[333,147],[348,161],[355,175],
        [356,183],[352,189],[344,193],[330,195],[303,196],[278,196],[254,196],
        [245,201],[239,197],[233,203],[230,199],[226,203],[221,198],[217,200],[213,192],[211,160]];
      const triangles = T.ShapeUtils.triangulateShape(outline.map(([x,y]) => new T.Vector2(x,y)), []);
      for (const side of [-1,1]) {
        const wing = joint(root,'wing'+side,side*.004,0,0);
        build(wing,({append}) => {
          const g = new T.BufferGeometry();
          g.setAttribute('position',new T.Float32BufferAttribute(outline.flatMap(([x,y]) => [
            side*(x-211)*.00070,.003*sin((x-211)/145*Math.PI),(y-134)*.00078]),3));
          g.setAttribute('uv',new T.Float32BufferAttribute(outline.flatMap(([x,y]) => [(x*2-411)/307,1-(y*2-201)/221]),2));
          g.setIndex((side > 0 ? triangles : triangles.map(([a,b,c]) => [a,c,b])).flat());
          g.computeVertexNormals();
          append(g,wingPhoto);
          g.dispose();
        });
      }
      return root;
    }

    function makeGroundOrchid() {
      const root = new T.Group();
      root.name = 'Purple ground orchid (Spathoglottis plicata)';
      const green = material(0x456126);
      const newLeaf = material(0x5f7630);
      const purple = material(0xb44599);
      const deepPurple = material(0x7a245d);
      const pollen = material(0xf7cf61);
      build(root, ({ellipsoid: e, stem, append}) => {
        for (let i=0;i<(reduced?5:8);i++) {
          const angle=i*2.40, size=.33+sin(i*6.8)*.08+i*.019;
          const positions=[], indices=[];
          for (let j=0;j<=8;j++) {
            const u=j/8;
            const width=(.003+.033*sin(Math.PI*u))*(.95+.1*cos(i));
            const arch=.41*sin(u*1.73)-.17*u*u;
            for (const lane of [-1,0,1]) {
              positions.push(sin(angle)*u*size+cos(angle)*lane*width,
                .032 + arch - abs(lane)*width*.24, cos(angle)*u*size-sin(angle)*lane*width);
            }
            if (j<8) for (let lane=0;lane<2;lane++) {
              const a=j*3+lane;
              indices.push(a,a+3,a+1,a+1,a+3,a+4,a,a+1,a+3,a+1,a+4,a+3);
            }
          }
          const blade=new T.BufferGeometry();
          blade.setAttribute('position',new T.Float32BufferAttribute(positions,3));
          blade.setIndex(indices);
          const normals=[];
          for (let j=0;j<=8;j++) {
            const u=j/8, tilt=.71*cos(u*1.73)-.34*u;
            const normal=new T.Vector3(-sin(angle)*tilt,size,-cos(angle)*tilt).normalize();
            for (let lane=0;lane<3;lane++) normals.push(normal.x,normal.y,normal.z);
          }
          blade.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
          append(blade,i%2?green:newLeaf);
          blade.dispose();
        }
        for (const side of [-1,1]) {
          const x=side*.10, z=side*.046, height=side>0?.72:.56;
          stem(green,[x*.18,.01,0],[x,height-.20,z],.006);
          stem(green,[x,height-.20,z],[x*1.43,height+.018,z*1.22],.004);
          for(let i=0;i<(reduced?2:3);i++) {
            const offset=i===1?-1:1;
            const px=x*(1.11+i*.11)+side*offset*.044, py=height-.046*i, pz=z+offset*.025;
            stem(green,[x*(1.11+i*.11),py-.030,z],[px,py,pz],.003);
            for (let j=0;j<5;j++) {
              const angle=j*tau/5;
              e(j<2?purple:deepPurple,px+.023*cos(angle),py+.023*sin(angle),pz,
                .029,.015,.010,.08*offset,0,angle,true);
            }
            e(deepPurple,px,py-.016,pz+.008,.016,.016,.011,-.2,0,0,true);
            e(pollen,px,py+.003,pz+.014,.009,.008,.009,0,0,0,true);
          }
        }
      });
      return root;
    }

    const species = [
      {id:'hornbill', name:'Rhinoceros hornbill', make:makeHornbill, count:reduced?2:3, range:155, view:139, cell:126, joints:['wing-1','wing1','tail']},
      {id:'tapir', name:'Malayan tapir', make:makeTapir, count:reduced?1:2, range:100, view:82, cell:130, joints:['snout']},
      {id:'otter', name:'Smooth-coated otter', make:makeOtter, count:reduced?2:3, range:95, view:65, cell:90, joints:['head','tail']},
      {id:'macaque', name:'Long-tailed macaque', make:makeMacaque, count:reduced?3:4, range:85, view:61, cell:108, joints:['head','tail','tailMid']},
      {id:'birdwing', name:'Common birdwing', make:makeBirdwing, count:reduced?6:9, range:36, view:24, cell:55, joints:['wing-1','wing1']}
    ];
    const waterY = .014;
    const wakeMaterial = material(0xc9d1be,{transparent:true, opacity:.29, depthWrite:false});
    const orchidModel = makeGroundOrchid();
    const wakeGeometry = new T.RingGeometry(.88,1, reduced?20:30,1, .23,Math.PI*1.50);
    wakeGeometry.rotateX(-Math.PI/2);
    geometries.add(wakeGeometry);
    for (const info of species) {
      const model = info.make();
      info.pool = Array.from({length:info.count}, () => {
        const root=model.clone(true);
        root.visible=false;
        root.name=info.name;
        root.userData.species=info.id;
        if (!reduced && ['tapir','otter','macaque'].includes(info.id)) {
          for (const body of root.children) {
            if (!body.isMesh || !body.material.map) continue;
            body.castShadow=true;
            body.receiveShadow=true;
          }
        }
        group.add(root);
        const joints=Object.fromEntries(info.joints.map(name=>[name,root.getObjectByName(name)]));
        const legs=Array.from({length:4},(_,i)=>root.getObjectByName('leg'+i)).filter(Boolean);
        const lowers=legs.map(node=>node.getObjectByName('lower'));
        let wake, orchid;
        if (info.id==='birdwing') {
          orchid=orchidModel.clone(true);
          orchid.visible=false;
          group.add(orchid);
        }
        if (info.id==='otter') {
          wake=new T.Mesh(wakeGeometry,wakeMaterial);
          wake.visible=false;
          wake.renderOrder=3;
          wake.name='Swimming wake';
          group.add(wake);
        }
        return {root,joints,legs,lowers,wake,orchid,habitat:null};
      });
    }
    ball.dispose();
    petal.dispose();
    cylinder.dispose();

    function random(x,z,salt) {
      let code = Math.imul(x ^ 110603, 19990303) ^ Math.imul(z ^ 7107, 9320131) ^ Math.imul(salt ^ 34739, 113);
      code = Math.imul(code ^ (code >>> 15), 0x2c1b3c6d);
      code = Math.imul(code ^ (code >>> 12), 0x297a2d39);
      return ((code ^ (code >>> 15)) >>> 0) / 4294967296;
    }

    function habitat(id, x, z, key, phase, side, variant=0) {
      return {id, x, z, key, phase, side, variant};
    }

    function bankX(z, side, edge) {
      return trail.riverX(z)+side*(trail.riverWidth(z)*.5+edge);
    }

    const welcoming = [
      habitat('hornbill',bankX(111,-1,9),111,'canopy at crossing',.9,-1),
      habitat('tapir',trail.roadX(126)-12,126,'tapir glade at crossing',.9,-1),
      habitat('otter',bankX(105,-1,0),105,'left bank at crossing',.96,-1),
      habitat('otter',bankX(86,1,0),86,'right bank at crossing',1.17,1),
      habitat('macaque',trail.roadX(101)-7,101,'macaque family at crossing',4.32,-1,0),
      habitat('macaque',trail.roadX(101)-8.8,100,'young macaque at crossing',4.51,-1,1),
      habitat('birdwing',trail.roadX(97)-3.0,97,'first butterfly at crossing',1.16,-1),
      habitat('birdwing',trail.roadX(99)-3.9,99,'second butterfly at crossing',1.32,-1),
      habitat('birdwing',trail.roadX(101)+3.6,101,'third butterfly at crossing',1.44,1)
    ];

    const isDry = (x,z) => abs(x-trail.riverX(z))-trail.riverWidth(z)*.5 > 4;
    const awayFromHut = (x,z) => !trail.huts?.some(h => (h.x-x)**2+(h.z-z)**2 < (h.scale*5+2)**2);

    function nearbyHabitats(info, position) {
      const {id,cell,range,count} = info;
      const result=[];
      const offer = h => {
        const approximate=(h.x-position.x)**2+(h.z-position.z)**2;
        if (approximate>=range*range) return;
        const biome=trail.habitat?.(h.x,h.z)?.id;
        const preferred=(id==='birdwing' && (biome==='gap'||biome==='wetland')) ||
          (id==='macaque' && (biome==='bamboo'||biome==='canopy')) ||
          (id==='tapir' && (biome==='gap'||biome==='wetland')) ||
          (id==='hornbill' && (biome==='canopy'||biome==='upland'));
        result.push({h,rank:approximate*(preferred?.72:1)});
      };
      for (const h of welcoming) if (h.id===id) offer(h);
      const minZ=floor((position.z-range)/cell);
      const maxZ=floor((position.z+range)/cell);
      const minX=floor((position.x-range)/cell);
      const maxX=floor((position.x+range)/cell);
      const salt=species.indexOf(info)*43;
      for (let iz=minZ;iz<=maxZ;iz++) {
        if (id==='otter') {
          for (const side of [-1,1]) {
            const z=(iz+.20+.65*random(side,iz,salt+2))*cell;
            if (abs(z-92)<24) continue;
            const x=bankX(z,side,0);
            offer(habitat(id,x,z,'bank/'+iz+'/'+side,tau*random(side,iz,salt+4),side));
          }
          continue;
        }
        for (let ix=minX;ix<=maxX;ix++) {
          const z=(iz+.16+.68*random(ix,iz,salt+4))*cell;
          const x=(ix+.17+.67*random(ix,iz,salt+9))*cell;
          if (random(ix,iz,salt+23)<.14 || (abs(z-100)<33 && abs(x-trail.roadX(z))<25)) continue;
          if (id!=='hornbill' && (!isDry(x,z) || !awayFromHut(x,z))) continue;
          const side=x>trail.riverX(z)?1:-1;
          const phase=tau*random(ix,iz,salt+16);
          const key=iz+'/'+ix;
          offer(habitat(id,x,z,key,phase,side));
          // Keep social butterflies and macaque troops together across chunk seams.
          if (id==='birdwing' || id==='macaque') {
            const spread=id==='birdwing'?2.3:4.9;
            offer(habitat(id,x+spread,z-1,key+'/mate',phase+.8,side,1));
            if (!reduced) offer(habitat(id,x-spread,z+1.5,key+'/mate2',phase+1.7,side,2));
          }
        }
      }
      return result.sort((a,b)=>a.rank-b.rank).slice(0,count).map(entry=>entry.h);
    }

    function setBankSafe(h,x,z,pad) {
      const sideOfWater=trail.riverX(z)+h.side*(trail.riverWidth(z)*.5+pad);
      return h.side>0?max(sideOfWater,x):min(sideOfWater,x);
    }

    function poseLegs(agent, time, pace, reach, crouch) {
      for (let i=0;i<agent.legs.length;i++) {
        const step=sin(time*pace+(i===0||i===3?0:Math.PI));
        agent.legs[i].rotation.x=reach*step;
        if (agent.lowers[i]) agent.lowers[i].rotation.x=crouch+max(0,step)*reach*.85;
      }
    }

    function flightPose(agent, phase, amplitude, wingBeat) {
      const flap=sin(wingBeat)*amplitude;
      agent.joints['wing-1'].rotation.z=-flap+.18;
      agent.joints.wing1.rotation.z=flap-.18;
      agent.joints['wing-1'].rotation.y=.08*sin(phase);
      agent.joints.wing1.rotation.y=-.08*sin(phase);
    }

    function animate(agent,t) {
      const h=agent.habitat;
      const {root,joints}=agent;
      const {id,phase,side}=h;
      let dx,dz,x,y,z;
      let pitch=0,bank=0;
      if (id==='hornbill') {
        const pace=.25;
        const angle=t*pace+phase;
        x=h.x+35*cos(angle);
        z=h.z+27*sin(angle);
        y=max(trail.ground(x,z)+17,trail.ground(h.x,h.z)+20)+4.5*sin(angle*1.25+phase);
        dx=-35*sin(angle);
        dz=27*cos(angle);
        pitch=.06*cos(angle*.9);
        bank=.27*sin(angle)+.15;
        const inFlight=max(.15, sin(t*1.07+phase)*.95);
        flightPose(agent,angle,inFlight*.74,t*12.7+phase);
        joints.tail.rotation.x=-.09+.15*sin(t*2.3+phase);
      } else if (id==='otter') {
        const angle=t*.133+phase;
        z=h.z+17*sin(angle);
        const paddling=sin(t*.555+phase+.9);
        const edge=1.45-4.75*(paddling*.5+.5);
        x=bankX(z,side,edge);
        const swim = trail.ground(x,z)<waterY-.12;
        y=swim?waterY-.104+sin(t*5.9+phase)*.029:trail.ground(x,z)+.025;
        dz=17*.133*cos(angle);
        const nextZ=z+dz*.16;
        dx=(bankX(nextZ,side,edge-.16*cos(t*.555+phase+.9)*1.32)-x)/.16;
        joints.tail.rotation.y=.38*sin(t*6.8+phase);
        joints.tail.rotation.x=.13+.23*sin(t*5.1+phase);
        joints.head.rotation.x=swim?-.15:-.04+.16*sin(t*2.4+phase);
        joints.head.rotation.y=.12*sin(t*2.7+phase);
        pitch=swim?.073*sin(t*6.4+phase):-.085*sin(t*5.1+phase);
        poseLegs(agent,t+phase,swim?9:14,swim?.55:.63,0);
        agent.wake.visible=swim;
        agent.wake.position.set(x,waterY+.038,z);
        agent.wake.rotation.y=atan2(-dx,-dz);
        agent.wake.scale.set(.59+sin(t*4+phase)*.09,1,.91);
      } else if (id==='birdwing') {
        const angle=t*.93+phase;
        x=h.x+2.65*sin(angle)+.42*sin(t*2.38+phase);
        z=h.z+2.13*cos(angle*.8)+.51*sin(t*2.77+phase);
        y=trail.ground(x,z)+1.02+.46*sin(t*1.8+phase)+.13*sin(t*7.7+phase);
        dx=2.46*cos(angle)+cos(t*2.38+phase);
        dz=-1.59*sin(angle*.8)+1.41*cos(t*2.77+phase);
        pitch=.18*sin(t*2.3+phase);
        bank=.45*sin(angle+phase);
        flightPose(agent,angle,1.22,t*30+phase);
      } else {
        const tapir=id==='tapir';
        const speed=tapir?.14:.23;
        const angle=t*speed+phase;
        const stride=tapir?3.6:5.2;
        const span=tapir?2.8:4.8;
        x=h.x+span*cos(angle)+.55*sin(angle*3);
        z=h.z+stride*sin(angle);
        x=setBankSafe(h,x,z,tapir?6:4.5);
        if (h.key.includes('crossing')) x=min(x,trail.roadX(z)-2.2);
        dx=(-span*sin(angle)+1.65*cos(angle*3))*speed;
        dz=stride*speed*cos(angle);
        y=trail.ground(x,z)+.026;
        pitch=atan2(trail.ground(x+dx*.46,z+dz*.46)-trail.ground(x-dx*.46,z-dz*.46),
          max(.1, sqrt(dx*dx+dz*dz)*.92))*.85;
        bank=.065*sin(t*6.8+phase);
        if (tapir) {
          joints.snout.rotation.x=.34*sin(t*2.6+phase)+.12;
          root.scale.setScalar(1+.08*cos(phase));
        } else {
          joints.head.rotation.y=.31*sin(t*1.8+phase);
          joints.head.rotation.x=.20*sin(t*2.1+phase);
          joints.tail.rotation.y=.33*sin(t*4.2+phase);
          joints.tail.rotation.x=.36*sin(t*3.4+phase);
          joints.tailMid.rotation.y=.38*sin(t*4.2+phase-.7);
          joints.tailMid.rotation.x=.33*sin(t*3.4+phase-.7);
          root.scale.setScalar(h.variant===1?.72:1.05);
        }
        poseLegs(agent,t+phase,tapir?6.6:11,tapir?.28:.68,tapir?0:-.16);
      }
      root.position.set(x,y,z);
      root.rotation.set(pitch,atan2(-dx,-dz),bank,'YXZ');
    }

    const previous = new T.Vector3(Infinity, Infinity, Infinity);
    let lastSelection=-Infinity;
    return {
      update(t,camera) {
        const viewpoint = camera.position;
        const search = camera.userData.explorationMode==='overview' && camera.userData.focusPoint || viewpoint;
        const altitude=viewpoint.y-trail.ground(viewpoint.x,viewpoint.z);
        if (t<lastSelection || t-lastSelection>.47 || previous.distanceToSquared(search)>21**2) {
          previous.copy(search);
          lastSelection=t;
          for (const info of species) {
            const eligible=altitude < (info.id==='hornbill'?115:72);
            const targets=eligible?nearbyHabitats(info,search):[];
            const remaining=new Map(targets.map(h=>[h.key,h]));
            for (const agent of info.pool) {
              if (!agent.habitat) continue;
              if (remaining.delete(agent.habitat.key)) continue;
              agent.habitat=null;
              agent.root.visible=false;
              if (agent.wake) agent.wake.visible=false;
              if (agent.orchid) agent.orchid.visible=false;
            }
            for (const agent of info.pool) {
              if (agent.habitat || remaining.size===0) continue;
              const h=remaining.values().next().value;
              remaining.delete(h.key);
              agent.habitat=h;
              agent.root.visible=true;
              if (agent.orchid) {
                const roadside=abs(h.x-trail.roadX(h.z))<trail.roadWidth(h.z)*.5+.65;
                const x=roadside?trail.roadX(h.z)+(h.x>trail.roadX(h.z)?1:-1)*(trail.roadWidth(h.z)*.5+.70):h.x;
                agent.orchid.position.set(x,trail.ground(x,h.z)+.015,h.z);
                agent.orchid.rotation.y=h.phase;
                agent.orchid.scale.setScalar(.84+.28*sin(h.phase));
              }
            }
          }
        }
        for (const info of species) for (const agent of info.pool) {
          const h = agent.habitat;
          if (!h) continue;
          const view = info.view * (reduced ? .84 : 1) + (info.id==='hornbill'?26:5);
          const nearby = (h.x-search.x)**2+(h.z-search.z)**2 < view*view;
          agent.root.visible = nearby;
          if (agent.orchid) agent.orchid.visible = nearby;
          if (nearby) animate(agent,t);
          else if (agent.wake) agent.wake.visible = false;
        }
      },
      dispose() {
        scene.remove(group);
        for (const value of [...geometries,...materials,...textures]) value.dispose();
      }
    };
  };
})();
