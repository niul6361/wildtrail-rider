/* Rainforest exploration controller. Positions and distances are metres.
 * Modes are bike, boar, free flight ('free') and bird's-eye orbit ('overview').
 * setMaxSpeed(km/h, actor) sets the land or watercraft speed limit.
 * setCamera(0..2) selects chase, side or first-person for the active animal.
 * setSensitivity({steering, camera}) changes input response from 0.5× to 2×.
 * Controls are forward/back/left/right/brake/strafeLeft/strafeRight/rise/lower/sprint.
 * reset() restarts the active ground actor or view. resetView() changes only the view.
 */
(function () {
  'use strict';

  const keyControls = {
    KeyW: 'forward', ArrowUp: 'forward',
    KeyS: 'back', ArrowDown: 'back',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right', Space: 'brake',
    KeyQ: 'lower', KeyE: 'rise', ShiftLeft: 'sprint', ShiftRight: 'sprint'
  };
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
  const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
  const approach = (from, to, step) => from + clamp(to - from, -step, step);
  const tau = Math.PI * 2;

  const vehicles=Object.freeze({
    classic:{label:'老式摩托车',accel:1,brake:1},
    modern:{label:'现代机车',accel:1.44,brake:1.28},
    bicycle:{label:'自行车',accel:.5,brake:.79},
    electric:{label:'电动车',accel:.84,brake:.87}
  });
  window.VehicleOptions=vehicles;

  function createDrive(canvas, options = {}) {
    const T = window.THREE;
    const trail = options.terrain || window.Trail;
    let renderer;
    let scene;
    let disposed = false;
    let running = false;
    let contextLost=false, resumeAfterRestore=false, contextTimer;
    let animationId = 0;
    let lastTimestamp = 0;
    let quality = options.quality === 'low' ? 'low' : 'high';
    let resolutionScale = 1;
    let shadowInterval = 0;
    let time = 0;
    let lastReport = -10;
    let lastShadows = -10;
    let renderWidth = 0;
    let renderHeight = 0;
    let previousDpr = 0;
    let performanceTime = 0;
    let performanceFrames = 0;
    const systems = [];
    const listeners = [];
    let camera;
    let sun;
    let rider, reflections;
    let vehicle="classic";
    const fleet=new Map();
    let boar, watercraft;
    let activeActor = 'bike';
    let lastLandActor = 'bike';
    let boatMaxKmh = 80;
    let explorationMode = 'bike';
    let maxKmh = Number(options.maxSpeed);
    if (!Number.isFinite(maxKmh) || maxKmh < 1) maxKmh = 300;
    let localMode='bike';
    const flight = {yaw: 0, pitch: -0.18, position: null, velocity: null, distance: 0};
    const overview = {x: 0, z: 0, yaw: 0, elevation: 1.13, zoom: 1, range: 2000};
    let focusPoint, flightDirection, flightMotion;
    let screenRay, screenNdc;
    let motes;
    let dust;
    let shadow;
    let frameError;
    let mode = 0;
    let steeringSensitivity = 1;
    let cameraSensitivity = 1;
    let orbitYaw = 0;
    let orbitPitch = 0;
    let zoom = 1;
    let cameraSnaps = true;
    let targetVector, cameraPosition, lookAt, targetLookAt, riderUp;
    let chaseHeading = 0;
    let contactX = 0;
    let contactZ = 0;
    let posX, posY, posZ, heading;
    let speed = 0;
    let steer = 0;
    let pitch = 0;
    let bank = 0;
    let distance = 0;
    let inputAfterBrake = 0;
    let autoForward = false;
    let cruiseSpeed=36, demoSpeed=0;
    function setCruiseSpeed(value){
      if(Number.isFinite(value)&&value>=1)cruiseSpeed=value;
    }
    function setDemoSpeed(value){
      if(Number.isFinite(value)&&value>=1)demoSpeed=value;
    }
    setCruiseSpeed(options.cruiseSpeed);
    setDemoSpeed(options.demoSpeed);
    let demo, demoRider;

    function setAutoForward(enabled) {
      const next = Boolean(enabled && running && isGroundMode() && explorationMode!=='swim' && !demo);
      if (autoForward !== next) {
        autoForward = next;
        options.onAutoForward?.(next);
      }
      return autoForward;
    }
    const keysDown = new Set();
    const touchesDown = new Set();
    const pointers = new Map();
    let pinchDistance = 0;
    let stickX=0, stickY=0;

    function listen(target, name, handler, opts) {
      target.addEventListener(name, handler, opts);
      listeners.push(() => target.removeEventListener(name, handler, opts));
    }

    function reportError(error) {
      if (frameError === error) return;
      frameError = error;
      if (typeof options.onError === 'function') options.onError(error);
    }

    function clearControls() {
      stickX=stickY=0;
      keysDown.clear();
      touchesDown.clear();
      pointers.clear();
      pinchDistance = 0;
    }

    function setControl(name, down) {
      if (!['forward', 'back', 'left', 'right', 'brake', 'rise', 'lower', 'sprint', 'strafeLeft', 'strafeRight'].includes(name)) return;
      if (down && running) touchesDown.add(name);
      else touchesDown.delete(name);
    }

    function setJoystick(x,y) {
      stickX=running?clamp(Number(x)||0,-1,1):0;
      stickY=running?clamp(Number(y)||0,-1,1):0;
    }

    function axis(negative,positive,analog) {
      const button=Number(pressed(positive))-Number(pressed(negative));
      return button||analog;
    }

    function pressed(name) {
      if (touchesDown.has(name)) return true;
      for (const key of keysDown) if (keyControls[key] === name) return true;
      return false;
    }

    const aquatic=mode=>mode==='boat'||mode==='swim';
    function waterHeight(x,z){
      if(trail.city){
        if(trail.buildingAt?.(x,z)||Math.abs(x)>trail.halfSize-3||Math.abs(z)>trail.halfSize-3)return null;
        return trail.waterAt?.(x,z)?.y ?? null;
      }
      return Math.abs(x-trail.riverX(z))<trail.riverWidth(z)*.5 ? .028 : null;
    }
    function entersWater(x,z){
      const water=waterHeight(x,z);
      if(water===null)return false;
      if(trail.city)return !trail.isBridgeDeck(x,z);
      return !trail.bridgeAt(x,z,-.38);
    }

    function shoreOptions(){
      if(!isGroundMode())return null;
      const wet=aquatic(activeActor);
      return {
        canLaunch:wet||Boolean(findLanding(posX,posZ,10,entersWater)),
        canLand:!wet||Boolean(findLanding(posX,posZ,10,dryShore))
      };
    }

    function dryShore(x,z){
      return waterHeight(x,z)===null&&canDrive(x,z);
    }

    function actorHeight(){
      return aquatic(activeActor) ? waterHeight(posX,posZ) ?? 0 : trail.surface(posX,posZ);
    }

    function isGroundMode() {
      return explorationMode === 'bike' || explorationMode === 'boar' || aquatic(explorationMode);
    }

    function snapshot() {
      if (typeof options.onFrame !== 'function') return;
      let x = posX, z = posZ, angle = heading, velocity = speed, metres = distance;
      let altitude = 0;
      if (explorationMode === 'free') {
        x = flight.position.x;
        z = flight.position.z;
        angle = flight.yaw;
        velocity = flight.velocity.length();
        metres = flight.distance;
        altitude = flight.position.y - Math.max(0, trail.ground(x, z));
      } else if (explorationMode === 'overview') {
        x = overview.x;
        z = overview.z;
        angle = -overview.yaw;
        velocity = 0;
        altitude = camera.position.y - Math.max(0, trail.ground(x, z));
      }
      options.onFrame({x, z, heading: angle, speed: Math.abs(velocity) * 3.6, distance: metres,
        reversing: isGroundMode() && velocity < -0.05, mode: explorationMode, altitude, maxSpeed: maxKmh, vehicle, shore:shoreOptions(), throttle:autoForward?0.38:Math.max(0,axis('back','forward',stickY))});
    }

    function structureTop(x,z) {
      return trail.roofAt?.(x,z)||0;
    }

    function positionFlight(x,z,yaw,altitude=6.3) {
      flight.yaw=yaw;
      flight.pitch=-.18;
      flight.position.set(x,Math.max(Math.max(0,trail.surface(x,z))+altitude,structureTop(x,z)+.44),z);
      flight.velocity.set(0,0,0);
    }

    function setOverviewHome() {
      const p=localMode==='free'?flight.position:{x:posX,z:posZ};
      const exterior=trail.endless&&(Math.abs(p.x)>trail.halfSize*.9||Math.abs(p.z)>trail.halfSize*.9);
      overview.x=exterior?p.x:0;overview.z=exterior?p.z:0;overview.yaw=0;
      overview.elevation = 1.13;
      overview.zoom = 1;
    }

    function resetView() {
      if (explorationMode === 'overview') setOverviewHome();
      if (explorationMode === 'free') positionFlight(flight.position.x,flight.position.z,flight.yaw);
      orbitPitch = orbitYaw = 0;
      zoom = 1;
      chaseHeading = heading;
      cameraSnaps = true;
      if (camera && rider) { updateCamera(0); snapshot(); }
    }

    function setMaxSpeed(kmh, actor='bike') {
      const value = Number(kmh);
      if (Number.isFinite(value) && value >= 1) {
        if(actor==='boat')boatMaxKmh=value;
        else maxKmh=value;
      }
      return actor==='boat'?boatMaxKmh:maxKmh;
    }

    function setVehicle(name) {
      if(!vehicles[name]||(name===vehicle&&rider))return;
      let selected=fleet.get(name);
      if(!selected){
        selected=window.makeRider(name);
        selected.group.traverse(object=>{
          const materials=Array.isArray(object.material)?object.material:[object.material];
          for(const material of materials){
            if(material?.isMeshStandardMaterial&&material.metalness>=.14){
              material.envMap=reflections;
              material.envMapIntensity=.78;
            }
          }
        });
        scene.add(selected.group);
        fleet.set(name,selected);
      }
      if(rider)rider.group.visible=false;
      rider=selected;
      rider.group.visible=activeActor==='bike';
      vehicle=name;
      if(activeActor==='bike'){
        clearControls();
        speed=steer=bank=inputAfterBrake=0;
        if(dust)dust.reset();
      }
      if(shadow){placeRider(0);snapshot();}
    }

    function setMode(next) {
      if (!['bike','boar','boat','swim','free','overview'].includes(next))return false;
      const fromFlight=localMode==='free';
      const isWater=aquatic(next);
      if(next===explorationMode){
        if(next==='overview')resetView();
        return true;
      }
      let landing;
      if(isWater||((next==='bike'||next==='boar')&&(fromFlight||aquatic(activeActor)))){
        landing=findLanding(fromFlight?flight.position.x:posX,fromFlight?flight.position.z:posZ,
          fromFlight?180:10,isWater?(aquatic(activeActor)?((x,z)=>waterHeight(x,z)!==null):entersWater):aquatic(activeActor)?dryShore:canDrive);
        if(!landing)return false;
      }
      setAutoForward(false);
      clearControls();
      speed = steer = pitch = bank = inputAfterBrake = 0;
      flight.velocity.set(0, 0, 0);
      explorationMode = next;
      if (isGroundMode()) {
        if(landing){posX=landing.x;posZ=landing.z;}
        if(fromFlight)heading=flight.yaw;
        if(isWater)lastLandActor=next==='swim'?'boar':'bike';
        showActor(next);
        chaseHeading = heading;
        orbitPitch = orbitYaw = 0;
        zoom = 1;
      } else if (next === 'free' && localMode!=='free') {
        positionFlight(posX,posZ,heading);
      } else if (next === 'overview') {
        setOverviewHome();
      }
      if(next!=='overview')localMode=next;
      camera.userData.explorationMode = next;
      camera.fov = next === 'overview' ? 48 : next === 'free' ? 66 : mode === 2 ? 72 : 55;
      camera.near = next === 'overview' ? 1.5 : 0.075;
      camera.far = next === 'overview' || next === 'free' ? 14000 : 2300;
      camera.updateProjectionMatrix();
      cameraSnaps = true;
      lastShadows = -10;
      if (dust) dust.reset();
      placeRider(0);
      updateCamera(0);
      snapshot();
      return true;
    }

    function reset() {
      setAutoForward(false);
      clearControls();
      if (!isGroundMode()) { resetView(); return; }
      const previousZ=posZ;
      posZ = trail.spawn?.z ?? 96;
      const startX=trail.spawn?.x ?? trail.roadX(posZ);
      if(aquatic(activeActor)){
        const start=findLanding(startX,posZ,180,(x,z)=>waterHeight(x,z)!==null);
        if(start){posX=start.x;posZ=start.z;}
        else {posZ=previousZ;}
      }else posX=startX;
      posY=actorHeight();
      heading = trail.spawn?.heading ?? Math.atan2(trail.roadX(posZ - 1) - trail.roadX(posZ + 1), 2);
      speed = steer = bank = pitch = distance = inputAfterBrake = 0;
      lastShadows = -10;
      if (dust) dust.reset();
      if (rider) placeRider(0);
      resetView();
    }

    function resize() {
      const width = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth));
      const height = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight));
      const maximum = quality === 'high' ? 1.75 : 1.12;
      const baseDpr = Math.min(window.devicePixelRatio || 1, maximum);
      const dpr = Math.min(baseDpr * resolutionScale, Math.sqrt(3500000 / (width * height)));
      if (width === renderWidth && height === renderHeight && Math.abs(previousDpr - dpr) < 0.015) return;
      renderWidth = width;
      renderHeight = height;
      previousDpr = dpr;
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }

    function setQuality(value) {
      quality = value === 'low' ? 'low' : 'high';
      resolutionScale = 1;
      performanceTime = performanceFrames = 0;
      if (!renderer) return;
      const maxSize = renderer.capabilities.maxTextureSize;
      const size = Math.min(maxSize, quality === 'high' ? 2048 : 1024);
      if (sun.shadow.mapSize.x !== size) {
        if (sun.shadow.map) sun.shadow.map.dispose();
        sun.shadow.map = null;
        sun.shadow.mapSize.set(size, size);
      }
      shadowInterval = quality === 'high' ? 1 / 24 : 1 / 12;
      sun.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
      lastShadows = -10;
      resize();
    }

    function setCamera(index) {
      if (!isGroundMode()) return;
      const choice = Number(index);
      mode = Number.isInteger(choice) ? clamp(choice, 0, 2) : 0;
      orbitYaw = orbitPitch = 0;
      zoom = 1;
      chaseHeading = heading;
      cameraSnaps = true;
      if (camera) {
        camera.fov = mode === 2 ? 72 : 55;
        camera.updateProjectionMatrix();
      }
    }

    function setSensitivity({steering, camera} = {}) {
      if (Number.isFinite(steering)) steeringSensitivity = clamp(steering, 0.5, 2);
      if (Number.isFinite(camera)) cameraSensitivity = clamp(camera, 0.5, 2);
      return {steering: steeringSensitivity, camera: cameraSensitivity};
    }

    function canDrive(x, z) {
      const limit = trail.halfSize - 8;
      if (!trail.endless&&(Math.abs(x)>limit||Math.abs(z)>limit))return false;
      if (trail.city) return !trail.blocked(x,z);
      if (trail.bridgeAt(x, z, -0.38)) return true;
      if (waterHeight(x,z)!==null) return false;
      for (const hut of trail.huts || []) {
        const scale = hut.scale || 1;
        const dx = x - hut.x, dz = z - hut.z;
        const co = Math.cos(hut.rot || 0), si = Math.sin(hut.rot || 0);
        if (Math.abs(dx * co - dz * si) < 2.65 * scale && Math.abs(dx * si + dz * co) < 2.55 * scale) return false;
      }
      return true;
    }

    function moveActor(dx, dz, allowSlide) {
      const length = Math.hypot(dx, dz);
      if (!length) return;
      const steps = Math.max(1, Math.ceil(length / .42));
      const sx = dx / steps, sz = dz / steps;
      for (let i = 0; i < steps; i++) {
        const moved = tryStep(sx,sz) ? Math.hypot(sx,sz) :
          allowSlide && sx && tryStep(sx,0) ? Math.abs(sx) :
          allowSlide && sz && tryStep(0,sz) ? Math.abs(sz) : 0;
        if (moved) {
          distance += moved;
          if (changedMedium) break;
        } else {
          speed = inputAfterBrake = 0;
          setAutoForward(false);
          break;
        }
      }
    }

    function tryStep(dx,dz){
      const x=posX+dx,z=posZ+dz;
      const wet=aquatic(activeActor);
      const nextWet=wet?waterHeight(x,z)!==null:entersWater(x,z);
      if(!nextWet&&!canDrive(x,z))return false;
      posX=x;posZ=z;
      if(wet!==nextWet){
        const next=nextWet?(activeActor==='bike'?'boat':'swim'):lastLandActor;
        changeMedium(next);
      }
      return true;
    }

    let changedMedium=false;
    function changeMedium(next){
      changedMedium=true;
      explorationMode=localMode=next;
      camera.userData.explorationMode=next;
      const entrySpeed={bike:Math.min(8,maxKmh/3.6),boat:Math.min(8,boatMaxKmh/3.6),boar:3.25,swim:2.65}[next];
      speed=clamp(speed,-entrySpeed,entrySpeed);
      pitch=bank=0;
      if(next==='swim')setAutoForward(false);
      showActor(next);
    }

    function simulateGround(dt) {
      const manual=axis('back','forward',stickY);
      const braking=pressed('brake') || (pressed('forward')&&pressed('back'));
      if(braking||manual<0)setAutoForward(false);
      const cruising=autoForward&&manual===0;
      const motion=cruising?1:manual;
      const forward=motion>0, back=motion<0;
      const strength=Math.abs(motion);
      const turn = axis('left', 'right', stickX) * steeringSensitivity;
      const walking = activeActor === 'boar';
      // Use shorter simulation steps at extreme speeds, preserving collision checks.
      dt = Math.min(dt, 42 / Math.max(Math.abs(speed), 1));
      let yawRate;
      if (walking) {
        const pace = pressed('sprint') ? 8.5 : 3.25;
        const target = braking ? 0 : forward ? pace*strength : back ? -2*strength : 0;
        speed = approach(speed, target, dt * (braking ? 18 : 8.2));
        steer += (clamp(turn * 0.48, -0.8, 0.8) - steer) * damp(9, dt);
        yawRate = steer * (Math.abs(speed) > 5 ? 3.6 : 5.2);
      } else {
        const profile=vehicles[vehicle];
        const cap = maxKmh / 3.6;
        const desired=(cruising?Math.min(cap,cruiseSpeed/3.6):cap)*strength;
        const brakeRate = (15 + Math.abs(speed) * 0.32)*profile.brake;
        if (braking) {
          speed = approach(speed, 0, dt * brakeRate);
        } else if (forward) {
          const baseAcceleration = 7.8 + 0.15 * Math.min(cap, 300 / 3.6);
          const boost = 1.2 * Math.sqrt(Math.max(0, speed - 300 / 3.6));
          const acceleration = (baseAcceleration + boost) *
            (1 - 0.38 * clamp(Math.abs(speed) / cap, 0, 1)) * profile.accel;
          speed = approach(speed, speed < -0.05 ? 0 : desired, dt * (speed < 0 || speed > desired ? brakeRate : acceleration));
          inputAfterBrake = 0;
        } else if (back) {
          if (speed > 0.05) {
            speed = approach(speed, 0, dt * brakeRate);
            inputAfterBrake = 0.23;
          } else if (inputAfterBrake > 0) {
            inputAfterBrake -= dt;
            speed = 0;
          } else {
            speed = approach(speed, -Math.min(cap, 4.8)*strength, dt * 3.8);
          }
        } else {
          speed = approach(speed, 0, dt * (0.9 + Math.abs(speed) * 0.082));
          inputAfterBrake = 0;
        }
        if (Math.abs(speed) > cap) speed = approach(speed, Math.sign(speed) * cap, dt * brakeRate);
        const absolute = Math.abs(speed);
        const steerLimit = 0.55 / (1 + 0.055 * absolute + 0.0021 * absolute * absolute);
        steer += (clamp(turn * steerLimit, -0.75, 0.75) - steer) * damp(8, dt);
        yawRate = Math.tan(steer) * speed / 1.85;
      }
      heading += yawRate * dt;
      const fx = Math.sin(heading), fz = -Math.cos(heading);
      changedMedium=false;
      moveActor(fx * speed * dt, fz * speed * dt, walking);
      if(changedMedium)return;
      posY = trail.surface(posX, posZ);
      const lean = walking ? 0 : -clamp(Math.atan(yawRate * speed / 12) * 0.59, -0.49, 0.49);
      const halfLength = walking ? 0.48 : 0.85;
      const front = trail.surface(posX + fx * halfLength, posZ + fz * halfLength);
      const rear = trail.surface(posX - fx * halfLength, posZ - fz * halfLength);
      const slope = clamp(Math.atan2(front - rear, halfLength * 2), -0.6, 0.6);
      pitch += (slope - pitch) * damp(13, dt);
      bank += (lean - bank) * damp(6.5, dt);
      contactX = fx;
      contactZ = fz;
    }

    function flyDirection() {
      const co = Math.cos(flight.pitch);
      return flightDirection.set(Math.sin(flight.yaw) * co, Math.sin(flight.pitch), -Math.cos(flight.yaw) * co);
    }

    function simulateFlight(dt) {
      const ahead = axis('back','forward',stickY);
      const side = (Number(pressed('right') || pressed('strafeRight')) - Number(pressed('left') || pressed('strafeLeft'))) || stickX;
      const up = Number(pressed('rise')) - Number(pressed('lower'));
      flightMotion.copy(flyDirection()).multiplyScalar(ahead);
      flightMotion.x += Math.cos(flight.yaw) * side;
      flightMotion.z += Math.sin(flight.yaw) * side;
      flightMotion.y += up;
      const pace = pressed('sprint') ? 148 : 33;
      flightMotion.clampLength(0, 1).multiplyScalar(pressed('brake') ? 0 : pace);
      flight.velocity.lerp(flightMotion, damp(8, dt));
      const oldX = flight.position.x, oldY = flight.position.y, oldZ = flight.position.z;
      flight.position.addScaledVector(flight.velocity, dt);
      const limit = trail.halfSize + 2;
      if(!trail.endless){
        flight.position.x=clamp(flight.position.x,-limit,limit);
        flight.position.z=clamp(flight.position.z,-limit,limit);
      }
      let roof=structureTop(flight.position.x,flight.position.z);
      if(roof>0&&oldY<roof+.38&&flight.position.y<roof+.38){
        const movedX=flight.position.x,movedZ=flight.position.z;
        if(structureTop(movedX,oldZ)<oldY-.38)flight.position.z=oldZ;
        else if(structureTop(oldX,movedZ)<oldY-.38)flight.position.x=oldX;
        else {flight.position.x=oldX;flight.position.z=oldZ;}
        roof=structureTop(flight.position.x,flight.position.z);
      }
      const floor=Math.max(.05,trail.ground(flight.position.x,flight.position.z),roof)+.48;
      flight.position.y = clamp(flight.position.y, floor, 3500);
      flight.distance += Math.hypot(flight.position.x - oldX, flight.position.y - oldY, flight.position.z - oldZ);
    }

    function panOverview(horizontal, forward) {
      const co = Math.cos(overview.yaw), si = Math.sin(overview.yaw);
      const size = trail.endless?Infinity:trail.halfSize;
      overview.x = clamp(overview.x + horizontal * co - forward * si, -size, size);
      overview.z = clamp(overview.z - horizontal * si - forward * co, -size, size);
    }

    function rayAt(clientX,clientY){
      const rect=canvas.getBoundingClientRect();
      if(!rect.width||!rect.height)return null;
      screenNdc.set(2*(clientX-rect.left)/rect.width-1,1-2*(clientY-rect.top)/rect.height);
      camera.updateMatrixWorld();
      screenRay.setFromCamera(screenNdc,camera);
      return screenRay.ray;
    }

    function groundAnchor(clientX,clientY,height){
      const ray=rayAt(clientX,clientY);
      if(!ray||ray.direction.y>=-.018)return null;
      const range=(height-ray.origin.y)/ray.direction.y;
      return range>0&&range<camera.far?ray.at(range,new T.Vector3()):null;
    }

    function dragOverview(event,dx,dy){
      const height=focusPoint.y;
      const old=groundAnchor(event.clientX-dx,event.clientY-dy,height);
      const next=groundAnchor(event.clientX,event.clientY,height);
      if(old&&next){
        const dx=old.x-next.x,dz=old.z-next.z;
        const maxStep=overview.range*.35;
        const factor=Math.min(cameraSensitivity,maxStep/Math.max(1,Math.hypot(dx,dz)));
        overview.x=clamp(overview.x+dx*factor,trail.endless?-Infinity:-trail.halfSize,trail.endless?Infinity:trail.halfSize);
        overview.z=clamp(overview.z+dz*factor,trail.endless?-Infinity:-trail.halfSize,trail.endless?Infinity:trail.halfSize);
      }else{
        const metres=2*overview.range*Math.tan(camera.fov*Math.PI/360)*cameraSensitivity/Math.max(1,renderHeight);
        panOverview(-dx*metres,dy*metres/Math.sin(overview.elevation));
      }
    }

    function findLanding(x,z,reach=48,valid=canDrive){
      if(valid(x,z))return {x,z};
      for(let radius=2;radius<=reach;radius+=radius<24?2:4){
        const hops=Math.ceil(radius*2.1)+12;
        for(let i=0;i<hops;i++){
          const a=i*tau/hops, tx=x+Math.cos(a)*radius, tz=z+Math.sin(a)*radius;
          if(valid(tx,tz))return {x:tx,z:tz};
        }
      }
      return null;
    }

    function teleportTo(x,z){
      if(!Number.isFinite(x)||!Number.isFinite(z)||
        (!trail.endless&&(Math.abs(x)>trail.halfSize||Math.abs(z)>trail.halfSize)))return null;
      const next=localMode;
      if(next==='free'){
        const altitude=Math.max(6.3,flight.position.y-Math.max(0,trail.surface(flight.position.x,flight.position.z)));
        setMode(next);
        clearControls();
        positionFlight(x,z,flight.yaw,altitude);
        updateCamera(0);snapshot();
        return {x,z,mode:next,adjusted:false};
      }
      const landing=findLanding(x,z,48,(lx,lz)=>canDrive(lx,lz)||entersWater(lx,lz));
      if(!landing)return null;
      setMode(next);
      clearControls();
      posX=landing.x;posZ=landing.z;
      const wet=entersWater(posX,posZ);
      if(wet!==aquatic(activeActor))changeMedium(wet?(activeActor==='bike'?'boat':'swim'):lastLandActor);
      posY=actorHeight();
      speed=steer=pitch=bank=inputAfterBrake=0;
      lastShadows=-10;cameraSnaps=true;
      placeRider(0);updateCamera(0);snapshot();
      return {...landing,mode:explorationMode,adjusted:landing.x!==x||landing.z!==z};
    }

    function teleportAtScreen(clientX,clientY){
      if(explorationMode!=='overview')return null;
      const ray=rayAt(clientX,clientY);
      if(!ray||ray.direction.y>=-.018)return null;
      // Refine an intersection against the shared ground/deck heightfield.
      let near=0,far=(ray.origin.y+12)/-ray.direction.y;
      for(let i=0;i<24;i++){
        const middle=(near+far)*.5;
        const x=ray.origin.x+ray.direction.x*middle,z=ray.origin.z+ray.direction.z*middle;
        const y=ray.origin.y+ray.direction.y*middle;
        if(y>trail.surface(x,z))near=middle;else far=middle;
      }
      return teleportTo(ray.origin.x+ray.direction.x*far,ray.origin.z+ray.direction.z*far);
    }

    function zoomOverview(factor) {
      overview.zoom = clamp(overview.zoom * factor, 0.018, 1.85);
    }

    function simulateOverview(dt) {
      const turn = axis('left','right',stickX);
      const side = Number(pressed('strafeRight')) - Number(pressed('strafeLeft'));
      const ahead = axis('back','forward',stickY);
      const zoomAxis = Number(pressed('lower')) - Number(pressed('rise'));
      overview.yaw += turn * dt * 0.85 * cameraSensitivity;
      const pace = Math.max(6, overview.range * 0.36) * dt;
      panOverview(side * pace, ahead * pace);
      if (zoomAxis) zoomOverview(Math.exp(zoomAxis * dt * cameraSensitivity));
    }

    function showActor(next){
      if((next==='boar'||next==='swim')&&!boar){
        boar=window.makeBoar();
        scene.add(boar.group);
      }
      if(next==='boat'&&!watercraft){
        watercraft=window.makeWatercraft();
        scene.add(watercraft.group,watercraft.foam);
      }
      if(!aquatic(next))lastLandActor=next;
      activeActor=next;
      posY=actorHeight();
      setActorVisibility();
      shadow.scale.set(next==='boar'?.74:1,next==='boar'?.63:1,1);
    }

    function setActorVisibility(){
      rider.group.visible=activeActor==='bike';
      if(boar)boar.group.visible=activeActor==='boar'||activeActor==='swim';
      if(watercraft){
        watercraft.group.visible=activeActor==='boat';
        watercraft.foam.visible=activeActor==='boat';
      }
      shadow.visible=!aquatic(activeActor);
    }
    function simulateWater(dt){
      const usingBoat=activeActor==='boat';
      const manual=axis('back','forward',stickY);
      const braking=pressed('brake')||(pressed('forward')&&pressed('back'));
      if(braking||manual<0)setAutoForward(false);
      const cruising=usingBoat&&autoForward&&manual===0;
      const motion=cruising?1:manual;
      const cap=usingBoat?boatMaxKmh/3.6:2.65;
      const forwardSpeed=cruising?Math.min(cap,cruiseSpeed/3.6):cap;
      const reverseSpeed=Math.min(cap,usingBoat?4:1.1);
      const target=braking?0:motion*(motion<0?reverseSpeed:forwardSpeed);
      dt=Math.min(dt,42/Math.max(1,Math.abs(speed)));
      speed=approach(speed,target,dt*(usingBoat?(braking?14:7+Math.sqrt(Math.max(0,speed-22))):5));
      const turn=clamp(axis('left','right',stickX)*steeringSensitivity,-1.5,1.5);
      steer+=(turn-steer)*damp(7,dt);
      heading+=steer*(usingBoat?.66+Math.min(1,Math.abs(speed)*.08):2.3)*dt;
      const dx=Math.sin(heading)*speed*dt,dz=-Math.cos(heading)*speed*dt;
      changedMedium=false;
      moveActor(dx,dz,true);
      if(changedMedium)return;
      posY=actorHeight();
      pitch=.032*Math.sin(time*4);
      bank=-steer*(usingBoat?.14:.055);
    }

    function placeRider(dt) {
      const wet=aquatic(activeActor),walking=activeActor!=='bike';
      const actor=activeActor==='boat'?watercraft:walking?boar:rider;
      const bob=wet?.045*Math.sin(time*4.4):walking?0:Math.min(.012,Math.abs(speed)*.001)*Math.sin(distance*2.3);
      actor.group.position.set(posX,posY+(activeActor==='swim'?-.52:.025)+bob,posZ);
      actor.group.rotation.set(pitch,-heading,bank,'YXZ');
      actor.update(time,speed,steer);
      if(activeActor==='boat'){
        watercraft.foam.position.set(posX,posY+.04,posZ);
        watercraft.foam.rotation.y=-heading;
      }
      shadow.position.set(posX,posY+.048,posZ);
      shadow.rotation.set(pitch-Math.PI*.5,-heading,0,'YXZ');
      riderUp.set(0,1,0).applyQuaternion(actor.group.quaternion);
      if(dt&&dust&&isGroundMode()&&!wet&&!trail.city)dust.update(dt);
    }

    function updateOverviewCamera() {
      // Fit every corner of a 3D bounding box inside both perspective frustum axes,
      // including the nearest slope. This also works for tall portrait screens.
      const size = trail.halfSize, sy = Math.sin(overview.yaw), cy = Math.cos(overview.yaw);
      const se = Math.sin(overview.elevation), ce = Math.cos(overview.elevation);
      const tanV = Math.tan(camera.fov * Math.PI / 360), tanH = tanV * camera.aspect;
      let fit = 1;
      for (const x of [-size, size]) for (const z of [-size, size]) for (const y of [-32, trail.maxY||50]) {
        const across = x * cy - z * sy;
        const axial = x * sy + z * cy;
        const up = y * ce - axial * se;
        const depth = axial * ce + y * se;
        fit = Math.max(fit, depth + Math.max(Math.abs(across) / tanH, Math.abs(up) / tanV));
      }
      overview.range = fit * 1.075 * overview.zoom;
      const aimY = 24 + (trail.ground(overview.x, overview.z) - 24) * clamp(1 - overview.zoom, 0, 1);
      focusPoint.set(overview.x, aimY, overview.z);
      camera.position.set(overview.x + sy * ce * overview.range, aimY + se * overview.range, overview.z + cy * ce * overview.range);
      camera.up.set(0, 1, 0);
      camera.lookAt(focusPoint);
      const far = overview.range + size * 3.4;
      if (Math.abs(camera.far - far) > 0.5) {
        camera.far = far;
        camera.updateProjectionMatrix();
      }
      scene.fog.density = Math.min(0.00028, 0.19 / overview.range);
    }

    function clearChaseWall(point,aimY) {
      if(!trail.city)return;
      const dx=point.x-posX, dz=point.z-posZ, dy=point.y-aimY;
      const range=Math.hypot(dx,dz);
      const samples=Math.ceil(range/.48);
      for(let index=1;index<=samples;index++){
        const travel=index/samples;
        const x=posX+dx*travel,z=posZ+dz*travel,y=aimY+dy*travel;
        if(structureTop(x,z)<=y-.14||(y<2.62&&!trail.blocked(x,z)))continue;
        const safe=Math.max(0,travel-.42/Math.max(.42,range));
        point.set(posX+dx*safe,aimY+dy*safe,posZ+dz*safe);
        return;
      }
    }

    function updateCamera(dt) {
      resize();
      if (explorationMode === 'overview') {
        updateOverviewCamera();
        return;
      }
      if (explorationMode === 'free') {
        camera.position.copy(flight.position);
        camera.up.set(0, 1, 0);
        const direction = flyDirection();
        targetLookAt.copy(camera.position).add(direction);
        camera.lookAt(targetLookAt);
        const elevation = camera.position.y - Math.max(0, trail.ground(camera.position.x, camera.position.z));
        const reach = clamp(elevation / Math.max(0.18, -direction.y), 12, 750);
        focusPoint.copy(camera.position).addScaledVector(direction, reach);
        focusPoint.y = trail.ground(focusPoint.x, focusPoint.z);
        scene.fog.density = (trail.city?.00066:.0028) / (1 + Math.max(0, elevation - 20) / 75);
        return;
      }
      focusPoint.set(posX, posY, posZ);
      scene.fog.density = (trail.city?.00066:.0028);
      const walking = activeActor === 'boar';
      const shortest = Math.atan2(Math.sin(heading - chaseHeading), Math.cos(heading - chaseHeading));
      chaseHeading += shortest * (cameraSnaps ? 1 : damp(mode === 1 ? 2.7 : 4.8, dt));
      const camHeading = mode === 2 ? heading : chaseHeading;
      const forwardX = Math.sin(camHeading), forwardZ = -Math.cos(camHeading);
      const rightX = -forwardZ, rightZ = forwardX;
      const narrow = clamp((1.16 - camera.aspect) / 0.65, 0, 1);
      if (mode === 2) {
        const nose = walking ? 0.69 : 0.62;
        targetVector.set(posX + forwardX * nose, posY + (walking ? 0.89 : 2), posZ + forwardZ * nose);
        const sightHeading = camHeading + orbitYaw;
        targetLookAt.set(
          targetVector.x + Math.sin(sightHeading) * 10,
          targetVector.y + Math.sin(pitch - 0.09 + orbitPitch) * 10,
          targetVector.z - Math.cos(sightHeading) * 10
        );
      } else {
        const scenic = mode === 1;
        const yaw = orbitYaw + (scenic ? -2.13 : -0.47);
        const range = (walking ? 0.76 : 1) * (scenic ? 3.73 : 4.24 + Math.min(1.65, Math.abs(speed) * 0.067)) * (1 + 0.23 * narrow) * zoom;
        const raise = (walking ? 0.7 : 1) * (scenic ? 1.43 : 1.96) + orbitPitch * 3.4 + 1.05 * (zoom - 1) + narrow * 0.25;
        const side = Math.sin(yaw) * range;
        const back = Math.cos(yaw) * range;
        targetVector.set(
          posX - forwardX * back + rightX * side,
          posY + raise,
          posZ - forwardZ * back + rightZ * side
        );
        targetVector.y = Math.max(targetVector.y, trail.surface(targetVector.x, targetVector.z) + 0.62, 0.9);
        const lead = scenic ? -0.03 : 0.74 + Math.min(1.5, Math.abs(speed) * 0.052);
        targetLookAt.set(posX + forwardX * lead, posY + (walking ? 0.68 : scenic ? 1.12 : 1.2), posZ + forwardZ * lead);
      }
      const blend = cameraSnaps || mode === 2 ? 1 : damp(12.5, dt);
      cameraPosition.lerp(targetVector, blend);
      if(mode!==2)clearChaseWall(cameraPosition,posY+(walking?.83:1.42));
      lookAt.lerp(targetLookAt, blend);
      camera.position.copy(cameraPosition);
      camera.up.set(0, 1, 0);
      if (mode === 2) camera.up.lerp(riderUp, 0.18).normalize();
      camera.lookAt(lookAt);
      cameraSnaps = false;
    }

    function makeContactShadow() {
      const art = document.createElement('canvas');
      art.width = art.height = 96;
      const ctx = art.getContext('2d');
      const gradient = ctx.createRadialGradient(48, 48, 4, 48, 48, 47);
      gradient.addColorStop(0, 'rgba(15,18,9,0.8)');
      gradient.addColorStop(0.56, 'rgba(16,19,12,0.52)');
      gradient.addColorStop(1, 'rgba(19,20,14,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 96, 96);
      const texture = new T.CanvasTexture(art);
      const mat = new T.MeshBasicMaterial({map: texture, transparent: true, opacity: 0.66, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3});
      const blob = new T.Mesh(new T.PlaneGeometry(1.65, 3.38), mat);
      scene.add(blob);
      return blob;
    }

    function makeMotes() {
      const count = quality === 'high' ? 70 : 32;
      const coords = new Float32Array(count * 3);
      let seed = 13175;
      function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
      for (let i = 0; i < count; i++) {
        coords[i * 3] = random() * 36;
        coords[i * 3 + 1] = random() * 7;
        coords[i * 3 + 2] = random() * 36;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(coords, 3));
      const mat = new T.ShaderMaterial({
        uniforms: {time: {value: 0}, rider: {value: new T.Vector3()}, scale: {value: 1}},
        vertexShader: [
          'uniform float time; uniform float scale; uniform vec3 rider; varying float glow;',
          'void main(){',
          'vec3 p = position; p.xz = mod(p.xz - rider.xz + vec2(time*.1,0.),36.)-18.+rider.xz;',
          'p.y += rider.y + sin(time*.35+p.x)*.21; p.x += sin(p.z+time*.4)*.2;',
          'vec4 mv = viewMatrix * vec4(p,1.); gl_Position = projectionMatrix*mv;',
          'gl_PointSize = clamp(scale*13.0/max(2.,-mv.z),1.,4.);',
          'glow = (1.-smoothstep(7.,17.,distance(p.xz,rider.xz)))*(.2+.18*sin(time*.66+position.z)); }'
        ].join('\n'),
        fragmentShader: 'varying float glow;void main(){float a=1.-smoothstep(.12,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(1.,.9,.56,a*glow);}',
        transparent: true, depthWrite: false, blending: T.AdditiveBlending
      });
      const cloud = new T.Points(geo, mat);
      cloud.frustumCulled = false;
      cloud.renderOrder = 3;
      scene.add(cloud);
      return mat.uniforms;
    }

    function makeDust() {
      const count = quality === 'high' ? 42 : 24;
      const positions = new Float32Array(count * 3);
      const lives = new Float32Array(count);
      const drift = new Float32Array(count * 2);
      const geo = new T.BufferGeometry();
      const pos = new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage);
      const life = new T.BufferAttribute(lives, 1).setUsage(T.DynamicDrawUsage);
      geo.setAttribute('position', pos);
      geo.setAttribute('life', life);
      const mat = new T.ShaderMaterial({
        uniforms: {screen: {value: 360}},
        vertexShader: [
          'uniform float screen;attribute float life; varying float vLife;',
          'void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;',
          'gl_PointSize=clamp(screen*(.04+.22*(1.-life))/max(1.,-p.z),1.,46.);vLife=life;}'
        ].join('\n'),
        fragmentShader: [
          'varying float vLife;void main(){',
          'float a=(1.-smoothstep(.05,.5,length(gl_PointCoord-.5)))*vLife*(1.-vLife)*.82;',
          'gl_FragColor=vec4(.42,.34,.2,a);}'
        ].join('\n'),
        transparent: true, depthWrite: false
      });
      const particles = new T.Points(geo, mat);
      particles.frustumCulled = false;
      particles.renderOrder = 2;
      scene.add(particles);
      let cursor = 0;
      let carry = 0;
      return {
        reset() { lives.fill(0); life.needsUpdate = true; carry = 0; },
        update(dt) {
          carry += dt * clamp(Math.abs(speed) - 2.4, 0, 16) * 1.35;
          while (carry > 1) {
            carry -= 1;
            const i = cursor++ % count;
            positions[i * 3] = posX - contactX * 1.03 + (Math.random() - 0.5) * 0.22;
            positions[i * 3 + 1] = posY + 0.13;
            positions[i * 3 + 2] = posZ - contactZ * 1.03 + (Math.random() - 0.5) * 0.22;
            drift[2 * i] = (Math.random() - 0.5) * 0.55 - contactX * speed * 0.035;
            drift[2 * i + 1] = (Math.random() - 0.5) * 0.55 - contactZ * speed * 0.035;
            lives[i] = 1;
          }
          for (let i = 0; i < count; i++) {
            if (!lives[i]) continue;
            lives[i] = Math.max(0, lives[i] - dt * 0.91);
            positions[3 * i] += drift[2 * i] * dt;
            positions[3 * i + 1] += dt * (0.12 + 0.36 * lives[i]);
            positions[3 * i + 2] += drift[2 * i + 1] * dt;
          }
          mat.uniforms.screen.value = renderHeight * previousDpr * 0.92;
          life.needsUpdate = pos.needsUpdate = true;
        }
      };
    }

    function handleKey(event, down) {
      if (!running || demo || !keyControls[event.code] || event.altKey || event.metaKey || event.ctrlKey) return;
      const focused = event.target;
      if (focused && (focused.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(focused.tagName))) return;
      if (event.code === 'Space' && down && focused && focused.tagName === 'BUTTON') return;
      event.preventDefault();
      if (down) keysDown.add(event.code);
      else keysDown.delete(event.code);
    }

    function pinch() {
      const [a, b] = pointers.values();
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    }

    function bindControls() {
      listen(window, 'keydown', event => handleKey(event, true));
      listen(window, 'keyup', event => handleKey(event, false));
      listen(window, 'blur', clearControls);
      listen(document, 'visibilitychange', () => {
        clearControls();
        lastTimestamp = 0;
      });
      listen(canvas, 'pointerdown', event => {
        const orbitMap = explorationMode === 'overview' && (event.button === 2 || event.shiftKey);
        if (!running || demo || (event.button !== 0 && event.pointerType === 'mouse' && !orbitMap)) return;
        canvas.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,orbitMap,dragged:false});
        if(pointers.size===2){
          pinchDistance=pinch();
          for(const point of pointers.values())point.dragged=true;
        }
      });
      listen(canvas, 'pointermove', event => {
        const previous = pointers.get(event.pointerId);
        if (!running || !previous) return;
        const dx = event.clientX - previous.x;
        const dy = event.clientY - previous.y;
        if(Math.hypot(event.clientX-previous.startX,event.clientY-previous.startY)>7)previous.dragged=true;
        const pairAngle = () => {
          const [a, b] = pointers.values();
          return Math.atan2(b.y - a.y, b.x - a.x);
        };
        const dual = pointers.size >= 2;
        const beforeAngle = dual ? pairAngle() : 0;
        previous.x = event.clientX;
        previous.y = event.clientY;
        if (dual) {
          const nextDistance = pinch();
          if (pinchDistance > 2 && nextDistance > 2) {
            const factor = (pinchDistance / nextDistance) ** cameraSensitivity;
            if (explorationMode === 'overview') {
              zoomOverview(factor);
              const twist = beforeAngle - pairAngle();
              overview.yaw += Math.atan2(Math.sin(twist), Math.cos(twist)) * cameraSensitivity;
            } else if (isGroundMode()) {
              zoom = clamp(zoom * factor, 0.63, 1.95);
            }
          }
          pinchDistance = nextDistance;
        } else if (explorationMode === 'overview') {
          if (previous.orbitMap) {
            overview.yaw -= dx * 0.006 * cameraSensitivity;
            overview.elevation = clamp(overview.elevation + dy * 0.004 * cameraSensitivity, 0.35, 1.54);
          } else {
            dragOverview(event,dx,dy);
          }
        } else if (explorationMode === 'free') {
          flight.yaw = (flight.yaw + dx * 0.005 * cameraSensitivity) % tau;
          flight.pitch = clamp(flight.pitch - dy * 0.004 * cameraSensitivity, -1.54, 1.54);
        } else {
          orbitYaw += (mode === 2 ? 1 : -1) * dx * 0.007 * cameraSensitivity;
          orbitYaw = mode === 2 ? clamp(orbitYaw, -1.45, 1.45) : orbitYaw % tau;
          const vertical = dy * 0.004 * cameraSensitivity;
          orbitPitch = mode === 2 ? clamp(orbitPitch - vertical, -1.21, 1.21)
            : clamp(orbitPitch + vertical, -0.34, 1.05);
        }
      });
      const release = event => {
        pointers.delete(event.pointerId);
        pinchDistance = pinch();
      };
      listen(canvas, 'pointerup', event=>{
        const previous=pointers.get(event.pointerId);
        release(event);
        if(running&&explorationMode==='overview'&&previous&&!previous.orbitMap&&!previous.dragged)
          options.onOverviewTap?.(event.clientX,event.clientY);
      });
      listen(canvas, 'pointercancel', release);
      listen(canvas, 'lostpointercapture', release);
      listen(canvas, 'contextmenu', event => {
        if (running && explorationMode === 'overview') event.preventDefault();
      });
      listen(canvas, 'wheel', event => {
        if (!running || demo || explorationMode === 'free' || (isGroundMode() && mode === 2)) return;
        event.preventDefault();
        const factor = Math.exp(clamp(event.deltaY, -140, 140) * (event.ctrlKey ? 0.008 : 0.0018) * cameraSensitivity);
        if (explorationMode === 'overview') zoomOverview(factor);
        else zoom = clamp(zoom * factor, 0.63, 1.95);
      }, {passive: false});
      listen(canvas, 'webglcontextlost', event => {
        event.preventDefault();
        if(contextLost)return;
        const resume=running;
        contextLost=true;
        pause();
        resumeAfterRestore=resume;
        options.onGraphicsStatus?.(false);
        contextTimer=setTimeout(()=>reportError(new Error('图形设备未能恢复，请重新进入场景。')),6500);
      });
      listen(canvas, 'webglcontextrestored', () => {
        if(!contextLost||disposed)return;
        clearTimeout(contextTimer);
        contextLost=false;
        lastShadows=-10;
        previousDpr=-1;
        options.onGraphicsStatus?.(true);
        if(resumeAfterRestore)start();
      });
    }

    function applyAdaptiveResolution(elapsed) {
      if (elapsed > 0.3 || time < 1) return;
      performanceTime += elapsed;
      ++performanceFrames;
      if (performanceTime < 2.6 || performanceFrames < 6) return;
      const average = performanceTime / performanceFrames;
      if (average > 0.046 && resolutionScale > 0.62) {
        resolutionScale = Math.max(0.6, resolutionScale - 0.12);
      } else if (average < 0.021 && resolutionScale < 1) {
        resolutionScale = Math.min(1, resolutionScale + 0.04);
      }
      performanceTime = performanceFrames = 0;
    }

    function startDemo(route, following=[]) {
      if(demo)return;
      setAutoForward(false);
      clearControls();
      if(!demoRider){
        demoRider=window.makeRider('classic');
        scene.add(demoRider.group);
      }
      rider.group.visible=false;
      if(boar)boar.group.visible=false;
      shadow.visible=false;
      if(watercraft){watercraft.group.visible=false;watercraft.foam.visible=false;}
      demoRider.group.visible=true;
      demo={route,following:[route,...following],index:0,travel:0,fov:camera.fov,near:camera.near,far:camera.far};
      camera.fov=49;
      camera.near=.16;
      camera.far=3800;
      camera.userData.explorationMode='demo';
      camera.updateProjectionMatrix();
    }

    function stopDemo() {
      if(!demo)return;
      camera.fov=demo.fov;
      camera.near=demo.near;
      camera.far=demo.far;
      camera.userData.explorationMode=explorationMode;
      camera.updateProjectionMatrix();
      demoRider.group.visible=false;
      setActorVisibility();
      demo=null;
      clearControls();
      cameraSnaps=true;
      lastShadows=-10;
      placeRider(0);
      updateCamera(0);
      snapshot();
    }

    function updateDemo(dt) {
      resize();
      let route=demo.route;
      const pace=demoSpeed?demoSpeed/3.6:route.pace;
      demo.travel+=pace*dt;
      if(demo.travel>=route.length){
        demo.travel-=route.length;
        demo.index=(demo.index+1)%demo.following.length;
        route=demo.route=demo.following[demo.index];
        demo.travel%=route.length;
        options.onDemoRoute?.(route.name,route.pace*3.6);
      }
      const at=demo.travel, progress=at/route.length;
      const riderPoint=route.sample(at);
      const behind=route.sample(at-4), ahead=route.sample(at+5);
      const angle=Math.atan2(ahead.x-behind.x,-(ahead.z-behind.z));
      const y=trail.surface(riderPoint.x,riderPoint.z);
      const slope=Math.atan2(trail.surface(ahead.x,ahead.z)-trail.surface(behind.x,behind.z),9);
      demoRider.group.position.set(riderPoint.x,y+.03,riderPoint.z);
      demoRider.group.rotation.set(clamp(slope,-.55,.55),-angle,0,'YXZ');
      demoRider.update(time,pace,0);
      const wide=Math.sin(progress*Math.PI)**2;
      const lateral=(trail.city?5:12)*Math.sin(progress*tau);
      const cameraPoint=route.sample(at-12-wide*8);
      const x=cameraPoint.x+Math.cos(angle)*lateral;
      const z=cameraPoint.z+Math.sin(angle)*lateral;
      let altitude=Math.max(y,trail.ground(x,z))+(trail.city?13:21)+wide*(trail.city?16:11);
      for(let i=1;i<=5;i++){
        const f=i/5;
        const roof=trail.roofAt?.(riderPoint.x+(x-riderPoint.x)*f,riderPoint.z+(z-riderPoint.z)*f);
        if(roof>y+1)altitude=Math.max(altitude,y+(roof-y+4)/f);
      }
      targetVector.set(x,altitude,z);
      const snap=at<pace*dt*2||dt===0;
      camera.position.lerp(targetVector,snap?1:damp(4,dt));
      focusPoint.set(riderPoint.x,y,riderPoint.z);
      const frame=route.sample(at+6);
      targetLookAt.set(frame.x,y+1,frame.z);
      lookAt.lerp(targetLookAt,snap?1:damp(5,dt));
      camera.up.set(0,1,0);
      camera.lookAt(lookAt);
      scene.fog.density=trail.city?.00055:.0017;
      options.onDemoFrame?.(1-clamp(Math.min(at,route.length-at)/8,0,1),
        {speed:pace*3.6,mode:'demo',vehicle:'classic',throttle:.44});
    }

    function renderFrame(timestamp) {
      if (!running || disposed) return;
      try {
        const elapsed = lastTimestamp ? Math.max(0, (timestamp - lastTimestamp) * 0.001) : 1 / 60;
        const dt = Math.min(elapsed, 0.095);
        lastTimestamp = timestamp;
        time += dt;
        applyAdaptiveResolution(elapsed);
        const steps = Math.max(1, Math.ceil(dt * 60));
        if(demo){
          updateDemo(dt);
        }else{
          if (isGroundMode()) {
            for(let i=0;i<steps;i++){
              const simulate=aquatic(explorationMode)?simulateWater:simulateGround;
              simulate(dt/steps);
            }
          } else if (explorationMode === 'free') {
            simulateFlight(dt);
          } else {
            simulateOverview(dt);
          }
          placeRider(dt);
          updateCamera(dt);
        }
        motes.time.value = time;
        if (explorationMode === 'free') motes.rider.value.copy(flight.position);
        else motes.rider.value.set(posX, posY, posZ);
        motes.scale.value = previousDpr;
        if (time - lastShadows >= shadowInterval) {
          if (!demo && isGroundMode()) sun.target.position.set(posX + contactX * 6, posY, posZ + contactZ * 6);
          else sun.target.position.copy(focusPoint);
          sun.position.copy(sun.target.position);
          sun.position.x -= 46;
          sun.position.y += 62;
          sun.position.z -= 76;
          renderer.shadowMap.needsUpdate = true;
          lastShadows = time;
        }
        for (const system of systems) if (system && system.update) system.update(time, camera);
        renderer.render(scene, camera);
        if (!demo && time - lastReport >= 1 / 12) {
          lastReport = time;
          snapshot();
        }
      } catch (error) {
        pause();
        reportError(error);
        return;
      }
      if (running) animationId = requestAnimationFrame(renderFrame);
    }

    function start() {
      if (running || disposed) return;
      if(contextLost){resumeAfterRestore=true;return;}
      resumeAfterRestore=false;
      running = true;
      lastTimestamp = 0;
      lastReport = -10;
      clearControls();
      animationId = requestAnimationFrame(renderFrame);
    }

    function pause() {
      setAutoForward(false);
      running = false;
      resumeAfterRestore=false;
      cancelAnimationFrame(animationId);
      animationId = 0;
      lastTimestamp = 0;
      clearControls();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      clearTimeout(contextTimer);
      pause();
      for (const remove of listeners) remove();
      for (const part of [...systems, rider, boar, demoRider]) if (part && part.dispose) part.dispose();
      const resources = new Set();
      if (scene) scene.traverse(object => {
        if (object.geometry) resources.add(object.geometry);
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          if (!material) continue;
          resources.add(material);
          for (const value of Object.values(material)) if (value && value.isTexture) resources.add(value);
          if (material.uniforms) {
            for (const uniform of Object.values(material.uniforms)) {
              if (uniform.value && uniform.value.isTexture) resources.add(uniform.value);
            }
          }
        }
        if (object.isInstancedMesh && object.dispose) object.dispose();
      });
      for (const resource of resources) resource.dispose();
      if (sun && sun.shadow) sun.shadow.dispose();
      if (renderer) renderer.dispose();
    }

    try {
      if (!T || !trail) throw new Error('场景组件未载入，请重新打开页面。');
      setSensitivity(options.sensitivity);
      renderer = new T.WebGLRenderer({
        canvas, antialias: quality !== 'low', alpha: false,
        powerPreference: 'high-performance', stencil: false
      });
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate = false;
      scene = new T.Scene();
      scene.background = new T.Color(trail.city?0xc7d6db:0xc9d4bd);
      scene.fog = new T.FogExp2(trail.city?0xbccdd2:0xaab9a2, 0.0028);
      camera = new T.PerspectiveCamera(55, 1, 0.075, 2300);
      targetVector = new T.Vector3();
      cameraPosition = new T.Vector3();
      lookAt = new T.Vector3();
      targetLookAt = new T.Vector3();
      riderUp = new T.Vector3();
      flight.position = new T.Vector3();
      flight.velocity = new T.Vector3();
      flightDirection = new T.Vector3();
      flightMotion = new T.Vector3();
      focusPoint = new T.Vector3();
      screenRay=new T.Raycaster();
      screenNdc=new T.Vector2();
      camera.userData.focusPoint = focusPoint;
      camera.userData.explorationMode = explorationMode;
      scene.add(new T.HemisphereLight(0xe1eeff, 0x918975, trail.city?1.72:1.08));
      sun = new T.DirectionalLight(0xffebce, 2.45);
      sun.position.set(-46, 62, -76);
      sun.castShadow = true;
      sun.shadow.camera.left = -26;
      sun.shadow.camera.right = 26;
      sun.shadow.camera.top = 26;
      sun.shadow.camera.bottom = -26;
      sun.shadow.camera.near = 22;
      sun.shadow.camera.far = 182;
      sun.shadow.normalBias = 0.035;
      sun.shadow.bias = -0.00025;
      scene.add(sun, sun.target);
      setQuality(quality);
      for (const factory of trail.city?['makeCity']:['makeLandscape', 'makeVillage', 'makeForest', 'makeWildlife', 'makeRainforestFauna']) {
        if (typeof window[factory] !== 'function') throw new Error('场景资源尚未载入，请重新打开页面。');
        systems.push(window[factory](scene, quality, trail));
      }
      if(window.makeExpansion&&trail.endless)systems.push(window.makeExpansion(scene,quality,trail));
      reflections = new T.TextureLoader().load('assets/cloud-sky.webp');
      reflections.mapping = T.EquirectangularReflectionMapping;
      reflections.colorSpace = T.SRGBColorSpace;
      setVehicle(vehicles[options.vehicle]?options.vehicle:"classic");
      shadow = makeContactShadow();
      motes = makeMotes();
      dust = makeDust();
      reset();
      bindControls();
      return {start, pause, reset, resetView, startDemo, stopDemo, setAutoForward, setCruiseSpeed, setDemoSpeed, setMode, setVehicle, setMaxSpeed, setCamera, setSensitivity, setControl, setJoystick, setQuality, teleportTo, teleportAtScreen, dispose};
    } catch (error) {
      dispose();
      reportError(error);
      throw error;
    }
  }

  window.createDrive = createDrive;
})();
