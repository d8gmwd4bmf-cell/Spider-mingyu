/* ============================================================
   SPIDER-MAN: 민규의 구출 작전 — cutscenes.js
   Animated pixel-art Opening (6 scenes) & Ending (5 scenes)
   ============================================================ */
window.Cutscenes = (function () {
  'use strict';

  var VH = 270;
  var DATA = window.DATA, SPR = window.SPR, SFX = window.SFX;

  var canvas, ctx, els = {};
  var scale = 1, VW = 584;
  var scratch = null;
  var S = {
    active: false, mode: null, sceneIdx: 0, stepIdx: 0,
    sceneT: 0, stepT: 0, typing: null, raf: null, lastTs: 0,
    onDone: null, pauseDone: false, finalDone: false,
    thunderCycle: -1, smokePlayed: false, lastBlipChar: -1, startShown: false
  };

  function $(id) { return document.getElementById(id); }

  function init() {
    canvas = $('csCanvas');
    ctx = canvas.getContext('2d');
    els.root = $('cutscene');
    els.tag = $('csSceneTag');
    els.skip = $('csSkip');
    els.dialogue = $('csDialogue');
    els.speaker = $('csSpeaker');
    els.text = $('csText');
    els.next = $('csNext');
    els.final = $('csFinal');
    els.finalLines = $('csFinalLines');
    els.theEnd = $('csTheEnd');
    els.start = $('csStart');
    els.endButtons = $('csEndButtons');
    els.replay = $('csReplay');
    els.toTitle = $('csToTitle');
    els.tapHint = $('csTapHint');

    els.skip.addEventListener('click', function (e) { e.stopPropagation(); skip(); SFX.play('select'); });
    els.next.addEventListener('click', function (e) { e.stopPropagation(); SFX.unlock(); advance(); });
    els.root.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('button')) return;
      SFX.unlock(); advance();
    });
    els.start.addEventListener('click', function (e) {
      e.stopPropagation(); SFX.unlock(); SFX.play('powerup');
      finish('start');
    });
    els.replay.addEventListener('click', function (e) {
      e.stopPropagation(); SFX.unlock(); SFX.play('select');
      finish('replay');
    });
    els.toTitle.addEventListener('click', function (e) {
      e.stopPropagation(); SFX.unlock(); SFX.play('select');
      finish('title');
    });
    resize();
    window.addEventListener('resize', resize);
  }

  function resize() {
    if (!canvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.floor(window.innerWidth * dpr), h = Math.floor(window.innerHeight * dpr);
    canvas.width = w; canvas.height = h;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    scale = h / VH;
    VW = w / scale;
    ctx.imageSmoothingEnabled = false;
  }

  function scenes() {
    return S.mode === 'opening' ? DATA.opening.scenes : DATA.ending.scenes;
  }

  /* ============================================================
     FLOW
     ============================================================ */
  function playOpening(onDone) {
    start('opening', onDone);
  }
  function playEnding(onDone) {
    start('ending', onDone);
  }
  function start(mode, onDone) {
    S.active = true; S.mode = mode; S.onDone = onDone;
    S.finalDone = false; S.startShown = false;
    els.root.classList.remove('hidden');
    els.root.setAttribute('data-mode', mode);
    resize();
    SFX.music(mode === 'opening' ? 'opening' : 'ending');
    showScene(0);
    S.lastTs = 0;
    if (!S.raf) S.raf = requestAnimationFrame(loop);
  }

  function stop() {
    S.active = false; S.typing = null;
    if (S.raf) { cancelAnimationFrame(S.raf); S.raf = null; }
    els.root.classList.add('hidden');
  }

  function finish(action) {
    var cb = S.onDone;
    stop();
    if (cb) cb(action);
  }

  function showScene(i) {
    var scs = scenes();
    if (i >= scs.length) i = scs.length - 1;
    S.sceneIdx = i; S.sceneT = 0; S.stepIdx = 0; S.stepT = 0;
    S.typing = null; S.pauseDone = false;
    S.thunderCycle = -1; S.smokePlayed = false; S.lastBlipChar = -1;
    var modeName = S.mode === 'opening' ? 'OPENING' : 'ENDING';
    els.tag.textContent = modeName + ' ' + (i + 1) + ' / ' + scs.length + '  ·  ' + scs[i].title;
    els.dialogue.classList.add('hidden');
    els.next.classList.add('hidden');
    els.final.classList.add('hidden');
    els.theEnd.classList.add('hidden');
    els.endButtons.classList.add('hidden');
    els.start.classList.add('hidden');
    els.finalLines.innerHTML = '';
    els.text.textContent = '';
    var sc = scs[i];
    if (sc.final) {
      showFinalScene(sc);
    } else {
      SFX.play('select');
      if (sc.steps && sc.steps.length) showStep(0);
    }
  }

  function showFinalScene(sc) {
    els.final.classList.remove('hidden');
    if (S.mode === 'opening') {
      // Scene 6: game start title
      els.finalLines.innerHTML =
        '<div class="csf-spider">SPIDER-MAN</div>' +
        '<div class="csf-title">민규의 구출 작전</div>' +
        '<div class="csf-sub">8명의 여자친구를 구출하라! · 4 STAGES · 4 BOSSES</div>';
      S.startShown = false; // shown after a short beat (in loop)
      els.skip.classList.add('hidden');
    } else {
      // Scene 5: ending final typography
      var html = '';
      var tp = sc.typography || [];
      for (var k = 0; k < tp.length; k++) {
        var cls = 'csf-line';
        if (k === 0) cls += ' csf-spider';
        else if (k === 1) cls += ' csf-en';
        else if (k === 2) cls += ' csf-en csf-lost';
        else cls += ' csf-quote';
        html += '<div class="' + cls + '" style="animation-delay:' + (0.35 + k * 0.55) + 's">' + escapeHtml(tp[k]) + '</div>';
      }
      els.finalLines.innerHTML = html;
      els.skip.classList.remove('hidden');
      if (sc.steps && sc.steps.length) showStep(0);
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function showStep(k) {
    var sc = scenes()[S.sceneIdx];
    S.stepIdx = k; S.stepT = 0; S.pauseDone = false; S.lastBlipChar = -1;
    var st = sc.steps[k];
    els.dialogue.classList.remove('hidden');
    els.speaker.textContent = st.speaker;
    els.speaker.setAttribute('data-sp', st.speaker);
    els.text.textContent = '';
    S.typing = { full: st.text, shown: 0, done: false, speed: 34 };
    els.next.classList.remove('hidden');
    els.next.textContent = '▼';
    els.next.classList.add('typing');
  }

  function completeTyping() {
    if (!S.typing) return;
    S.typing.shown = S.typing.full.length;
    S.typing.done = true;
    els.text.textContent = S.typing.full;
    els.next.classList.remove('typing');
    updateNextLabel();
  }

  function updateNextLabel() {
    var sc = scenes()[S.sceneIdx];
    var scs = scenes();
    var moreSteps = sc.steps && (S.stepIdx + 1 < sc.steps.length);
    if (moreSteps) els.next.textContent = '다음 ▶';
    else if (S.sceneIdx + 1 < scs.length) els.next.textContent = '다음 장면 ▶';
    else els.next.textContent = '결말 ▶';
  }

  function advance() {
    if (!S.active) return;
    if (S.typing && !S.typing.done) { completeTyping(); SFX.play('select'); return; }
    var sc = scenes()[S.sceneIdx];
    var scs = scenes();
    if (sc.steps && S.stepIdx + 1 < sc.steps.length) {
      SFX.play('select');
      showStep(S.stepIdx + 1);
      return;
    }
    if (S.sceneIdx + 1 < scs.length) {
      showScene(S.sceneIdx + 1);
      return;
    }
    // last scene finished
    if (S.mode === 'ending') finishEnding();
  }

  function finishEnding(staticNarration) {
    if (S.finalDone) return;
    S.finalDone = true;
    S.typing = null;
    els.dialogue.classList.add('hidden');
    els.next.classList.add('hidden');
    els.skip.classList.add('hidden');
    if (els.final.classList.contains('hidden')) {
      // skipped to the end: build final scene instantly
      var sc = scenes()[4];
      els.final.classList.remove('hidden');
      var html = '';
      var tp = sc.typography || [];
      for (var k = 0; k < tp.length; k++) {
        var cls = 'csf-line';
        if (k === 0) cls += ' csf-spider';
        else if (k === 1) cls += ' csf-en';
        else if (k === 2) cls += ' csf-en csf-lost';
        else cls += ' csf-quote';
        html += '<div class="' + cls + ' shown" style="animation-delay:0s">' + escapeHtml(tp[k]) + '</div>';
      }
      var st = sc.steps || [];
      for (var j = 0; j < st.length; j++) {
        html += '<div class="csf-narr shown">' + escapeHtml(st[j].speaker) + ': "' + escapeHtml(st[j].text) + '"</div>';
      }
      els.finalLines.innerHTML = html;
    } else if (staticNarration) {
      var sc2 = scenes()[4], st2 = sc2.steps || [];
      var extra = '';
      for (var j2 = 0; j2 < st2.length; j2++) {
        extra += '<div class="csf-narr shown">' + escapeHtml(st2[j2].speaker) + ': "' + escapeHtml(st2[j2].text) + '"</div>';
      }
      els.finalLines.insertAdjacentHTML('beforeend', extra);
    }
    // make sure all typography lines are shown
    var lines = els.finalLines.querySelectorAll('.csf-line');
    for (var i = 0; i < lines.length; i++) lines[i].classList.add('shown');
    els.theEnd.classList.remove('hidden');
    els.theEnd.classList.remove('show');
    void els.theEnd.offsetWidth;
    els.theEnd.classList.add('show');
    els.endButtons.classList.remove('hidden');
    SFX.play('powerup');
  }

  function skip() {
    if (!S.active) return;
    if (S.mode === 'opening') {
      if (S.sceneIdx < scenes().length - 1) showScene(scenes().length - 1);
    } else {
      if (!S.finalDone) {
        // jump to scene 5 final state
        S.sceneIdx = 4; S.sceneT = 0.01; S.stepIdx = 0; S.stepT = 0;
        els.dialogue.classList.add('hidden');
        els.next.classList.add('hidden');
        finishEnding(true);
      }
    }
  }

  /* ============================================================
     LOOP
     ============================================================ */
  function loop(ts) {
    if (!S.active) { S.raf = null; return; }
    S.raf = requestAnimationFrame(loop);
    if (!S.lastTs) S.lastTs = ts;
    var dt = Math.min(0.05, (ts - S.lastTs) / 1000);
    S.lastTs = ts;
    S.sceneT += dt; S.stepT += dt;

    // typewriter
    if (S.typing && !S.typing.done) {
      S.typing.shown += dt * S.typing.speed;
      var n = Math.floor(S.typing.shown);
      if (n >= S.typing.full.length) {
        completeTyping();
      } else {
        els.text.textContent = S.typing.full.slice(0, n);
        if (Math.floor(n / 3) !== S.lastBlipChar) { S.lastBlipChar = Math.floor(n / 3); SFX.play('blip'); }
      }
    } else if (S.typing && S.typing.done) {
      var sc = scenes()[S.sceneIdx];
      var st = sc.steps && sc.steps[S.stepIdx];
      if (st && st.pause && !S.pauseDone) {
        var typeDur = S.typing.full.length / S.typing.speed;
        if (S.stepT > typeDur + st.pause) { S.pauseDone = true; advance(); }
      }
    }

    // Opening final: show PRESS START after a short beat
    if (S.mode === 'opening' && S.sceneIdx === scenes().length - 1 && !S.startShown && S.sceneT > 0.7) {
      S.startShown = true;
      els.start.classList.remove('hidden');
    }

    // scene-specific sound cues
    if (S.mode === 'opening' && S.sceneIdx === 2) {
      var cyc = Math.floor(S.sceneT / 1.3);
      if (cyc !== S.thunderCycle) { S.thunderCycle = cyc; if (SPR.rnd01(cyc * 5.7 + 2.1) < 0.8) SFX.play('thunder'); }
    }
    if (S.mode === 'opening' && S.sceneIdx === 4 && S.sceneT > 0.5 && S.thunderCycle !== 999) {
      S.thunderCycle = 999; SFX.play('warning');
    }
    if (S.mode === 'ending' && S.sceneIdx === 2 && !S.smokePlayed && S.sceneT > 3.4) {
      S.smokePlayed = true; SFX.play('powerloss');
    }

    // draw
    var w = canvas.width, h = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    var fn = null;
    if (S.mode === 'opening') fn = OPENING_DRAW[S.sceneIdx];
    else fn = ENDING_DRAW[S.sceneIdx];
    if (fn) fn(ctx, VW, VH, S.sceneT, { stepIdx: S.stepIdx, stepT: S.stepT, sceneIdx: S.sceneIdx });
  }

  /* ============================================================
     SHARED DRAW HELPERS
     ============================================================ */
  function blitCustomLegs(ctx, x, y, s, legs, t, waveAmp) {
    if (!scratch) { scratch = document.createElement('canvas'); scratch.width = 48; scratch.height = 44; }
    var sc = scratch.getContext('2d');
    sc.imageSmoothingEnabled = false;
    sc.clearRect(0, 0, 48, 44);
    var specs = SPR.legSpecs('normal');
    for (var k = 0; k < legs.length; k++) {
      var L = legs[k];
      var sp = specs[L.i].slice();
      var rx = sp[0], ry = sp[1];
      sp[2] = rx + (sp[2] - rx) * L.shrink; sp[3] = ry + (sp[3] - ry) * L.shrink;
      sp[4] = rx + (sp[4] - rx) * L.shrink; sp[5] = ry + (sp[5] - ry) * L.shrink;
      sc.globalAlpha = L.alpha == null ? 1 : L.alpha;
      var wave = Math.sin(t * 2.2 + L.i * 1.3) * (waveAmp == null ? 1.2 : waveAmp);
      SPR.drawSpiderLeg(sc, 24, 42, sp, wave);
    }
    sc.globalAlpha = 1;
    SPR.blit(ctx, scratch, x, y, s);
  }

  function drawMiniCage(ctx, gx, gy, s) {
    var hw = 10 * s, top = gy - 26 * s;
    SPR.px(ctx, gx - hw, top, hw * 2, 3, '#2a1a0a');
    SPR.px(ctx, gx - hw, top, hw * 2, 1, '#d9a441');
    SPR.px(ctx, gx - hw, gy - 2, hw * 2, 3, '#2a1a0a');
    for (var i = 0; i <= 4; i++) {
      SPR.px(ctx, gx - hw + i * (hw * 2 - 2) / 4, top, 2, gy - top, '#2a1a0a');
      SPR.px(ctx, gx - hw + i * (hw * 2 - 2) / 4, top, 1, gy - top, '#d9a441');
    }
    SPR.px(ctx, gx - 2, top - 3, 4, 3, '#ff4fa3');
  }

  function centerText(ctx, text, x, y, size, fill, stroke) {
    ctx.save();
    ctx.font = '400 ' + size + 'px "Black Han Sans", "Jua", Pretendard, "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (stroke) {
      ctx.lineJoin = 'round';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(3, size * 0.30);
      ctx.strokeText(text, x, y + 1);
    }
    ctx.fillStyle = fill;
    if (typeof fill === 'string' && fill.length === 7 && fill.charAt(0) === '#') {
      try {
        var g = ctx.createLinearGradient(0, y - size * 0.58, 0, y + size * 0.58);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.38, SPR.shade(fill, 0.22));
        g.addColorStop(0.68, fill);
        g.addColorStop(1, SPR.shade(fill, -0.28));
        ctx.fillStyle = g;
      } catch (e) { ctx.fillStyle = fill; }
    }
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  /* ============================================================
     OPENING SCENES (6)
     ============================================================ */
  var OPENING_DRAW = [];

  // Scene 1 — 평범하지 않은 남자
  OPENING_DRAW[0] = function (ctx, VW, VH, t) {
    var cam = t * 14;
    SPR.drawBackground(ctx, 'city', cam, t, VW, VH);
    SPR.drawGround(ctx, 'city', cam, VW, 224);
    ctx.fillStyle = 'rgba(8,3,22,0.55)';
    ctx.fillRect(0, 0, VW, VH);
    var cx = VW / 2, ly = 160;
    var g = ctx.createRadialGradient(cx, ly, 8, cx, ly, 130);
    g.addColorStop(0, 'rgba(255,220,170,0.40)');
    g.addColorStop(0.6, 'rgba(255,190,130,0.12)');
    g.addColorStop(1, 'rgba(255,190,130,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    SPR.ell(ctx, cx, 213, 48, 6, 'rgba(255,220,170,0.22)');
    var z = 1 + Math.min(0.14, t * 0.012);
    ctx.save();
    ctx.translate(cx, 190); ctx.scale(z, z); ctx.translate(-cx, -190);
    var frame = Math.floor(t * 2) % 2;
    SPR.blit(ctx, SPR.player.idle[frame], cx, 214, 2.7);
    ctx.restore();
    // floating hearts & sparkles (his many "relationships")
    for (var i = 0; i < 12; i++) {
      var a = t * 0.35 + i * 0.9;
      var hx = cx + Math.sin(a + i) * (70 + (i % 3) * 28);
      var hy = 110 + Math.cos(a * 1.3 + i * 1.7) * 44 + ((t * 10 + i * 29) % 70) - 30;
      var col = ['rgba(255,90,140,0.75)', 'rgba(255,210,120,0.75)', 'rgba(120,220,255,0.7)'][i % 3];
      if (i % 2) SPR.heart(ctx, hx, hy, 1, col);
      else SPR.px(ctx, hx, hy, 3, 3, col);
    }
    // caption glow
    centerText(ctx, 'SEOUL · 2026', VW / 2, 30, 10, 'rgba(255,225,180,0.9)', '#2a0f22');
  };

  // Scene 2 — 양다리를 넘어선 남자
  OPENING_DRAW[1] = function (ctx, VW, VH, t) {
    var cx = VW / 2, cy = 150;
    var g = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(VW, VH));
    g.addColorStop(0, '#ff5d8f'); g.addColorStop(0.45, '#c9184a'); g.addColorStop(1, '#3a0a22');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    // rotating comic rays
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(t * 0.25);
    for (var i = 0; i < 18; i++) {
      ctx.rotate(Math.PI * 2 / 18);
      ctx.fillStyle = i % 2 ? 'rgba(255,220,160,0.14)' : 'rgba(255,255,255,0.045)';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(460, -46 + (i % 3) * 12); ctx.lineTo(460, 46); ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // amount progression 2 -> 3 -> 4 -> 8
    var showN = 2;
    if (t > 1.5) showN = 3;
    if (t > 2.3) showN = 4;
    if (t > 3.1) showN = 8;
    var appearAt = [0, 0, 1.5, 2.3, 3.1, 3.3, 3.5, 3.7];
    var R = Math.min(VW * 0.3, 160);
    for (var k = 0; k < 8; k++) {
      if (t < appearAt[k]) continue;
      var ang = k / 8 * Math.PI * 2 + t * 0.8;
      var hx = cx + Math.cos(ang) * R;
      var hy = cy - 8 + Math.sin(ang) * R * 0.38;
      var sc = popScale(t - appearAt[k]);
      SPR.ell(ctx, hx, hy, 13 * sc, 13 * sc, 'rgba(255,255,255,0.22)');
      SPR.heart(ctx, hx, hy, 2 * sc, '#ff2f6b');
      SPR.heart(ctx, hx - 2, hy - 2, 0.9 * sc, '#ffd1e8');
      centerText(ctx, '' + (k + 1), hx, hy + 20, 10, '#fff2a8', '#4a0a22');
    }
    var bob = Math.floor(t * 3) % 2;
    SPR.blit(ctx, SPR.player.idle[bob], cx, cy + 60, 3.2);
    var label = showN === 8 ? '여자친구 … 8명?!' : '여자친구 ' + showN + '명';
    centerText(ctx, label, cx, 36, 16, '#ffe08a', '#2a0612');
    // big "2? 3? 4? 8!" ticker
    if (t > 1.0 && t < 4.4) {
      var seq = ['2명?', '3명?', '4명?', '8명!!'];
      var idx = t < 1.5 ? 0 : (t < 2.3 ? 1 : (t < 3.1 ? 2 : 3));
      centerText(ctx, seq[idx], cx, VH - 18, 14, '#ffffff', '#7a0a2a');
    }
  };

  function popScale(dt) {
    if (dt < 0) return 0;
    if (dt > 0.3) return 1;
    var k = dt / 0.3;
    return 0.4 + 0.9 * Math.sin(k * Math.PI * 0.6) / 0.95;
  }

  // Scene 3 — 거미다리의 각성
  OPENING_DRAW[2] = function (ctx, VW, VH, t, st) {
    SPR.drawBackground(ctx, 'fortress', 0, 1.4 + t * 0.25, VW, VH);
    ctx.fillStyle = 'rgba(5,3,20,0.42)';
    ctx.fillRect(0, 0, VW, VH);
    var cx = VW / 2, fy = 230;
    var g = Math.min(1, Math.max(0, (t - 0.55) / 1.05));
    var e = 1 - Math.pow(1 - g, 3);

    // ground glow cracks
    if (g > 0.1) {
      SPR.ell(ctx, cx, fy, 90 * e, 9, 'rgba(77,225,255,0.20)');
      for (var c = 0; c < 7; c++) {
        var dir = c % 2 ? 1 : -1;
        SPR.line(ctx, cx + dir * 8, fy - 2, cx + dir * (30 + c * 12) * e, fy - 2 + ((c * 3) % 5) - 2, 2, c % 2 ? '#4de1ff' : '#ffc83d');
      }
    }
    // aura
    if (g > 0.25) {
      var a = 0.20 + 0.12 * Math.sin(t * 11);
      SPR.ell(ctx, cx, fy - 44, 42 + 34 * e, 50 + 34 * e, 'rgba(77,225,255,' + a.toFixed(2) + ')');
      SPR.ell(ctx, cx, fy - 44, 26 + 20 * e, 32 + 22 * e, 'rgba(255,90,110,' + a.toFixed(2) + ')');
    }
    // hero
    if (g <= 0) {
      SPR.blit(ctx, SPR.player.nolegs, cx, fy, 3.2);
    } else if (e < 1) {
      var specs = SPR.legSpecs('spread');
      var legs = [];
      for (var i = 0; i < specs.length; i++) legs.push({ i: i, shrink: 0.05 + 0.95 * e, alpha: 0.35 + 0.65 * e });
      blitCustomLegsSpread(ctx, cx, fy, 3.2, legs, t);
      SPR.blit(ctx, SPR.player.nolegsUlt, cx, fy, 3.2);
    } else {
      SPR.blit(ctx, SPR.player.ult, cx, fy, 3.2);
    }
    // burst flash & shock ring
    if (g > 0 && g < 0.45) {
      var k = g / 0.45;
      ctx.fillStyle = 'rgba(220,245,255,' + (0.55 * (1 - k)).toFixed(2) + ')';
      ctx.fillRect(0, 0, VW, VH);
      ctx.strokeStyle = 'rgba(180,240,255,' + (0.8 * (1 - k)).toFixed(2) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, fy - 40, 20 + k * 130, 0, Math.PI * 2); ctx.stroke();
    }
    // lightning flash overlay
    var cyc = Math.floor(t / 1.3);
    if (SPR.rnd01(cyc * 5.7 + 2.1) < 0.8 && (t % 1.3) < 0.16) {
      ctx.fillStyle = 'rgba(230,220,255,' + (0.45 * (1 - (t % 1.3) / 0.16)).toFixed(2) + ')';
      ctx.fillRect(0, 0, VW, VH);
    }
    // rising sparks
    for (var s = 0; s < 22; s++) {
      var px0 = cx + (SPR.rnd01(s * 3.7) - 0.5) * 260;
      var py0 = fy - ((t * 70 + s * 41) % 190);
      SPR.px(ctx, px0, py0, 2, 2, s % 3 === 0 ? '#ffc83d' : (s % 3 === 1 ? '#4de1ff' : '#ff5a6e'));
    }
    if (st.stepIdx === 1) centerText(ctx, 'I AM SPIDER-MAN', cx, 26, 12, '#c8f7ff', '#0a1a3a');
  };

  function blitCustomLegsSpread(ctx, x, y, s, legs, t) {
    if (!scratch) { scratch = document.createElement('canvas'); scratch.width = 48; scratch.height = 44; }
    var sc = scratch.getContext('2d');
    sc.imageSmoothingEnabled = false;
    sc.clearRect(0, 0, 48, 44);
    var specs = SPR.legSpecs('spread');
    for (var k = 0; k < legs.length; k++) {
      var L = legs[k];
      var sp = specs[L.i].slice();
      var rx = sp[0], ry = sp[1];
      sp[2] = rx + (sp[2] - rx) * L.shrink; sp[3] = ry + (sp[3] - ry) * L.shrink;
      sp[4] = rx + (sp[4] - rx) * L.shrink; sp[5] = ry + (sp[5] - ry) * L.shrink;
      sc.globalAlpha = L.alpha == null ? 1 : L.alpha;
      SPR.drawSpiderLeg(sc, 24, 42, sp, Math.sin(t * 6 + L.i) * 1.2);
    }
    sc.globalAlpha = 1;
    SPR.blit(ctx, scratch, x, y, s);
  }

  // Scene 4 — 대표 대사 (rooftop hero pose)
  OPENING_DRAW[3] = function (ctx, VW, VH, t, st) {
    var cam = 60 + t * 9;
    SPR.drawBackground(ctx, 'city', cam, t, VW, VH);
    // rooftop foreground
    SPR.px(ctx, 0, 214, VW, 60, '#120a22');
    SPR.px(ctx, 0, 212, VW, 3, '#3a2450');
    SPR.px(ctx, 0, 225, VW, 2, '#1e1233');
    for (var x = 16; x < VW; x += 64) SPR.px(ctx, x, 232, 30, 2, '#241638');
    SPR.px(ctx, VW * 0.74, 196, 44, 20, '#1a1030');
    SPR.px(ctx, VW * 0.74, 196, 44, 3, '#4a3270');
    SPR.px(ctx, VW * 0.1, 202, 10, 14, '#1a1030');
    SPR.px(ctx, VW * 0.1, 202, 10, 2, '#4a3270');

    var z = 1.1 + Math.min(0.16, t * 0.012);
    ctx.save();
    ctx.translate(VW * 0.5, 204); ctx.scale(z, z); ctx.translate(-VW * 0.5, -204);
    var cx = VW * 0.5, fy = 214;
    SPR.ell(ctx, cx, fy, 30, 4, 'rgba(0,0,0,0.5)');
    // hero pose (legs spread) with capes of light
    var bob = Math.floor(t * 1.6) % 2;
    SPR.blit(ctx, SPR.player.ult, cx, fy, 3.2);
    // wind streaks
    for (var w = 0; w < 6; w++) {
      var wx = ((t * 130 + w * 97) % (VW + 80)) - 40;
      var wy = 60 + w * 24;
      SPR.px(ctx, wx, wy, 18, 1, 'rgba(255,220,180,0.35)');
    }
    ctx.restore();

    // dramatic sun flare
    var g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, 'rgba(255,150,80,0.10)');
    g.addColorStop(1, 'rgba(255,120,60,0.22)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);

    if (st.stepIdx === 1) {
      centerText(ctx, '큰 힘에는…', VW / 2, 28, 12, '#ffe08a', '#2a0f22');
    }
  };

  // Scene 5 — 여자친구들의 납치
  OPENING_DRAW[4] = function (ctx, VW, VH, t) {
    var cam = 10 + t * 12;
    SPR.drawBackground(ctx, 'city', cam, t + 20, VW, VH);
    SPR.drawGround(ctx, 'city', cam, VW, 224);
    ctx.fillStyle = 'rgba(12,4,34,0.55)';
    ctx.fillRect(0, 0, VW, VH);
    // monster saucer at top right
    var mx = VW * 0.64 + Math.sin(t * 1.4) * 14, my = 40 + Math.sin(t * 2) * 3;
    SPR.ell(ctx, mx, my, 46, 15, '#12061f');
    SPR.ell(ctx, mx - 26, my + 5, 20, 9, '#12061f');
    SPR.ell(ctx, mx + 26, my + 5, 20, 9, '#12061f');
    SPR.ell(ctx, mx, my - 8, 22, 11, '#1c0c30');
    SPR.px(ctx, mx - 22, my - 2, 9, 5, '#ff4fa3');
    SPR.px(ctx, mx + 13, my - 2, 9, 5, '#ff4fa3');
    SPR.px(ctx, mx - 19, my - 1, 3, 3, '#ffe1f0');
    SPR.px(ctx, mx + 16, my - 1, 3, 3, '#ffe1f0');
    // little antenna
    SPR.px(ctx, mx - 2, my - 22, 4, 6, '#2a1a44');
    SPR.px(ctx, mx - 3, my - 24, 6, 3, '#ff4fa3');

    var n = 8;
    var startX = VW / 2 - 108;
    var heroX = Math.max(42, VW * 0.12);
    // Min-gyu reaching out
    var reach = Math.sin(t * 3) * 4;
    SPR.blit(ctx, SPR.player.swing, heroX, 214, 2.2);
    // his hand web line reaching toward girls
    SPR.drawWebLine(ctx, heroX + 22, 172, heroX + 40 + reach, 152, 'rgba(200,247,255,0.7)');

    for (var i = 0; i < n; i++) {
      var gx = startX + i * 30;
      var st0 = 0.6 + i * 0.22;
      var p = Math.min(1, Math.max(0, (t - st0) / 1.3));
      var sway = p >= 1 ? Math.sin(t * 2.4 + i) * 3 : 0;
      var gy = 232 - p * 112 + sway * p;

      if (p > 0) {
        // tractor beam cone
        ctx.save();
        ctx.globalAlpha = 0.55 * Math.min(1, p * 2.5);
        var grd = ctx.createLinearGradient(0, 10, 0, gy);
        grd.addColorStop(0, 'rgba(255,120,220,0.1)');
        grd.addColorStop(0.35, 'rgba(255,120,220,0.55)');
        grd.addColorStop(1, 'rgba(255,200,245,0.28)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.moveTo(gx - 4 + sway, 10);
        ctx.lineTo(gx + 4 + sway, 10);
        ctx.lineTo(gx + 17, gy + 2);
        ctx.lineTo(gx - 17, gy + 2);
        ctx.closePath(); ctx.fill();
        // beam particles
        ctx.fillStyle = 'rgba(255,210,250,0.8)';
        for (var bp = 0; bp < 3; bp++) {
          ctx.fillRect(Math.round(gx + Math.sin(t * 8 + bp * 2 + i) * 8), Math.round(gy - ((t * 60 + bp * 24 + i * 13) % 60)), 2, 3);
        }
        ctx.restore();
      }
      // girl
      var flip = (i % 2 === 1);
      SPR.blit(ctx, SPR.gf[i], gx, gy, 1.8, flip);
      if (p > 0.25) drawMiniCage(ctx, gx, gy, 1.8);
      // panic mark above still-grounded girls
      if (p <= 0 && t > 0.2) centerText(ctx, '!', gx, gy - 64, 11, '#ffe08a', '#2a0f22');
    }
    // dark vignette bottom
    var vg = ctx.createLinearGradient(0, VH - 50, 0, VH);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vg; ctx.fillRect(0, VH - 50, VW, 50);
    centerText(ctx, '8 GIRLFRIENDS ABDUCTED', VW / 2, 16, 11, '#ff9ad8', '#2a0612');
  };

  // Scene 6 — 게임 시작 (web swing + title + PRESS START)
  OPENING_DRAW[5] = function (ctx, VW, VH, t) {
    var cam = t * 190;
    SPR.drawBackground(ctx, 'city', cam, t, VW, VH);
    SPR.drawGround(ctx, 'city', cam, VW, 224);
    // swinging hero across the skyline
    var span = VW + 200;
    var px0 = ((t * 170 + 80) % span) - 100;
    var arc = Math.sin(Math.min(1, Math.max(0, (px0 + 100) / span)) * Math.PI);
    var py0 = 190 - arc * 105;
    var anchorX = px0 + 60, anchorY = 14 + arc * 20;
    SPR.drawWebLine(ctx, anchorX, anchorY, px0, py0 - 14, '#e8fbff');
    SPR.blit(ctx, SPR.player.zip, px0, py0, 2.6, false);
    // trail
    for (var tr = 1; tr <= 4; tr++) SPR.px(ctx, px0 - tr * 9, py0 - 14 + tr * 2, 3, 3, 'rgba(200,247,255,' + (0.35 - tr * 0.07).toFixed(2) + ')');
    // darkening overlay so title reads well
    var dk = Math.min(0.62, Math.max(0, (t - 0.5) * 0.5));
    ctx.fillStyle = 'rgba(6,3,16,' + dk.toFixed(2) + ')';
    ctx.fillRect(0, 0, VW, VH);
    // little sparkle lines under the title
    if (t > 0.8) {
      ctx.fillStyle = 'rgba(224,38,63,0.8)';
      var w = Math.min(200, (t - 0.8) * 260);
      ctx.fillRect(VW / 2 - w / 2, VH * 0.66, w, 2);
      ctx.fillStyle = 'rgba(77,225,255,0.8)';
      ctx.fillRect(VW / 2 - w / 3, VH * 0.66 + 5, w * 0.66, 1);
    }
  };

  /* ============================================================
     ENDING SCENES (5)
     ============================================================ */
  var ENDING_DRAW = [];

  // E1 — 임무 완료
  ENDING_DRAW[0] = function (ctx, VW, VH, t) {
    var cam = 100 + t * 8;
    SPR.drawBackground(ctx, 'city', cam, t + 40, VW, VH);
    SPR.drawGround(ctx, 'city', cam, VW, 224);
    ctx.fillStyle = 'rgba(255,205,130,0.14)';
    ctx.fillRect(0, 0, VW, VH);
    var cx = VW / 2, fy = 232;
    // 8 girlfriends happy around hero
    for (var i = 0; i < 8; i++) {
      var side = i < 4 ? -1 : 1;
      var k = i % 4;
      var gx = cx + side * (52 + k * 27);
      var hop = Math.abs(Math.sin(t * 3.4 + i * 1.1)) * 4;
      SPR.blit(ctx, SPR.gf[i], gx, fy - hop, 2, side > 0);
    }
    SPR.blit(ctx, SPR.player.idle[Math.floor(t * 2) % 2], cx, fy, 2.6);
    // confetti hearts & sparkles
    for (var c = 0; c < 16; c++) {
      var px0 = (SPR.rnd01(c * 3.3) * VW + Math.sin(t + c) * 20 + VW) % VW;
      var py0 = ((t * 30 + c * 43) % 250);
      var col = ['#ff4fa3', '#ffd23d', '#4de1ff', '#ff5a6e'][c % 4];
      if (c % 2) SPR.heart(ctx, px0, py0, 1, col);
      else SPR.px(ctx, px0, py0, 3, 3, col);
    }
    centerText(ctx, 'MISSION COMPLETE', VW / 2, 18, 12, '#ffe08a', '#2a0f22');
  };

  // E2 — 이별 통보
  ENDING_DRAW[1] = function (ctx, VW, VH, t, st) {
    var cam = 140 + t * 5;
    SPR.drawBackground(ctx, 'city', cam, t + 50, VW, VH);
    SPR.drawGround(ctx, 'city', cam, VW, 224);
    ctx.fillStyle = 'rgba(36,48,108,0.42)';
    ctx.fillRect(0, 0, VW, VH);
    var fy = 225;
    var step = st.stepIdx;
    var hx = Math.max(46, VW * 0.19);
    var trem = step === 1 ? Math.sin(t * 42) * 1.3 : 0;

    // Min-gyu (left)
    SPR.ell(ctx, hx, fy, 16, 3, 'rgba(0,0,0,0.4)');
    SPR.blit(ctx, SPR.player.idle[Math.floor(t * 2) % 2], hx + trem, fy, 2.6, false);
    if (step === 1) {
      var dropY = fy - 60 - ((t * 22) % 7);
      SPR.px(ctx, hx + 15, dropY, 3, 5, '#4de1ff');
      SPR.px(ctx, hx + 16, dropY - 1, 1, 1, '#c8f7ff');
    }

    // Girls gather on right (spread in a row), whisper then step forward
    var gather = Math.min(1, t / 1.2);
    for (var i = 0; i < 8; i++) {
      var baseX = VW * 0.665 + (i - 3.5) * 27;
      var approach = Math.min(26, t * 7 * gather) + (step >= 1 ? 8 : 0) + (step >= 2 ? Math.min(16, st.stepT * 8) : 0);
      var gx = baseX - approach;
      var gx2 = Math.max(hx + 40, gx);
      SPR.blit(ctx, SPR.gf[i], gx2, fy, 2, false);
      // whisper bubbles on step 0
      if (step === 0 && t > 0.4 && t < 3.2 && (i % 2 === 0)) {
        var bx = gx2 + (i % 4 === 0 ? 2 : -2), byy = fy - 70 + (i % 4 === 0 ? 0 : 6);
        SPR.px(ctx, bx - 8, byy - 9, 16, 10, '#f4f4ff');
        SPR.px(ctx, bx - 2, byy + 1, 3, 3, '#f4f4ff');
        SPR.px(ctx, bx - 5, byy - 6, 3, 2, '#7a7a96'); SPR.px(ctx, bx, byy - 6, 2, 2, '#7a7a96'); SPR.px(ctx, bx + 4, byy - 6, 2, 2, '#7a7a96');
      }
    }
    // heavy blue vignette
    var vg = ctx.createLinearGradient(0, 0, 0, VH);
    vg.addColorStop(0, 'rgba(10,10,40,0.45)'); vg.addColorStop(0.4, 'rgba(10,10,40,0)'); vg.addColorStop(1, 'rgba(10,10,40,0.45)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);
  };

  // E3 — 능력의 상실
  ENDING_DRAW[2] = function (ctx, VW, VH, t, st) {
    var g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#070512'); g.addColorStop(1, '#1b0f33');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    // faint glow pool
    var rg = ctx.createRadialGradient(VW / 2, 150, 10, VW / 2, 150, 170);
    rg.addColorStop(0, 'rgba(77,225,255,0.12)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, VW, VH);
    SPR.ell(ctx, VW / 2, 228, 90, 9, '#120a24');

    var cx = VW / 2, fy = 227, s = 3.2;
    var dissolveStart = 0.5, stagger = 0.42, fadeDur = 1.0;
    var allGoneT = dissolveStart + 5 * stagger + fadeDur; // ≈ 3.6
    var smokeT = allGoneT + 0.55;

    // dust rising from each dissolving leg
    var specs = SPR.legSpecs('normal');
    for (var i = 0; i < 6; i++) {
      var dt0 = dissolveStart + i * stagger;
      if (t > dt0 && t < dt0 + 2.0) {
        var k = (t - dt0) / 2.0;
        for (var p = 0; p < 6; p++) {
          var r1 = SPR.rnd01(i * 13 + p * 7.3);
          var dx = (r1 - 0.5) * 70 * (0.4 + k);
          var dy = -k * 70 - r1 * 14;
          var col = p % 2 ? '#c8f7ff' : '#ffc83d';
          SPR.px(ctx, cx + specs[i][4] * s * 0.75 + dx, fy + specs[i][5] * s * 0.85 + dy, 2 + (p % 2), 2 + (p % 2), col);
          if (p === 0) SPR.ell(ctx, cx + specs[i][4] * s * 0.75 + dx, fy + specs[i][5] * s * 0.85 + dy, 3, 3, 'rgba(200,247,255,' + (0.35 * (1 - k)).toFixed(2) + ')');
        }
      }
    }

    if (t < allGoneT) {
      // still losing legs
      var legs = [];
      for (var j = 0; j < 6; j++) {
        var dj = dissolveStart + j * stagger;
        if (t >= dj) continue;
        var remain = Math.min(1, (dj - t) / fadeDur);
        legs.push({ i: j, shrink: 0.35 + 0.65 * remain, alpha: 0.45 + 0.55 * remain });
      }
      if (legs.length) blitCustomLegs(ctx, cx, fy, s, legs, t, 1.4);
      var body = t < 1.2 ? SPR.player.nolegsUlt : SPR.player.nolegs;
      SPR.blit(ctx, body, cx, fy, s);
    } else if (t < smokeT) {
      // tries to shoot a web — weak sputter
      SPR.blit(ctx, SPR.player.nolegsShoot, cx, fy, s);
      var hx = cx + 30, hy = fy - 55;
      var len = Math.min(14, (t - allGoneT) * 30);
      SPR.drawWebLine(ctx, hx, hy, hx + len, hy - len * 1.1, 'rgba(200,247,255,0.6)');
    } else {
      // puff of smoke, then ordinary man
      SPR.blit(ctx, SPR.player.humanIdle[Math.floor(t * 2) % 2], cx, fy, s);
      var sp = t - smokeT;
      if (sp < 1.5) {
        var a = Math.max(0, 1 - sp / 1.5);
        var r = 6 + sp * 24;
        SPR.ell(ctx, cx + 30, fy - 56 - sp * 10, r, r * 0.8, 'rgba(225,225,235,' + (0.55 * a).toFixed(2) + ')');
        SPR.ell(ctx, cx + 42, fy - 66 - sp * 14, r * 0.7, r * 0.6, 'rgba(205,205,220,' + (0.45 * a).toFixed(2) + ')');
        SPR.ell(ctx, cx + 20, fy - 70 - sp * 8, r * 0.5, r * 0.45, 'rgba(235,235,245,' + (0.4 * a).toFixed(2) + ')');
      }
    }
    // ambient motes
    for (var m = 0; m < 22; m++) {
      var mx0 = SPR.rnd01(m * 5.1) * VW;
      var my0 = 258 - ((t * 16 + m * 33) % 250);
      SPR.px(ctx, mx0, my0, 2, 2, m % 3 === 0 ? 'rgba(255,200,61,0.5)' : 'rgba(77,225,255,0.42)');
    }
  };

  // E4 — 평범한 남자
  ENDING_DRAW[3] = function (ctx, VW, VH, t, st) {
    var scroll = 80 + t * 24;
    SPR.drawBackground(ctx, 'city', scroll, t + 80, VW, VH);
    SPR.drawGround(ctx, 'city', scroll, VW, 224);
    // night slowly falls
    var night = Math.min(0.66, 0.16 + t * 0.035);
    ctx.fillStyle = 'rgba(10,10,44,' + night.toFixed(2) + ')';
    ctx.fillRect(0, 0, VW, VH);
    // streetlamp
    var lampX = VW * 0.72;
    SPR.px(ctx, lampX, 92, 4, 132, '#0e0a1c');
    SPR.px(ctx, lampX, 92, 28, 4, '#0e0a1c');
    SPR.px(ctx, lampX + 20, 96, 9, 5, '#ffe6a8');
    var lg = ctx.createLinearGradient(0, 100, 0, 230);
    lg.addColorStop(0, 'rgba(255,222,150,0.38)'); lg.addColorStop(1, 'rgba(255,222,150,0.02)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.moveTo(lampX + 24, 100); ctx.lineTo(lampX + 62, 230); ctx.lineTo(lampX - 16, 230); ctx.closePath(); ctx.fill();
    SPR.ell(ctx, lampX + 24, 230, 40, 5, 'rgba(255,222,150,0.16)');
    // walking alone
    var cx = VW * 0.42;
    SPR.ell(ctx, cx + 6, 225, 20, 4, 'rgba(0,0,0,0.45)');
    var wf = Math.floor(t * 7) % 4;
    SPR.blit(ctx, SPR.player.humanWalk[wf], cx, 225, 2.8, false);
    // drifting leaves
    for (var i = 0; i < 5; i++) {
      var px0 = (SPR.rnd01(i * 3.1) * VW + t * 20 * (i % 2 ? 1 : -0.5) + VW) % VW;
      var py0 = ((t * 22 + i * 40) % 190) + 24;
      SPR.px(ctx, px0, py0, 3, 2, '#8a6a4a');
      SPR.px(ctx, px0 + 1, py0 + 2, 2, 1, '#6a4a34');
    }
  };

  // E5 — 최종 타이틀 (typography is DOM; canvas is a dark drifting backdrop)
  ENDING_DRAW[4] = function (ctx, VW, VH, t) {
    var g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#04030a'); g.addColorStop(0.5, '#110616'); g.addColorStop(1, '#1c0a10');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    var rg = ctx.createRadialGradient(VW / 2, 130, 10, VW / 2, 130, 220);
    rg.addColorStop(0, 'rgba(224,38,63,0.20)');
    rg.addColorStop(0.5, 'rgba(77,225,255,0.06)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, VW, VH);
    // faint web lines
    ctx.strokeStyle = 'rgba(130,140,180,0.09)';
    ctx.lineWidth = 1;
    for (var i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo(0, 44 + i * 28); ctx.lineTo(VW, 44 + i * 28); ctx.stroke();
    }
    for (var j = 0; j < 9; j++) {
      ctx.beginPath(); ctx.moveTo(60 + j * 70, 0); ctx.lineTo(20 + j * 70, VH); ctx.stroke();
    }
    // drifting dust & fading hearts
    for (var k = 0; k < 26; k++) {
      var px0 = SPR.rnd01(k * 7.7) * VW + Math.sin(t * 0.5 + k) * 12;
      var py0 = VH - ((t * 10 + k * 37) % VH);
      var col = k % 4 === 0 ? 'rgba(255,79,163,0.5)' : (k % 4 === 1 ? 'rgba(77,225,255,0.45)' : 'rgba(255,200,120,0.32)');
      if (k % 7 === 0) SPR.heart(ctx, px0, py0, 1, col);
      else SPR.px(ctx, px0, py0, 2, 2, col);
    }
  };

  return {
    init: init,
    playOpening: playOpening,
    playEnding: playEnding,
    stop: stop,
    isActive: function () { return S.active; },
    getState: function () {
      return {
        active: S.active, mode: S.mode, sceneIdx: S.sceneIdx, stepIdx: S.stepIdx,
        sceneT: S.sceneT, stepT: S.stepT, typingDone: !!(S.typing && S.typing.done),
        finalDone: S.finalDone, startShown: S.startShown
      };
    },
    // test / debug helpers
    _debugNextScene: function () { showScene(Math.min(scenes().length - 1, S.sceneIdx + 1)); },
    _debugShowScene: function (i) { showScene(i); },
    _debugFinishEnding: function () { finishEnding(); }
  };
})();
