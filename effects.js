/* Vehicle sound synthesis and the player's boar calls. */
(() => {
  'use strict';

  const boarFile = 'assets/ride-boar-grunts.mp3';
  const speedBands = [0, 19, 39, 68, 108, 158, 235];
  const clamp = (number, min, max) => Math.max(min, Math.min(max, number));

  function enginePitch(speed, model) {
    let gear = 0;
    while (gear < speedBands.length - 2 && speed > speedBands[gear + 1]) gear++;
    const from = speedBands[gear], to = speedBands[gear + 1];
    const travel = clamp((speed - from) / (to - from), 0, 1);
    return (model === 'modern' ? 22 : 15) + gear * 3 + travel * (gear === 0 ? 38 : 27);
  }

  function combustionWave(context) {
    const real = new Float32Array(21);
    const imag = new Float32Array(21);
    for (let harmonic = 1; harmonic < real.length; harmonic++) {
      const strength = Math.pow(harmonic, -.72) * Math.exp(-harmonic * .073);
      real[harmonic] = Math.cos(harmonic * .37) * strength;
      imag[harmonic] = Math.sin(harmonic * .37) * strength;
    }
    return context.createPeriodicWave(real, imag);
  }

  function createEngine(context) {
    const gain = context.createGain();
    gain.gain.value = 0;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;
    filter.Q.value = .5;
    const fundamental = context.createOscillator();
    const overtone = context.createOscillator();
    const resonance = context.createGain();

    fundamental.setPeriodicWave(combustionWave(context));
    fundamental.frequency.value = 15;
    overtone.type = 'triangle';
    overtone.frequency.value = 31;
    resonance.gain.value = .16;
    fundamental.connect(filter);
    overtone.connect(resonance);
    resonance.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    fundamental.start();
    overtone.start();
    return {gain, filter, fundamental, overtone};
  }

  window.makeRideEffects = function makeRideEffects({motorEnabled = true, boarEnabled = true} = {}) {
    let context, engine, voice, sample, sampleRequest, call;
    let running = false, disposed = false, suspendTimer = 0;
    let nextCall = Infinity, lastSpeed = 0, lastTime = 0, lastMode = '';
    const Context = window.AudioContext || window.webkitAudioContext;

    function loadBoarCall() {
      if (!boarEnabled || sampleRequest) return;
      const source = window.wildtrailEffectAssets?.[boarFile] || boarFile;
      sampleRequest = fetch(source)
        .then(response => response.ok ? response.arrayBuffer() : Promise.reject(new Error('Boar audio unavailable')))
        .then(bytes => disposed ? null : context.decodeAudioData(bytes))
        .then(decoded => { if (!disposed) sample = decoded; })
        .catch(() => {});
    }

    function start() {
      if (disposed || !Context) return;
      clearTimeout(suspendTimer);
      if (!context) {
        try {
          context = new Context();
          engine = createEngine(context);
          voice = context.createGain();
          voice.gain.value = .26;
          voice.connect(context.destination);
        } catch {
          return;
        }
      }
      if (!engine) return;
      if (!running) {
        running = true;
        nextCall = context.currentTime + 2.4;
        lastSpeed = 0;
        lastTime = 0;
        lastMode = '';
      }
      if (context.state !== 'running') context.resume().catch(() => {});
      loadBoarCall();
    }

    function stopBoarCall() {
      if (!call) return;
      call.onended = null;
      call.stop();
      call.disconnect();
      call = null;
    }

    function quietEngine(now) {
      engine.gain.gain.cancelScheduledValues(now);
      engine.gain.gain.setTargetAtTime(0, now, .016);
    }

    function stop() {
      running = false;
      if (!engine) return;
      quietEngine(context.currentTime);
      stopBoarCall();
      clearTimeout(suspendTimer);
      suspendTimer = setTimeout(() => {
        if (!running && !disposed && context.state !== 'closed') context.suspend().catch(() => {});
      }, 90);
    }

    function setMotorEnabled(enabled) {
      motorEnabled = Boolean(enabled);
      if (!motorEnabled && engine) quietEngine(context.currentTime);
    }

    function setBoarEnabled(enabled) {
      boarEnabled = Boolean(enabled);
      if (!context || disposed) return;
      if (!boarEnabled) stopBoarCall();
      else if (running) {
        loadBoarCall();
        nextCall = context.currentTime + .65;
      }
    }

    function update({speed = 0, mode, vehicle, throttle, demo = false} = {}) {
      if (!running || !engine || context.state !== 'running') return;
      const now = context.currentTime;
      if (demo) mode = 'demo';
      speed = Number.isFinite(speed) ? Math.abs(speed) : 0;
      const onBike = mode === 'bike' || mode === 'demo';
      const ridingMotorcycle = mode==='boat' || onBike && (vehicle === 'classic' || vehicle === 'modern' || !vehicle);
      const elapsed = Math.max(.04, now - lastTime);
      const acceleration = lastMode === mode && lastTime ? (speed - lastSpeed) / elapsed : 0;

      if (motorEnabled && ridingMotorcycle) {
        const load = Number.isFinite(throttle) ? clamp(throttle,0,1) : clamp(acceleration / 22,0,1);
        const motion = clamp(speed / 80,0,1);
        const pitch = enginePitch(speed, vehicle) * (1 + load * .24);
        const flutter = 1 + .025 * Math.sin(now * (vehicle === 'modern' ? 13 : 9));
        engine.fundamental.frequency.setTargetAtTime(pitch * flutter, now, .095);
        engine.overtone.frequency.setTargetAtTime(pitch * (vehicle === 'modern' ? 3.03 : 2.04), now, .095);
        engine.filter.frequency.setTargetAtTime(360 + motion * 520 + load * 1000, now, .1);
        engine.gain.gain.setTargetAtTime((.062 + motion * .046 + load * .042) * (mode === 'demo' ? .68 : 1), now, .09);
      } else {
        quietEngine(now);
      }

      const boarPresent = onBike || mode==='boat' || mode==='swim' || mode==='boar';
      if (boarPresent && boarEnabled && sample && !call && now >= nextCall) {
        call = context.createBufferSource();
        call.buffer = sample;
        call.playbackRate.value = .91 + Math.random() * .18;
        call.connect(voice);
        call.onended = () => {
          call.disconnect();
          call = null;
        };
        call.start();
        nextCall = now + (mode === 'boar' ? 12 : 22) + Math.random() * 8;
      }
      lastTime = now;
      lastSpeed = speed;
      lastMode = mode;
    }

    function dispose() {
      if (disposed) return;
      stop();
      disposed = true;
      clearTimeout(suspendTimer);
      if (context && context.state !== 'closed') context.close().catch(() => {});
    }

    return {start, stop, update, setMotorEnabled, setBoarEnabled, dispose};
  };
})();
