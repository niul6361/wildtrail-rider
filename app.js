(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const mini = $('mini'), dialog=$('dialog'), stage = $('scene');
  const nativeAndroid=location.hostname==='appassets.androidplatform.net' &&
    new URLSearchParams(location.search).get('android')==='1';
  if(nativeAndroid)document.body.dataset.platform='android';
  let stats={x:Trail.roadX(96),z:96,speed:0,distance:0,heading:Math.atan2(Trail.roadX(95)-Trail.roadX(97),2)};
  let quality=nativeAndroid||matchMedia('(pointer:coarse)').matches||innerWidth<780?'low':'high';
  let demoActive=false, demoFromHome=false, demoPaused=false;
  let engine, loading=false, playing=false, currentModal='', cam=0, resumeOnClose=false;
  const cameraNames=['跟随视角','侧面视角','第一人称'];
  const modes={bike:'摩托骑行',boar:'野猪步行',boat:'摩托艇',swim:'游泳',free:'自由飞行',overview:'上帝视角'};
  const modeButtons=document.querySelectorAll('[data-mode-select]');
  const modeToggle=$('mode-toggle');
  function setModeMenu(open){
    modeToggle.setAttribute('aria-expanded',String(open));
  }
  modeToggle.onclick=()=>setModeMenu(modeToggle.getAttribute('aria-expanded')!=='true');
  matchMedia('(orientation: landscape)').addEventListener('change',()=>setModeMenu(false));
  document.addEventListener('pointerdown',event=>{
    if(!modeToggle.parentElement.contains(event.target))setModeMenu(false);
  });
  const shoreActions=$('shore-actions');
  const shoreButtons=[...shoreActions.querySelectorAll('[data-shore-mode]')];
  const modeKeys={Digit1:'bike',Digit2:'boar',Digit3:'free',Digit4:'overview',Digit5:'boat',Digit6:'swim'};
  const scenes={
    rainforest:{title:'雨林河谷',description:'化身野猪骑手，沿河岸小径探索热带雨林。',light:'晴间晨光',terrain:window.Trail},
    city:{title:'台北市中心',description:'沿真实道路探索台北车站、大安森林公园和信义区。固定地图 7 × 7 公里。',light:'城市晴光',terrain:window.CityTrail},
    hongkong:{title:'香港维港两岸',description:'从中环街道到尖沙咀海滨，浏览维多利亚港和太平山。固定地图 7 × 7 公里。',light:'海港薄雾',terrain:window.HongKongTrail}
  };
  let teleportArmed=false;
  let sceneChoice='rainforest',touchChoice=nativeAndroid?'joystick':'buttons',vehicleChoice='classic';
  const currentTerrain=()=>scenes[sceneChoice].terrain;
  let noticeTimer, mode='bike', maximum=300, boatMaximum=80, cruiseSpeed=36, demoSpeed=0;
  const sensitivity={steering:1,camera:1};
  const effectSettings={motorEnabled:true,boarEnabled:true};
  try{
    const touch=localStorage.getItem('wildtrail-touch');
    if(touch==='joystick'||touch==='buttons')touchChoice=touch;
    const render=localStorage.getItem('wildtrail-visual-quality');
    if(render==='low'||render==='high')quality=render;
    const remembered=localStorage.getItem('wildtrail-vehicle');
    if(['classic','modern','bicycle','electric'].includes(remembered))vehicleChoice=remembered;
    const cruise=Number(localStorage.getItem('wildtrail-cruise-speed'));
    const demo=Number(localStorage.getItem('wildtrail-demo-speed'));
    if(Number.isFinite(cruise)&&cruise>=1)cruiseSpeed=cruise;
    if(Number.isFinite(demo)&&demo>=1)demoSpeed=demo;
    const waterLimit=Number(localStorage.getItem('wildtrail-boat-max-speed'));
    if(Number.isFinite(waterLimit)&&waterLimit>=1)boatMaximum=waterLimit;
    const stored=Number(localStorage.getItem('wildtrail-max-speed'));
    if(Number.isFinite(stored)&&stored>=1)maximum=stored;
    for(const channel of Object.keys(sensitivity)){
      const value=Number(localStorage.getItem('wildtrail-sensitivity-'+channel));
      if(value>=.5&&value<=2)sensitivity[channel]=value;
    }
    for(const channel of Object.keys(effectSettings)){
      effectSettings[channel]=localStorage.getItem('wildtrail-'+channel)!=='false';
    }
  }catch{}
  const rideEffects=window.makeRideEffects?.(effectSettings);
  let onlineTaipeiReady=false;
  window.addEventListener('wildtrail-taipei-aerial',()=>{
    onlineTaipeiReady=true;
    updateImageryCredit();
  });
  document.body.dataset.touch=touchChoice;
  function notice(text) {
    $('notice').textContent=text;
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>$('notice').textContent='',2300);
  }
  function updateImageryCredit(){
    const credit=$('imagery-credit');
    const imagery=window.WildtrailAerial?.[currentTerrain().id];
    credit.hidden=!(imagery&&playing);
    if(credit.hidden)return;
    const logo=credit.querySelector('img');
    logo.hidden=!imagery.logo;
    if(imagery.logo)logo.src=window.THREE.DefaultLoadingManager.resolveURL('assets/'+imagery.logo);
    const online=currentTerrain().id==='taipei'&&onlineTaipeiReady?'內政部國土測繪中心正射影像 · ':'';
    credit.querySelector('span').textContent=online+imagery.credit;
  }
  function drawMaps(){
    if(!window.drawTrailMap) return;
    window.drawTrailMap(mini,stats,false,currentTerrain());
    if(currentModal==='map' && $('map-large')) window.drawTrailMap($('map-large'),stats,true,currentTerrain());
  }
  function onFrame(next) {
    stats=next;
    if(next.mode&&next.mode!==mode)syncMode(next.mode);
    updateShoreActions(next.shore);
    if(!demoActive)rideEffects?.update(next);
    const free=mode==='free';
    $('speed').textContent=Math.round(free ? Math.max(0,stats.altitude||0) : stats.speed);
    $('speed-unit').textContent=free?'M':'KM/H';
    const span=(currentTerrain().halfSize*2/1000).toFixed(2);
    $('distance').textContent=mode==='overview'?span+' KM · '+(currentTerrain().realCity?'固定范围':'周边区域'):free?'离地高度':(stats.reversing?'R  /  ':'')+(stats.distance/1000).toFixed(2)+' KM';
    const terrain=currentTerrain();
    $('location').textContent=terrain.city?terrain.region(stats.x,stats.z):terrain.habitat?.(stats.x,stats.z)?.label||'雨林河谷';
    drawMaps();
  }
  const ambient=$('ambient');
  let soundOn=false;
  function audioMode(){
    ambient.volume=$('music-local').paused?.30:.12;
  }
  function setAmbientState(active){
    soundOn=active;
    $('audio').setAttribute('aria-pressed',String(active));
    $('audio').setAttribute('aria-label',active?'关闭环境音':'开启环境音');
    $('sound-icon').setAttribute('href',active?'#volume':'#mute');
  }
  $('audio').onclick=async()=>{
    try{
      if(soundOn){ambient.pause();setAmbientState(false);return;}
      if(document.hidden)return;
      audioMode();
      await ambient.play();
      if(!document.hidden&&!ambient.paused)setAmbientState(true);
    }catch{if(!document.hidden&&ambient.error)notice('环境音加载失败，请重试。');}
  };
  function fullscreenElement(){
    return document.fullscreenElement||document.webkitFullscreenElement;
  }
  function standalone(){
    return Boolean(navigator.standalone||matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches);
  }
  async function toggleFullscreen(){
    if(fullscreenElement()){
      const exit=document.exitFullscreen||document.webkitExitFullscreen;
      try{await exit?.call(document);}
      catch{notice('无法退出全屏');}
      return;
    }
    const root=document.documentElement;
    const request=root.requestFullscreen||root.webkitRequestFullscreen;
    const touch=matchMedia('(pointer:coarse)').matches;
    if(request){
      try{
        await request.call(root);
        if(touch){
          try{await screen.orientation?.lock?.('landscape');}
          catch{}
          if(matchMedia('(orientation:portrait)').matches)notice('请横放手机进入横屏');
        }
        return;
      }catch{}
    }
    if(touch&&standalone()){
      if(matchMedia('(orientation:portrait)').matches)notice('请关闭竖屏锁定，再横放手机');
      else notice('已在独立窗口横屏显示');
    }else if(touch)showModal('display');
    else notice('当前浏览器限制了网页全屏');
  }
  $('full').onclick=toggleFullscreen;
  function fullscreenChanged(){
    const full=Boolean(fullscreenElement());
    if(!full){try{screen.orientation?.unlock?.();}catch{}}
    $('full').setAttribute('aria-label',full?'退出全屏':'进入全屏');
  }
  document.addEventListener('fullscreenchange',fullscreenChanged);
  document.addEventListener('webkitfullscreenchange',fullscreenChanged);
  if(nativeAndroid)window.wildtrailSetInsets=(left,top,right,bottom)=>{
    const style=document.documentElement.style;
    style.setProperty('--native-left',left+'px');
    style.setProperty('--native-top',top+'px');
    style.setProperty('--native-right',right+'px');
    style.setProperty('--native-bottom',bottom+'px');
  };
  const tracks={
    queen:{artist:'罗大佑 · 蒋志光',url:'assets/music/queen.m4a'},
    car:{artist:'罗大佑',url:'assets/music/car.m4a'},
    train:{artist:'罗大佑',url:'assets/music/train.m4a'},
    sailor:{artist:'郑智化',url:'assets/music/sailor.m4a'}
  };
  const trackSelect=$('track-select'), trackLoop=$('track-loop');
  const selectedTrack=()=>tracks[trackSelect.value]||tracks.queen;
  trackSelect.onchange=()=>{$('music-artist').textContent=selectedTrack().artist;};
  const musicPanel=$('music-panel'), musicAudio=$('music-local');
  let musicUrl, musicRequest=0;
  function toggleMusic(open) {
    musicPanel.hidden=!open;
    $('music').setAttribute('aria-expanded',String(open));
  }
  function musicStatus(message) {
    $('music-status').textContent=message;
    $('music-status').hidden=!message;
  }
  function suspendAudio(){
    rideEffects?.stop();
    const wasPlaying=!musicAudio.paused;
    ++musicRequest;
    musicAudio.pause();
    ambient.pause();
    setAmbientState(false);
    if(wasPlaying)musicStatus('已暂停。返回后可继续播放。');
  }
  window.wildtrailSuspendAudio=suspendAudio;
  window.addEventListener('pagehide',suspendAudio);
  document.addEventListener('freeze',suspendAudio);
  async function playMusic(src,message){
    if(document.hidden)return;
    const request=++musicRequest;
    musicAudio.pause();
    musicAudio.src=src;
    musicAudio.loop=trackLoop.checked;
    musicAudio.hidden=false;
    try{
      await musicAudio.play();
      if(request===musicRequest)musicStatus(message);
    }catch{
      if(request===musicRequest)musicStatus('可点播放器重试，或导入本地音频。');
    }
  }
  $('music').onclick=()=>toggleMusic(musicPanel.hidden);
  $('music-close').onclick=()=>{toggleMusic(false);$('music').focus({preventScroll:true});};
  $('music-stop').onclick=()=>{
    musicAudio.pause();
    ++musicRequest;
    musicAudio.currentTime=0;
    musicStatus('');
  };
  trackLoop.onchange=()=>{musicAudio.loop=trackLoop.checked;};
  $('music-stream').onclick=()=>{
    const {url}=selectedTrack();
    playMusic(window.wildtrailOfflineMusic?.[url]||url,'正在播放完整歌曲。');
  };
  $('music-import').onclick=()=>$('music-file').click();
  $('music-file').onchange=async event=>{
    const file=event.target.files?.[0];
    if(!file)return;
    const previous=musicUrl;
    musicUrl=URL.createObjectURL(file);
    event.target.value='';
    const pending=playMusic(musicUrl,'正在播放本地音频，收起面板后继续。');
    if(previous)URL.revokeObjectURL(previous);
    await pending;
  };
  musicAudio.addEventListener('play',()=>{
    if(document.hidden){suspendAudio();return;}
    $('music').dataset.playing='true';
    $('music-stop').hidden=false;
    audioMode();
  });
  for(const event of ['pause','ended'])musicAudio.addEventListener(event,()=>{
    $('music').dataset.playing='false';
    $('music-stop').hidden=true;
    audioMode();
  });
  musicAudio.addEventListener('error',()=>musicStatus('此音频暂时无法播放，可导入 MP3 或 M4A 文件。'));
  /* SCENE_LOADER_START */
  const loadedScripts=new Map();
  function loadScript(src){
    if(loadedScripts.has(src))return loadedScripts.get(src);
    const task=new Promise((resolve,reject)=>{
      const tag=document.createElement('script');tag.src=src.startsWith('assets/')?src:src+'?v=251';
      tag.onload=resolve;tag.onerror=()=>{loadedScripts.delete(src);tag.remove();reject(new Error('场景文件加载失败，请检查网络后重试。'));};
      document.head.append(tag);
    });
    loadedScripts.set(src,task);return task;
  }
  async function loadSceneScripts(){
    await loadScript('assets/three.min.js');
    const files=['rider.js','watercraft.js','drive.js'];
    if(currentTerrain().realCity)files.push('assets/geo-'+currentTerrain().id+'.js','assets/geophoto-catalog.js');
    else files.push('assets/biome.js','world.js','forest.js','village.js','ecology.js','fauna.js','expansion.js');
    await Promise.all(files.map(loadScript));
  }
  /* SCENE_LOADER_END */
  function sceneError(error){
    if(demoActive)setDemoInterface(false);
    console.error('3D scene',error);
    playing=false;loading=false;resumeOnClose=false;
    $('loading').hidden=true;document.body.dataset.mode='home';updateImageryCredit();
    rideEffects?.stop();
    if(engine){engine.dispose();engine=null;}
    audioMode();
    showModal('error',error);
  }
  function armTeleport(value){
    teleportArmed=value;
    const button=$('teleport');
    button.setAttribute('aria-pressed',String(value));
    document.body.dataset.teleport=String(value);
    if(value)notice('点击地面传送，滑动仍可移动视角。');
  }
  function finishTeleport(result){
    if(!result){notice('这个位置无法落地，请选择道路或空地。');return;}
    if(mode!==result.mode)syncMode(result.mode);
    else armTeleport(false);
    if(dialog.open)dialog.close();
    notice(result.adjusted?'已传送到附近可通行的位置。':'已传送。');
  }
  function teleportFromCanvas(x,y){
    if(!teleportArmed||mode!=='overview'||dialog.open)return;
    finishTeleport(engine.teleportAtScreen(x,y));
  }
  $('teleport').onclick=()=>{
    if(playing&&!dialog.open){
      if(mode==='overview')armTeleport(!teleportArmed);
      else showModal('map',{teleport:true});
    }
    $('teleport').blur();
  };

  function updateShoreActions(shore){
    const wet=mode==='boat'||mode==='swim';
    shoreActions.hidden=!shore;
    if(shoreActions.hidden)return;
    for(const button of shoreButtons){
      const next=button.dataset.shoreMode;
      const toWater=next==='boat'||next==='swim';
      button.hidden=toWater?!shore.canLaunch:!shore.canLand||(!wet&&!shore.canLaunch&&next===mode);
      button.setAttribute('aria-pressed',String(next===mode));
    }
  }

  function applyMode(nextMode) {
    const previousMode=mode;
    clearTouchInput();
    if(engine&&engine.setMode(nextMode)===false){
      notice(nextMode==='boat'||nextMode==='swim'?'请靠近水边后下水。':'请靠近岸边后上岸。');
      return;
    }
    syncMode(nextMode);
    if(engine){
      if(previousMode===mode&&mode==='free')engine.resetView();
      if(mode!=='free'&&mode!=='overview')engine.setCamera(cam);
    }
  }

  function syncMode(nextMode){
    const land=nextMode==='bike'||nextMode==='boar';
    const actor=land||nextMode==='boat'||nextMode==='swim';
    mode=nextMode;
    $('mode-current').textContent=modes[mode];
    setModeMenu(false);
    armTeleport(false);
    $('teleport').hidden=false;
    document.body.dataset.explore=mode;
    $('mode-label').textContent=mode==='bike'?(window.VehicleOptions?.[vehicleChoice]?.label||modes.bike):modes[mode];
    $('speed-row').hidden=mode==='overview';
    $('speed-limit').hidden=mode!=='bike'&&mode!=='boat';
    $('max-display').textContent=mode==='boat'?boatMaximum:maximum;
    $('auto-forward').hidden=!land&&mode!=='boat';
    $('cam-label').textContent=actor?cameraNames[cam]:mode==='overview'?'全图复位':'视角复位';
    $('camera').setAttribute('aria-label',actor?'切换跟随镜头':$('cam-label').textContent);
    for(const button of modeButtons)button.setAttribute('aria-pressed',String(button.dataset.modeSelect===mode));
    const actionLabels={
      bike:{left:'向左转',right:'向右转',back:'减速或倒车',forward:'加速'},
      boar:{left:'向左转',right:'向右转',back:'向后走',forward:'向前走'},
      boat:{left:'向左转',right:'向右转',back:'减速或倒退',forward:'加速'},
      swim:{left:'向左转',right:'向右转',back:'向后游',forward:'向前游'},
      free:{left:'向左飞',right:'向右飞',back:'后退',forward:'前进',lower:'下降',rise:'上升'},
      overview:{left:'向左旋转',right:'向右旋转',back:'向下平移',forward:'向上平移',lower:'缩小地图',rise:'放大地图'}
    };
    for(const button of document.querySelectorAll('[data-drive]')){
      const label=actionLabels[mode][button.dataset.drive];
      if(label)button.setAttribute('aria-label',label);
      button.classList.remove('pressed');
    }
    $('touch-forward').setAttribute('href',mode==='bike'?'#gas':'#up');
    $('touch-back').setAttribute('href',mode==='bike'?'#brake':'#down');
    audioMode();
  }
  for(const button of modeButtons)button.onclick=()=>{
    if(!playing||dialog.open)return;
    applyMode(button.dataset.modeSelect);
    button.blur();
  };
  for(const button of shoreButtons)button.onclick=()=>{
    if(!playing||dialog.open||demoActive||button.dataset.shoreMode===mode)return;
    applyMode(button.dataset.shoreMode);
    button.blur();
  };
  function selectMaximum(value, actor='bike') {
    const parsed=Number(value);
    if(!Number.isFinite(parsed)||parsed<1)return false;
    const boat=actor==='boat';
    if(boat)boatMaximum=parsed;
    else maximum=parsed;
    engine?.setMaxSpeed(parsed, actor);
    if(mode===actor)$('max-display').textContent=parsed;
    try{localStorage.setItem(boat?'wildtrail-boat-max-speed':'wildtrail-max-speed',String(parsed));}catch{}
    return true;
  }
  function resumeRide(){
    if(!engine||document.hidden)return;
    engine.start();
    rideEffects?.start();
  }
  function pauseRide(){
    engine?.pause();
    rideEffects?.stop();
  }
  function setDemoInterface(active){
    demoActive=active;
    document.body.dataset.demo=String(active);
    $('demo-controls').hidden=!active;
    $('demo-fade').hidden=!active;
    if(active)$('demo-fade').style.opacity='1';
  }
  function beginDemo(fromHome=false){
    const [route,...following]=window.makeDemoPlaylist(currentTerrain());
    demoFromHome=fromHome;
    demoPaused=false;
    clearTouchInput();
    armTeleport(false);
    $('demo-route').textContent=route.name;
    $('demo-speed').value=demoSpeed||Math.round(route.pace*3.6);
    $('demo-pause').textContent='暂停';
    setDemoInterface(true);
    engine.startDemo(route,following);
    if(dialog.open)dialog.close();
    else resumeRide();
    if(document.hidden)setDemoPaused(true);
  }
  function setDemoPaused(paused){
    demoPaused=paused;
    $('demo-pause').textContent=paused?'继续':'暂停';
    if(paused)pauseRide();
    else resumeRide();
  }
  function exitDemo(){
    if(!demoActive)return;
    setDemoInterface(false);
    engine.stopDemo();
    if(demoFromHome)home();
    else resumeRide();
    (demoFromHome?$('start-demo'):$('pause')).focus({preventScroll:true});
  }
  function toggleAutoForward(){
    if(!playing||dialog.open||demoActive||$('auto-forward').hidden)return;
    engine.setAutoForward($('auto-forward').getAttribute('aria-pressed')!=='true');
    $('auto-forward').blur();
  }
  $('auto-forward').onclick=toggleAutoForward;
  $('start-demo').onclick=()=>begin(true);
  $('demo-pause').onclick=()=>setDemoPaused(!demoPaused);
  $('demo-exit').onclick=exitDemo;
  $('demo-speed').onchange=event=>{
    const input=event.currentTarget;
    if(!input.reportValidity())return;
    demoSpeed=Number(input.value);
    engine?.setDemoSpeed(demoSpeed);
    try{localStorage.setItem('wildtrail-demo-speed',String(demoSpeed));}catch{}
  };

  async function begin(showDemo=false){
    if(loading||playing)return;
    if(!document.hidden)rideEffects?.start();
    loading=true;$('loading').hidden=false;
    try{
      await loadSceneScripts();
      window.prepareRealCity(currentTerrain());
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      engine=engine||window.createDrive(stage,{
        quality,terrain:currentTerrain(),vehicle:vehicleChoice,sensitivity,cruiseSpeed,demoSpeed,onOverviewTap:teleportFromCanvas,onFrame,
        onAutoForward:active=>$('auto-forward').setAttribute('aria-pressed',String(active)),
        onDemoFrame:(opacity,shot)=>{
          $('demo-fade').style.opacity=opacity.toFixed(2);
          rideEffects?.update(shot);
        },
        onDemoRoute:(name,pace)=>{
          $('demo-route').textContent=name;
          if(!demoSpeed&&document.activeElement!==$('demo-speed'))$('demo-speed').value=Math.round(pace);
        },
        onGraphicsStatus:ready=>notice(ready?'图形已恢复，探索进度已保留。':'图形设备正在恢复…'),
        onError:err=>{if(playing)sceneError(err);}
      });
      cam=0;selectMaximum(maximum);selectMaximum(boatMaximum,'boat');applyMode('bike');engine.reset();
      document.body.dataset.mode='ride';playing=true;resumeRide();loading=false;$('loading').hidden=true;
      updateImageryCredit();
      if(showDemo)beginDemo(true);
      else if(document.hidden)showModal('pause');
      document.activeElement?.blur();audioMode();drawMaps();
    }catch(err){sceneError(err);}
  }
  function pickScene(value) {
    if(!scenes[value]||value===sceneChoice||loading)return;
    const returnToRide=playing;
    if(engine){engine.dispose();engine=null;}
    if(returnToRide)home();
    sceneChoice=value;
    if(soundOn&&scenes[value].terrain.city){
      ambient.pause();soundOn=false;
      $('audio').setAttribute('aria-pressed','false');
      $('audio').setAttribute('aria-label','开启环境音');
      $('sound-icon').setAttribute('href','#mute');
    }
    $('audio').hidden=scenes[value].terrain.city;
    document.body.dataset.scene=value;
    const scene=scenes[value];
    $('scene-title').textContent=scene.title;
    $('scene-description').textContent=scene.description;
    $('footer-scene').textContent=scene.title;
    $('footer-light').textContent=scene.light;
    for(const button of document.querySelectorAll('.scene-pick button[data-scene]')) {
      button.setAttribute('aria-pressed',String(button.dataset.scene===value));
    }
    const location=scene.terrain.spawn||{x:scene.terrain.roadX(96),z:scene.terrain.city?0:96,heading:0};
    onFrame({...stats,...location,distance:0,speed:0});
    if(returnToRide)begin();
  }
  for(const button of document.querySelectorAll('.scene-pick button[data-scene]'))button.onclick=()=>pickScene(button.dataset.scene);
  function applyTouch(value) {
    clearTouchInput();
    touchChoice=value;
    document.body.dataset.touch=value;
    try{localStorage.setItem('wildtrail-touch',value);}catch{}
  }

  function home(){
    clearTouchInput();
    armTeleport(false);
    resumeOnClose=false;
    if(dialog.open)dialog.close();
    pauseRide();playing=false;currentModal='';
    document.body.dataset.mode='home';updateImageryCredit();onFrame({x:currentTerrain().roadX(96),z:96,speed:0,distance:0,heading:Math.atan2(currentTerrain().roadX(95)-currentTerrain().roadX(97),2)});audioMode();
  }
  function cycleCamera(){
    if(!playing||dialog.open)return;
    if(['bike','boar','boat','swim'].includes(mode)){
      cam=(cam+1)%3;
      engine.setCamera(cam);
      $('cam-label').textContent=cameraNames[cam];
    }else{
      engine.resetView();
    }
    $('camera').blur();
  }
  function addCityGuide(body,terrain){
    const section=document.createElement('section');
    section.className='city-guide';
    section.innerHTML='<div class="city-credits"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a><span>Contains modified Copernicus Sentinel data [2025]</span></div><div class="poi-buttons" aria-label="地点"></div><details class="geo-photos"><summary>查看当地实拍照片</summary><div class="photo-buttons" aria-label="实拍地点"></div><figure><img alt="" loading="lazy" decoding="async"><figcaption></figcaption></figure></details>';
    body.append(section);
    for(const point of terrain.poi){
      if(!point.landing)continue;
      const button=document.createElement('button');
      button.type='button';button.textContent=(point.i+1)+' '+point.name;
      button.setAttribute('aria-label','传送至'+point.name+'附近');
      button.onclick=()=>finishTeleport(engine.teleportTo(point.landing.x,point.landing.z));
      section.querySelector('.poi-buttons').append(button);
    }
    const catalog=window.WildtrailPhotoCatalog?.[terrain.id]||[];
    const gallery=section.querySelector('details'),choices=section.querySelector('.photo-buttons');
    const image=section.querySelector('img'),credit=section.querySelector('figcaption');
    if(!catalog.length){gallery.remove();return;}
    function view(photo,active){
      image.src=window.THREE.DefaultLoadingManager.resolveURL(photo.file);
      image.alt=photo.name;
      const source=document.createElement('a'),license=document.createElement('a');
      source.href=photo.source;source.textContent='查看原图';
      license.href=photo.licenseUrl;license.textContent=photo.license;
      for(const link of [source,license]){link.target='_blank';link.rel='noopener noreferrer';}
      credit.replaceChildren(document.createTextNode(photo.name+' · '+photo.author+' · '),license,document.createTextNode(' · '),source);
      for(const button of choices.children)button.setAttribute('aria-pressed',String(button===active));
    }
    for(const photo of catalog){
      const button=document.createElement('button');
      button.type='button';button.textContent=photo.name;button.setAttribute('aria-pressed','false');
      button.onclick=()=>view(photo,button);
      choices.append(button);
    }
    gallery.ontoggle=()=>{if(gallery.open&&!image.getAttribute('src'))view(catalog[0],choices.firstElementChild);};
  }
  function addTuningSettings(body){
    body.insertAdjacentHTML('beforeend',`<details class="tuning-settings">
      <summary>巡航、灵敏度与音效</summary>
      <label class="tuning-check" for="cruise-speed"><span>自动前进时速（km/h）</span><input id="cruise-speed" type="number" min="1" step="any" required inputmode="decimal"></label>
      <label class="tuning-control" for="steering-sensitivity"><span>转向灵敏度</span><output id="steering-value"></output>
        <input class="range" id="steering-sensitivity" type="range" min="50" max="200" step="5"></label>
      <label class="tuning-control" for="camera-sensitivity"><span>镜头灵敏度</span><output id="camera-value"></output>
        <input class="range" id="camera-sensitivity" type="range" min="50" max="200" step="5"></label>
      <label class="tuning-check"><span>摩托车引擎声</span><input id="effect-motor" type="checkbox"></label>
      <label class="tuning-check"><span>野猪叫声</span><input id="effect-boar" type="checkbox"></label>
    </details>`);
    const cruise=$('cruise-speed');
    cruise.value=cruiseSpeed;
    cruise.onchange=()=>{
      if(!cruise.reportValidity())return;
      cruiseSpeed=Number(cruise.value);
      engine.setCruiseSpeed(cruiseSpeed);
      try{localStorage.setItem('wildtrail-cruise-speed',String(cruiseSpeed));}catch{}
    };
    for(const channel of Object.keys(sensitivity)){
      const input=$(channel+'-sensitivity');
      const output=$(channel+'-value');
      input.value=Math.round(sensitivity[channel]*100);
      output.textContent=input.value+'%';
      input.oninput=()=>{
        sensitivity[channel]=Number(input.value)/100;
        output.textContent=input.value+'%';
        engine.setSensitivity(sensitivity);
        try{localStorage.setItem('wildtrail-sensitivity-'+channel,String(sensitivity[channel]));}catch{}
      };
    }
    for(const effect of ['motor','boar']){
      const option=effect+'Enabled';
      const box=$('effect-'+effect);
      box.checked=effectSettings[option];
      box.onchange=()=>{
        effectSettings[option]=box.checked;
        if(effect==='motor')rideEffects?.setMotorEnabled(box.checked);
        else rideEffects?.setBoarEnabled(box.checked);
        try{localStorage.setItem('wildtrail-'+option,String(box.checked));}catch{}
      };
    }
  }
  function showModal(kind,error){
    const already=dialog.open;
    if(!already) resumeOnClose=playing;
    clearTouchInput();
    if(playing)pauseRide();
    currentModal=kind;audioMode();dialog.classList.toggle('map-dialog',kind==='map');
    const labels={map:['AREA MAP',scenes[sceneChoice].title+'地图'],help:['CONTROLS','操作指南'],pause:['PAUSED','探索已暂停'],speed:['SPEED','载具极速'],vehicle:['GARAGE','切换载具'],display:['DISPLAY','手机横屏全屏'],error:['SCENE STATUS','场景暂时无法启动']};
    $('modal-en').textContent=labels[kind][0];$('modal-title').textContent=labels[kind][1];
    const body=$('modal-body');
    if(kind==='map'){
      const features=currentTerrain().city?'<span><i class="road-line"></i>主干道路</span><span><i class="hut-dot"></i>建筑</span>':'<span><i class="road-line"></i>小路</span><span><i></i>河流</span><span><i class="bridge-line"></i>桥梁</span><span><i class="hut-dot"></i>茅草屋</span>';
      body.innerHTML='<canvas class="big-map" id="map-large" aria-label="探索地图"></canvas><div class="legend"><span><i class="rider-dot"></i>当前位置</span>'+features+'</div>';
      if(playing&&error?.teleport){
        body.insertAdjacentHTML('beforeend','<p class="trail-help">点选地图中的目的地，传送后继续使用当前操控方式。</p>');
        $('map-large').classList.add('map-pick');
        $('map-large').onclick=event=>{
          const point=window.trailPointFromMap($('map-large'),event.clientX,event.clientY,currentTerrain());
          if(point)finishTeleport(engine.teleportTo(point.x,point.z));
        };
      }else if(playing){
        body.insertAdjacentHTML('beforeend','<button id="map-teleport" class="tool map-teleport">选择传送点</button>');
        $('map-teleport').onclick=()=>showModal('map',{teleport:true});
      }
      if(currentTerrain().realCity&&currentTerrain().ready)addCityGuide(body,currentTerrain());
    }else if(kind==='help'){
      body.innerHTML='<div class="control-row"><span>切换探索方式</span><span><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> <kbd>4</kbd></span></div><div class="control-row"><span>移动 / 转向</span><span><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 或方向键</span></div><div class="control-row"><span>载具刹车 · 野猪奔跑</span><span><kbd>Space</kbd> / <kbd>Shift</kbd></span></div><div class="control-row"><span>飞行下降 / 上升</span><span><kbd>Q</kbd> / <kbd>E</kbd></span></div><div class="control-row"><span>镜头 · 地图 · 暂停</span><span><kbd>C</kbd> <kbd>M</kbd> <kbd>Esc</kbd></span></div><p class="trail-help">拖动画面可环视。上帝视角下拖动平移、滚轮或双指捏合缩放。开启「传送」后点选地面，也可在大地图上选落点。触屏在暂停设置里切换摇杆或按键。摇杆上下控制移动，左右控制转向，闪电键用于野猪奔跑。</p>';
      body.insertAdjacentHTML('beforeend','<p class="trail-help">靠近岸边时会显示骑行、步行、摩托艇和游泳按钮。骑车入水自动切换摩托艇，步行入水自动游泳，上岸时恢复陆地模式。骑行或步行时，点击「自动前进」或按 R 开关。可在暂停菜单设置巡航时速，途中也可手动加速。刹车、后退、碰撞或暂停会关闭自动前进。</p><details class="trail-help"><summary>地图与实拍素材来源</summary><p>台北和香港地图使用 OpenStreetMap 建筑和道路及 Mapzen 高程。香港底图使用地政总署航空照片；台北古亭河滨一带内置 OpenAerialMap 无人机航照。网页版可按需显示国土测绘中心正射影像，离线台北其他区域使用 Copernicus Sentinel 卫星影像。缺少建筑高度时，按地图楼层或建筑类型估算。各城市大地图内可查看当地实拍照片及作者。</p><p>Contains modified Copernicus Sentinel data [2025]</p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> · <a href="https://portal.csdi.gov.hk/csdi-webpage/apidoc/ImageryMapAPI" target="_blank" rel="noopener noreferrer">香港航照</a> · <a href="https://api.openaerialmap.org/meta/5a2d5286bac48e5b1c652151" target="_blank" rel="noopener noreferrer">台北古亭航照</a> · <a href="https://maps.nlsc.gov.tw/S09SOA/homePage.action" target="_blank" rel="noopener noreferrer">台北在线正射影像</a></details>');
    }else if(kind==='pause'){
      body.innerHTML='<div class="menu-list"><button class="primary" id="resume">继续探索</button><button class="menu-btn" id="demo-menu">观看当前地图航拍</button><button class="menu-btn" id="guide-menu">操作指南</button><button class="menu-btn" id="vehicle-menu">切换载具</button><button class="menu-btn" id="speed-menu">调整载具极速</button><button class="menu-btn" id="reset-game">回到出发点</button><button class="menu-btn" id="home">返回主界面</button></div><div class="settings-line"><span>画面清晰度</span><div class="choices"><button data-quality="low">流畅</button><button data-quality="high">高清</button></div></div>';
      body.insertAdjacentHTML('beforeend','<div class="settings-line"><span>触屏操控</span><div class="choices"><button data-touch-choice="joystick">摇杆</button><button data-touch-choice="buttons">按键</button></div></div><div class="settings-line"><span>地图场景</span><div class="choices"><button data-map-choice="rainforest">雨林</button><button data-map-choice="city">台北市中心</button><button data-map-choice="hongkong">香港维港</button></div></div>');
      addTuningSettings(body);
      const touchButtons=body.querySelectorAll('[data-touch-choice]');
      for(const button of touchButtons){
        button.setAttribute('aria-pressed',String(button.dataset.touchChoice===touchChoice));
        button.onclick=()=>{
          applyTouch(button.dataset.touchChoice);
          for(const option of touchButtons)option.setAttribute('aria-pressed',String(option===button));
        };
      }
      for(const button of body.querySelectorAll('[data-map-choice]')){
        button.setAttribute('aria-pressed',String(button.dataset.mapChoice===sceneChoice));
        button.onclick=()=>pickScene(button.dataset.mapChoice);
      }
      if(mode==='free'||mode==='overview')$('reset-game').textContent='复位视角';
      $('demo-menu').onclick=()=>beginDemo();
      $('resume').onclick=()=>dialog.close();$('guide-menu').onclick=()=>showModal('help');$('vehicle-menu').onclick=()=>showModal('vehicle');$('speed-menu').onclick=()=>showModal('speed');$('reset-game').onclick=()=>{engine.reset();dialog.close();};$('home').onclick=home;
      for(const b of body.querySelectorAll('[data-quality]')){
        b.setAttribute('aria-pressed',String(quality===b.dataset.quality));
        b.onclick=()=>{
          quality=b.dataset.quality;
          engine.setQuality(quality);
          try{localStorage.setItem('wildtrail-visual-quality',quality);}catch{}
          for(const btn of body.querySelectorAll('[data-quality]'))btn.setAttribute('aria-pressed',String(btn===b));
        };
      }
    }else if(kind==='display'){
      body.innerHTML='<p class="modal-note">在 iPhone 的 Safari 中，打开网页版后点「分享」→「添加到主屏幕」。从主屏幕启动《野境骑行》，关闭竖屏锁定后横放手机即可游玩。也可以直接横放手机，在当前浏览器标签页游玩。</p><button class="primary" id="display-done">返回游戏</button>';
      $('display-done').onclick=()=>dialog.close();
    }else if(kind==='vehicle'){
      const details={classic:'复古油箱 · 钢丝轮辋',modern:'运动整流罩 · 更快加速',bicycle:'三角车架 · 脚踏驱动',electric:'低踏板 · 电动通勤'};
      body.innerHTML='<div class="vehicle-choices">'+Object.entries(window.VehicleOptions).map(([id,spec])=>
        '<button type="button" class="vehicle-choice" data-vehicle-choice="'+id+'"><strong>'+spec.label+'</strong><span>'+details[id]+'</span></button>'
      ).join('')+'</div>';
      for(const button of body.querySelectorAll('[data-vehicle-choice]')){
        button.setAttribute('aria-pressed',String(button.dataset.vehicleChoice===vehicleChoice));
        button.onclick=()=>{
          vehicleChoice=button.dataset.vehicleChoice;
          engine.setVehicle(vehicleChoice);
          selectMaximum(maximum);
          try{localStorage.setItem('wildtrail-vehicle',vehicleChoice);}catch{}
          applyMode('bike');
          dialog.close();
        };
      }
    }else if(kind==='speed'){
      body.innerHTML='<div class="limit-box"><label for="limit-number">最高时速（km/h）</label><input id="limit-number" type="number" inputmode="decimal" min="1" step="any" required><p class="trail-help">可直接输入高于 300 的时速。滑杆用于快速调节 1 至 300 km/h。</p><input class="range" id="limit-range" type="range" min="1" max="300" step="1" aria-label="快速调节时速"><div class="limit-scale"><span>1 km/h</span><span>300 km/h</span></div></div><button class="primary" id="limit-apply">完成</button>';
      const slider=$('limit-range'), number=$('limit-number');
      const actor=mode==='boat'?'boat':'bike';
      number.value=String(actor==='boat'?boatMaximum:maximum);
      slider.value=number.value;
      slider.oninput=()=>{selectMaximum(slider.value,actor);number.value=slider.value;};
      number.oninput=()=>{number.setCustomValidity('');slider.value=number.value;};
      const apply=()=>{
        if(!number.reportValidity())return;
        if(selectMaximum(number.value,actor))dialog.close();
        else{number.setCustomValidity('请输入有效的时速。');number.reportValidity();}
      };
      $('limit-apply').onclick=apply;
      number.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();apply();}});
    }else{
      body.innerHTML='<p class="modal-note" id="error-msg"></p><button class="primary" id="retry">重新载入</button>';
      $('error-msg').textContent=/webgl|context/i.test(error?.message||'')?'请在支持 WebGL 的浏览器中打开，并在浏览器设置中启用图形加速后重试。':(error?.message||'请重新载入场景。');
      $('retry').onclick=()=>{dialog.close();quality='low';begin();};
    }
    if(!already)dialog.showModal();
    if(kind==='map'){drawMaps();requestAnimationFrame(drawMaps);}
    $('close').focus({preventScroll:true});
  }
  dialog.addEventListener('close',()=>{if(dialog.open)return;currentModal='';if(resumeOnClose&&playing&&(!demoActive||!demoPaused))resumeRide();resumeOnClose=false;audioMode();if(playing)document.activeElement?.blur();});
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  $('close').onclick=()=>dialog.close();$('help').onclick=()=>showModal('help');$('pause').onclick=()=>showModal('pause');$('map-btn').onclick=()=>showModal('map');$('start').onclick=()=>begin();$('camera').onclick=cycleCamera;
  $('speed-limit').onclick=()=>showModal('speed');
  const joystick=$('joystick');
  let stickPointer=null;
  function releaseStick(){
    stickPointer=null;
    joystick.style.setProperty('--stick-x','0px');
    joystick.style.setProperty('--stick-y','0px');
    engine?.setJoystick(0,0);
  }
  function moveStick(event){
    const frame=joystick.getBoundingClientRect(), range=frame.width*.36;
    const dx=event.clientX-(frame.left+frame.width/2),dy=event.clientY-(frame.top+frame.height/2);
    const length=Math.hypot(dx,dy);
    const ratio=Math.min(1,range/Math.max(1,length));
    joystick.style.setProperty('--stick-x',dx*ratio+'px');
    joystick.style.setProperty('--stick-y',dy*ratio+'px');
    const response=Math.max(0,(Math.min(1,length/range)-.14)/.86)/Math.max(1,length);
    engine?.setJoystick(dx*response,-dy*response);
  }
  const touchDeck=document.querySelector('.touch-controls');
  const activeButtons=new Map();
  function pressButton(button,id){
    const key=button.dataset.drive;
    const direction=mode==='free'&&key==='left'?'strafeLeft':mode==='free'&&key==='right'?'strafeRight':key;
    activeButtons.set(id,{button,direction});
    engine?.setControl(direction,true);
    button.classList.add('pressed');
  }
  function releaseButton(id){
    const held=activeButtons.get(id);
    if(!held)return;
    activeButtons.delete(id);
    const remaining=[...activeButtons.values()];
    if(!remaining.some(item=>item.direction===held.direction))engine?.setControl(held.direction,false);
    if(!remaining.some(item=>item.button===held.button))held.button.classList.remove('pressed');
  }
  function clearTouchInput(){
    for(const id of activeButtons.keys())releaseButton(id);
    releaseStick();
  }
  function hasControl(id){return stickPointer===id||activeButtons.has(id);}
  // Cancel Safari's native long-press at the touch event itself. Modern iOS
  // can deliver pointer events before the default touch gesture is settled.
  touchDeck.addEventListener('touchstart',event=>{
    if(!playing||dialog.open)return;
    let tracked=false;
    for(const touch of Array.from(event.changedTouches)){
      const control=touch.target.closest?.('[data-drive],#joystick');
      if(!control)continue;
      tracked=true;
      const id='touch:'+touch.identifier;
      if(control===joystick){
        if(stickPointer===null){stickPointer=id;moveStick(touch);}
      }else pressButton(control,id);
    }
    if(tracked&&event.cancelable)event.preventDefault();
  },{capture:true,passive:false});
  touchDeck.addEventListener('touchmove',event=>{
    for(const touch of Array.from(event.changedTouches)){
      const id='touch:'+touch.identifier;
      if(!hasControl(id))continue;
      if(event.cancelable)event.preventDefault();
      if(id===stickPointer)moveStick(touch);
    }
  },{capture:true,passive:false});
  for(const name of ['touchend','touchcancel'])touchDeck.addEventListener(name,event=>{
    for(const touch of Array.from(event.changedTouches)){
      const id='touch:'+touch.identifier;
      if(!hasControl(id))continue;
      if(event.cancelable)event.preventDefault();
      if(id===stickPointer)releaseStick();
      else releaseButton(id);
    }
  },{capture:true,passive:false});
  for(const control of [joystick,...touchDeck.querySelectorAll('[data-drive]')]){
    control.addEventListener('pointerdown',event=>{
      if(event.pointerType==='touch'||event.button!==0||!playing||dialog.open)return;
      event.preventDefault();
      const id=event.pointerId;
      if(control===joystick){
        if(stickPointer!==null)return;
        stickPointer=id;moveStick(event);
      }else pressButton(control,id);
      control.setPointerCapture(id);
    });
    if(control===joystick)control.addEventListener('pointermove',event=>{
      if(stickPointer===event.pointerId)moveStick(event);
    });
    for(const name of ['pointerup','pointercancel','lostpointercapture'])control.addEventListener(name,event=>{
      if(stickPointer===event.pointerId)releaseStick();
      else releaseButton(event.pointerId);
    });
  }
  function suppressGameSelection(event){
    if(playing&&!dialog.open&&event.target.closest('#app')&&!event.target.closest('input,textarea,select,audio,[contenteditable]'))event.preventDefault();
  }
  for(const name of ['selectstart','contextmenu','dragstart'])document.addEventListener(name,suppressGameSelection,true);
  document.addEventListener('selectionchange',()=>{
    if(!playing||dialog.open)return;
    const selection=window.getSelection();
    const anchor=selection?.anchorNode?.parentElement;
    if(!selection?.isCollapsed&&anchor?.closest('#app')&&!anchor.closest('input,textarea,select,[contenteditable]'))selection.removeAllRanges();
  });
  window.addEventListener('blur',clearTouchInput);
  window.wildtrailBack=()=>{
    if(loading)return true;
    if(dialog.open){dialog.close();return true;}
    if(!musicPanel.hidden){toggleMusic(false);return true;}
    if(demoActive){exitDemo();return true;}
    if(teleportArmed){armTeleport(false);return true;}
    if(playing){showModal('pause');return true;}
    return false;
  };
  document.addEventListener('keydown',e=>{
    if(e.repeat||e.altKey||e.metaKey||e.ctrlKey||loading)return;
    if(e.target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName||''))return;
    if(demoActive){
      if(e.code==='Escape'){e.preventDefault();exitDemo();}
      return;
    }
    if(e.code==='KeyR'&&playing&&!dialog.open){e.preventDefault();toggleAutoForward();}
    if(e.code==='KeyM'){e.preventDefault();if(currentModal==='map')dialog.close();else if(!dialog.open)showModal('map');}
    if(dialog.open)return;
    if(e.code==='Escape'&&modeToggle.getAttribute('aria-expanded')==='true'){
      e.preventDefault();setModeMenu(false);modeToggle.focus();return;
    }
    if(e.code==='Escape'&&playing){e.preventDefault();showModal('pause');}
    if(e.code==='KeyC'&&playing)cycleCamera();
    if(e.code==='KeyT'&&playing){e.preventDefault();$('teleport').click();}
    if(playing&&modeKeys[e.code]){e.preventDefault();applyMode(modeKeys[e.code]);}
    if(e.code==='Enter'&&!playing && (e.target===document.body||e.target===$('start'))){e.preventDefault();begin();}
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      setModeMenu(false);
      suspendAudio();
      if(demoActive)setDemoPaused(true);
      else if(playing&&!dialog.open)showModal('pause');
    }
    audioMode();
  });
  window.addEventListener('resize',()=>{
    clearTouchInput();
    drawMaps();
  });
  drawMaps();
})();
