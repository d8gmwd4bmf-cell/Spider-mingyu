/* ============================================================
   SPIDER-MAN: 민규의 구출 작전 — game.js
   60fps 2D side-scrolling run-and-gun engine (touch only)
   ============================================================ */
(function () {
  'use strict';

  var DATA = window.DATA, SPR = window.SPR, SFX = window.SFX, Cut = window.Cutscenes;
  var VH = 270, GY = 224;

  var canvas, ctx, els = {};
  var cw = 0, ch = 0, dpr = 1, scale = 1, VW = 584;

  /* ---------------- INPUT (pure touch) ---------------- */
  var Input = {
    moveX: 0, moveY: 0, aimUp: false,
    shoot: false, jumpHeld: false, jumpBuf: 0, meleeReq: false, ultReq: false
  };

  /* ---------------- SESSION STATE ---------------- */
  var S = {
    mode: 'title', // title | cutscene | playing | paused | clue | gameover | ending
    stageIndex: 0, score: 0, lives: 3, hp: 100, maxHp: 100, gauge: 0,
    rescued: [false, false, false, false, false, false, false, false]
  };

  var W = null; // world runtime
  var titleT = 0;
  var lastTs = 0, accum = 0;
  var toastTimer = null, bannerTimer = null, lifeToastTimer = null;

  /* ---------------- helpers ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function hypot(x, y) { return Math.sqrt(x * x + y * y); }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  // stats (no permanent upgrades — basic web attack can be buffed for 3s by the power item)
  var WEB_BASE_DMG = 5, WEB_BASE_INTERVAL = 9; // fire rate x3/4: 7 -> 9 frames
  var WEB_BUFF_TIME = 3.0, WEB_BUFF_DMG = 10, WEB_BUFF_INTERVAL = 5; // buffed fire rate x3/4: 4 -> 5 frames
  function webDmg(buffed) { return buffed ? WEB_BUFF_DMG : WEB_BASE_DMG; }
  function webInterval(buffed) { return buffed ? WEB_BUFF_INTERVAL : WEB_BASE_INTERVAL; }
  function legDmg() { return 14; }
  function legRange() { return 36; }
  function ultDmg() { return 60; }
  function rescuedCount() { var n = 0; for (var i = 0; i < 8; i++) if (S.rescued[i]) n++; return n; }

  /* ============================================================
     INIT
     ============================================================ */
  function init() {
    canvas = document.getElementById('gameCanvas');
    ctx = canvas.getContext('2d');

    var ids = ['titleScreen', 'btnStart', 'btnStartSkip', 'hud', 'touchLayer', 'hudRescue', 'hudScore',
      'hudHpFill', 'hudHpText', 'hudLives', 'hudBuff', 'hudBuffTime', 'hudBuffFill',
      'hudStageName', 'hudProgressFill', 'hudBoss', 'hudBossName', 'hudBossFill', 'hudBossPhase',
      'btnPause', 'btnMute', 'stageBanner', 'sbStage', 'sbTitle', 'sbSub', 'warnBanner',
      'rescueToast', 'rtPortrait', 'rtName', 'rtLine', 'rtCount', 'lifeToast',
      'clueModal', 'clueSpeaker', 'clueText', 'btnClueNext',
      'pauseScreen', 'btnResume', 'btnRestartStage', 'btnRestartAll', 'btnPauseMute',
      'gameoverScreen', 'goScore', 'goRescue', 'btnRetry', 'btnGameOverTitle',
      'rotateHint', 'btnRotateDismiss', 'joyZone', 'joyBase', 'joyKnob',
      'btnJump', 'btnShoot', 'btnMelee', 'btnUlt'];
    ids.forEach(function (id) { els[id] = document.getElementById(id); });

    Cut.init();
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
    updateRotateHint();

    bindTouch();
    bindUI();

    // start loop
    requestAnimationFrame(loop);
    showTitle();
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = Math.floor(window.innerWidth * dpr);
    ch = Math.floor(window.innerHeight * dpr);
    canvas.width = cw; canvas.height = ch;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    scale = ch / VH;
    VW = cw / scale;
    ctx.imageSmoothingEnabled = false;
    updateRotateHint();
  }

  var rotateDismissed = false;
  function updateRotateHint() {
    if (!els.rotateHint) return;
    var portrait = window.innerHeight > window.innerWidth * 1.05;
    if (portrait && !rotateDismissed) els.rotateHint.classList.remove('hidden');
    else els.rotateHint.classList.add('hidden');
  }

  /* ============================================================
     UI BINDINGS
     ============================================================ */
  function bindUI() {
    els.btnStart.addEventListener('click', function (e) {
      e.preventDefault(); SFX.unlock(); SFX.play('select');
      startOpening();
    });
    els.btnStartSkip.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation(); SFX.unlock(); SFX.play('select');
      beginRun();
    });
    els.btnPause.addEventListener('click', function (e) { e.preventDefault(); SFX.unlock(); togglePause(true); });
    els.btnMute.addEventListener('click', function (e) { e.preventDefault(); toggleMute(); });
    els.btnPauseMute.addEventListener('click', function (e) { e.preventDefault(); toggleMute(); });
    els.btnResume.addEventListener('click', function (e) { e.preventDefault(); SFX.play('select'); togglePause(false); });
    els.btnRestartStage.addEventListener('click', function (e) {
      e.preventDefault(); SFX.play('select');
      els.pauseScreen.classList.add('hidden');
      restartStage();
    });
    els.btnRestartAll.addEventListener('click', function (e) {
      e.preventDefault(); SFX.play('select');
      els.pauseScreen.classList.add('hidden');
      showTitle();
    });
    els.btnClueNext.addEventListener('click', function (e) {
      e.preventDefault(); SFX.play('select');
      els.clueModal.classList.add('hidden');
      hideBuffHud();
      loadStage(Math.min(3, S.stageIndex + 1));
    });
    els.btnRetry.addEventListener('click', function (e) {
      e.preventDefault(); SFX.play('select');
      els.gameoverScreen.classList.add('hidden');
      retryStage();
    });
    els.btnGameOverTitle.addEventListener('click', function (e) {
      e.preventDefault(); SFX.play('select');
      els.gameoverScreen.classList.add('hidden');
      showTitle();
    });
    els.btnRotateDismiss.addEventListener('click', function (e) {
      e.preventDefault(); rotateDismissed = true; updateRotateHint();
    });
  }

  function toggleMute() {
    var m = SFX.toggleMute();
    els.btnMute.textContent = m ? '🔇' : '🔊';
    els.btnPauseMute.textContent = m ? '소리 켜기 🔇' : '소리 끄기 🔊';
    SFX.play('select');
  }

  /* ---------------- touch controls ---------------- */
  function bindTouch() {
    // --- joystick ---
    var zone = els.joyZone, base = els.joyBase, knob = els.joyKnob;
    var joyId = null, jcx = 0, jcy = 0, maxR = 42;

    function setKnob(dx, dy) { knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)'; }
    function updateJoy(cx, cy) {
      var dx = cx - jcx, dy = cy - jcy;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      var cl = Math.min(d, maxR);
      var nx = dx / d, ny = dy / d;
      setKnob(nx * cl, ny * cl);
      Input.moveX = (cl / maxR) * nx;
      Input.moveY = (cl / maxR) * ny;
      Input.aimUp = Input.moveY < -0.42;
    }
    zone.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      SFX.unlock();
      if (S.mode !== 'playing') return;
      if (joyId !== null) return;
      joyId = e.pointerId;
      try { zone.setPointerCapture(e.pointerId); } catch (err) {}
      var rect = zone.getBoundingClientRect();
      maxR = Math.min(54, Math.max(34, rect.height * 0.15));
      jcx = Math.max(rect.left + maxR + 8, Math.min(rect.right - maxR - 4, e.clientX));
      jcy = Math.max(rect.top + maxR + 8, Math.min(rect.bottom - maxR - 8, e.clientY));
      base.style.left = (jcx - rect.left) + 'px';
      base.style.top = (jcy - rect.top) + 'px';
      base.classList.add('active');
      zone.classList.add('active');
      updateJoy(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', function (e) {
      if (e.pointerId !== joyId) return;
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });
    function endJoy(e) {
      if (e.pointerId !== joyId) return;
      joyId = null;
      Input.moveX = 0; Input.moveY = 0; Input.aimUp = false;
      base.classList.remove('active');
      zone.classList.remove('active');
      setKnob(0, 0);
    }
    zone.addEventListener('pointerup', endJoy);
    zone.addEventListener('pointercancel', endJoy);
    zone.addEventListener('lostpointercapture', endJoy);

    // --- action buttons ---
    function bindBtn(el, onDown, onUp) {
      var pid = null;
      el.addEventListener('pointerdown', function (e) {
        e.preventDefault(); e.stopPropagation();
        SFX.unlock();
        if (S.mode !== 'playing') return;
        if (pid !== null) return;
        pid = e.pointerId;
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
        el.classList.add('down');
        onDown();
      });
      function up(e) {
        if (pid === null || (e && e.pointerId !== undefined && e.pointerId !== pid)) return;
        pid = null;
        el.classList.remove('down');
        if (onUp) onUp();
      }
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
    }
    bindBtn(els.btnJump, function () { Input.jumpBuf = 8; Input.jumpHeld = true; }, function () { Input.jumpHeld = false; });
    bindBtn(els.btnShoot, function () { Input.shoot = true; }, function () { Input.shoot = false; });
    bindBtn(els.btnMelee, function () { Input.meleeReq = true; }, null);
    bindBtn(els.btnUlt, function () { Input.ultReq = true; }, null);
  }

  /* ============================================================
     FLOW / SCREENS
     ============================================================ */
  function setHudVisible(v) {
    els.hud.classList.toggle('hidden', !v);
    els.touchLayer.classList.toggle('hidden', !v);
  }

  function showTitle() {
    S.mode = 'title';
    W = null;
    setHudVisible(false);
    ['pauseScreen', 'gameoverScreen', 'clueModal', 'rescueToast', 'warnBanner', 'lifeToast'].forEach(function (k) {
      els[k].classList.add('hidden');
    });
    if (lifeToastTimer) { clearTimeout(lifeToastTimer); lifeToastTimer = null; }
    hideBuffHud();
    els.titleScreen.classList.remove('hidden');
    els.stageBanner.classList.add('hidden');
    SFX.music('title');
  }

  function startOpening() {
    els.titleScreen.classList.add('hidden');
    S.mode = 'cutscene';
    setHudVisible(false);
    Cut.playOpening(function (action) {
      if (action === 'start') beginRun();
      else showTitle();
    });
  }

  function beginRun() {
    els.titleScreen.classList.add('hidden');
    S.stageIndex = 0; S.score = 0; S.lives = 3;
    S.maxHp = 100; S.hp = 100; S.gauge = 0;
    for (var i = 0; i < 8; i++) S.rescued[i] = false;
    loadStage(0);
  }

  function restartStage() {
    // reset current stage's girlfriends, keep prior rescues
    S.rescued[S.stageIndex * 2] = false;
    S.rescued[S.stageIndex * 2 + 1] = false;
    S.lives = 3; S.hp = S.maxHp; S.gauge = 0;
    loadStage(S.stageIndex);
  }

  function retryStage() {
    // after game over: same as restartStage
    restartStage();
  }

  function loadStage(i) {
    var def = DATA.stages[i];
    S.stageIndex = i;
    S.ip = S.maxHp;
    S.hp = S.maxHp;
    var arenaStart = def.length - DATA.ARENA_W;
    W = {
      def: def, theme: def.theme, length: def.length, arenaStart: arenaStart,
      arenaLocked: false, powerDropped: false, camX: 0, shake: 0, flash: 0, frames: 0, time: 0,
      player: {
        x: 48, y: GY, prevY: GY, vx: 0, vy: 0, facing: 1, onGround: true, coyote: 0, airHops: 1,
        invuln: 0, zipCD: 0, zipTarget: null, zipTime: 0, zipHits: null, zipDX: 0,
        meleeCD: 0, meleeT: 0, combo: 0, hurtT: 0, dead: false, deadT: 0,
        fireCD: 0, shootT: 0, ultT: 0, animT: 0, jumping: false, webBuffTimer: 0
      },
      platforms: def.platforms.map(function (p) { return { x: p.x, y: p.y, w: p.w, conveyor: p.conveyor || 0 }; }),
      anchors: def.anchors.map(function (a) { return { x: a.x, y: a.y }; }),
      crates: def.crates.map(function (c) { return { x: c.x, y: GY, hp: 12, drop: c.drop, alive: true, flash: 0 }; }),
      barrels: def.barrels.map(function (b) { return { x: b.x, y: GY, alive: true, fuse: 0 }; }),
      cages: def.girls.map(function (g, gi) {
        var idx = i * 2 + gi;
        return { x: g.x, y: GY, hp: 30, maxHp: 30, idx: idx, locked: !!g.locked, rescued: S.rescued[idx], flash: 0 };
      }),
      spawns: def.spawns.slice().sort(function (a, b) { return a.x - b.x; }),
      spawnIdx: 0,
      enemies: [], shots: [], eprojs: [], beams: [], pickups: [], particles: [], texts: [], effects: [],
      boss: null, bossWarnT: 0, hitstop: 0, checkpointX: 48, clearTimer: -1, clearDone: false,
      nextId: 1
    };
    Input.moveX = 0; Input.moveY = 0; Input.aimUp = false; Input.shoot = false; Input.jumpBuf = 0;
    Input.meleeReq = false; Input.ultReq = false; Input.jumpHeld = false;
    accum = 0;

    S.mode = 'playing';
    setHudVisible(true);
    els.hudBoss.classList.add('hidden');
    els.warnBanner.classList.add('hidden');
    els.stageBanner.classList.add('hidden');
    els.pauseScreen.classList.add('hidden');
    els.clueModal.classList.add('hidden');
    els.gameoverScreen.classList.add('hidden');
    els.lifeToast.classList.add('hidden');
    if (lifeToastTimer) { clearTimeout(lifeToastTimer); lifeToastTimer = null; }
    hideBuffHud();

    // stage banner
    els.sbStage.textContent = def.name;
    els.sbTitle.textContent = def.title;
    els.sbSub.textContent = def.sub;
    els.stageBanner.classList.remove('hidden');
    els.stageBanner.classList.remove('anim');
    void els.stageBanner.offsetWidth;
    els.stageBanner.classList.add('anim');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { els.stageBanner.classList.add('hidden'); }, 2600);

    // BGM follows the stage THEME (stages 2 and 3 were swapped, music stays with its world)
    var THEME_TRACK = { city: 'stage1', factory: 'stage2', lab: 'stage3', fortress: 'stage4' };
    var track = THEME_TRACK[def.theme] || ['stage1', 'stage2', 'stage3', 'stage4'][i] || 'stage1';
    SFX.music(track);
    updateHud(true);
  }

  function startEnding() {
    S.mode = 'ending';
    setHudVisible(false);
    els.hudBoss.classList.add('hidden');
    SFX.stopMusic();
    Cut.playEnding(function (action) {
      if (action === 'replay') beginRun();
      else showTitle();
    });
  }

  function togglePause(force) {
    if (force === true && S.mode === 'playing') {
      S.mode = 'paused';
      els.pauseScreen.classList.remove('hidden');
      Input.moveX = 0; Input.moveY = 0; Input.shoot = false; Input.aimUp = false;
      Input.jumpHeld = false;
      els.btnPauseMute.textContent = SFX.isMuted() ? '소리 켜기 🔇' : '소리 끄기 🔊';
      SFX.play('select');
    } else if (force === false && S.mode === 'paused') {
      S.mode = 'playing';
      els.pauseScreen.classList.add('hidden');
    }
  }

  function gameOver() {
    S.mode = 'gameover';
    els.goScore.textContent = fmt(S.score);
    els.goRescue.textContent = rescuedCount() + ' / 8';
    els.gameoverScreen.classList.remove('hidden');
    els.touchLayer.classList.add('hidden');
    hideBuffHud();
    SFX.play('powerloss');
  }

  /* ============================================================
     CLUE MODAL (boss cleared -> clue -> next stage directly)
     ============================================================ */
  function showClue() {
    S.mode = 'clue';
    SFX.music('title');
    els.clueSpeaker.textContent = W.def.clue.speaker;
    els.clueSpeaker.setAttribute('data-sp', W.def.clue.speaker);
    els.clueText.textContent = W.def.clue.text;
    els.clueModal.classList.remove('hidden');
    hideBuffHud();
    SFX.play('powerup');
  }

  /* ============================================================
     HUD
     ============================================================ */
  var hudCache = {};
  var buffHudShown = false;
  function setText(el, key, val) {
    if (!el) return;
    if (hudCache[key] !== val) { hudCache[key] = val; el.textContent = val; }
  }

  function hideBuffHud() {
    buffHudShown = false;
    hudCache.buffT = null; hudCache.buffPct = null;
    if (els.hudBuff) els.hudBuff.classList.add('hidden');
  }

  function updateBuffHud() {
    if (!els.hudBuff) return;
    var t = (W && W.player) ? W.player.webBuffTimer : 0;
    if (t > 0) {
      if (!buffHudShown) { buffHudShown = true; els.hudBuff.classList.remove('hidden'); }
      var txt = (Math.ceil(t * 10) / 10).toFixed(1) + 's';
      if (hudCache.buffT !== txt) { hudCache.buffT = txt; els.hudBuffTime.textContent = txt; }
      var pct = Math.max(0, Math.min(100, t / WEB_BUFF_TIME * 100)).toFixed(1) + '%';
      if (hudCache.buffPct !== pct) { hudCache.buffPct = pct; els.hudBuffFill.style.width = pct; }
      var ending = t <= 1.0;
      if (hudCache.buffEnd !== ending) { hudCache.buffEnd = ending; els.hudBuff.classList.toggle('ending', ending); }
    } else if (buffHudShown) {
      hideBuffHud();
    }
  }

  function updateHud(full) {
    if (!els.hud) return;
    setText(els.hudRescue, 'rescue', rescuedCount() + ' / 8');
    setText(els.hudScore, 'score', fmt(S.score));
    var hpPct = Math.max(0, Math.min(100, S.hp / S.maxHp * 100));
    if (hudCache.hpPct !== hpPct) { hudCache.hpPct = hpPct; els.hudHpFill.style.width = hpPct + '%'; }
    setText(els.hudHpText, 'hpText', Math.max(0, Math.ceil(S.hp)) + '/' + S.maxHp);
    var lv = '';
    for (var i = 0; i < Math.max(0, S.lives); i++) lv += '<span class="life">♥</span>';
    if (hudCache.lives !== lv) { hudCache.lives = lv; els.hudLives.innerHTML = lv; }
    var manyLives = S.lives > 3;
    if (hudCache.livesMany !== manyLives) { hudCache.livesMany = manyLives; els.hudLives.classList.toggle('many', manyLives); }
    updateBuffHud();
    if (W) {
      setText(els.hudStageName, 'stage', W.def.name + ' · ' + W.def.title);
      // boss bar
      if (W.boss && !W.boss.dead) {
        els.hudBoss.classList.remove('hidden');
        setText(els.hudBossName, 'bossName', W.boss.def.name);
        var bp = Math.max(0, W.boss.hp / W.boss.maxHp * 100);
        els.hudBossFill.style.width = bp + '%';
        if (W.boss.id === 'solo') setText(els.hudBossPhase, 'bossPhase', 'PHASE ' + W.boss.phase + ' / 3');
        else setText(els.hudBossPhase, 'bossPhase', '');
      } else {
        if (!els.hudBoss.classList.contains('hidden')) els.hudBoss.classList.add('hidden');
      }
    }
    // ultimate button gauge
    var g = Math.min(100, S.gauge);
    if (els.btnUlt) {
      els.btnUlt.style.setProperty('--g', g.toFixed(0) + '%');
      els.btnUlt.classList.toggle('ready', g >= 100);
    }
  }

  function updateHudLive() {
    if (!W) return;
    var prog = Math.min(1, W.player.x / W.arenaStart) * 100;
    if (hudCache.prog !== prog.toFixed(1)) {
      hudCache.prog = prog.toFixed(1);
      els.hudProgressFill.style.width = prog.toFixed(1) + '%';
    }
    updateHud(false);
  }

  /* ============================================================
     FX HELPERS
     ============================================================ */
  function mkParticle(x, y, vx, vy, life, col, size, grav) {
    return { x: x, y: y, vx: vx, vy: vy, life: life, maxLife: life, col: col, size: size || 2, grav: grav || 0 };
  }
  function addExplosion(x, y, sc) {
    sc = sc || 1;
    var cols = ['#ffe14d', '#ff9a2e', '#ff5a4d', '#ffffff', '#ffb347'];
    var n = Math.floor(10 * sc) + 4;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = rnd(0.6, 2.6) * sc;
      W.particles.push(mkParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 0.4, Math.floor(rnd(14, 28)), cols[Math.floor(Math.random() * cols.length)], Math.floor(rnd(2, 4)), 0.05));
    }
    W.effects.push({ type: 'boom', x: x, y: y, t: 0, dur: 16, r: 12 * sc });
  }
  function addHitDust(x, y) {
    for (var i = 0; i < 3; i++) W.particles.push(mkParticle(x, y, rnd(-0.8, 0.8), rnd(-1.2, -0.3), 12, '#c8c8d8', 2, 0.06));
  }
  function addDebris(x, y) {
    for (var i = 0; i < 8; i++) W.particles.push(mkParticle(x, y, rnd(-2, 2), rnd(-2.6, -0.6), 22, i % 2 ? '#8b5a2b' : '#4de1ff', 3, 0.16));
  }
  function addText(x, y, text, col, size, life) {
    var lf = life || 44;
    W.texts.push({ x: x, y: y, text: String(text), col: col || '#fff', life: lf, maxLife: lf, size: size || 10 });
  }
  function addRing(x, y, col, r) {
    W.effects.push({ type: 'ring', x: x, y: y, t: 0, dur: 22, r: r || 40, col: col || '#4de1ff' });
  }

  /* ============================================================
     PLAYER ACTIONS
     ============================================================ */
  function heroBox(p) {
    return { x0: p.x - 6, x1: p.x + 6, y0: p.y - 22, y1: p.y };
  }

  function findZipTarget() {
    var p = W.player;
    var cx = p.x, cy = p.y - 12;
    var best = null, bestD = 1e9, i, d;
    for (i = 0; i < W.anchors.length; i++) {
      var a = W.anchors[i];
      d = hypot(a.x - cx, a.y - cy);
      if (d < 138 && d < bestD) { bestD = d; best = { x: a.x, y: a.y + 4 }; }
    }
    for (i = 0; i < W.enemies.length; i++) {
      var e = W.enemies[i];
      if (!e.alive) continue;
      d = hypot(e.x - cx, (e.y - e.h * 0.55) - cy);
      if (d < 112 && d < bestD) { bestD = d; best = { x: e.x, y: e.y - e.h * 0.55 }; }
    }
    if (W.boss && !W.boss.dead && W.boss.state !== 'hidden') {
      var b = W.boss;
      d = hypot(b.x - cx, (b.y - b.h * 0.5) - cy);
      if (d < 190 && d < bestD) { bestD = d; best = { x: b.x, y: b.y - b.h * 0.52 }; }
    }
    return best;
  }

  function startZip(tgt) {
    var p = W.player;
    p.state = 'zip';
    p.zipTarget = tgt;
    p.zipTime = 0;
    p.zipHits = {};
    p.invuln = Math.max(p.invuln, 28);
    p.jumping = false;
    SFX.play('swing');
  }

  // gentle aim assist: when not manually aiming up, tilt shots toward nearby targets within ~60 degrees
  function autoAim(dx, dy, ox, oy) {
    if (Input.aimUp) return [dx, dy];
    var best = null, bestD = 1e9;
    var base = Math.atan2(dy, dx);
    function consider(tx, ty) {
      var vx = tx - ox, vy = ty - oy;
      var d = Math.sqrt(vx * vx + vy * vy);
      if (d < 14 || d > 255) return;
      var ang = Math.atan2(vy, vx);
      var diff = ang - base;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (diff < -1.05 || diff > 1.05) return;
      if (d < bestD) { bestD = d; best = { x: vx / d, y: vy / d }; }
    }
    for (var i = 0; i < W.enemies.length; i++) {
      var e = W.enemies[i];
      if (e.alive) consider(e.x, e.y - e.h * 0.5);
    }
    if (W.boss && !W.boss.dead && W.boss.state !== 'hidden' && W.boss.state !== 'enter') {
      consider(W.boss.x, W.boss.y - W.boss.h * 0.55);
    }
    return best ? [best.x, best.y] : [dx, dy];
  }

  function fireWeb(buffed) {
    var p = W.player;
    var dx = p.facing, dy = 0;
    if (Input.aimUp) {
      if (Math.abs(Input.moveX) > 0.4) { dx = p.facing * 0.7071; dy = -0.7071; }
      else { dx = 0; dy = -1; }
    }
    var ox0 = p.x + (dx === 0 ? 0 : p.facing * 9), oy0 = p.y - 15 + (dy < 0 ? -2 : 0);
    var av = autoAim(dx, dy, ox0, oy0);
    dx = av[0]; dy = av[1];
    var ox = ox0, oy = oy0;
    var spd = 8.4;
    var angles = buffed ? [-0.17, 0, 0.17] : [0];
    var dmg = webDmg(buffed);
    for (var i = 0; i < angles.length; i++) {
      var ca = Math.cos(angles[i]), sa = Math.sin(angles[i]);
      var vx = (dx * ca - dy * sa) * spd, vy = (dx * sa + dy * ca) * spd;
      W.shots.push({ x: ox, y: oy, vx: vx, vy: vy, dmg: dmg, r: buffed ? 5 : 4, life: 72, buff: buffed });
    }
    p.shootT = 9;
    // muzzle spark
    if (buffed) {
      for (var k = 0; k < 3; k++) {
        W.particles.push(mkParticle(ox + dx * 3, oy + dy * 3, dx * rnd(0.2, 0.9) + rnd(-0.5, 0.5), dy * rnd(0.2, 0.9) + rnd(-0.6, 0.3), 10, k === 1 ? '#ffe27a' : '#7defff', 2, 0));
      }
    } else {
      W.particles.push(mkParticle(ox + dx * 3, oy + dy * 3, dx * 0.6, dy * 0.6 - 0.1, 8, '#c8f7ff', 2, 0));
    }
    SFX.play(buffed ? 'buffshot' : 'shoot');
  }

  function meleeStrike() {
    var p = W.player;
    var range = legRange();
    var x0 = p.facing > 0 ? p.x - 6 : p.x - range;
    var x1 = p.facing > 0 ? p.x + range : p.x + 6;
    var y0 = p.y - 36, y1 = p.y + 6;
    var dmg = legDmg();
    var any = false;
    // enemies
    for (var i = 0; i < W.enemies.length; i++) {
      var e = W.enemies[i];
      if (!e.alive) continue;
      if (e.x + e.w / 2 > x0 && e.x - e.w / 2 < x1 && e.y > y0 && e.y - e.h < y1) {
        if (hitEnemy(e, dmg, 4.2, true, false)) any = true;
      }
    }
    // boss
    if (W.boss && !W.boss.dead) {
      var b = W.boss;
      if (b.x + b.w * 0.45 > x0 && b.x - b.w * 0.45 < x1 && b.y > y0 && b.y - b.h < y1) {
        if (hitBoss(dmg)) any = true;
      }
    }
    // cages
    for (var c = 0; c < W.cages.length; c++) {
      var cg = W.cages[c];
      if (cg.rescued) continue;
      if (cg.x + 18 > x0 && cg.x - 18 < x1 && cg.y > y0 && cg.y - 42 < y1) { hitCage(cg, dmg); any = true; }
    }
    // crates
    for (var k = 0; k < W.crates.length; k++) {
      var cr = W.crates[k];
      if (cr.alive && cr.x + 11 > x0 && cr.x - 11 < x1 && cr.y > y0 && cr.y - 22 < y1) { hitCrate(cr, dmg); any = true; }
    }
    // barrels
    for (var m = 0; m < W.barrels.length; m++) {
      var br = W.barrels[m];
      if (br.alive && br.fuse <= 0 && br.x + 10 > x0 && br.x - 10 < x1 && br.y > y0 && br.y - 22 < y1) { br.fuse = 26; any = true; }
    }
    // deflect enemy projectiles in arc
    for (var j = W.eprojs.length - 1; j >= 0; j--) {
      var pr = W.eprojs[j];
      if (pr.x > x0 && pr.x < x1 && pr.y > y0 && pr.y < y1) {
        W.eprojs.splice(j, 1);
        W.particles.push(mkParticle(pr.x, pr.y, rnd(-1, 1), rnd(-1.4, -0.2), 14, '#ffe14d', 3, 0.05));
        any = true;
      }
    }
    if (any) W.hitstop = Math.max(W.hitstop, 3);
  }

  function activateUlt() {
    var p = W.player;
    S.gauge = 0;
    p.ultT = 26;
    p.invuln = Math.max(p.invuln, 72);
    W.hitstop = Math.max(W.hitstop, 6);
    W.shake = 10; W.flash = 0.75;
    W.effects.push({ type: 'ult', x: p.x, y: p.y - 12, t: 0, dur: 36 });
    SFX.play('ult');
    var R = 134;
    var dmg = ultDmg();
    for (var i = 0; i < W.enemies.length; i++) {
      var e = W.enemies[i];
      if (e.alive && hypot(e.x - p.x, (e.y - e.h / 2) - (p.y - 12)) < R) hitEnemy(e, dmg, 5, true, false);
    }
    if (W.boss && !W.boss.dead) hitBoss(dmg * 1.1);
    for (var c = 0; c < W.cages.length; c++) {
      var cg = W.cages[c];
      if (!cg.rescued && hypot(cg.x - p.x, (cg.y - 20) - (p.y - 12)) < R + 14) hitCage(cg, dmg);
    }
    for (var k = 0; k < W.crates.length; k++) {
      var cr = W.crates[k];
      if (cr.alive && hypot(cr.x - p.x, cr.y - 10 - (p.y - 12)) < R) hitCrate(cr, dmg);
    }
    for (var m = 0; m < W.barrels.length; m++) {
      var br = W.barrels[m];
      if (br.alive && br.fuse <= 0 && hypot(br.x - p.x, br.y - 10 - (p.y - 12)) < R) br.fuse = 20;
    }
    for (var j = W.eprojs.length - 1; j >= 0; j--) {
      var pr = W.eprojs[j];
      if (hypot(pr.x - p.x, pr.y - (p.y - 12)) < R) W.eprojs.splice(j, 1);
    }
    W.beams = W.beams.filter(function (bm) { return bm.id === 'boss' || bm.id === 'boss2' || bm.id === 'solo' || bm.id === 'solo2' ? false : true; });
    addRing(p.x, p.y - 12, '#4de1ff', R);
    addRing(p.x, p.y - 12, '#ff5a6e', R * 0.7);
    for (var q = 0; q < 24; q++) {
      var a = q / 24 * Math.PI * 2;
      W.particles.push(mkParticle(p.x, p.y - 12, Math.cos(a) * 3.6, Math.sin(a) * 3.6, 22, q % 2 ? '#4de1ff' : '#ffc83d', 3, 0));
    }
    updateHud(true);
  }

  /* ============================================================
     DAMAGE / KILL
     ============================================================ */
  function damagePlayer(dmg, dir) {
    var p = W.player;
    if (S.mode !== 'playing' || p.dead) return;
    if (p.invuln > 0 || p.state === 'zip' || p.ultT > 0) return;
    S.hp -= dmg;
    p.invuln = 74; p.hurtT = 16;
    p.vx = (dir || -p.facing) * 2.6; p.vy = -2.8; p.onGround = false; p.jumping = false;
    W.shake = Math.max(W.shake, 6); W.flash = Math.max(W.flash, 0.32);
    SFX.play('hurt');
    addText(p.x, p.y - 32, '-' + Math.round(dmg), '#ff5a6e');
    updateHud(true);
    if (S.hp <= 0) { S.hp = 0; playerDie(); }
  }

  function playerDie() {
    var p = W.player;
    if (p.dead) return;
    p.dead = true; p.deadT = 68;
    W.hitstop = Math.max(W.hitstop, 5);
    W.shake = 10;
    SFX.play('explode');
    addExplosion(p.x, p.y - 12, 1.3);
    S.lives--;
    updateHud(true);
  }

  function respawnPlayer() {
    var p = W.player;
    if (S.lives <= 0) { gameOver(); return; }
    p.dead = false; p.hurtT = 0; p.state = 'normal'; p.vy = 0; p.vx = 0;
    p.invuln = 120; p.onGround = true; p.jumping = false; p.airHops = 1;
    p.x = W.arenaLocked ? W.arenaStart + 60 : Math.max(48, Math.min(W.checkpointX, W.arenaStart - 20));
    p.y = GY; p.prevY = GY; p.facing = 1;
    p.zipTarget = null; p.zipCD = 0; p.meleeCD = 0; p.meleeT = 0; p.ultT = 0; p.webBuffTimer = 0;
    S.hp = S.maxHp;
    addRing(p.x, p.y - 12, '#4de1ff', 40);
    updateHud(true);
  }

  function hitEnemy(e, dmg, kb, isMelee, fromWeb) {
    if (!e.alive) return false;
    if (e.type === 'special' && e.fuse > 0) return false;
    var d = dmg;
    if (e.type === 'special' && fromWeb) d *= 0.5;
    if (e.type === 'brute' && fromWeb) d *= 0.85;
    e.hp -= d; e.flash = 7;
    if (kb) e.kb = kb * (e.type === 'brute' ? 0.22 : 1);
    S.gauge = Math.min(100, S.gauge + 1.1);
    addText(e.x + rnd(-5, 5), e.y - e.h - 4, Math.round(d), isMelee ? '#ffd23d' : '#c8f7ff');
    SFX.play('hit');
    if (e.hp <= 0) {
      if (e.type === 'special') {
        if (e.fuse <= 0) { e.fuse = 30; e.hp = 0; }
      } else {
        killEnemy(e);
      }
    }
    return true;
  }

  function killEnemy(e) {
    if (!e.alive) return;
    e.alive = false;
    S.score += e.def.score;
    addText(e.x, e.y - e.h - 8, '+' + e.def.score, '#ffd23d');
    addExplosion(e.x, e.y - e.h / 2, 0.8);
    SFX.play('explode');
    S.gauge = Math.min(100, S.gauge + 1.5);
    var roll = Math.random();
    if (roll < 0.08) spawnPickup('heart', e.x, e.y - 14);
    else if (roll < 0.17) spawnPickup('orb', e.x, e.y - 14);
    else if (roll < 0.26) spawnPickup('gem', e.x, e.y - 14);
    updateHud(true);
  }

  function explodeSpecial(e) {
    e.alive = false;
    addExplosion(e.x, e.y - 12, 1.3);
    addRing(e.x, e.y - 12, '#5df0e0', 46);
    SFX.play('explode');
    W.shake = Math.max(W.shake, 6);
    var p = W.player;
    if (hypot(p.x - e.x, (p.y - 10) - (e.y - 12)) < 46) damagePlayer(14, p.x < e.x ? -1 : 1);
    S.score += e.def.score;
    addText(e.x, e.y - e.h - 8, '+' + e.def.score, '#ffd23d');
    S.gauge = Math.min(100, S.gauge + 1.5);
    updateHud(true);
  }

  function hitBoss(dmg) {
    var b = W.boss;
    if (!b || b.dead || b.state === 'enter' || b.state === 'hidden' || b.invuln > 0) return false;
    var d = dmg;
    if (b.id === 'solo' && b.phase >= 3) d *= 1.4;
    if (b.id === 'crusher' && b.action === 'stun') d *= 1.35;
    b.hp -= d; b.flash = 5;
    S.gauge = Math.min(100, S.gauge + 0.8);
    addText(b.x + rnd(-12, 12), b.y - b.h - 6, Math.round(d), '#ffe08a');
    SFX.play('hit');
    if (b.id === 'solo') {
      var ratio = b.hp / b.maxHp;
      var np = ratio > 0.66 ? 1 : (ratio > 0.33 ? 2 : 3);
      if (np > b.phase && b.hp > 0) {
        b.phase = np; b.invuln = 46;
        W.shake = 9; W.flash = 0.6; W.hitstop = Math.max(W.hitstop, 5);
        addExplosion(b.x, b.y - 50, 1.5);
        SFX.play('boom');
        addText(b.x, b.y - b.h - 22, 'PHASE ' + np + '!', '#ff7ad9');
        b.action = 'idle'; b.actionT = 0; b.cd = 55;
      }
    }
    if (b.hp <= 0) { b.hp = 0; killBoss(); }
    updateHud(true);
    return true;
  }

  function killBoss() {
    var b = W.boss;
    if (b.dead) return;
    b.dead = true; b.deadT = 0; b.hp = 0;
    S.score += b.def.score;
    addText(b.x, b.y - b.h - 10, '+' + b.def.score, '#ffd23d');
    W.hitstop = Math.max(W.hitstop, 8);
    W.shake = 12; W.flash = 0.9;
    SFX.play('boom');
    W.eprojs.length = 0;
    W.beams.length = 0;
    // clear remaining minions
    for (var i = 0; i < W.enemies.length; i++) {
      var e = W.enemies[i];
      if (e.alive) { e.alive = false; addExplosion(e.x, e.y - 10, 0.8); }
    }
    updateHud(true);
  }

  // Boss clear reward: +1 life heart for the rest of the run. There is no upper
  // cap in code (natural max is 7 = 3 starting lives + 1 per each of the 4 boss
  // clears); the HUD switches to a compact heart row via #hudLives.many above 3.
  // The big floating text is shown on every stage; the DOM toast is skipped on
  // the final stage where the rescue toast already occupies the same spot.
  function grantBossClearLife(showToast) {
    S.lives++;
    var p = W.player;
    var fx = clamp(p.x, W.camX + 90, W.camX + VW - 90);
    var fy = clamp(p.y - 46, 110, 190);
    addText(fx, fy, '보스 클리어! ♥ +1', '#ff7ab8', 18, 110);
    for (var i = 0; i < 18; i++) {
      var a = i / 18 * Math.PI * 2 + rnd(-0.2, 0.2);
      W.particles.push(mkParticle(fx, fy + 26, Math.cos(a) * rnd(1.2, 2.6), Math.sin(a) * rnd(1.2, 2.6) - 0.9, 36, i % 2 ? '#ff4fa3' : '#ffd1e8', 3, 0.05));
    }
    addRing(fx, fy + 26, '#ff4fa3', 56);
    SFX.play('lifeup');
    if (showToast) showLifeToast();
    updateHud(true);
  }

  function showLifeToast() {
    if (!els.lifeToast) return;
    els.lifeToast.classList.remove('hidden');
    els.lifeToast.classList.remove('pop');
    void els.lifeToast.offsetWidth;
    els.lifeToast.classList.add('pop');
    if (lifeToastTimer) clearTimeout(lifeToastTimer);
    lifeToastTimer = setTimeout(function () { els.lifeToast.classList.add('hidden'); lifeToastTimer = null; }, 1900);
  }

  function onBossDefeated() {
    var st = S.stageIndex;
    grantBossClearLife(st !== 3);
    if (st === 3) {
      // guarantee 8/8: force rescue any remaining girlfriends
      var remaining = [];
      for (var i = 0; i < 8; i++) if (!S.rescued[i]) remaining.push(i);
      for (var c = 0; c < W.cages.length; c++) {
        var cg = W.cages[c];
        if (!cg.rescued) { cg.locked = false; cg.hp = 0; cg.rescued = true; }
      }
      for (var k = 0; k < remaining.length; k++) {
        doRescue(remaining[k], k === remaining.length - 1);
      }
      addRing(W.length - 60, GY - 24, '#ff4fa3', 80);
      W.clearTimer = 170;
    } else {
      W.clearTimer = 70;
    }
  }

  /* ---------------- rescue ---------------- */
  function hitCage(c, dmg) {
    if (c.rescued) return;
    c.flash = 6;
    if (c.locked) {
      if (c.flash === 6) addText(c.x, c.y - 52, '봉인!', '#ff7ad9');
      return;
    }
    c.hp -= dmg;
    W.particles.push(mkParticle(c.x + rnd(-10, 10), c.y - rnd(8, 32), rnd(-1, 1), rnd(-1.4, -0.2), 14, '#ffc83d', 2, 0.05));
    if (c.hp <= 0) {
      c.hp = 0; c.rescued = true;
      W.checkpointX = Math.max(W.checkpointX, Math.min(c.x, W.arenaStart - 30));
      doRescue(c.idx, true, c.x, c.y);
    }
  }

  function doRescue(idx, toast, fxX, fxY) {
    if (S.rescued[idx]) return;
    S.rescued[idx] = true;
    S.hp = Math.min(S.maxHp, S.hp + 30);
    S.gauge = Math.min(100, S.gauge + 30);
    S.score += 500;
    var x = fxX != null ? fxX : W.player.x;
    var y = fxY != null ? fxY : W.player.y;
    addText(x, y - 46, '+500', '#ffd23d');
    // heart burst
    for (var i = 0; i < 14; i++) {
      var a = i / 14 * Math.PI * 2 + rnd(-0.2, 0.2);
      W.particles.push(mkParticle(x, y - 24, Math.cos(a) * rnd(1.2, 2.6), Math.sin(a) * rnd(1.2, 2.6) - 0.6, 30, i % 2 ? '#ff4fa3' : '#ffd1e8', 3, 0.04));
    }
    addRing(x, y - 24, '#ff4fa3', 56);
    W.hitstop = Math.max(W.hitstop, 36);
    SFX.play('rescue');
    // sync cage
    if (W && W.cages) {
      for (var c = 0; c < W.cages.length; c++) if (W.cages[c].idx === idx) W.cages[c].rescued = true;
    }
    if (toast) showRescueToast(idx);
    updateHud(true);
  }

  function showRescueToast(idx) {
    var g = DATA.girlfriends[idx];
    els.rtName.textContent = g.name;
    els.rtLine.textContent = '"' + g.line + '"';
    els.rtCount.textContent = rescuedCount() + ' / 8';
    try {
      var pc = els.rtPortrait.getContext('2d');
      pc.imageSmoothingEnabled = false;
      pc.clearRect(0, 0, 64, 64);
      pc.drawImage(SPR.gf[idx], 0, 0, 24, 32, 8, 2, 48, 64);
    } catch (e) {}
    els.rescueToast.classList.remove('hidden');
    els.rescueToast.classList.remove('pop');
    void els.rescueToast.offsetWidth;
    els.rescueToast.classList.add('pop');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.rescueToast.classList.add('hidden'); }, 2100);
  }

  /* ---------------- crates / barrels / pickups ---------------- */
  function hitCrate(c, dmg) {
    if (!c.alive) return;
    c.hp -= dmg; c.flash = 5;
    if (c.hp <= 0) {
      c.alive = false;
      SFX.play('crate');
      addDebris(c.x, c.y - 10);
      S.score += 10;
      addText(c.x, c.y - 26, '+10', '#ffd23d');
      if (c.drop) {
        if (c.drop === 'power') { if (canDropPower()) spawnPickup('power', c.x, c.y - 14); }
        else spawnPickup(c.drop, c.x, c.y - 14);
      }
    }
  }

  function explodeBarrel(br) {
    if (!br.alive) return;
    br.alive = false;
    addExplosion(br.x, br.y - 10, 1.4);
    addRing(br.x, br.y - 10, '#ff9a2e', 50);
    SFX.play('explode');
    W.shake = Math.max(W.shake, 6);
    var R = 48;
    for (var i = 0; i < W.enemies.length; i++) {
      var e = W.enemies[i];
      if (e.alive && hypot(e.x - br.x, (e.y - e.h / 2) - (br.y - 10)) < R) hitEnemy(e, 40, 4, true, false);
    }
    if (W.boss && !W.boss.dead && Math.abs(W.boss.x - br.x) < 80 && W.boss.y - br.y < 90) hitBoss(40);
    for (var k = 0; k < W.crates.length; k++) {
      var c = W.crates[k];
      if (c.alive && hypot(c.x - br.x, (c.y - 10) - (br.y - 10)) < 38) hitCrate(c, 20);
    }
    for (var m = 0; m < W.barrels.length; m++) {
      var b2 = W.barrels[m];
      if (b2.alive && b2.fuse <= 0 && hypot(b2.x - br.x, b2.y - br.y) < 46) b2.fuse = 12;
    }
    for (var g = 0; g < W.cages.length; g++) {
      var cg = W.cages[g];
      if (!cg.rescued && hypot(cg.x - br.x, (cg.y - 20) - (br.y - 10)) < R) hitCage(cg, 22);
    }
    var p = W.player;
    if (hypot(p.x - br.x, (p.y - 10) - (br.y - 10)) < R - 8) damagePlayer(12, p.x < br.x ? -1 : 1);
  }

  function canDropPower() {
    return !!W && !W.powerDropped && !W.arenaLocked && !W.boss;
  }

  function spawnPickup(kind, x, y) {
    if (kind === 'power') W.powerDropped = true;
    W.pickups.push({ kind: kind, x: x, y: y, vy: -2.2, t: Math.random() * 6, life: 900 });
  }

  function collectPickup(pk) {
    var p = W.player;
    if (pk.kind === 'heart') {
      S.hp = Math.min(S.maxHp, S.hp + 25);
      addText(p.x, p.y - 34, '+25 HP', '#6bff9e');
      SFX.play('powerup');
    } else if (pk.kind === 'orb') {
      S.gauge = Math.min(100, S.gauge + 35);
      addText(p.x, p.y - 34, '+필살기', '#4de1ff');
      SFX.play('powerup');
    } else if (pk.kind === 'gem') {
      S.score += 300;
      addText(p.x, p.y - 34, '+300', '#ffd23d');
      SFX.play('powerup');
    } else if (pk.kind === 'power') {
      p.webBuffTimer = WEB_BUFF_TIME;
      addText(p.x, p.y - 40, '기본공격 강화! 3초', '#ffe27a');
      addRing(p.x, p.y - 12, '#ffe27a', 34);
      addRing(p.x, p.y - 12, '#4de1ff', 22);
      for (var bi = 0; bi < 12; bi++) {
        var ba = bi / 12 * Math.PI * 2;
        W.particles.push(mkParticle(p.x, p.y - 12, Math.cos(ba) * 1.8, Math.sin(ba) * 1.8 - 0.5, 20, bi % 2 ? '#ffe27a' : '#4de1ff', 2, 0));
      }
      SFX.play('buff');
    }
    addRing(pk.x, pk.y, '#c8f7ff', 20);
    updateHud(true);
  }

  /* ============================================================
     ENEMIES
     ============================================================ */
  function spawnEnemy(type, x, bossSummon, hpOverride) {
    var def = DATA.enemies[type];
    var hpMul = (W.def && W.def.enemyHpMul) || 1;
    var hp;
    if (hpOverride) {
      // explicit HP override (Stage 4 solo's special summons: 15 HP)
      hp = hpOverride;
    } else if (bossSummon || W.arenaLocked || (W.boss && !W.boss.dead)) {
      // boss-fight summons: half of the enemy's base HP (ignores stage enemyHpMul)
      hp = Math.round(def.hp * 0.5);
    } else {
      hp = def.hp * hpMul;
    }
    var e = {
      id: W.nextId++, type: type, def: def, x: x, y: GY, vx: 0, vy: 0,
      w: def.w, h: def.h, hp: hp, maxHp: hp,
      facing: -1, animT: Math.floor(Math.random() * 10), t: 0,
      state: 'wait', stateT: Math.floor(Math.random() * 30), flash: 0, alive: true,
      fuse: 0, kb: 0, cd: 40 + Math.floor(Math.random() * 60), telegraph: 0, open: 0
    };
    W.enemies.push(e);
    addRing(x, GY - 10, '#a35bff', 22);
    return e;
  }

  function updateEnemies() {
    var p = W.player;
    for (var i = W.enemies.length - 1; i >= 0; i--) {
      var e = W.enemies[i];
      if (!e.alive) { W.enemies.splice(i, 1); continue; }
      if (e.flash > 0) e.flash--;
      e.t++; e.animT++;
      if (e.x < W.camX - 280 && e.type !== 'spitter') { W.enemies.splice(i, 1); continue; }

      var dx = p.x - e.x;
      var dir = dx < 0 ? -1 : 1;

      if (e.type === 'grunt') {
        e.facing = dir;
        e.x += dir * e.def.speed + e.kb; e.kb *= 0.82;
        e.y = GY;
      } else if (e.type === 'dasher') {
        if (e.state === 'wait' || e.state === 'rest') {
          e.facing = dir;
          e.stateT++;
          if (e.stateT > (e.state === 'wait' ? 62 : 44)) { e.state = 'tele'; e.stateT = 0; }
        } else if (e.state === 'tele') {
          e.stateT++; e.telegraph = 1;
          if (e.stateT > 20) {
            e.state = 'dash'; e.stateT = 0; e.telegraph = 0;
            e.vx = dir * e.def.speed; e.facing = dir;
            SFX.play('slash');
          }
        } else if (e.state === 'dash') {
          e.x += e.vx; e.stateT++;
          if (e.stateT % 3 === 0) W.particles.push(mkParticle(e.x - dir * 9, e.y - 5, -dir * 0.5, -0.15, 10, '#ffb347', 2, 0));
          if (e.stateT > 46 || (Math.abs(dx) < 12 && e.stateT > 6)) { e.state = 'rest'; e.stateT = 0; e.vx = 0; }
        }
        e.kb *= 0.85;
        e.y = GY;
      } else if (e.type === 'spitter') {
        e.facing = dir;
        if (e.cd > 0) e.cd--;
        if (e.open > 0) e.open--;
        if (e.cd <= 0 && Math.abs(dx) < 235 && Math.abs(dx) > 26) {
          var sx = e.x + dir * 6, sy = e.y - 12;
          var tt = Math.max(16, Math.min(80, Math.abs(dx) / 2.4));
          var tvy = ((p.y - 12) - sy - 0.5 * 0.12 * tt * tt) / tt;
          W.eprojs.push({ type: 'acid', x: sx, y: sy, vx: dir * 2.4, vy: clamp(tvy, -4.6, -1.2), grav: 0.12, dmg: e.def.dmg, r: 3, life: 170 });
          e.cd = 122; e.open = 18;
          SFX.play('shoot');
        }
        e.x += e.kb; e.kb *= 0.8;
        e.y = GY;
      } else if (e.type === 'brute') {
        e.facing = dir;
        if (e.state === 'slamTele') {
          e.stateT++; e.telegraph = 1;
          e.x += e.kb; e.kb *= 0.8;
          if (e.stateT > 34) {
            e.state = 'walk'; e.stateT = 0; e.cd = 112; e.telegraph = 0;
            spawnShock(e.x - 18, GY, -2.7, 12);
            spawnShock(e.x + 18, GY, 2.7, 12);
            W.shake = Math.max(W.shake, 6);
            SFX.play('boom');
            addExplosion(e.x, GY - 8, 0.6);
          }
        } else {
          e.x += dir * e.def.speed + e.kb; e.kb *= 0.82;
          if (e.cd > 0) e.cd--;
          if (e.cd <= 0 && Math.abs(dx) < 58) { e.state = 'slamTele'; e.stateT = 0; e.cd = 999; }
        }
        e.y = GY;
      } else if (e.type === 'special') {
        if (e.fuse > 0) {
          e.fuse--;
          e.x += e.kb; e.kb *= 0.8;
          if (e.fuse <= 0) { explodeSpecial(e); W.enemies.splice(i, 1); continue; }
        } else {
          e.facing = dir;
          if (e.cd > 0) e.cd--;
          if (e.cd <= 0 && Math.abs(dx) > 66) {
            var oldX = e.x, oldY = e.y - 12;
            var side = Math.random() < 0.5 ? -1 : 1;
            var minX = Math.max(W.camX + 24, W.arenaLocked ? W.arenaStart + 24 : 24);
            var maxX = Math.min(W.camX + VW - 24, W.length - 24);
            e.x = clamp(p.x + side * rnd(72, 104), minX, maxX);
            e.cd = 150;
            addRing(oldX, oldY, '#5df0e0', 24);
            addRing(e.x, e.y - 12, '#5df0e0', 24);
            SFX.play('swing');
          }
          e.x += dir * e.def.speed + e.kb; e.kb *= 0.82;
        }
        e.y = GY - 2 - Math.sin(e.t * 0.08) * 1.5;
      }

      // keep enemies inside world bounds
      e.x = clamp(e.x, 14, W.length - 14);

      // contact damage
      if (!p.dead) {
        var px0 = p.x - 6, px1 = p.x + 6, py0 = p.y - 22, py1 = p.y;
        var ex0 = e.x - e.w / 2, ex1 = e.x + e.w / 2, ey0 = e.y - e.h, ey1 = e.y;
        if (px1 > ex0 && px0 < ex1 && py1 > ey0 && py0 < ey1) {
          if (p.invuln <= 0 && p.state !== 'zip' && p.ultT <= 0) damagePlayer(e.def.dmg, e.x < p.x ? 1 : -1);
        }
      }
    }
  }

  function spawnShock(x, y, vx, dmg) {
    W.eprojs.push({ type: 'shockwave', x: x, y: y - 6, vx: vx, vy: 0, w: 16, h: 14, dmg: dmg, r: 8, life: 150 });
  }

  function countMinions() {
    var n = 0;
    for (var i = 0; i < W.enemies.length; i++) if (W.enemies[i].alive) n++;
    return n;
  }

  /* ============================================================
     BOSSES
     ============================================================ */
  /* ============================================================
     ARENA VIEW (visible play field when the boss arena is locked)
     Camera locks at min(arenaStart, length - VW); on phone screens
     (VW < 640) the right part of the 640-wide arena is off-screen,
     so in-arena entities must use this visible range, not W.length.
     ============================================================ */
  function arenaView() {
    var maxCam = Math.max(0, W.length - VW);
    var lockCam = clamp(Math.min(W.arenaStart, maxCam), 0, maxCam);
    var l = Math.max(W.arenaStart, lockCam);
    var r = Math.min(W.length, lockCam + VW);
    if (r - l < 40) r = l + 40;
    return { l: l, r: r };
  }

  function spawnBoss(defId) {
    var def = DATA.bosses[defId];
    var b = {
      id: defId, def: def, x: W.length - 40, y: GY, w: def.w, h: def.h,
      hp: def.hp, maxHp: def.hp, facing: -1, state: 'enter', t: 0,
      action: 'idle', actionT: 0, cd: 70, phase: 1, flash: 0, invuln: 0,
      telegraph: 0, vx: 0, vy: 0, grounded: true, dead: false, deadT: 0,
      cycle: 0, sub: 0, laserY: 0, aimX: 0, aimY: 0, homeY: 120,
      chargeDir: -1, hiddenT: 0, spawnSide: W.length - 120, animBaseX: W.length - 120,
      arrowXs: [],
      // cupid revamp: move-bag rotation (no back-to-back repeats) + dive/blink state
      moveBag: [], lastMove: null, diveSX: 0, diveSY: 0, diveDir: 1, fanAngles: []
    };
    W.boss = b;
    els.hudBoss.classList.remove('hidden');
    els.hudBossName.textContent = def.name;
    els.hudBossFill.style.width = '100%';
    els.hudBossPhase.textContent = defId === 'solo' ? 'PHASE 1 / 3' : '';
  }

  function startArena() {
    W.arenaLocked = true;
    // Prevent leftover stage mobs and their projectiles from following the player into the boss fight
    W.enemies.length = 0;
    W.eprojs.length = 0;
    W.spawnIdx = W.spawns.length;
    W.bossWarnT = 120;
    W.checkpointX = W.arenaStart + 60;
    els.warnBanner.classList.remove('hidden');
    els.warnBanner.classList.remove('blink');
    void els.warnBanner.offsetWidth;
    els.warnBanner.classList.add('blink');
    SFX.play('warning');
    SFX.music('boss');
    spawnBoss(W.def.boss);
  }

  function updateBoss() {
    var b = W.boss;
    if (!b) return;
    if (b.flash > 0) b.flash--;
    if (b.invuln > 0) b.invuln--;
    if (b.dead) {
      b.deadT++;
      if (b.deadT % 10 === 0 && b.deadT <= 110) {
        addExplosion(b.x + rnd(-38, 38), b.y - rnd(8, Math.min(70, b.h)), 1.1);
        SFX.play('explode');
        W.shake = Math.max(W.shake, 5);
      }
      if (b.deadT === 120) onBossDefeated();
      return;
    }
    if (b.state === 'enter') {
      b.t++;
      // slide in toward a spot that is inside the visible arena
      var avE = arenaView();
      var enterX = clamp(W.length - 132, avE.l + 110, avE.r - 110);
      b.x += (enterX - b.x) * 0.08;
      if (b.id === 'mecha') b.y = 152;
      else if (b.id === 'cupid') b.y = 126;
      else b.y = GY;
      if (b.t > 72) { b.state = 'fight'; b.cd = 60; b.actionT = 0; b.action = 'idle'; }
      return;
    }
    if (b.id === 'crusher') updateCrusher(b);
    else if (b.id === 'mecha') updateMecha(b);
    else if (b.id === 'cupid') updateCupid(b);
    else if (b.id === 'solo') updateSolo(b);
  }

  function bossContact(b, dmg) {
    var p = W.player;
    if (p.dead || p.invuln > 0 || p.state === 'zip' || p.ultT > 0) return;
    var hw = b.w * 0.36;
    var bx0 = b.x - hw, bx1 = b.x + hw, by0 = b.y - b.h * 0.82, by1 = b.y;
    if (p.x + 6 > bx0 && p.x - 6 < bx1 && p.y > by0 && p.y - 22 < by1) {
      damagePlayer(dmg, p.x < b.x ? -1 : 1);
    }
  }

  function updateCrusher(b) {
    var p = W.player;
    b.y = GY;
    if (b.phase === 1 && b.hp < b.maxHp * 0.5) {
      b.phase = 2; W.shake = 7; W.flash = 0.5; addExplosion(b.x, b.y - 30, 1.2);
      SFX.play('boom'); addText(b.x, b.y - b.h - 12, 'RAGE!', '#ff7a5e');
    }
    b.actionT++;
    if (b.action === 'idle') { b.action = 'walk'; b.actionT = 0; }
    if (b.action === 'walk') {
      b.facing = p.x < b.x ? -1 : 1;
      var avC = arenaView();
      b.x += b.facing * (b.phase === 2 ? 0.9 : 0.68);
      b.x = clamp(b.x, avC.l + 56, avC.r - 56);
      if (b.actionT > 68 || Math.abs(p.x - b.x) < 78) {
        var r = Math.random();
        var dist = Math.abs(p.x - b.x);
        if (dist > 150) startBossAction(b, 'throw');
        else if (dist < 90 && r < 0.62) startBossAction(b, 'slam');
        else startBossAction(b, 'chargeTele');
      }
    } else if (b.action === 'chargeTele') {
      b.telegraph = 10;
      if (b.actionT === 1) { b.chargeDir = p.x < b.x ? -1 : 1; SFX.play('warning'); }
      b.facing = b.chargeDir;
      if (b.actionT > (b.phase === 2 ? 26 : 36)) { b.action = 'charge'; b.actionT = 0; }
    } else if (b.action === 'charge') {
      b.x += b.chargeDir * (b.phase === 2 ? 3.9 : 3.2);
      if (b.actionT % 3 === 0) W.particles.push(mkParticle(b.x - b.chargeDir * 22, GY - 6, -b.chargeDir * 0.6, -0.4, 14, '#c99a8a', 3, 0));
      if (b.x <= W.arenaStart + 56 || b.x >= arenaView().r - 56) {
        b.x = clamp(b.x, W.arenaStart + 56, arenaView().r - 56);
        W.shake = Math.max(W.shake, 8); SFX.play('boom');
        addExplosion(b.x, GY - 20, 1.0);
        b.action = 'stun'; b.actionT = 0;
      } else if (b.actionT > 110) { b.action = 'stun'; b.actionT = 0; }
    } else if (b.action === 'stun') {
      b.telegraph = 0;
      if (b.actionT > (b.phase === 2 ? 44 : 60)) { b.action = 'idle'; b.cd = 15; b.actionT = 0; }
    } else if (b.action === 'slam') {
      if (b.actionT === 1) { b.vy = -7.4; b.grounded = false; }
      if (!b.grounded) {
        b.vy += 0.5; b.y += b.vy;
        if (b.y >= GY) {
          b.y = GY; b.vy = 0; b.grounded = true;
          W.shake = Math.max(W.shake, 9); SFX.play('boom');
          spawnShock(b.x - 22, GY, -2.9, 11);
          spawnShock(b.x + 22, GY, 2.9, 11);
          if (b.phase === 2) spawnShock(b.x, GY, b.facing * 3.5, 11);
          for (var i = 0; i < 10; i++) W.particles.push(mkParticle(b.x + rnd(-32, 32), GY - 4, rnd(-1, 1), rnd(-1.6, -0.2), 20, '#b89a8a', 3, 0.06));
          addExplosion(b.x, GY - 6, 0.8);
          b.action = 'idle'; b.actionT = 0;
        }
      }
    } else if (b.action === 'throw') {
      if (b.actionT < 26) b.telegraph = 6;
      if (b.actionT === 26) {
        b.telegraph = 0;
        for (var k = -1; k <= 1; k++) {
          W.eprojs.push({ type: 'boulder', x: b.x - 20, y: b.y - 54, vx: (p.x - b.x) / 62 + k * 0.75, vy: -4.6, grav: 0.18, dmg: 12, r: 6, life: 260 });
        }
        SFX.play('swing');
      }
      if (b.actionT > 56) { b.action = 'idle'; b.actionT = 0; }
    }
    if (b.action !== 'chargeTele' && b.action !== 'throw') b.telegraph = 0;
    bossContact(b, 12);
  }

  function startBossAction(b, name) { b.action = name; b.actionT = 0; }

  function updateMecha(b) {
    var p = W.player;
    b.t++;
    if (b.phase === 1 && b.hp < b.maxHp * 0.5) {
      b.phase = 2; W.shake = 7; W.flash = 0.5; addExplosion(b.x, b.y - 30, 1.2);
      SFX.play('boom'); addText(b.x, b.y - b.h - 12, 'OVERDRIVE!', '#ff4fa3');
    }
    b.facing = p.x < b.x ? -1 : 1;
    var avM = arenaView();
    var targetX = clamp(p.x + 96, avM.l + 130, avM.r - 110);
    b.x += (targetX - b.x) * 0.018;
    b.x = clamp(b.x, avM.l + 120, avM.r - 100);
    b.homeY = 110 + Math.sin(b.t * 0.035) * 14;
    b.y = b.homeY + 44;
    b.actionT++;
    if (b.action === 'idle' && b.actionT > 36) {
      b.cycle = (b.cycle + 1) % 4;
      var acts = ['missiles', 'laser', 'spawn', 'bombs'];
      var act = acts[b.cycle];
      if (act === 'spawn' && countMinions() >= 3) act = 'missiles';
      b.action = act; b.actionT = 0; b.sub = 0;
      if (act === 'laser') {
        b.laserY = clamp(p.y - 20, 62, GY - 26);
        b.telegraph = 45; SFX.play('warning');
      }
    }
    if (b.action === 'missiles') {
      if (b.actionT % 14 === 1 && b.sub < (b.phase === 2 ? 4 : 3)) {
        b.sub++;
        var sx = b.x, sy = b.y - 42;
        var ang = Math.atan2((p.y - 12) - sy, p.x - sx);
        W.eprojs.push({ type: 'heart', x: sx, y: sy, vx: Math.cos(ang) * 2.2, vy: Math.sin(ang) * 2.2, dmg: 9, r: 5, life: 240, homing: 0.026, spd: 2.2 });
        SFX.play('shoot');
      }
      if (b.actionT > 62) { b.action = 'idle'; b.actionT = 0; }
    } else if (b.action === 'laser') {
      if (b.actionT < 45) { b.telegraph = 45 - b.actionT; }
      else {
        b.telegraph = 0;
        if (b.actionT === 45) { SFX.play('ult'); W.shake = Math.max(W.shake, 4); }
        var active = b.actionT < 45 + 46;
        W.beams = W.beams.filter(function (bm) { return bm.id !== 'bmech' && bm.id !== 'bmech2'; });
        if (active) {
          var bx = W.arenaStart + 12, bw = b.x - 34 - bx;
          W.beams.push({ id: 'bmech', x: bx, y: b.laserY, w: bw, h: 11, t: b.actionT - 45 });
          if (p.y - 20 < b.laserY + 13 && p.y - 2 > b.laserY - 4) {
            if (p.invuln <= 0 && p.state !== 'zip' && p.ultT <= 0) damagePlayer(14, p.x < b.x ? -1 : 1);
          }
          if (b.phase === 2) {
            var ly2 = b.laserY > GY - 70 ? GY - 56 : GY - 42;
            W.beams.push({ id: 'bmech2', x: bx, y: ly2, w: bw, h: 11, t: b.actionT - 45 });
            if (p.y - 20 < ly2 + 13 && p.y - 2 > ly2 - 4) {
              if (p.invuln <= 0 && p.state !== 'zip' && p.ultT <= 0) damagePlayer(12, p.x < b.x ? -1 : 1);
            }
          }
        }
      }
      if (b.actionT > 45 + 52) {
        W.beams = W.beams.filter(function (bm) { return bm.id !== 'bmech' && bm.id !== 'bmech2'; });
        b.action = 'idle'; b.actionT = 0;
      }
    } else if (b.action === 'spawn') {
      if (b.actionT === 18) {
        spawnEnemy('grunt', clamp(b.x - 70, avM.l + 30, avM.r - 30), true);
        spawnEnemy('dasher', clamp(b.x + 20, avM.l + 30, avM.r - 30), true);
        addExplosion(b.x - 30, GY - 8, 0.7);
      }
      if (b.actionT > 42) { b.action = 'idle'; b.actionT = 0; }
    } else if (b.action === 'bombs') {
      if (b.actionT === 5 || b.actionT === 24 || b.actionT === 43) {
        var bx2 = clamp(p.x + rnd(-60, 60), avM.l + 30, Math.max(avM.l + 40, b.x - 40));
        W.eprojs.push({ type: 'bomb', x: bx2, y: 36, vx: 0, vy: 1.2, grav: 0.16, dmg: 12, r: 6, life: 220, explodeR: 34 });
      }
      if (b.actionT > 74) { b.action = 'idle'; b.actionT = 0; }
    }
    bossContact(b, 10);
  }

  function pointSegDist(px, py, x0, y0, x1, y1) {
    var dx = x1 - x0, dy = y1 - y0;
    var l2 = dx * dx + dy * dy;
    if (l2 === 0) return hypot(px - x0, py - y0);
    var t = clamp(((px - x0) * dx + (py - y0) * dy) / l2, 0, 1);
    return hypot(px - (x0 + t * dx), py - (y0 + t * dy));
  }

  /* ------------------------------------------------------------------
     CUPID-X (변이체 큐피드-X) — Stage 3 (비밀 연구소) boss
     All positions are clamped to the VISIBLE arena every tick and on
     every teleport / dive / hover calculation (arenaView()).
     4 telegraphed moves in a shuffled bag (never twice in a row):
       diveTele -> dive  : 급강하 돌진 (red aim line, low skim = punish window)
       fan               : 부채꼴 화살 세례 (5 arrows / 7 in phase 2)
       hearts            : 유도 하트 웨이브 (3 / 4 hearts, homes briefly then straightens)
       blink             : 순간이동 + 십자 탄막 (phase 2: Blink -> Dive combo)
     Phase 2 (<50% HP): faster tempo + golden/pink aura pulse.
     ------------------------------------------------------------------ */
  var CUPID_PAD = 68; // sprite half-width (44) + 24px safety margin from the screen edge
  function cupidXBounds() {
    var av = arenaView();
    var lo = av.l + CUPID_PAD, hi = av.r - CUPID_PAD;
    if (hi < lo) { var mid = (av.l + av.r) / 2; lo = hi = mid; }
    return [lo, hi];
  }

  function cupidNextMove(b) {
    if (!b.moveBag || !b.moveBag.length) {
      var pool = ['diveTele', 'fan', 'hearts', 'blink'];
      for (var i = pool.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
      b.moveBag = pool;
    }
    if (b.moveBag.length > 1 && b.moveBag[b.moveBag.length - 1] === b.lastMove) {
      var k = b.moveBag.length - 1;
      var tmp = b.moveBag[k]; b.moveBag[k] = b.moveBag[0]; b.moveBag[0] = tmp;
    }
    var m = b.moveBag.pop();
    b.lastMove = m;
    return m;
  }

  function startCupidMove(b, mv, phase2) {
    var p = W.player;
    b.action = mv; b.actionT = 0; b.sub = 0; b.telegraph = 0;
    b.lastMove = mv;
    if (mv === 'diveTele') {
      b.aimX = p.x; b.aimY = GY - 18;
      b.diveDir = p.x >= b.x ? 1 : -1;
      b.telegraph = phase2 ? 26 : 36;
      SFX.play('warning');
    } else if (mv === 'fan') {
      var sx = b.x, sy = b.y - 26;
      var base = Math.atan2((p.y - 12) - sy, p.x - sx);
      var n = phase2 ? 7 : 5;
      var step = phase2 ? 0.145 : 0.21;
      b.fanAngles = [];
      for (var i = 0; i < n; i++) b.fanAngles.push(base + (i - (n - 1) / 2) * step);
      b.telegraph = phase2 ? 20 : 28;
      SFX.play('powerup');
    } else if (mv === 'hearts') {
      b.telegraph = phase2 ? 12 : 18;
      SFX.play('warning');
    } else if (mv === 'blink') {
      b.telegraph = phase2 ? 16 : 24;
      SFX.play('warning');
    }
  }

  function cupidCrossBarrage(b, volley) {
    var sx = b.x, sy = b.y - 22;
    var angs = volley === 1 ? [0, Math.PI, 0.62, Math.PI - 0.62] : [0.36, Math.PI - 0.36, 1.0, Math.PI - 1.0];
    var spd = volley === 1 ? 3.4 : 3.9;
    for (var i = 0; i < angs.length; i++) {
      W.eprojs.push({ type: 'fanArrow', x: sx, y: sy, vx: Math.cos(angs[i]) * spd, vy: Math.sin(angs[i]) * spd, dmg: 10, r: 5, life: 240 });
    }
    addRing(sx, sy, '#ff7ad9', 28);
    SFX.play('slash');
  }

  function updateCupid(b) {
    var p = W.player;
    b.t++;
    var xb = cupidXBounds();
    var loX = xb[0], hiX = xb[1];
    var hoverY = 114, diveY = GY - 18;
    function cx(v) { return clamp(v, loX, hiX); }
    function clearCupidBeams() {
      W.beams = W.beams.filter(function (bm) { return bm.id !== 'cupidDive' && bm.id !== 'cupidFan'; });
    }

    if (b.phase === 1 && b.hp < b.maxHp * 0.5) {
      b.phase = 2; W.shake = 7; W.flash = 0.5; addExplosion(b.x, b.y - 28, 1.2);
      SFX.play('boom'); addText(b.x, b.y - b.h - 18, 'RAGE!', '#ff7ad9', 15);
      addRing(b.x, b.y - 28, '#ff4fa3', 72);
      for (var ri = 0; ri < 14; ri++) {
        var ra = ri / 14 * Math.PI * 2;
        W.particles.push(mkParticle(b.x, b.y - 28, Math.cos(ra) * rnd(1.6, 3.0), Math.sin(ra) * rnd(1.6, 3.0), 30, ri % 2 ? '#ff4fa3' : '#ffd23d', 3, 0.03));
      }
      clearCupidBeams();
      b.action = 'idle'; b.actionT = 0; b.telegraph = 0;
    }
    var phase2 = b.phase === 2;
    b.facing = p.x < b.x ? -1 : 1;
    b.actionT++;
    // no telegraph beams may survive outside their own move (e.g. after a combo/interrupt)
    if (b.action !== 'diveTele' && b.action !== 'fan') clearCupidBeams();

    if (b.action === 'idle') {
      var hy = hoverY + Math.sin(b.t * 0.045) * 12; // 102 .. 126
      b.y += (hy - b.y) * 0.10;
      if (b.actionT > (phase2 ? 26 : 42)) {
        startCupidMove(b, cupidNextMove(b), phase2);
      }

    } else if (b.action === 'diveTele') {
      // ---- 급강하 돌진: red lock-on aim line ----
      var tele = phase2 ? 26 : 36;
      b.aimX = cx(b.aimX);
      b.aimY = diveY;
      b.telegraph = Math.max(1, tele - b.actionT);
      W.beams = W.beams.filter(function (bm) { return bm.id !== 'cupidDive'; });
      W.beams.push({ line: true, id: 'cupidDive', x0: b.x, y0: b.y - 28, x1: b.aimX, y1: b.aimY, t: 1, lw: 6, c1: 'rgba(255,60,50,0.26)', c2: 'rgba(255,110,85,0.92)', c3: '#fff1ea' });
      if (b.actionT >= tele) {
        clearCupidBeams();
        b.diveSX = b.x; b.diveSY = b.y;
        b.diveDir = (b.aimX >= b.x) ? 1 : -1;
        b.action = 'dive'; b.actionT = 0; b.telegraph = 0;
        SFX.play('slash');
      }

    } else if (b.action === 'dive') {
      var down = phase2 ? 12 : 15, skim = phase2 ? 40 : 54, rise = 24;
      if (b.actionT <= down) {
        var k = b.actionT / down;
        b.x = cx(b.diveSX + (b.aimX - b.diveSX) * k);
        b.y = b.diveSY + (diveY - b.diveSY) * k * k;
        if (b.actionT % 2 === 0) W.particles.push(mkParticle(b.x, b.y - 24, rnd(-0.5, 0.5), rnd(-1.0, -0.3), 14, '#ff7ad9', 2, 0));
        if (b.actionT === down) {
          W.shake = Math.max(W.shake, 6); SFX.play('boom');
          addExplosion(b.x, diveY - 4, 0.7);
          for (var di = 0; di < 9; di++) W.particles.push(mkParticle(b.x + rnd(-22, 22), GY - 4, rnd(-1.1, 1.1), rnd(-1.5, -0.3), 18, '#ffb8ec', 2, 0.05));
        }
      } else if (b.actionT <= down + skim) {
        // low skim = generous punish window (melee + web both reach)
        b.x = cx(b.x + b.diveDir * (phase2 ? 1.5 : 1.2));
        if (b.x <= loX + 0.05 || b.x >= hiX - 0.05) b.diveDir = -b.diveDir;
        b.y = diveY + Math.sin(b.actionT * 0.3) * 2.5;
        if (b.actionT % 5 === 0) W.particles.push(mkParticle(b.x + rnd(-14, 14), b.y - 4, rnd(-0.4, 0.4), rnd(-0.7, -0.1), 12, '#ffd1e8', 2, 0.01));
      } else if (b.actionT <= down + skim + rise) {
        var k2 = (b.actionT - down - skim) / rise;
        var ke2 = 1 - (1 - k2) * (1 - k2);
        b.y = diveY + (hoverY - diveY) * ke2;
      } else {
        b.action = 'idle'; b.actionT = 0;
      }

    } else if (b.action === 'fan') {
      // ---- 부채꼴 화살 세례: thin preview lines, then an aimed fan ----
      var ftele = phase2 ? 20 : 28;
      if (b.actionT <= ftele) {
        b.telegraph = Math.max(1, ftele - b.actionT + 1);
        W.beams = W.beams.filter(function (bm) { return bm.id !== 'cupidFan'; });
        for (var fi = 0; fi < b.fanAngles.length; fi++) {
          var fa = b.fanAngles[fi];
          W.beams.push({ line: true, noCore: true, lw: 1.6, id: 'cupidFan',
            x0: b.x, y0: b.y - 26, x1: b.x + Math.cos(fa) * 230, y1: (b.y - 26) + Math.sin(fa) * 230,
            c1: 'rgba(255,79,163,0.10)', c2: 'rgba(255,140,220,0.45)' });
        }
        if (b.actionT === ftele) {
          W.beams = W.beams.filter(function (bm) { return bm.id !== 'cupidFan'; });
          b.telegraph = 0;
          var fsx = b.x, fsy = b.y - 26;
          var fspd = phase2 ? 3.9 : 3.4;
          for (var fj = 0; fj < b.fanAngles.length; fj++) {
            var fang = b.fanAngles[fj];
            W.eprojs.push({ type: 'fanArrow', x: fsx, y: fsy, vx: Math.cos(fang) * fspd, vy: Math.sin(fang) * fspd, dmg: 10, r: 5, life: 220 });
          }
          SFX.play('slash');
        }
      } else if (b.actionT > ftele + 30) {
        b.action = 'idle'; b.actionT = 0;
      }

    } else if (b.action === 'hearts') {
      // ---- 유도 하트 웨이브: homes briefly, then straightens ----
      var htele = phase2 ? 12 : 18;
      var hcount = phase2 ? 4 : 3;
      var hgap = phase2 ? 11 : 14;
      if (b.actionT <= htele) {
        b.telegraph = Math.max(1, htele - b.actionT + 1);
      } else {
        b.telegraph = 0;
      }
      if (b.actionT > htele && b.actionT <= htele + hgap * (hcount - 1) + 1) {
        var rel = b.actionT - (htele + 1);
        if (rel >= 0 && rel % hgap === 0) {
          var hidx = rel / hgap;
          b.sub = hidx + 1;
          var hsx = b.x, hsy = b.y - 30;
          var hbase = Math.atan2((p.y - 12) - hsy, p.x - hsx);
          var hang = hbase + (hidx - (hcount - 1) / 2) * 0.34;
          W.eprojs.push({ type: 'heart', x: hsx, y: hsy, vx: Math.cos(hang) * 1.9, vy: Math.sin(hang) * 1.9, dmg: 8, r: 5, life: 210, homing: 0.02, homingT: 78, spd: 1.9 });
          SFX.play('shoot');
        }
      }
      if (b.actionT > htele + hgap * (hcount - 1) + 30) { b.action = 'idle'; b.actionT = 0; }

    } else if (b.action === 'blink') {
      // ---- 순간이동 십자 탄막: flash, blink to the opposite inside-bounds side, cross volley ----
      var btele = phase2 ? 16 : 24;
      if (b.actionT <= btele) {
        b.telegraph = Math.max(1, btele - b.actionT + 1);
      } else if (b.actionT === btele + 1) {
        b.telegraph = 0;
        addExplosion(b.x, b.y - 28, 0.8);
        var bmid = (loX + hiX) / 2;
        b.x = (b.x > bmid) ? loX : hiX;
        b.y = hoverY;
        addRing(b.x, b.y - 28, '#ff7ad9', 46);
        for (var bi = 0; bi < 8; bi++) {
          W.particles.push(mkParticle(b.x + rnd(-18, 18), b.y - 30 + rnd(-18, 18), rnd(-0.8, 0.8), rnd(-1.0, 0.2), 18, '#ffb8ec', 2, 0.02));
        }
        SFX.play('swing');
        W.shake = Math.max(W.shake, 3);
      } else {
        var since = b.actionT - (btele + 1);
        if (since === 5) cupidCrossBarrage(b, 1);
        if (phase2 && since === 17) cupidCrossBarrage(b, 2);
        if (since >= (phase2 ? 42 : 30)) {
          if (phase2 && b.lastMove !== 'diveTele' && Math.random() < 0.55) {
            startCupidMove(b, 'diveTele', true); // phase 2 combo: Blink -> Dive
          } else {
            b.action = 'idle'; b.actionT = 0;
          }
        }
      }
    }

    // hard safety clamp EVERY tick (never leave the visible arena)
    b.x = cx(b.x);
    b.y = clamp(b.y, 46, GY - 12);
    bossContact(b, 9);
  }

  function updateSolo(b) {
    var p = W.player;
    b.t++;
    b.phase = b.phase || 1;
    b.grounded = true;
    b.y = GY;
    b.facing = -1;
    var avS = arenaView();
    var targetX = clamp(p.x + 250, avS.l + 330, avS.r - 96);
    b.x += (targetX - b.x) * 0.012;
    b.x = clamp(b.x, avS.l + 300, avS.r - 90);
    b.actionT++;
    if (b.action === 'idle' && b.actionT > (b.phase === 3 ? 26 : 40)) {
      b.cycle = (b.cycle + 1) % 4;
      var acts;
      if (b.phase === 1) acts = ['fist', 'beamTele', 'summon', 'fist'];
      else if (b.phase === 2) acts = ['missiles', 'stomp', 'beamTele', 'fist'];
      else acts = ['rings', 'beamTele', 'stomp', 'rings'];
      var act = acts[b.cycle];
      if (act === 'summon' && countMinions() >= 2) act = 'fist';
      b.action = act; b.actionT = 0; b.sub = 0;
      if (act === 'beamTele') {
        b.laserY = clamp(p.y - 20, 70, GY - 26);
        b.telegraph = 42; SFX.play('warning');
      } else if (act === 'rings') {
        b.telegraph = 20;
      } else if (act === 'stomp') {
        b.telegraph = 14;
      }
    }
    if (b.action === 'fist') {
      if (b.actionT < 22) b.telegraph = 10;
      if (b.actionT === 22) {
        b.telegraph = 0;
        var fy = p.y - 16;
        W.eprojs.push({ type: 'fist', x: b.x - 54, y: fy, vx: -4.3, vy: 0, dmg: 14, w: 22, h: 16, r: 10, life: 220, boomerang: true, originX: b.x - 54 });
        SFX.play('swing');
      }
      if (b.actionT > 72) { b.action = 'idle'; b.actionT = 0; }
    } else if (b.action === 'beamTele') {
      if (b.actionT < 42) { b.telegraph = 42 - b.actionT; }
      else {
        b.telegraph = 0;
        var active = b.actionT < 42 + 44;
        W.beams = W.beams.filter(function (bm) { return bm.id !== 'solo' && bm.id !== 'solo2'; });
        if (active) {
          var bx = W.arenaStart + 12, bw = Math.max(10, b.x - 58 - bx);
          W.beams.push({ id: 'solo', x: bx, y: b.laserY, w: bw, h: 12, t: b.actionT - 42 });
          if (p.y - 20 < b.laserY + 14 && p.y - 2 > b.laserY - 4 && p.invuln <= 0 && p.state !== 'zip' && p.ultT <= 0) damagePlayer(15, -1);
          if (b.phase >= 2) {
            var ly2 = b.laserY > GY - 72 ? GY - 58 : GY - 44;
            W.beams.push({ id: 'solo2', x: bx, y: ly2, w: bw, h: 12, t: b.actionT - 42 });
            if (p.y - 20 < ly2 + 14 && p.y - 2 > ly2 - 4 && p.invuln <= 0 && p.state !== 'zip' && p.ultT <= 0) damagePlayer(13, -1);
          }
        }
      }
      if (b.actionT > 42 + 56) {
        W.beams = W.beams.filter(function (bm) { return bm.id !== 'solo' && bm.id !== 'solo2'; });
        b.action = 'idle'; b.actionT = 0;
      }
    } else if (b.action === 'summon') {
      if (b.actionT === 16) {
        // Stage 4 solo summon: special mobs at fixed 15 HP
        var summonHp = 15;
        spawnEnemy('special', clamp(b.x - 72, avS.l + 40, avS.r - 40), true, 15);
        spawnEnemy('special', clamp(b.x - 126, avS.l + 40, avS.r - 40), true, 15);
      }
      if (b.actionT > 46) { b.action = 'idle'; b.actionT = 0; }
    } else if (b.action === 'missiles') {
      if (b.actionT === 12 || b.actionT === 26 || b.actionT === 40) {
        W.eprojs.push({ type: 'missile', x: b.x - 28, y: b.y - 72, vx: -1.1 + (b.actionT - 12) * 0.015, vy: -3.2, grav: 0.12, dmg: 11, r: 6, life: 220 });
      }
      if (b.actionT > 72) { b.action = 'idle'; b.actionT = 0; }
    } else if (b.action === 'stomp') {
      if (b.actionT < 14) b.telegraph = 14 - b.actionT;
      if (b.actionT === 14) {
        b.telegraph = 0;
        W.shake = Math.max(W.shake, 10); SFX.play('boom');
        spawnShock(b.x - 44, GY, -3.0, 12);
        spawnShock(b.x + 44, GY, 3.0, 12);
        if (b.phase >= 3) { spawnShock(b.x - 44, GY, -2.0, 12); spawnShock(b.x + 44, GY, 2.0, 12); }
        addExplosion(b.x - 34, GY - 6, 0.8);
        addExplosion(b.x + 34, GY - 6, 0.8);
      }
      if (b.actionT > 56) { b.action = 'idle'; b.actionT = 0; }
    } else if (b.action === 'rings') {
      if (b.actionT < 20) b.telegraph = 20 - b.actionT;
      if (b.actionT === 20) {
        b.telegraph = 0;
        var n = 12;
        for (var i = 0; i < n; i++) {
          var a = i / n * Math.PI * 2 + b.t * 0.01;
          W.eprojs.push({ type: 'bullet', x: b.x - 12, y: b.y - 58, vx: Math.cos(a) * 1.9, vy: Math.sin(a) * 1.9, dmg: 9, r: 4, life: 160 });
        }
        SFX.play('ult');
      }
      if (b.actionT > 56) { b.action = 'idle'; b.actionT = 0; }
    }
    if (b.action !== 'beamTele' && b.action !== 'stomp' && b.action !== 'rings' && b.action !== 'fist') b.telegraph = 0;
    bossContact(b, 14);
  }

  /* ============================================================
     PLAYER UPDATE
     ============================================================ */
  function updatePlayer() {
    var p = W.player;
    p.animT++;
    if (p.invuln > 0) p.invuln--;
    if (p.zipCD > 0) p.zipCD--;
    if (p.meleeCD > 0) p.meleeCD--;
    if (p.hurtT > 0) p.hurtT--;
    if (p.fireCD > 0) p.fireCD--;
    if (p.ultT > 0) p.ultT--;
    if (p.meleeT > 0) p.meleeT--;
    if (p.shootT > 0) p.shootT--;
    if (p.webBuffTimer > 0) {
      p.webBuffTimer -= 1 / 60;
      if (p.webBuffTimer <= 0) { p.webBuffTimer = 0; updateHud(true); }
      else if (!p.dead && W.frames % 3 === 0) {
        var au = rnd(0, Math.PI * 2);
        W.particles.push(mkParticle(p.x + Math.cos(au) * rnd(8, 16), p.y - 12 + Math.sin(au) * rnd(8, 18), -Math.cos(au) * 0.3, -0.5 - Math.random() * 0.5, 16, Math.random() < 0.5 ? '#ffe27a' : '#7defff', 2, 0));
      }
    }

    if (p.dead) {
      if (p.deadT > 0) {
        p.deadT--;
        if (p.deadT === 0) respawnPlayer();
      }
      return;
    }

    // -------- zip (web-swing) state --------
    if (p.state === 'zip' && p.zipTarget) {
      p.zipTime++;
      var tx = p.zipTarget.x, ty = p.zipTarget.y;
      var ddx = tx - p.x, ddy = ty - (p.y - 12);
      var dd = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
      var spd = 7.6;
      p.x += ddx / dd * spd;
      p.y += ddy / dd * spd;
      p.vx = 0; p.vy = 0;
      if (Math.abs(ddx) > 4) p.facing = ddx > 0 ? 1 : -1;
      // zip damage on touched enemies
      for (var i = 0; i < W.enemies.length; i++) {
        var e = W.enemies[i];
        if (e.alive && !p.zipHits[e.id] && Math.abs(e.x - p.x) < e.w / 2 + 10 && p.y - 24 < e.y && p.y > e.y - e.h - 6) {
          p.zipHits[e.id] = 1;
          hitEnemy(e, legDmg() * 0.7, 3, true, false);
        }
      }
      if (W.boss && !W.boss.dead && !p.zipHits.boss && Math.abs(W.boss.x - p.x) < W.boss.w * 0.5 + 10 && p.y - 24 < W.boss.y && p.y > W.boss.y - W.boss.h - 10) {
        p.zipHits.boss = 1;
        hitBoss(legDmg() * 0.6);
      }
      if (dd < 16 || p.zipTime > 19) {
        p.state = 'normal'; p.zipCD = 18; p.zipTarget = null;
        p.vy = -4.6; p.vx = p.facing * 2.2; p.onGround = false; p.jumping = false; p.airHops = 1;
        addRing(p.x, p.y - 12, '#c8f7ff', 16);
      }
      if (p.y >= GY) { p.y = GY; p.state = 'normal'; p.zipTarget = null; p.zipCD = 12; p.vy = 0; p.onGround = true; }
      p.x = clamp(p.x, 10, W.length - 10);
      if (W.arenaLocked) {
        p.x = Math.max(p.x, W.arenaStart + 16);
        p.x = Math.min(p.x, arenaView().r - 14);
      }
      return;
    }

    // -------- input & movement --------
    var move = Input.moveX;
    if (Math.abs(move) < 0.22) move = 0;
    if (move > 0.05) p.facing = 1; else if (move < -0.05) p.facing = -1;

    p.vx = move * 2.8;

    // jump / air actions
    if (Input.jumpBuf > 0) {
      Input.jumpBuf--;
      if (p.onGround || p.coyote > 0) {
        Input.jumpBuf = 0;
        p.vy = -8.3; p.onGround = false; p.coyote = 0; p.airHops = 1; p.jumping = true;
        SFX.play('jump');
        for (var d = 0; d < 4; d++) W.particles.push(mkParticle(p.x + rnd(-6, 6), p.y, rnd(-0.6, 0.6), rnd(-0.6, -0.1), 12, '#c8c8d8', 2, 0.02));
      } else if (p.zipCD <= 0) {
        var tgt = findZipTarget();
        if (tgt) {
          Input.jumpBuf = 0;
          startZip(tgt);
        } else if (p.airHops > 0) {
          Input.jumpBuf = 0;
          p.airHops--; p.vy = -6.6; p.jumping = false;
          addRing(p.x, p.y - 8, '#c8f7ff', 14);
          SFX.play('jump');
        }
      }
    }
    // variable jump height
    if (!Input.jumpHeld && p.jumping && p.vy < -5.6) { p.vy = -5.6; p.jumping = false; }
    if (p.vy > 0) p.jumping = false;

    // gravity
    p.vy += 0.5;
    if (p.vy > 9.2) p.vy = 9.2;

    // integrate
    p.prevY = p.y;
    p.x += p.vx;
    if (p.hurtT > 0) { p.x += p.vx * 0.0; }
    p.y += p.vy;

    // world x clamp (inside the boss arena: stay within the visible field)
    var minX = 12, maxX = W.length - 12;
    if (W.arenaLocked) { minX = W.arenaStart + 16; maxX = Math.min(maxX, arenaView().r - 14); }
    if (p.x < minX) { p.x = minX; }
    if (p.x > maxX) { p.x = maxX; }
    if (p.y < 46) { p.y = 46; if (p.vy < 0) p.vy = 0; }

    // platform / ground collision (one-way platforms)
    var landed = false;
    var groundY = GY;
    if (p.vy >= 0) {
      for (var k = 0; k < W.platforms.length; k++) {
        var pf = W.platforms[k];
        if (p.x + 6 > pf.x && p.x - 6 < pf.x + pf.w) {
          if (p.prevY <= pf.y + 0.5 && p.y >= pf.y) {
            p.y = pf.y; landed = true;
            if (pf.conveyor) p.x = clamp(p.x + pf.conveyor * 0.45, minX, maxX);
            break;
          }
        }
      }
    }
    if (!landed && p.y >= groundY) { p.y = groundY; landed = true; }

    if (landed) {
      if (!p.onGround && p.vy > 2) {
        for (var q = 0; q < 3; q++) W.particles.push(mkParticle(p.x + rnd(-5, 5), p.y, rnd(-0.5, 0.5), rnd(-0.5, -0.1), 10, '#c8c8d8', 2, 0.02));
      }
      p.onGround = true; p.vy = 0; p.coyote = 8; p.airHops = 1; p.jumping = false;
    } else {
      if (p.onGround) p.coyote = 7;
      p.onGround = false;
      if (p.coyote > 0 && p.vy >= 0) p.coyote--;
    }

    // -------- actions --------
    // shoot
    if (Input.shoot && p.fireCD <= 0 && p.ultT <= 0) {
      var buffed = p.webBuffTimer > 0;
      fireWeb(buffed);
      p.fireCD = webInterval(buffed);
    }
    // melee
    if (Input.meleeReq) {
      Input.meleeReq = false;
      if (p.meleeCD <= 0 && p.ultT <= 0) {
        p.meleeCD = 22;
        p.meleeT = 12;
        p.combo = (p.combo + 1) % 3;
        W.effects.push({ type: 'slash', x: p.x, y: p.y - 13, facing: p.facing, t: 0, dur: 11, combo: p.combo });
        SFX.play('slash');
        meleeStrike();
      }
    }
    // ultimate
    if (Input.ultReq) {
      Input.ultReq = false;
      if (S.gauge >= 100 && p.ultT <= 0) activateUlt();
    }
  }

  /* ============================================================
     SHOTS / PROJECTILES / OBJECTS UPDATE
     ============================================================ */
  function updateShots() {
    for (var i = W.shots.length - 1; i >= 0; i--) {
      var s = W.shots[i];
      s.x += s.vx; s.y += s.vy; s.life--;
      if (s.life % 3 === 0) W.particles.push(mkParticle(s.x, s.y, 0, 0, 8, s.buff ? '#ffe27a' : '#c8f7ff', 1, 0));
      var hit = false;
      // enemies
      for (var j = 0; j < W.enemies.length; j++) {
        var e = W.enemies[j];
        if (!e.alive) continue;
        if (Math.abs(s.x - e.x) < e.w / 2 + s.r && Math.abs(s.y - (e.y - e.h / 2)) < e.h / 2 + s.r) {
          hitEnemy(e, s.dmg, 1.6, false, true);
          hit = true; break;
        }
      }
      // boss
      if (!hit && W.boss && !W.boss.dead && W.boss.state !== 'hidden') {
        var b = W.boss;
        var hw = b.w * (b.id === 'solo' ? 0.46 : 0.42);
        if (Math.abs(s.x - b.x) < hw + s.r && s.y > b.y - b.h - 4 && s.y < b.y + 2) {
          if (hitBoss(s.dmg)) hit = true;
        }
      }
      // cages
      if (!hit) {
        for (var c = 0; c < W.cages.length; c++) {
          var cg = W.cages[c];
          if (cg.rescued) continue;
          if (Math.abs(s.x - cg.x) < 19 && s.y > cg.y - 46 && s.y < cg.y + 2) { hitCage(cg, s.dmg); hit = true; break; }
        }
      }
      // crates
      if (!hit) {
        for (var k = 0; k < W.crates.length; k++) {
          var cr = W.crates[k];
          if (!cr.alive) continue;
          if (Math.abs(s.x - cr.x) < 12 && s.y > cr.y - 22 && s.y < cr.y) { hitCrate(cr, s.dmg); hit = true; break; }
        }
      }
      // barrels
      if (!hit) {
        for (var m = 0; m < W.barrels.length; m++) {
          var br = W.barrels[m];
          if (!br.alive || br.fuse > 0) continue;
          if (Math.abs(s.x - br.x) < 11 && s.y > br.y - 22 && s.y < br.y) { br.fuse = 26; hit = true; break; }
        }
      }
      if (hit || s.life <= 0 || s.x < W.camX - 30 || s.x > W.camX + VW + 30 || s.y < 2 || s.y > GY + 4) W.shots.splice(i, 1);
    }
  }

  function updateEprojs() {
    var p = W.player;
    for (var i = W.eprojs.length - 1; i >= 0; i--) {
      var e = W.eprojs[i];
      e.life--; e.animT = (e.animT || 0) + 1;
      var remove = false;
      if (e.type === 'shockwave') {
        e.x += e.vx;
        e.y = GY - 6;
        if (e.animT % 2 === 0) W.particles.push(mkParticle(e.x, GY - 2, -e.vx * 0.15, rnd(-0.8, -0.2), 12, '#ffc83d', 2, 0.02));
        if (e.x < W.arenaStart - 30 || e.x > W.length + 30) remove = true;
      } else if (e.type === 'fist') {
        e.x += e.vx;
        if (e.boomerang) {
          if (e.x < W.arenaStart + 24) { e.vx = Math.abs(e.vx); e.boomerang = false; }
        } else if (e.vx > 0 && e.x > e.originX) remove = true;
      } else if (e.type === 'arrow') {
        e.y += e.vy;
        if (e.y > GY - 2) { remove = true; addHitDust(e.x, GY); }
      } else if (e.type === 'bomb') {
        e.vy += e.grav; e.y += e.vy;
        if (e.y >= GY - 4) {
          addExplosion(e.x, GY - 8, 0.9); SFX.play('explode'); W.shake = Math.max(W.shake, 4);
          if (hypot(p.x - e.x, (p.y - 10) - (GY - 8)) < (e.explodeR || 30) + 8) damagePlayer(e.dmg, p.x < e.x ? -1 : 1);
          remove = true;
        }
      } else if (e.type === 'boulder' || e.type === 'missile') {
        e.vy += e.grav; e.x += e.vx; e.y += e.vy;
        if (e.y >= GY - 4) { addExplosion(e.x, GY - 4, 0.6); addHitDust(e.x, GY); remove = true; }
      } else if (e.type === 'heart') {
        if (e.homing > 0) {
          if (e.homingT === undefined) e.homingT = 100000;
          if (e.homingT > 0) {
            e.homingT--;
            var ang = Math.atan2((p.y - 12) - e.y, p.x - e.x);
            var cur = Math.atan2(e.vy, e.vx);
            var diff = ang - cur;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            cur += clamp(diff, -e.homing, e.homing);
            e.vx = Math.cos(cur) * e.spd; e.vy = Math.sin(cur) * e.spd;
          }
        }
        e.x += e.vx; e.y += e.vy;
        if (e.life % 5 === 0) W.particles.push(mkParticle(e.x, e.y, 0, 0.1, 10, '#ff9ad8', 2, 0));
      } else if (e.type === 'fanArrow') {
        e.x += e.vx; e.y += e.vy;
        if (e.y >= GY - 2) { remove = true; addHitDust(e.x, GY); }
        else if (e.y < -24) remove = true;
      } else if (e.type === 'bullet') {
        e.x += e.vx; e.y += e.vy;
      } else { // acid
        if (e.grav) e.vy += e.grav;
        e.x += e.vx; e.y += e.vy;
        if (e.y >= GY - 2) { addHitDust(e.x, GY); remove = true; }
      }

      if (!remove && e.life <= 0) remove = true;
      if (!remove && e.type !== 'shockwave' && e.type !== 'fist' && (e.x < W.camX - 140 || e.x > W.camX + VW + 140 || e.y > GY + 30)) remove = true;

      // player collision
      if (!remove && !p.dead) {
        var hw = (e.w || (e.r ? e.r * 2 : 8)) / 2, hh = (e.h || (e.r ? e.r * 2 : 8)) / 2;
        var px0 = p.x - 6, px1 = p.x + 6, py0 = p.y - 22, py1 = p.y;
        if (px1 > e.x - hw && px0 < e.x + hw && py1 > e.y - hh && py0 < e.y + hh) {
          if (p.invuln <= 0 && p.state !== 'zip' && p.ultT <= 0) {
            damagePlayer(e.dmg, p.x < e.x ? -1 : 1);
            if (e.type !== 'shockwave' && e.type !== 'fist') remove = true;
          }
        }
      }
      if (remove) W.eprojs.splice(i, 1);
    }
  }

  function updateCratesBarrels() {
    for (var i = 0; i < W.crates.length; i++) {
      var c = W.crates[i];
      if (c.flash > 0) c.flash--;
    }
    for (var k = 0; k < W.barrels.length; k++) {
      var b = W.barrels[k];
      if (!b.alive) continue;
      if (b.fuse > 0) {
        b.fuse--;
        if (b.fuse === 0) explodeBarrel(b);
      }
    }
    for (var n = 0; n < W.cages.length; n++) if (W.cages[n].flash > 0) W.cages[n].flash--;
  }

  function updatePickups() {
    var p = W.player;
    for (var i = W.pickups.length - 1; i >= 0; i--) {
      var pk = W.pickups[i];
      pk.life--; pk.t++;
      pk.vy += 0.18;
      pk.y += pk.vy;
      if (pk.y >= GY - 8) { pk.y = GY - 8; pk.vy = 0; }
      // magnet & collect
      var dx = p.x - pk.x, dy = (p.y - 12) - pk.y;
      var d = hypot(dx, dy);
      if (d < 58 && d > 0.1) { pk.x += dx / d * 2.6; pk.y += dy / d * 2.6; }
      if (d < 15) { collectPickup(pk); W.pickups.splice(i, 1); continue; }
      if (pk.life <= 0) W.pickups.splice(i, 1);
    }
  }

  function updateFx() {
    var i;
    for (i = W.particles.length - 1; i >= 0; i--) {
      var q = W.particles[i];
      q.vy += q.grav; q.x += q.vx; q.y += q.vy; q.life--;
      if (q.life <= 0) W.particles.splice(i, 1);
    }
    for (i = W.texts.length - 1; i >= 0; i--) {
      var t = W.texts[i];
      t.y -= 0.55; t.life--;
      if (t.life <= 0) W.texts.splice(i, 1);
    }
    for (i = W.effects.length - 1; i >= 0; i--) {
      var f = W.effects[i];
      f.t++;
      if (f.t > f.dur) W.effects.splice(i, 1);
    }
  }

  function updateCamera() {
    var p = W.player;
    var target;
    if (W.arenaLocked) target = Math.min(W.arenaStart, Math.max(0, W.length - VW));
    else target = p.x - VW * 0.38;
    target = clamp(target, 0, Math.max(0, W.length - VW));
    W.camX += (target - W.camX) * 0.12;
    if (Math.abs(target - W.camX) < 0.08) W.camX = target;
  }

  function onClearTimerDone() {
    if (S.stageIndex === 3) {
      startEnding();
    } else {
      showClue();
    }
  }

  /* ============================================================
     MAIN UPDATE (fixed 60Hz)
     ============================================================ */
  function update() {
    W.time += 1 / 60; W.frames++;
    if (W.shake > 0) W.shake *= 0.86;
    if (W.shake < 0.2) W.shake = 0;
    if (W.flash > 0) W.flash = Math.max(0, W.flash - 0.055);
    updateFx();
    // decay beams when paused? keep
    if (W.hitstop > 0) { W.hitstop--; return; }
    if (S.mode !== 'playing') return;

    if (W.bossWarnT > 0) {
      W.bossWarnT--;
      if (W.bossWarnT === 80) SFX.play('warning');
      if (W.bossWarnT === 0) els.warnBanner.classList.add('hidden');
    }

    // spawn triggers + arena trigger
    if (!W.arenaLocked) {
      while (W.spawnIdx < W.spawns.length && W.spawns[W.spawnIdx].x <= W.camX + VW + 36) {
        var sp = W.spawns[W.spawnIdx++];
        if (sp.x < W.arenaStart - 16) spawnEnemy(sp.t, sp.x);
      }
      if (W.player.x >= W.arenaStart + 46) startArena();
    }

    updatePlayer();
    updateShots();
    updateEprojs();
    updateEnemies();
    updateBoss();
    updateCratesBarrels();
    updatePickups();
    updateCamera();

    if (W.clearTimer > 0) {
      W.clearTimer--;
      if (W.clearTimer === 0) onClearTimerDone();
    }
  }

  /* ============================================================
     RENDERING
     ============================================================ */
  function drawTitle() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    var cam = titleT * 18;
    SPR.drawBackground(ctx, 'city', cam, titleT, VW, VH);
    SPR.drawGround(ctx, 'city', cam, VW, GY);
    ctx.fillStyle = 'rgba(8,3,22,0.40)';
    ctx.fillRect(0, 0, VW, VH);
    // hero spotlight (left side — title typography sits to the right)
    var hx = VW * 0.17;
    var glow = ctx.createRadialGradient(hx, 158, 6, hx, 158, 128);
    glow.addColorStop(0, 'rgba(255,214,160,0.34)');
    glow.addColorStop(0.55, 'rgba(255,150,110,0.12)');
    glow.addColorStop(1, 'rgba(255,150,110,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, VW, VH);
    SPR.ell(ctx, hx, GY, 32, 5, 'rgba(0,0,0,0.45)');
    var bob = Math.floor(titleT * 1.6) % 2;
    SPR.blit(ctx, SPR.player.ult, hx, GY + bob * 0.5, 3.0);
    // floating hearts around hero
    for (var i = 0; i < 10; i++) {
      var a = titleT * 0.5 + i * 1.1;
      var px0 = hx + Math.sin(a + i) * (52 + (i % 3) * 16);
      var py0 = 76 + Math.cos(a * 1.3 + i * 1.7) * 34 + ((titleT * 12 + i * 29) % 70) - 20;
      SPR.heart(ctx, px0, py0, 1, i % 2 ? 'rgba(255,90,140,0.72)' : 'rgba(255,210,120,0.68)');
    }
  }

  function drawWorld() {
    if (!W) return;
    var cam = W.camX;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;

    var shx = 0, shy = 0;
    if (W.shake > 0) { shx = rnd(-1, 1) * W.shake * 0.55; shy = rnd(-1, 1) * W.shake * 0.4; }

    ctx.save();
    ctx.translate(Math.round(shx), Math.round(shy));
    SPR.drawBackground(ctx, W.theme, cam, W.time, VW, VH);
    SPR.drawGround(ctx, W.theme, cam, VW, GY);

    ctx.save();
    ctx.translate(-Math.round(cam), 0);

    var viewL = cam - 40, viewR = cam + VW + 40;
    var i, x;

    // ---- platforms ----
    for (i = 0; i < W.platforms.length; i++) {
      var pf = W.platforms[i];
      if (pf.x + pf.w < viewL || pf.x > viewR) continue;
      SPR.drawPlatform(ctx, pf.x, pf.y, pf.w, W.theme, pf.conveyor);
    }

    // ---- arena barrier (left wall laser) ----
    if (W.arenaLocked) {
      var bx = W.arenaStart + 4;
      var pul = 0.5 + 0.5 * Math.sin(W.time * 8);
      ctx.fillStyle = 'rgba(255,79,163,' + (0.25 + pul * 0.25).toFixed(2) + ')';
      ctx.fillRect(bx - 2, 36, 4, GY - 36);
      ctx.fillStyle = 'rgba(255,210,240,' + (0.5 + pul * 0.4).toFixed(2) + ')';
      ctx.fillRect(bx - 1, 36, 2, GY - 36);
      for (var by = 40; by < GY; by += 18) ctx.fillRect(bx - 4, by + ((W.time * 40) % 18), 8, 2);
    }

    // ---- anchors ----
    var p = W.player;
    var zipT = p.state === 'zip' ? p.zipTarget : null;
    for (i = 0; i < W.anchors.length; i++) {
      var an = W.anchors[i];
      if (an.x < viewL || an.x > viewR) continue;
      var hl = false;
      if (!zipT && !p.dead && p.zipCD <= 0) {
        var dd = hypot(an.x - p.x, an.y - (p.y - 12));
        hl = dd < 138;
      }
      SPR.drawAnchor(ctx, an.x, an.y, W.time, hl);
    }

    // ---- cages & girlfriends ----
    for (i = 0; i < W.cages.length; i++) {
      var cg = W.cages[i];
      if (cg.x < viewL || cg.x > viewR) continue;
      if (cg.rescued) {
        // broken cage base
        SPR.px(ctx, cg.x - 17, GY - 4, 34, 4, '#2a1a0a');
        SPR.px(ctx, cg.x - 15, GY - 3, 30, 2, '#8a6a2a');
        SPR.px(ctx, cg.x - 19, GY - 6, 6, 3, '#d9a441');
        SPR.px(ctx, cg.x + 14, GY - 7, 5, 4, '#b08a3a');
        continue;
      }
      var shake = cg.flash > 0 ? rnd(-1, 1) : 0;
      SPR.ell(ctx, cg.x, GY, 20, 4, 'rgba(0,0,0,0.35)');
      SPR.blit(ctx, SPR.gf[cg.idx], cg.x + shake, GY - 5, 1, false, cg.flash > 2);
      SPR.drawCage(ctx, cg.x + shake, GY, cg.hp / cg.maxHp, cg.locked, W.time);
    }

    // ---- crates ----
    for (i = 0; i < W.crates.length; i++) {
      var cr = W.crates[i];
      if (!cr.alive || cr.x < viewL || cr.x > viewR) continue;
      ctx.drawImage(cr.flash > 0 ? SPR.tinted(SPR.props.crate) : SPR.props.crate, Math.round(cr.x - 11), Math.round(cr.y - 22));
    }
    // ---- barrels ----
    for (i = 0; i < W.barrels.length; i++) {
      var br = W.barrels[i];
      if (!br.alive || br.x < viewL || br.x > viewR) continue;
      var bimg = SPR.props.barrel;
      if (br.fuse > 0 && Math.floor(br.fuse / 3) % 2 === 0) bimg = SPR.tinted(SPR.props.barrel, '#ffffff');
      ctx.drawImage(bimg, Math.round(br.x - 9), Math.round(br.y - 22));
    }
    // ---- pickups ----
    for (i = 0; i < W.pickups.length; i++) {
      var pk = W.pickups[i];
      if (pk.x < viewL || pk.x > viewR) continue;
      SPR.drawPickup(ctx, pk.kind, pk.x, pk.y, W.time + pk.t * 3);
    }

    // ---- enemies ----
    for (i = 0; i < W.enemies.length; i++) {
      var e = W.enemies[i];
      if (!e.alive || e.x < viewL || e.x > viewR) continue;
      // telegraph glow
      if (e.telegraph > 0) {
        SPR.ell(ctx, e.x, e.y - e.h / 2, e.w * 0.75, e.h * 0.6, 'rgba(255,90,70,0.25)');
      }
      SPR.drawEnemy(ctx, e, W.time);
      // tiny hp bar when damaged
      if (e.hp < e.maxHp && e.fuse <= 0) {
        var bw = Math.max(14, e.w);
        SPR.px(ctx, e.x - bw / 2 - 1, e.y - e.h - 7, bw + 2, 4, '#120a1c');
        SPR.px(ctx, e.x - bw / 2, e.y - e.h - 6, Math.max(0, bw * e.hp / e.maxHp), 2, '#ff5a6e');
      }
    }

    // ---- boss ----
    var b = W.boss;
    if (b && !b.dead && !(b.id === 'cupid' && b.state === 'hidden')) {
      // cupid phase-2 enrage aura (electric pink + gold pulse)
      if (b.id === 'cupid' && b.phase >= 2) {
        var cpu = 0.5 + 0.5 * Math.sin(W.time * 11);
        SPR.ell(ctx, b.x, b.y - b.h * 0.55, b.w * 0.9 + cpu * 10, b.h * 0.95 + cpu * 8, 'rgba(255,79,163,' + (0.10 + cpu * 0.10).toFixed(2) + ')');
        SPR.ell(ctx, b.x, b.y - b.h * 0.55, b.w * 0.62, b.h * 0.68, 'rgba(255,210,120,' + (0.06 + cpu * 0.08).toFixed(2) + ')');
      }
      // shadow
      SPR.ell(ctx, b.x, b.id === 'mecha' || b.id === 'cupid' ? GY : b.y, b.w * 0.36, 5, 'rgba(0,0,0,0.35)');
      SPR.drawBoss(ctx, b, W.time);
      // telegraph ring
      if (b.telegraph > 0 && Math.floor(W.time * 16) % 2 === 0) {
        SPR.ell(ctx, b.x, b.y - b.h * 0.5, b.w * 0.56, b.h * 0.5, 'rgba(255,90,70,0.16)');
      }
    }

    // ---- player ----
    if (!p.dead) {
      // 3s basic-attack power-up aura
      if (p.webBuffTimer > 0) {
        var ap = 0.5 + 0.5 * Math.sin(W.time * 18);
        SPR.ell(ctx, p.x, p.y - 12, 16 + ap * 4, 22 + ap * 3, 'rgba(255,215,90,0.20)');
        SPR.ell(ctx, p.x, p.y - 12, 11 + ap * 2, 15 + ap * 2, 'rgba(77,225,255,0.16)');
        for (var ai = 0; ai < 3; ai++) {
          var an2 = W.time * 8 + ai * 2.1;
          SPR.px(ctx, p.x + Math.cos(an2) * (13 + ap * 3), p.y - 12 + Math.sin(an2) * (17 + ap * 2), 2, 2, ai % 2 ? '#ffe27a' : '#7defff');
        }
      }
      // shadow
      SPR.ell(ctx, p.x, GY, 10, 2.5, 'rgba(0,0,0,0.4)');
      var blink = p.invuln > 0 && Math.floor(W.time * 24) % 2 === 0 && p.hurtT <= 0;
      if (!blink) {
        var spr = playerPose(p);
        if (spr) SPR.blit(ctx, spr, p.x, p.y, 1, p.facing < 0, p.hurtT > 10);
      }
      // zip web line
      if (p.state === 'zip' && p.zipTarget) {
        SPR.drawWebLine(ctx, p.x + p.facing * 4, p.y - 22, p.zipTarget.x, p.zipTarget.y, '#e8fbff');
      }
    }

    // ---- beams ----
    for (i = 0; i < W.beams.length; i++) drawBeam(ctx, W.beams[i]);

    // ---- shots ----
    for (i = 0; i < W.shots.length; i++) {
      var s = W.shots[i];
      if (s.buff) {
        SPR.ell(ctx, s.x, s.y, 7, 7, 'rgba(255,215,90,0.35)');
        ctx.drawImage(SPR.tinted(SPR.props.web, '#ffd75e'), Math.round(s.x - 5), Math.round(s.y - 5));
        SPR.px(ctx, s.x - s.vx * 1.6 - 1, s.y - s.vy * 1.6 - 1, 3, 3, 'rgba(125,239,255,0.75)');
        SPR.px(ctx, s.x - s.vx * 2.8 - 1, s.y - s.vy * 2.8 - 1, 2, 2, 'rgba(255,226,122,0.7)');
      } else {
        ctx.drawImage(SPR.props.web, Math.round(s.x - 5), Math.round(s.y - 5));
        SPR.px(ctx, s.x - s.vx * 1.2 - 1, s.y - s.vy * 1.2 - 1, 2, 2, 'rgba(200,247,255,0.55)');
      }
    }

    // ---- enemy projectiles ----
    for (i = 0; i < W.eprojs.length; i++) drawEproj(ctx, W.eprojs[i], W.time);

    // ---- effects ----
    for (i = 0; i < W.effects.length; i++) drawEffect(ctx, W.effects[i]);

    // ---- particles ----
    for (i = 0; i < W.particles.length; i++) {
      var q = W.particles[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, q.life / Math.min(12, q.maxLife)));
      ctx.fillStyle = q.col;
      ctx.fillRect(Math.round(q.x - q.size / 2), Math.round(q.y - q.size / 2), q.size, q.size);
    }
    ctx.globalAlpha = 1;

    // ---- floating texts ----
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (i = 0; i < W.texts.length; i++) {
      var tx = W.texts[i];
      var a = Math.min(1, tx.life / (tx.size > 12 ? 24 : 14));
      ctx.globalAlpha = a;
      var fsz = tx.size || 10;
      ctx.font = '800 ' + fsz + 'px "Barlow Condensed", Pretendard, "Noto Sans KR", sans-serif';
      ctx.lineWidth = Math.max(2.5, fsz * 0.28); ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(10,6,20,0.9)';
      ctx.strokeText(tx.text, tx.x, tx.y);
      ctx.fillStyle = tx.col;
      ctx.fillText(tx.text, tx.x, tx.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore(); // world translate

    // ---- screen flash ----
    if (W.flash > 0) {
      ctx.fillStyle = 'rgba(255,245,235,' + W.flash.toFixed(2) + ')';
      ctx.fillRect(-10, -10, VW + 20, VH + 20);
    }
    ctx.restore(); // shake translate
  }

  function playerPose(p) {
    if (p.ultT > 0) return SPR.player.ult;
    if (p.state === 'zip') return SPR.player.zip;
    if (p.hurtT > 0) return SPR.player.hurt;
    if (p.meleeT > 0) return SPR.player.melee;
    if (!p.onGround) return p.vy < 0 ? SPR.player.jump : SPR.player.fall;
    if (Math.abs(p.vx) > 0.3) return SPR.player.run[Math.floor(p.animT / 5) % 6];
    if (p.shootT > 0) return SPR.player.shoot[p.shootT > 4 ? 0 : 1];
    return SPR.player.idle[Math.floor(p.animT / 26) % 2];
  }

  function drawBeam(ctx, bm) {
    if (bm.line) {
      var lw = bm.lw || 5;
      ctx.save();
      ctx.strokeStyle = bm.c1 || 'rgba(255,90,200,0.35)';
      ctx.lineWidth = lw * 2.4;
      ctx.beginPath(); ctx.moveTo(bm.x0, bm.y0); ctx.lineTo(bm.x1, bm.y1); ctx.stroke();
      ctx.strokeStyle = bm.c2 || 'rgba(255,180,240,0.9)';
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(bm.x0, bm.y0); ctx.lineTo(bm.x1, bm.y1); ctx.stroke();
      if (!bm.noCore) {
        ctx.strokeStyle = bm.c3 || '#ffffff';
        ctx.lineWidth = Math.max(1, lw * 0.4);
        ctx.beginPath(); ctx.moveTo(bm.x0, bm.y0); ctx.lineTo(bm.x1, bm.y1); ctx.stroke();
      }
      ctx.restore();
      return;
    }
    if (bm.w <= 0) return;
    var h = bm.h;
    // flicker width
    var fl = 0.8 + 0.2 * Math.sin((bm.t || 0) * 1.6);
    ctx.fillStyle = 'rgba(255,60,150,0.28)';
    ctx.fillRect(bm.x, bm.y - h * 0.5 * fl, bm.w, h * fl);
    ctx.fillStyle = 'rgba(255,140,200,0.85)';
    ctx.fillRect(bm.x, bm.y - h * 0.28 * fl, bm.w, h * 0.56 * fl);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bm.x, bm.y - 2, bm.w, 4);
    // end caps
    SPR.px(ctx, bm.x + bm.w - 4, bm.y - h * 0.5, 8, h, 'rgba(255,200,235,0.9)');
  }

  function drawEproj(ctx, e, t) {
    if (e.type === 'shockwave') {
      // ground flame wave
      var wob = Math.sin(t * 20 + e.x) * 2;
      SPR.ell(ctx, e.x, e.y + 2, 10, 8 + wob * 0.3, 'rgba(255,160,50,0.5)');
      ctx.fillStyle = '#ff9a2e';
      ctx.fillRect(Math.round(e.x - 7), Math.round(e.y - 8 + wob), 14, 12);
      ctx.fillStyle = '#ffe14d';
      ctx.fillRect(Math.round(e.x - 4), Math.round(e.y - 12 + wob), 8, 10);
      return;
    }
    if (e.type === 'fist') {
      ctx.drawImage(SPR.props.fist, Math.round(e.x - 12), Math.round(e.y - 10));
      return;
    }
    if (e.type === 'arrow') {
      // ground marker + arrow
      var mx = e.markerX != null ? e.markerX : e.x;
      ctx.fillStyle = 'rgba(255,79,163,' + (0.35 + 0.25 * Math.sin(t * 24)).toFixed(2) + ')';
      ctx.fillRect(Math.round(mx - 8), GY - 2, 16, 2);
      ctx.fillStyle = 'rgba(255,79,163,0.35)';
      ctx.fillRect(Math.round(mx - 1), 0, 2, Math.min(GY, e.y));
      SPR.blit(ctx, SPR.props.arrow, e.x, e.y + 8, 1, false, false);
      return;
    }
    if (e.type === 'heart') {
      if (e.homing > 0) SPR.ell(ctx, e.x, e.y, 8, 8, 'rgba(255,120,205,0.22)');
      ctx.drawImage(SPR.props.missile, Math.round(e.x - 6), Math.round(e.y - 6));
      return;
    }
    if (e.type === 'fanArrow') {
      ctx.save();
      ctx.translate(Math.round(e.x), Math.round(e.y));
      ctx.rotate(Math.atan2(e.vy, e.vx));
      SPR.ell(ctx, 0, 0, 9, 5, 'rgba(255,79,163,0.20)');
      ctx.fillStyle = '#3a0a22'; ctx.fillRect(-10, -3, 17, 6);
      ctx.fillStyle = '#ff7ad9'; ctx.fillRect(-9, -2, 14, 4);
      ctx.fillStyle = '#ffd23d'; ctx.fillRect(4, -3, 6, 6);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-10, -1, 3, 2);
      ctx.restore();
      return;
    }
    if (e.type === 'boulder') { ctx.drawImage(SPR.props.boulder, Math.round(e.x - 7), Math.round(e.y - 7)); return; }
    if (e.type === 'bomb') { ctx.drawImage(SPR.props.bomb, Math.round(e.x - 6), Math.round(e.y - 6)); return; }
    if (e.type === 'missile') {
      ctx.drawImage(SPR.props.missile, Math.round(e.x - 6), Math.round(e.y - 6));
      SPR.px(ctx, e.x + 4, e.y - 2, 4, 2, 'rgba(255,200,80,0.8)');
      return;
    }
    if (e.type === 'acid') { ctx.drawImage(SPR.props.acid, Math.round(e.x - 5), Math.round(e.y - 5)); return; }
    if (e.type === 'bullet') { ctx.drawImage(SPR.props.bullet, Math.round(e.x - 4), Math.round(e.y - 4)); return; }
    ctx.drawImage(SPR.props.bullet, Math.round(e.x - 4), Math.round(e.y - 4));
  }

  function drawEffect(ctx, f) {
    var k = f.t / f.dur;
    if (f.type === 'slash') {
      var p = W.player;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      var cx = f.x, cy = f.y;
      var dir = f.facing;
      var R = (14 + k * 26);
      // 3 sweeping arcs (spider leg slash)
      for (var a = 0; a < 3; a++) {
        var a0, a1;
        if (f.combo === 1) { a0 = -1.9; a1 = -0.2 + k * 0.4; }
        else if (f.combo === 2) { a0 = -1.2 + k * 0.2; a1 = 0.9; }
        else { a0 = -0.7; a1 = 0.7; }
        var start = dir > 0 ? a0 : Math.PI - a1;
        var end = dir > 0 ? a1 : Math.PI - a0;
        ctx.strokeStyle = a === 1 ? '#ffe14d' : '#4de1ff';
        ctx.lineWidth = a === 1 ? 2.2 : 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy - 2 + a * 3 - 3, R - a * 3, start, end);
        ctx.stroke();
      }
      // leg lines
      ctx.strokeStyle = 'rgba(255,200,61,0.85)';
      ctx.lineWidth = 1.5;
      for (var l = 0; l < 4; l++) {
        var ang = (dir > 0 ? 1 : Math.PI - 1) + (l - 1.5) * 0.28 * dir;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 4);
        ctx.lineTo(cx + Math.cos(ang) * R, cy - 4 + Math.sin(ang) * R * 0.7);
        ctx.stroke();
      }
      ctx.restore();
    } else if (f.type === 'ult') {
      ctx.save();
      var rr = 20 + k * 118;
      ctx.globalAlpha = Math.max(0, 1 - k * 0.9);
      ctx.strokeStyle = '#4de1ff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(f.x, f.y, rr, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ff5a6e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(f.x, f.y, rr * 0.72, 0, Math.PI * 2); ctx.stroke();
      // 8 spider-leg lances
      ctx.strokeStyle = '#ffc83d'; ctx.lineWidth = 3;
      for (var i = 0; i < 8; i++) {
        var an = i / 8 * Math.PI * 2 + 0.2;
        ctx.beginPath();
        ctx.moveTo(f.x + Math.cos(an) * rr * 0.35, f.y + Math.sin(an) * rr * 0.35);
        ctx.lineTo(f.x + Math.cos(an) * rr, f.y + Math.sin(an) * rr);
        ctx.stroke();
        ctx.fillStyle = '#c8f7ff';
        ctx.fillRect(Math.round(f.x + Math.cos(an) * rr) - 2, Math.round(f.y + Math.sin(an) * rr) - 2, 4, 4);
      }
      ctx.restore();
    } else if (f.type === 'boom') {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      var r = f.r * (0.5 + k);
      ctx.fillStyle = 'rgba(255,220,120,0.8)';
      ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.36, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,150,60,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if (f.type === 'ring') {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.strokeStyle = f.col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(f.x, f.y, 4 + k * f.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  /* ============================================================
     MAIN LOOP
     ============================================================ */
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!lastTs) lastTs = ts;
    var dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.25) dt = 0.25;

    if (S.mode === 'title') {
      titleT += dt;
      drawTitle();
    } else if (S.mode === 'playing' || S.mode === 'paused' || S.mode === 'clue' || S.mode === 'gameover') {
      if (S.mode === 'playing') {
        accum += dt;
        var steps = 0;
        while (accum >= 1 / 60 && steps < 5) {
          accum -= 1 / 60;
          update();
          steps++;
        }
        if (accum > 0.2) accum = 0;
        updateHudLive();
      } else {
        // keep ambient FX animating behind modals
        if (W) { updateFx(); }
      }
      drawWorld();
    }
  }

  /* ============================================================
     DEBUG / TEST API
     ============================================================ */
  window.__game = {
    state: function () {
      var p = W ? W.player : null;
      return {
        mode: S.mode, stage: S.stageIndex, score: S.score, lives: S.lives, hp: S.hp, maxHp: S.maxHp,
        gauge: S.gauge, rescued: S.rescued.slice(),
        VW: VW, VH: VH,
        player: p ? { x: p.x, y: p.y, onGround: p.onGround, state: p.state, facing: p.facing, dead: p.dead, invuln: p.invuln, webBuffTimer: p.webBuffTimer } : null,
        camX: W ? W.camX : 0, arenaLocked: W ? W.arenaLocked : false, arenaStart: W ? W.arenaStart : 0,
        length: W ? W.length : 0, checkpointX: W ? W.checkpointX : 0,
        enemies: W ? W.enemies.filter(function (e) { return e.alive; }).length : 0,
        enemyList: W ? W.enemies.filter(function (e) { return e.alive; }).map(function (e) { return { type: e.type, x: Math.round(e.x), hp: e.hp, state: e.state }; }) : [],
        cages: W ? W.cages.map(function (c) { return { idx: c.idx, x: c.x, hp: c.hp, locked: c.locked, rescued: c.rescued }; }) : [],
        boss: W && W.boss ? { id: W.boss.id, hp: W.boss.hp, maxHp: W.boss.maxHp, state: W.boss.state, phase: W.boss.phase, action: W.boss.action, dead: W.boss.dead, deadT: W.boss.deadT, x: W.boss.x, y: W.boss.y, telegraph: W.boss.telegraph } : null,
        shots: W ? W.shots.length : 0, eprojs: W ? W.eprojs.length : 0,
        powerPickups: W ? W.pickups.filter(function (pk) { return pk.kind === 'power'; }).length : 0,
        crates: W ? W.crates.map(function (c) { return { x: c.x, alive: c.alive }; }) : [],
        pickups: W ? W.pickups.length : 0, beams: W ? W.beams.length : 0,
        clearTimer: W ? W.clearTimer : -1, hitstop: W ? W.hitstop : 0
      };
    },
    startGame: function () { SFX.unlock(); beginRun(); },
    startOpening: function () { SFX.unlock(); startOpening(); },
    showTitle: function () { showTitle(); },
    gotoStage: function (i) { loadStage(i); },
    teleport: function (x) {
      if (!W) return;
      W.player.x = x; W.player.y = GY; W.player.prevY = GY; W.player.vy = 0; W.player.onGround = true;
      W.camX = clamp(x - VW * 0.38, 0, Math.max(0, W.length - VW));
    },
    hurtBoss: function (n) { if (W && W.boss && !W.boss.dead) hitBoss(n); },
    setBossHp: function (frac) {
      if (!W || !W.boss || W.boss.dead) return false;
      W.boss.hp = Math.max(1, Math.round(W.boss.maxHp * frac)); updateHud(true); return true;
    },
    forceBossAction: function (name) {
      if (!W || !W.boss || W.boss.dead) return false;
      if (W.boss.id === 'cupid') { startCupidMove(W.boss, name, W.boss.phase === 2); W.boss.actionT = 1; return true; }
      return false;
    },
    killBoss: function () {
      if (!W || !W.boss || W.boss.dead) return;
      W.boss.state = 'fight'; W.boss.invuln = 0;
      hitBoss(999999);
    },
    hurtCage: function (i, n) { if (W && W.cages[i]) hitCage(W.cages[i], n); },
    rescueAllCages: function () { if (W) W.cages.forEach(function (c) { hitCage(c, 9999); }); },
    setGauge: function (v) { S.gauge = v; updateHud(true); },
    addScore: function (n) { S.score += n; updateHud(true); },
    giveBuff: function () { if (W) { W.player.webBuffTimer = WEB_BUFF_TIME; updateHud(true); } },
    spawnPower: function (x) { if (W) spawnPickup('power', x != null ? x : W.player.x + 30, GY - 20); },
    forceEnding: function () { if (W) startEnding(); },
    clearEnemies: function () { if (W) { W.enemies.length = 0; W.eprojs.length = 0; W.spawnIdx = W.spawns.length; } },
    damagePlayer: function (n) { if (W) damagePlayer(n || 10, -1); },
    forceGameOver: function () { if (!W) return; S.lives = 1; S.hp = 1; damagePlayer(999, 1); },
    input: Input,
    _S: S,
    _W: function () { return W; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
