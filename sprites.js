/* ============================================================
   SPIDER-MAN: 민규의 구출 작전 — sprites.js
   Procedural high-craft 2D pixel art renderer (offscreen canvases)
   ============================================================ */
window.SPR = (function () {
  'use strict';

  var VH = 270, GY = 224;
  var DATA = window.DATA;

  /* ---------------- low-level pixel helpers ---------------- */
  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    return { c: c, x: x, w: w, h: h };
  }
  function px(x, a, b, w, h, col) {
    if (!col) return;
    x.fillStyle = col;
    x.fillRect(a | 0, b | 0, w | 0, h | 0);
  }
  function ell(x, cx, cy, rx, ry, col) {
    x.fillStyle = col;
    for (var dy = -ry; dy <= ry; dy++) {
      var q = 1 - (dy * dy) / (ry * ry);
      if (q < 0) q = 0;
      var hw = Math.floor(rx * Math.sqrt(q));
      x.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2 + 1, 1);
    }
  }
  function line(x, x0, y0, x1, y1, thick, col) {
    x.fillStyle = col;
    var dx = x1 - x0, dy = y1 - y0;
    var steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
    for (var i = 0; i <= steps; i++) {
      var xx = Math.round(x0 + dx * i / steps - thick / 2);
      var yy = Math.round(y0 + dy * i / steps - thick / 2);
      x.fillRect(xx, yy, thick, thick);
    }
  }
  function heart(x, cx, cy, s, col) {
    // pixel heart: s = scale unit (1 => ~9x8)
    x.fillStyle = col;
    var p = [
      [0, 0, 4, 1], [5, 0, 4, 1],
      [0, 1, 9, 2],
      [1, 3, 7, 1],
      [2, 4, 5, 1],
      [3, 5, 3, 1],
      [4, 6, 1, 1]
    ];
    for (var i = 0; i < p.length; i++) x.fillRect(cx + (p[i][0] - 4.5) * s, cy + (p[i][1] - 3.5) * s, p[i][2] * s, p[i][3] * s);
  }
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function rnd01(n) {
    var v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  }

  /* ---------------- tint cache (hit flash) ---------------- */
  var tintCache = new WeakMap();
  function tinted(canvas, col) {
    var key = col || '#ffffff';
    var m = tintCache.get(canvas);
    if (!m) { m = {}; tintCache.set(canvas, m); }
    if (m[key]) return m[key];
    var t = mk(canvas.width, canvas.height);
    t.x.drawImage(canvas, 0, 0);
    t.x.globalCompositeOperation = 'source-in';
    t.x.fillStyle = key;
    t.x.fillRect(0, 0, canvas.width, canvas.height);
    m[key] = t.c;
    return t.c;
  }

  function blit(ctx, canvas, x, y, scale, flip, flash) {
    scale = scale || 1;
    var w = canvas.width, h = canvas.height;
    var ax = w / 2, ay = h - 2; // anchor: bottom-center (2px margin)
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));
    if (flip) ctx.scale(-1, 1);
    ctx.scale(scale, scale);
    ctx.drawImage(canvas, -ax, -ay);
    if (flash) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.85;
      ctx.drawImage(tinted(canvas), -ax, -ay);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /* ============================================================
     MIN-GYU (player) — crimson/navy spider-suit + mechanical legs
     ============================================================ */
  var C = {
    out: '#1b0c16',
    cr: '#e0263f', crD: '#8f1228', crL: '#ff5a6e',
    nv: '#1c2a4f', nvD: '#0e1630', nvL: '#33497f',
    cy: '#4de1ff', cyD: '#1f8fb8', cyL: '#c8f7ff',
    gold: '#ffc83d', goldD: '#b07d12',
    skin: '#ffd3a8', skinD: '#d99b6c',
    hair: '#17141f', white: '#f4f8ff', black: '#0a0a12'
  };

  function legSpecs(mode) {
    if (mode === 'spread') {
      return [
        [-3, -16, -11, -27, -8, -33],
        [-4, -15, -14, -22, -20, -26],
        [-4, -13, -15, -12, -22, -10],
        [-4, -11, -12, -4, -18, 1],
        [3, -16, 11, -27, 8, -33],
        [4, -15, 14, -22, 20, -26],
        [4, -13, 15, -12, 22, -10],
        [4, -11, 12, -4, 18, 1]
      ];
    }
    if (mode === 'tuck') {
      return [
        [-3, -16, -8, -22, -11, -27],
        [-4, -14, -11, -17, -14, -20],
        [-4, -12, -8, -10, -10, -15],
        [3, -16, 8, -22, 11, -27],
        [4, -14, 11, -17, 14, -20],
        [4, -12, 8, -10, 10, -15]
      ];
    }
    return [
      [-3, -16, -9, -23, -14, -18],
      [-4, -14, -12, -17, -17, -11],
      [-4, -12, -10, -9, -15, -4],
      [3, -16, 9, -23, 14, -18],
      [4, -14, 12, -17, 17, -11],
      [4, -12, 10, -9, 15, -4]
    ];
  }

  function drawSpiderLeg(ctx, cx, by, spec, wave, color) {
    var rx = cx + spec[0], ry = by + spec[1];
    var kx = cx + spec[2], ky = by + spec[3] + wave;
    var tx = cx + spec[4], ty = by + spec[5] + wave * 1.5;
    line(ctx, rx, ry, kx, ky, 3, '#3d2608');
    line(ctx, kx, ky, tx, ty, 3, '#3d2608');
    line(ctx, rx, ry, kx, ky, 1, color || C.gold);
    line(ctx, kx, ky, tx, ty, 1, color || C.gold);
    px(ctx, kx - 1, ky - 1, 2, 2, C.cy);
    px(ctx, tx - 1, ty - 1, 2, 2, C.cyL);
  }

  function buildMingyu(pose, frame, noLegs) {
    // canvas 48x42, feet anchor bottom-center (24, 42)
    var S = mk(48, 44);
    var ctx = S.x, cx = 24, by = 42;
    var i, spec, wave;

    var legsMode = 'normal';
    if (pose === 'jump' || pose === 'zip' || pose === 'swing') legsMode = 'tuck';
    if (pose === 'ult') legsMode = 'spread';
    if (noLegs) legsMode = 'none';

    // --- animation params ---
    var bob = 0, lean = 0;
    var fo = 0, fu = 0, bo = 0, bu = 0; // front/back leg offsets & lifts
    var armMode = 'side'; // side | shoot | up | out | down
    var hurtFace = false;

    if (pose === 'idle') { bob = frame ? 1 : 0; }
    else if (pose === 'run') {
      bob = [0, -1, 0, -1, 0, -1][frame];
      fo = [2, 3, 1, -2, -3, -1][frame];
      fu = [0, 0, 1, 0, 0, 1][frame];
      bo = [-2, -3, -1, 2, 3, 1][frame];
      bu = [1, 0, 0, 1, 0, 0][frame];
      lean = 1;
    }
    else if (pose === 'jump') { bob = 0; fo = 2; fu = 2; bo = -2; bu = 3; }
    else if (pose === 'fall') { bob = 0; fo = 3; fu = 0; bo = -3; bu = 0; }
    else if (pose === 'zip' || pose === 'swing') { armMode = 'up'; fo = 1; fu = 2; bo = -1; bu = 3; }
    else if (pose === 'shoot') { armMode = 'shoot'; bob = frame ? 0 : -1; lean = frame ? 0 : 1; }
    else if (pose === 'melee') { armMode = 'down'; lean = 2; fo = 2; bo = -2; }
    else if (pose === 'ult') { armMode = 'out'; bob = -1; }
    else if (pose === 'hurt') { hurtFace = true; bob = 2; lean = -1; armMode = 'out'; }

    // --- spider legs (behind body) ---
    if (legsMode !== 'none') {
      var specs = legSpecs(legsMode);
      var amp = pose === 'run' ? 2.2 : (pose === 'ult' ? 0.8 : 1.2);
      var ph = pose === 'run' ? frame * 1.05 : (frame || 0) * 0.8;
      for (i = 0; i < specs.length; i++) {
        wave = Math.sin(ph + i * 1.35) * amp;
        drawSpiderLeg(ctx, cx, by + bob, specs[i], wave);
      }
    }

    var y0 = by + bob;
    var hx = cx + lean;

    // ================= body =================
    // back arm
    if (armMode === 'out') {
      px(ctx, hx - 11, y0 - 18, 6, 3, C.out); px(ctx, hx - 10, y0 - 17, 5, 2, C.cr);
      px(ctx, hx - 12, y0 - 18, 2, 3, C.nv);
    } else {
      px(ctx, hx - 8, y0 - 17, 3, 6, C.crD);
      px(ctx, hx - 8, y0 - 12, 3, 2, C.nvD);
    }

    // legs
    // back leg
    var blx = hx - 4 + bo, bly = y0 - 10;
    px(ctx, blx, bly, 3, 5 - bu, C.nvD);
    px(ctx, blx - 1, y0 - 5 - bu, 5, 4, C.out);
    px(ctx, blx, y0 - 4 - bu, 3, 3, C.crD);
    px(ctx, blx, y0 - 2 - bu, 3, 1, C.cyD);
    // front leg
    var flx = hx + 1 + fo, fly = y0 - 10;
    px(ctx, flx, fly, 3, 5 - fu, C.nv);
    px(ctx, flx - 1, y0 - 5 - fu, 5, 4, C.out);
    px(ctx, flx, y0 - 4 - fu, 3, 3, C.cr);
    px(ctx, flx + 2, y0 - 4 - fu, 1, 3, C.crL);
    px(ctx, flx, y0 - 2 - fu, 3, 1, C.cy);

    // torso
    px(ctx, hx - 6, y0 - 19, 12, 9, C.out);
    px(ctx, hx - 5, y0 - 18, 10, 7, C.nv);
    px(ctx, hx - 5, y0 - 18, 10, 2, C.nvL);
    // chest plate
    px(ctx, hx - 3, y0 - 17, 6, 5, C.cr);
    px(ctx, hx - 3, y0 - 17, 2, 2, C.crL);
    // gold spider emblem (original emblem: diamond + legs)
    px(ctx, hx - 1, y0 - 16, 3, 3, C.gold);
    px(ctx, hx - 3, y0 - 16, 2, 1, C.gold);
    px(ctx, hx + 2, y0 - 16, 2, 1, C.gold);
    px(ctx, hx - 3, y0 - 14, 2, 1, C.gold);
    px(ctx, hx + 2, y0 - 14, 2, 1, C.gold);
    px(ctx, hx, y0 - 16, 1, 1, C.white);
    // belt
    px(ctx, hx - 6, y0 - 12, 12, 2, C.gold);
    px(ctx, hx - 1, y0 - 12, 3, 2, C.goldD);
    px(ctx, hx, y0 - 11, 1, 1, C.white);

    // shoulders
    px(ctx, hx - 7, y0 - 19, 4, 4, C.out);
    px(ctx, hx - 6, y0 - 18, 3, 3, C.cr);
    px(ctx, hx - 6, y0 - 18, 3, 1, C.crL);
    px(ctx, hx + 3, y0 - 19, 4, 4, C.out);
    px(ctx, hx + 4, y0 - 18, 3, 3, C.cr);
    px(ctx, hx + 4, y0 - 18, 3, 1, C.crL);

    // front arm
    if (armMode === 'shoot') {
      var rx = hx + (frame ? 5 : 6);
      px(ctx, hx + 4, y0 - 18, 5, 4, C.out);
      px(ctx, hx + 5, y0 - 17, 3, 2, C.cr);
      px(ctx, rx, y0 - 17, 6, 3, C.out);
      px(ctx, rx, y0 - 16, 6, 1, C.cr);
      px(ctx, rx + 4, y0 - 17, 3, 3, C.nv);
      px(ctx, rx + 6, y0 - 16, 1, 1, C.cy);
    } else if (armMode === 'up') {
      px(ctx, hx + 4, y0 - 23, 4, 8, C.out);
      px(ctx, hx + 5, y0 - 22, 2, 7, C.cr);
      px(ctx, hx + 5, y0 - 25, 3, 3, C.nv);
      px(ctx, hx + 6, y0 - 26, 1, 1, C.cy);
    } else if (armMode === 'out') {
      px(ctx, hx + 5, y0 - 18, 6, 3, C.out);
      px(ctx, hx + 6, y0 - 17, 5, 2, C.cr);
      px(ctx, hx + 10, y0 - 18, 2, 3, C.nv);
    } else if (armMode === 'down') {
      px(ctx, hx + 4, y0 - 16, 4, 4, C.out);
      px(ctx, hx + 5, y0 - 15, 3, 3, C.cr);
      px(ctx, hx + 6, y0 - 12, 3, 3, C.nv);
    } else {
      px(ctx, hx + 4, y0 - 18, 4, 6, C.out);
      px(ctx, hx + 5, y0 - 17, 2, 5, C.cr);
      px(ctx, hx + 5, y0 - 12, 2, 2, C.nv);
      px(ctx, hx + 5, y0 - 11, 2, 1, C.cy);
    }

    // ================= head =================
    var hy = y0 - 28;
    px(ctx, hx - 6, hy, 12, 11, C.out);
    px(ctx, hx - 5, hy + 1, 10, 9, C.cr);
    px(ctx, hx - 5, hy + 1, 10, 2, C.crL);
    px(ctx, hx - 5, hy + 7, 10, 3, C.crD);
    // mask seam
    px(ctx, hx, hy + 3, 1, 6, C.crD);
    // eyes — big cyan lenses
    px(ctx, hx - 4, hy + 3, 4, 3, C.nvD);
    px(ctx, hx + 1, hy + 3, 4, 3, C.nvD);
    if (hurtFace) {
      px(ctx, hx - 3, hy + 4, 1, 1, C.cy); px(ctx, hx - 1, hy + 4, 1, 1, C.cy);
      px(ctx, hx + 2, hy + 4, 1, 1, C.cy); px(ctx, hx + 4, hy + 4, 1, 1, C.cy);
    } else {
      px(ctx, hx - 3, hy + 4, 2, 1, C.cy); px(ctx, hx - 4, hy + 5, 1, 1, C.cy);
      px(ctx, hx + 2, hy + 4, 2, 1, C.cy); px(ctx, hx + 1, hy + 5, 1, 1, C.cy);
      px(ctx, hx - 3, hy + 4, 1, 1, C.cyL); px(ctx, hx + 2, hy + 4, 1, 1, C.cyL);
    }
    // forehead emblem
    px(ctx, hx - 1, hy + 2, 2, 1, C.gold);
    // gold web cheek lines
    px(ctx, hx - 5, hy + 8, 1, 1, C.gold);
    px(ctx, hx + 4, hy + 8, 1, 1, C.gold);

    return S.c;
  }

  /* ---------------- human (ending) Min-gyu ---------------- */
  function buildHuman(pose, frame) {
    var S = mk(36, 44);
    var ctx = S.x, cx = 18, by = 42;
    var bob = 0, fo = 0, bo = 0, fu = 0, bu = 0, arm = 'side';
    if (pose === 'walk') {
      bob = [0, -1, 0, -1][frame];
      fo = [2, 1, -2, -1][frame]; bo = [-2, 0, 2, 0][frame];
      fu = [0, 1, 0, 1][frame]; bu = [1, 0, 1, 0][frame];
      arm = 'walk';
    } else if (pose === 'shoot') {
      arm = 'up';
    }
    var y0 = by + bob;

    // legs (jeans)
    px(ctx, cx - 4 + bo, y0 - 11, 4, 8 - bu, '#1a1420');
    px(ctx, cx - 3 + bo, y0 - 10, 2, 7 - bu, '#3b5b8f');
    px(ctx, cx - 4 + bo, y0 - 5 - bu, 5, 4, '#101018');
    px(ctx, cx - 4 + bo, y0 - 3 - bu, 5, 2, '#e8e8f0');
    px(ctx, cx + fo, y0 - 11, 4, 8 - fu, '#1a1420');
    px(ctx, cx + 1 + fo, y0 - 10, 2, 7 - fu, '#3b5b8f');
    px(ctx, cx + fo, y0 - 5 - fu, 5, 4, '#101018');
    px(ctx, cx + fo, y0 - 3 - fu, 5, 2, '#e8e8f0');

    // hoodie torso
    px(ctx, cx - 7, y0 - 21, 14, 11, '#141018');
    px(ctx, cx - 6, y0 - 20, 12, 9, '#7c8494');
    px(ctx, cx - 6, y0 - 20, 12, 2, '#9aa3b5');
    px(ctx, cx - 1, y0 - 20, 2, 9, '#5b6272');
    px(ctx, cx - 3, y0 - 12, 6, 2, '#5b6272');
    // arms
    if (arm === 'up') {
      px(ctx, cx + 5, y0 - 28, 4, 9, '#141018'); px(ctx, cx + 6, y0 - 27, 2, 8, '#7c8494');
      px(ctx, cx + 5, y0 - 30, 4, 4, '#ffd3a8');
    } else if (arm === 'walk') {
      px(ctx, cx - 8, y0 - 20 + (frame % 2 ? 1 : 0), 3, 7, '#5b6272');
      px(ctx, cx + 5, y0 - 20 + (frame % 2 ? 0 : 1), 3, 7, '#7c8494');
    } else {
      px(ctx, cx - 8, y0 - 20, 3, 8, '#5b6272');
      px(ctx, cx + 5, y0 - 20, 3, 8, '#7c8494');
      px(ctx, cx - 8, y0 - 13, 3, 2, '#ffd3a8');
      px(ctx, cx + 5, y0 - 13, 3, 2, '#ffd3a8');
    }

    // head
    var hy = y0 - 33;
    px(ctx, cx - 5, hy, 10, 11, '#141018');
    px(ctx, cx - 4, hy + 2, 8, 8, C.skin);
    px(ctx, cx - 4, hy + 7, 8, 3, C.skinD);
    // hair
    px(ctx, cx - 5, hy - 1, 10, 4, C.hair);
    px(ctx, cx - 6, hy + 1, 2, 4, C.hair);
    px(ctx, cx + 4, hy + 1, 2, 3, C.hair);
    px(ctx, cx - 2, hy + 3, 3, 1, C.hair);
    px(ctx, cx + 2, hy + 3, 2, 1, C.hair);
    // tired eyes
    px(ctx, cx - 3, hy + 5, 2, 1, '#1a1420');
    px(ctx, cx + 1, hy + 5, 2, 1, '#1a1420');
    px(ctx, cx - 3, hy + 6, 1, 1, '#5b4a52');
    px(ctx, cx + 2, hy + 6, 1, 1, '#5b4a52');
    // mouth
    px(ctx, cx - 1, hy + 8, 2, 1, '#9a5a5a');

    return S.c;
  }

  var P = {};
  function buildPlayerSet() {
    P.idle = [buildMingyu('idle', 0), buildMingyu('idle', 1)];
    P.run = [];
    for (var i = 0; i < 6; i++) P.run.push(buildMingyu('run', i));
    P.jump = buildMingyu('jump', 0);
    P.fall = buildMingyu('fall', 0);
    P.zip = buildMingyu('zip', 0);
    P.swing = P.zip;
    P.shoot = [buildMingyu('shoot', 0), buildMingyu('shoot', 1)];
    P.melee = buildMingyu('melee', 0);
    P.ult = buildMingyu('ult', 0);
    P.hurt = buildMingyu('hurt', 0);
    P.nolegs = buildMingyu('idle', 0, true); // body only (cutscene dissolve)
    P.nolegsShoot = buildMingyu('shoot', 0, true);
    P.nolegsUlt = buildMingyu('ult', 0, true);
    P.humanIdle = [buildHuman('idle', 0), buildHuman('idle', 1)];
    P.humanWalk = [buildHuman('walk', 0), buildHuman('walk', 1), buildHuman('walk', 2), buildHuman('walk', 3)];
    P.humanShoot = buildHuman('shoot', 0);
    P.anchor = { w: 24, h: 28 }; // for reference
  }

  /* ============================================================
     GIRLFRIENDS (8 distinct)
     ============================================================ */
  function buildGirl(idx) {
    var g = DATA.girlfriends[idx];
    var S = mk(24, 32);
    var ctx = S.x, cx = 12, by = 30;
    var out = '#1c1018';
    var hairD = shade(g.hair, -0.28), hairL = shade(g.hair, 0.25);

    // ---- back hair by style ----
    if (g.style === 'long') {
      px(ctx, cx - 6, by - 23, 12, 15, out);
      px(ctx, cx - 5, by - 22, 10, 13, g.hair);
      px(ctx, cx - 5, by - 22, 2, 10, hairL);
    } else if (g.style === 'twintail') {
      px(ctx, cx - 9, by - 22, 4, 10, out); px(ctx, cx - 8, by - 21, 2, 8, g.hair);
      px(ctx, cx + 5, by - 22, 4, 10, out); px(ctx, cx + 6, by - 21, 2, 8, g.hair);
      px(ctx, cx - 5, by - 22, 10, 9, g.hair);
    } else if (g.style === 'bob') {
      px(ctx, cx - 7, by - 24, 14, 11, out);
      px(ctx, cx - 6, by - 23, 12, 9, g.hair);
    } else if (g.style === 'ponytail') {
      px(ctx, cx + 4, by - 24, 5, 12, out);
      px(ctx, cx + 5, by - 23, 3, 10, g.hair);
      px(ctx, cx + 5, by - 23, 1, 6, hairL);
      px(ctx, cx - 5, by - 23, 10, 9, g.hair);
    } else if (g.style === 'wavy') {
      px(ctx, cx - 7, by - 23, 14, 15, out);
      px(ctx, cx - 6, by - 22, 12, 13, g.hair);
      for (var w = 0; w < 4; w++) {
        px(ctx, cx - 8 + (w % 2) * 1, by - 18 + w * 3, 2, 2, g.hair);
        px(ctx, cx + 5 - (w % 2) * 1, by - 18 + w * 3, 2, 2, g.hair);
      }
    } else if (g.style === 'bun') {
      px(ctx, cx - 3, by - 29, 6, 5, out); px(ctx, cx - 2, by - 28, 4, 3, g.hair);
      px(ctx, cx - 5, by - 24, 10, 9, g.hair);
    } else if (g.style === 'braid') {
      px(ctx, cx + 4, by - 22, 4, 14, out); px(ctx, cx + 5, by - 21, 2, 12, g.hair);
      for (var b = 0; b < 4; b++) px(ctx, cx + 5, by - 18 + b * 3, 2, 1, hairD);
      px(ctx, cx - 5, by - 24, 10, 9, g.hair);
    } else { // short
      px(ctx, cx - 5, by - 25, 10, 7, g.hair);
      px(ctx, cx - 5, by - 25, 10, 2, hairL);
    }

    // ---- legs / shoes ----
    px(ctx, cx - 3, by - 5, 2, 4, C.skinD);
    px(ctx, cx + 1, by - 5, 2, 4, C.skinD);
    px(ctx, cx - 4, by - 2, 3, 2, g.accent);
    px(ctx, cx + 1, by - 2, 3, 2, g.accent);

    // ---- dress / outfit ----
    px(ctx, cx - 5, by - 15, 10, 11, out);
    px(ctx, cx - 4, by - 14, 8, 9, g.outfit);
    px(ctx, cx - 5, by - 9, 10, 5, g.outfit);
    px(ctx, cx - 4, by - 14, 8, 2, g.accent);
    px(ctx, cx - 1, by - 12, 2, 4, g.accent);
    px(ctx, cx - 5, by - 6, 10, 1, g.accent);
    // arms
    px(ctx, cx - 6, by - 14, 2, 6, out); px(ctx, cx - 6, by - 13, 1, 5, g.outfit);
    px(ctx, cx + 4, by - 14, 2, 6, out); px(ctx, cx + 5, by - 13, 1, 5, g.outfit);

    // ---- head ----
    var hy = by - 24;
    px(ctx, cx - 5, hy, 10, 10, out);
    px(ctx, cx - 4, hy + 1, 8, 8, C.skin);
    px(ctx, cx - 4, hy + 6, 8, 3, C.skinD);
    // bangs
    px(ctx, cx - 5, hy, 10, 3, g.hair);
    px(ctx, cx - 5, hy + 1, 10, 1, hairL);
    px(ctx, cx - 4, hy + 3, 2, 1, g.hair);
    px(ctx, cx + 2, hy + 3, 2, 1, g.hair);
    // eyes
    px(ctx, cx - 3, hy + 4, 2, 2, '#2a1a2a');
    px(ctx, cx + 1, hy + 4, 2, 2, '#2a1a2a');
    px(ctx, cx - 3, hy + 4, 1, 1, '#ffffff');
    px(ctx, cx + 1, hy + 4, 1, 1, '#ffffff');
    // blush & smile
    px(ctx, cx - 4, hy + 6, 1, 1, '#ff9aa8');
    px(ctx, cx + 3, hy + 6, 1, 1, '#ff9aa8');
    px(ctx, cx - 1, hy + 7, 2, 1, '#c04a62');

    return S.c;
  }

  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    function f(v) {
      if (amt < 0) v = v * (1 + amt); else v = v + (255 - v) * amt;
      return Math.max(0, Math.min(255, Math.round(v)));
    }
    return '#' + ((1 << 24) + (f(r) << 16) + (f(g) << 8) + f(b)).toString(16).slice(1);
  }

  /* ============================================================
     ENEMIES (5 types)
     ============================================================ */
  function buildGrunt(frame) {
    var S = mk(28, 28), ctx = S.x, cx = 14, by = 26;
    var bob = (frame % 2) ? 1 : 0;
    var y = by - 16 + bob;
    // legs
    var l = [0, 1, 0, -1][frame];
    px(ctx, cx - 5, by - 4 + l, 3, 4, '#2a1440');
    px(ctx, cx + 2, by - 4 - l, 3, 4, '#2a1440');
    // body blob
    ell(ctx, cx, y + 5, 8, 7, '#1e0d38');
    ell(ctx, cx, y + 5, 7, 6, '#7b4bd6');
    ell(ctx, cx - 2, y + 3, 4, 3, '#a680ff');
    // horns
    px(ctx, cx - 7, y - 2, 2, 3, '#ffd23d');
    px(ctx, cx + 5, y - 2, 2, 3, '#ffd23d');
    // eyes
    px(ctx, cx - 4, y + 3, 3, 2, '#ff3355');
    px(ctx, cx + 1, y + 3, 3, 2, '#ff3355');
    px(ctx, cx - 3, y + 3, 1, 1, '#fff');
    px(ctx, cx + 2, y + 3, 1, 1, '#fff');
    // mouth
    px(ctx, cx - 3, y + 7, 6, 2, '#1e0d38');
    px(ctx, cx - 2, y + 7, 1, 1, '#fff');
    px(ctx, cx + 1, y + 7, 1, 1, '#fff');
    // claws
    px(ctx, cx - 9, y + 5, 2, 3, '#5a31a8');
    px(ctx, cx + 7, y + 5, 2, 3, '#5a31a8');
    return S.c;
  }

  function buildDasher(frame) {
    var S = mk(30, 24), ctx = S.x, cx = 15, by = 22;
    var y = by - 12;
    var run = [0, 1, 0, -1][frame];
    // tail
    px(ctx, cx - 12, y + 2, 6, 2, '#1e0a14');
    px(ctx, cx - 11, y + 2, 5, 1, '#ff6a2b');
    // legs
    px(ctx, cx - 6 + run, by - 4, 2, 4, '#3a1208');
    px(ctx, cx - 2 - run, by - 4, 2, 4, '#3a1208');
    px(ctx, cx + 2 + run, by - 4, 2, 4, '#3a1208');
    px(ctx, cx + 6 - run, by - 4, 2, 4, '#3a1208');
    // body
    ell(ctx, cx, y + 3, 10, 5, '#2a0c10');
    ell(ctx, cx, y + 3, 9, 4, '#ff6a2b');
    ell(ctx, cx - 2, y + 2, 5, 2, '#ffb347');
    // stripes
    px(ctx, cx - 4, y + 1, 2, 5, '#8f2a1a');
    px(ctx, cx, y + 1, 2, 5, '#8f2a1a');
    // head
    ell(ctx, cx + 8, y - 1, 5, 4, '#2a0c10');
    ell(ctx, cx + 8, y - 1, 4, 3, '#ff6a2b');
    px(ctx, cx + 5, y - 4, 2, 2, '#ffd23d'); // horn
    px(ctx, cx + 9, y - 2, 2, 2, '#ffe14d'); // eye
    px(ctx, cx + 10, y - 2, 1, 1, '#ff3355');
    // jaw teeth
    px(ctx, cx + 10, y + 2, 3, 1, '#fff');
    px(ctx, cx + 11, y + 3, 1, 1, '#fff');
    return S.c;
  }

  function buildSpitter(frame) {
    var S = mk(28, 30), ctx = S.x, cx = 14, by = 28;
    var open = frame === 1;
    // stalk
    px(ctx, cx - 2, by - 12, 4, 12, '#123822');
    px(ctx, cx - 1, by - 12, 2, 12, '#1f6b3d');
    // leaves
    px(ctx, cx - 8, by - 4, 7, 2, '#1f8a4d');
    px(ctx, cx + 1, by - 4, 7, 2, '#1f8a4d');
    px(ctx, cx - 6, by - 6, 4, 2, '#2fc46e');
    px(ctx, cx + 2, by - 6, 4, 2, '#2fc46e');
    // bulb head
    ell(ctx, cx, by - 17, 8, 8, '#0e2c1a');
    ell(ctx, cx, by - 17, 7, 7, '#3ecf7a');
    ell(ctx, cx - 2, by - 20, 4, 3, '#9affc4');
    // eye
    px(ctx, cx - 4, by - 21, 3, 3, '#ffd23d');
    px(ctx, cx - 3, by - 20, 1, 1, '#211');
    // mouth
    if (open) {
      ell(ctx, cx + 2, by - 14, 4, 3, '#062010');
      px(ctx, cx + 1, by - 15, 2, 1, '#d9ffe9');
      px(ctx, cx + 4, by - 15, 1, 1, '#d9ffe9');
    } else {
      px(ctx, cx - 1, by - 15, 6, 2, '#062010');
      px(ctx, cx, by - 15, 1, 1, '#d9ffe9');
      px(ctx, cx + 3, by - 15, 1, 1, '#d9ffe9');
    }
    return S.c;
  }

  function buildBrute(frame) {
    var S = mk(42, 40), ctx = S.x, cx = 21, by = 37;
    var sw = [0, 1, 0, -1][frame];
    // legs
    px(ctx, cx - 10, by - 9, 8, 9, '#221c30');
    px(ctx, cx + 2, by - 9, 8, 9, '#221c30');
    px(ctx, cx - 9, by - 4, 6, 2, '#4b4560');
    px(ctx, cx + 3, by - 4, 6, 2, '#4b4560');
    // torso
    ell(ctx, cx, by - 20, 14, 12, '#1a1626');
    ell(ctx, cx, by - 20, 13, 11, '#5b5470');
    ell(ctx, cx - 3, by - 24, 7, 5, '#7a7290');
    // belly plate
    px(ctx, cx - 6, by - 19, 12, 8, '#8b84a8');
    px(ctx, cx - 6, by - 19, 12, 2, '#a9a2c4');
    // cracks glowing
    px(ctx, cx - 2, by - 16, 1, 4, '#ff5a4d');
    px(ctx, cx + 3, by - 17, 1, 3, '#ff5a4d');
    // shoulder pads
    ell(ctx, cx - 13, by - 26, 6, 6, '#1a1626');
    ell(ctx, cx - 13, by - 26, 5, 5, '#7a7290');
    ell(ctx, cx + 13, by - 26, 6, 6, '#1a1626');
    ell(ctx, cx + 13, by - 26, 5, 5, '#7a7290');
    px(ctx, cx - 15, by - 29, 2, 2, '#ffc83d');
    px(ctx, cx + 13, by - 29, 2, 2, '#ffc83d');
    // arms + big fists
    px(ctx, cx - 18, by - 22 + sw, 6, 10, '#1a1626');
    px(ctx, cx - 17, by - 21 + sw, 4, 8, '#5b5470');
    px(ctx, cx - 20, by - 13 + sw, 9, 8, '#6c6488');
    px(ctx, cx - 20, by - 13 + sw, 9, 2, '#8b84a8');
    px(ctx, cx + 12, by - 22 - sw, 6, 10, '#1a1626');
    px(ctx, cx + 13, by - 21 - sw, 4, 8, '#5b5470');
    px(ctx, cx + 11, by - 13 - sw, 9, 8, '#6c6488');
    px(ctx, cx + 11, by - 13 - sw, 9, 2, '#8b84a8');
    // head
    ell(ctx, cx, by - 33, 6, 5, '#1a1626');
    ell(ctx, cx, by - 33, 5, 4, '#6c6488');
    // visor
    px(ctx, cx - 4, by - 34, 8, 2, '#ffe14d');
    px(ctx, cx - 4, by - 34, 2, 2, '#fff7c2');
    // horn
    px(ctx, cx - 1, by - 39, 2, 3, '#d9c9a0');
    return S.c;
  }

  function buildSpecial(frame) {
    var S = mk(32, 36), ctx = S.x, cx = 16, by = 33;
    var f = frame ? 1 : 0;
    // cloak (floating, no legs)
    ell(ctx, cx, by - 12, 9, 10, '#062a30');
    ell(ctx, cx, by - 12 - f, 8, 9, '#1f7f88');
    px(ctx, cx - 6, by - 8 - f, 12, 2, '#2fb3a8');
    // tattered bottom
    px(ctx, cx - 7, by - 3 - f, 2, 3, '#1f7f88');
    px(ctx, cx - 2, by - 2 - f, 2, 3, '#1f7f88');
    px(ctx, cx + 4, by - 3 - f, 2, 3, '#1f7f88');
    // hood
    ell(ctx, cx, by - 24 - f, 7, 7, '#062a30');
    ell(ctx, cx, by - 24 - f, 6, 6, '#2a9aa0');
    ell(ctx, cx, by - 23 - f, 4, 4, '#04202a');
    // glowing eyes
    px(ctx, cx - 3, by - 24 - f, 2, 2, '#aefcff');
    px(ctx, cx + 1, by - 24 - f, 2, 2, '#aefcff');
    // chest core
    px(ctx, cx - 2, by - 16 - f, 4, 4, '#aefcff');
    px(ctx, cx - 1, by - 15 - f, 2, 2, '#ffffff');
    // hood peak
    px(ctx, cx - 1, by - 32 - f, 2, 3, '#2a9aa0');
    return S.c;
  }

  var EN = {
    grunt: { frames: [] }, dasher: { frames: [] }, spitter: { frames: [] },
    brute: { frames: [] }, special: { frames: [] }
  };
  function buildEnemySet() {
    for (var i = 0; i < 4; i++) {
      EN.grunt.frames.push(buildGrunt(i));
      EN.dasher.frames.push(buildDasher(i));
      EN.brute.frames.push(buildBrute(i));
    }
    for (var j = 0; j < 2; j++) {
      EN.spitter.frames.push(buildSpitter(j));
      EN.special.frames.push(buildSpecial(j));
    }
  }

  /* ============================================================
     BOSSES (4)
     ============================================================ */
  function buildCrusher(frame) {
    var S = mk(104, 86), ctx = S.x, cx = 52, by = 82;
    var bob = frame ? 1 : 0;
    var open = frame ? 2 : 0;
    var gy = by; // feet
    // legs (4 stubby clawed)
    for (var i = 0; i < 2; i++) {
      var lx = i ? cx + 16 : cx - 30;
      px(ctx, lx, gy - 16, 14, 16, '#260c12');
      px(ctx, lx + 1, gy - 15, 12, 13, '#7a2626');
      px(ctx, lx + 2, gy - 14, 10, 3, '#a83a32');
      px(ctx, lx, gy - 4, 14, 4, '#1a080c');
      px(ctx, lx + 1, gy - 3, 4, 3, '#ffd9a0');
      px(ctx, lx + 9, gy - 3, 4, 3, '#ffd9a0');
    }
    // body
    var cy = 44 + bob;
    ell(ctx, cx, cy, 37, 27, '#260c12');
    ell(ctx, cx, cy, 35, 25, '#9c2f2a');
    ell(ctx, cx, cy - 7, 29, 15, '#c94a3a');
    ell(ctx, cx - 6, cy - 11, 18, 7, '#ff7a5e');
    // armor plate seams
    px(ctx, cx - 20, cy - 2, 40, 1, '#6e1d1d');
    px(ctx, cx - 14, cy + 8, 28, 1, '#6e1d1d');
    for (var k = 0; k < 5; k++) px(ctx, cx - 24 + k * 12, cy - 16, 2, 4, '#6e1d1d');
    // top spikes
    for (var s = 0; s < 5; s++) {
      var sx = cx - 24 + s * 12;
      px(ctx, sx, cy - 28, 4, 6, '#260c12');
      px(ctx, sx + 1, cy - 32, 2, 5, '#ffd9a0');
      px(ctx, sx + 1, cy - 28, 2, 2, '#c99a6a');
    }
    // eyes
    px(ctx, cx - 16, cy - 4, 9, 5, '#260c12');
    px(ctx, cx - 15, cy - 3, 7, 3, '#ffe14d');
    px(ctx, cx - 13, cy - 3, 2, 2, '#ff5a2a');
    px(ctx, cx + 7, cy - 4, 9, 5, '#260c12');
    px(ctx, cx + 8, cy - 3, 7, 3, '#ffe14d');
    px(ctx, cx + 11, cy - 3, 2, 2, '#ff5a2a');
    // angry brows
    px(ctx, cx - 17, cy - 7, 9, 2, '#5a1515');
    px(ctx, cx + 8, cy - 7, 9, 2, '#5a1515');
    // mouth + mandibles + teeth
    px(ctx, cx - 10, cy + 12, 20, 6, '#260c12');
    px(ctx, cx - 8, cy + 13, 16, 3, '#4a0f14');
    for (var t = 0; t < 4; t++) px(ctx, cx - 7 + t * 4, cy + 13, 2, 2, '#fff2dc');
    px(ctx, cx - 14, cy + 12, 4, 7, '#7a2626');
    px(ctx, cx + 10, cy + 12, 4, 7, '#7a2626');
    // big claws left/right
    var cl = cx - 40 - open, crr = cx + 40 + open;
    ell(ctx, cl, cy + 9, 11, 10, '#260c12');
    ell(ctx, cl, cy + 9, 9, 8, '#a83a32');
    ell(ctx, cl - 2, cy + 7, 5, 4, '#ff7a5e');
    px(ctx, cl + 2, cy + 2 - open, 8, 4, '#260c12');
    px(ctx, cl + 2, cy + 3 - open, 7, 2, '#c94a3a');
    px(ctx, cl + 4, cy + 15 + open, 8, 4, '#260c12');
    px(ctx, cl + 4, cy + 16 + open, 7, 2, '#c94a3a');
    ell(ctx, crr, cy + 9, 11, 10, '#260c12');
    ell(ctx, crr, cy + 9, 9, 8, '#a83a32');
    ell(ctx, crr + 2, cy + 7, 5, 4, '#ff7a5e');
    px(ctx, crr - 10, cy + 2 - open, 8, 4, '#260c12');
    px(ctx, crr - 9, cy + 3 - open, 7, 2, '#c94a3a');
    px(ctx, crr - 12, cy + 15 + open, 8, 4, '#260c12');
    px(ctx, crr - 12, cy + 16 + open, 7, 2, '#c94a3a');

    return S.c;
  }

  function buildMecha(frame) {
    var S = mk(100, 98), ctx = S.x, cx = 50, by = 94;
    var pul = frame ? 1 : 0;
    // thrusters & flames
    px(ctx, cx - 20, 70, 12, 10, '#22203a');
    px(ctx, cx + 8, 70, 12, 10, '#22203a');
    var fl = frame ? 14 : 10;
    px(ctx, cx - 17, 80, 6, fl, '#ff9a2e');
    px(ctx, cx - 15, 80, 2, fl + 4, '#ffe14d');
    px(ctx, cx + 11, 80, 6, fl, '#ff9a2e');
    px(ctx, cx + 13, 80, 2, fl + 4, '#ffe14d');
    // arms pods
    ell(ctx, cx - 34, 44, 12, 13, '#15142a');
    ell(ctx, cx - 34, 44, 10, 11, '#3a3860');
    ell(ctx, cx - 37, 39, 5, 4, '#5c5a8a');
    px(ctx, cx - 38, 48, 8, 4, '#ff4fa3');
    px(ctx, cx - 36, 49, 4, 2, '#ffd1e8');
    ell(ctx, cx + 34, 44, 12, 13, '#15142a');
    ell(ctx, cx + 34, 44, 10, 11, '#3a3860');
    ell(ctx, cx + 37, 39, 5, 4, '#5c5a8a');
    // rocket tubes
    px(ctx, cx + 28, 46, 4, 4, '#0b0a18');
    px(ctx, cx + 34, 46, 4, 4, '#0b0a18');
    px(ctx, cx + 40, 46, 2, 4, '#0b0a18');
    // lower arms
    px(ctx, cx - 38, 56, 8, 10, '#15142a');
    px(ctx, cx - 36, 57, 4, 8, '#2e2c48');
    px(ctx, cx + 30, 56, 8, 10, '#15142a');
    px(ctx, cx + 32, 57, 4, 8, '#2e2c48');
    // main body (rounded hex)
    ell(ctx, cx, 46, 29, 27, '#15142a');
    ell(ctx, cx, 46, 27, 25, '#2e2c48');
    ell(ctx, cx, 40, 23, 16, '#44426a');
    // panel lines
    px(ctx, cx - 26, 56, 52, 2, '#15142a');
    px(ctx, cx - 22, 66, 44, 2, '#15142a');
    px(ctx, cx - 24, 30, 2, 22, '#15142a');
    px(ctx, cx + 22, 30, 2, 22, '#15142a');
    // gold trims
    px(ctx, cx - 12, 72, 24, 3, '#ffc83d');
    px(ctx, cx - 2, 74, 4, 2, '#b07d12');
    // glass dome core
    ell(ctx, cx, 46, 15, 15, '#0a2636');
    ell(ctx, cx, 46, 13, 13, '#124a68');
    ell(ctx, cx - 5, 40, 5, 4, '#2a7a9a');
    // pulsing heart core
    heart(ctx, cx, 46, 2 + pul * 0.25, '#ff2f6b');
    heart(ctx, cx - 2, 44, 1, '#ff9ab5');
    // visor eyes
    px(ctx, cx - 12, 24, 24, 4, '#15142a');
    px(ctx, cx - 10, 25, 8, 2, '#ff4fa3');
    px(ctx, cx + 2, 25, 8, 2, '#ff4fa3');
    px(ctx, cx - 9, 25, 2, 1, '#ffd1e8');
    px(ctx, cx + 3, 25, 2, 1, '#ffd1e8');
    // top antenna
    px(ctx, cx - 1, 10, 2, 14, '#15142a');
    px(ctx, cx - 2, 8, 4, 4, frame ? '#ff4d5e' : '#ff8a96');
    // side lights
    px(ctx, cx - 22, 22, 3, 3, frame ? '#4de1ff' : '#1f8fb8');
    px(ctx, cx + 19, 22, 3, 3, frame ? '#4de1ff' : '#1f8fb8');

    return S.c;
  }

  function buildCupid(frame) {
    var S = mk(88, 84), ctx = S.x, cx = 44, by = 80;
    var flap = frame ? -3 : 3;
    // wings (bat-like, magenta)
    function wing(dir) {
      var ax = cx + dir * 8, ay = 40;
      for (var f = 0; f < 3; f++) {
        var tx = ax + dir * (26 - f * 6);
        var ty = ay - 22 + f * 12 + flap * (f === 0 ? 1 : 0.5);
        line(ctx, ax, ay, tx, ty, 5, '#3a0f30');
        line(ctx, ax, ay, tx, ty, 3, '#ff7ad9');
        line(ctx, tx, ty, tx + dir * 4, ty + 8, 3, '#3a0f30');
        line(ctx, tx, ty, tx + dir * 4, ty + 8, 1, '#ffb8ec');
      }
      // wing membrane
      for (var m = 0; m < 14; m++) {
        var yy = ay - 18 + m * 2;
        if (m % 3 === 0) line(ctx, ax, ay, ax + dir * (20 - m * 0.6), yy + flap * 0.3, 2, '#c94aa8');
      }
    }
    wing(-1); wing(1);
    // legs dangling
    px(ctx, cx - 4, 60, 3, 10, '#3a0f30'); px(ctx, cx - 4, 60, 2, 8, '#ff7ad9');
    px(ctx, cx + 1, 62, 3, 10, '#3a0f30'); px(ctx, cx + 1, 62, 2, 8, '#ff7ad9');
    px(ctx, cx - 5, 69, 4, 3, '#ffd23d'); px(ctx, cx + 1, 71, 4, 3, '#ffd23d');
    // torso
    ell(ctx, cx, 48, 10, 13, '#3a0f30');
    ell(ctx, cx, 48, 8, 11, '#ff7ad9');
    ell(ctx, cx - 2, 44, 4, 5, '#ffb8ec');
    // heart mark on chest
    heart(ctx, cx, 50, 1, '#ff2f6b');
    // skirt-ish lower
    px(ctx, cx - 8, 58, 16, 3, '#c94aa8');
    // head
    ell(ctx, cx, 30, 10, 10, '#3a0f30');
    ell(ctx, cx, 30, 9, 9, '#ffc2d6');
    // hair / hood
    ell(ctx, cx, 24, 10, 5, '#b0226b');
    px(ctx, cx - 9, 26, 3, 8, '#b0226b');
    px(ctx, cx + 7, 26, 3, 8, '#b0226b');
    // halo
    px(ctx, cx - 8, 12, 16, 2, '#ffd23d');
    px(ctx, cx - 10, 14, 3, 2, '#ffd23d');
    px(ctx, cx + 8, 14, 3, 2, '#ffd23d');
    px(ctx, cx - 6, 10, 12, 1, '#fff2a8');
    // glowing heart eyes
    px(ctx, cx - 5, 29, 3, 3, '#ff2f6b');
    px(ctx, cx + 2, 29, 3, 3, '#ff2f6b');
    px(ctx, cx - 5, 29, 1, 1, '#ffd1e8');
    px(ctx, cx + 2, 29, 1, 1, '#ffd1e8');
    // smirk
    px(ctx, cx - 2, 35, 4, 1, '#b0226b');
    // bow (held front, right side)
    var bx = cx + 14, byy = 42;
    line(ctx, bx, byy - 14, bx + 8, byy - 6, 3, '#3a0f30'); line(ctx, bx, byy - 14, bx + 8, byy - 6, 1, '#ffd23d');
    line(ctx, bx + 8, byy - 6, bx + 10, byy + 4, 3, '#3a0f30'); line(ctx, bx + 8, byy - 6, bx + 10, byy + 4, 1, '#ffd23d');
    line(ctx, bx + 10, byy + 4, bx + 6, byy + 14, 3, '#3a0f30'); line(ctx, bx + 10, byy + 4, bx + 6, byy + 14, 1, '#ffd23d');
    line(ctx, bx, byy - 14, bx + 6, byy + 14, 1, '#ffd1e8');
    // nocked heart arrow
    px(ctx, bx - 2, byy - 1, 12, 2, '#fff');
    heart(ctx, bx + 10, byy, 1, '#ff2f6b');
    // tail
    line(ctx, cx - 6, 60, cx - 14, 68, 3, '#3a0f30');
    line(ctx, cx - 6, 60, cx - 14, 68, 1, '#ff7ad9');
    heart(ctx, cx - 16, 70, 1, '#ff2f6b');

    return S.c;
  }

  function buildSolo(frame) {
    var S = mk(132, 120), ctx = S.x, cx = 66, by = 116;
    var pul = frame ? 1 : 0;
    // legs
    px(ctx, cx - 34, 74, 22, 42, '#1a1228');
    px(ctx, cx - 32, 76, 18, 36, '#3b2d52');
    px(ctx, cx - 30, 80, 4, 30, '#5a4680');
    px(ctx, cx - 24, 96, 12, 4, '#a35bff');
    px(ctx, cx - 38, 108, 30, 8, '#1a1228');
    px(ctx, cx - 36, 109, 26, 4, '#4a3a66');
    px(ctx, cx + 12, 74, 22, 42, '#1a1228');
    px(ctx, cx + 14, 76, 18, 36, '#3b2d52');
    px(ctx, cx + 26, 80, 4, 30, '#5a4680');
    px(ctx, cx + 12, 96, 12, 4, '#a35bff');
    px(ctx, cx + 8, 108, 30, 8, '#1a1228');
    px(ctx, cx + 10, 109, 26, 4, '#4a3a66');
    // pelvis
    px(ctx, cx - 28, 66, 56, 14, '#1a1228');
    px(ctx, cx - 26, 67, 52, 11, '#4a3a66');
    px(ctx, cx - 4, 68, 8, 8, '#a35bff');
    // torso
    ell(ctx, cx, 48, 32, 26, '#1a1228');
    ell(ctx, cx, 48, 30, 24, '#523f74');
    ell(ctx, cx, 40, 24, 15, '#6a5292');
    // seams glowing
    px(ctx, cx - 20, 56, 40, 2, '#a35bff');
    px(ctx, cx - 24, 44, 2, 18, '#2c2050');
    px(ctx, cx + 22, 44, 2, 18, '#2c2050');
    // chest heart core
    ell(ctx, cx, 50, 13, 13, '#1a1228');
    ell(ctx, cx, 50, 11, 11, '#0e2a3a');
    heart(ctx, cx, 50, 2.2 + pul * 0.3, pul ? '#ff6ab0' : '#ff4d9d');
    heart(ctx, cx - 2, 47, 1, '#ffd1e8');
    // shoulders
    ell(ctx, cx - 44, 30, 16, 15, '#1a1228');
    ell(ctx, cx - 44, 30, 14, 13, '#5c4780');
    ell(ctx, cx - 48, 25, 8, 5, '#7a5ea8');
    px(ctx, cx - 52, 14, 4, 10, '#ffd23d');
    px(ctx, cx - 46, 12, 4, 12, '#ffd23d');
    px(ctx, cx - 40, 14, 4, 10, '#ffd23d');
    ell(ctx, cx + 44, 30, 16, 15, '#1a1228');
    ell(ctx, cx + 44, 30, 14, 13, '#5c4780');
    ell(ctx, cx + 48, 25, 8, 5, '#7a5ea8');
    px(ctx, cx + 40, 14, 4, 10, '#ffd23d');
    px(ctx, cx + 46, 12, 4, 12, '#ffd23d');
    px(ctx, cx + 52, 14, 4, 10, '#ffd23d');
    // left arm: cannon
    px(ctx, cx - 62, 44, 22, 16, '#1a1228');
    px(ctx, cx - 60, 46, 18, 12, '#5c4780');
    px(ctx, cx - 66, 47, 8, 10, '#2c2048');
    px(ctx, cx - 66, 49, 3, 6, '#ff4fa3');
    px(ctx, cx - 52, 48, 8, 2, '#a35bff');
    // right arm: giant fist
    px(ctx, cx + 42, 44, 20, 16, '#1a1228');
    px(ctx, cx + 44, 46, 16, 12, '#5c4780');
    ell(ctx, cx + 58, 68, 14, 13, '#1a1228');
    ell(ctx, cx + 58, 68, 12, 11, '#6a5292');
    px(ctx, cx + 50, 62, 4, 4, '#7a5ea8');
    px(ctx, cx + 57, 60, 4, 4, '#7a5ea8');
    px(ctx, cx + 64, 62, 4, 4, '#7a5ea8');
    px(ctx, cx + 50, 70, 18, 2, '#2c2050');
    // cockpit dome + Dr Solo
    ell(ctx, cx, 16, 15, 13, '#15142a');
    ell(ctx, cx, 16, 13, 11, '#0e3b52');
    // Dr. Solo inside (bald purple suit villain)
    px(ctx, cx - 5, 12, 10, 12, '#3b2d52');
    ell(ctx, cx, 10, 5, 5, '#b6d9a8'); // greenish face
    px(ctx, cx - 5, 6, 10, 3, '#1a1228'); // shadow
    px(ctx, cx - 4, 10, 3, 2, '#ffffff'); // glasses
    px(ctx, cx + 1, 10, 3, 2, '#ffffff');
    px(ctx, cx - 3, 11, 1, 1, '#ff3355');
    px(ctx, cx + 2, 11, 1, 1, '#ff3355');
    px(ctx, cx - 2, 14, 4, 1, '#3a1a1a');
    // dome highlights
    px(ctx, cx - 9, 8, 4, 2, '#4de1ff');
    px(ctx, cx - 11, 12, 2, 4, '#2a9abf');
    // antenna
    px(ctx, cx + 12, 0, 2, 8, '#1a1228');
    px(ctx, cx + 11, 0, 4, 3, frame ? '#ff4d5e' : '#ff8a96');
    // side vents
    px(ctx, cx - 28, 34, 6, 4, '#a35bff');
    px(ctx, cx + 22, 34, 6, 4, '#a35bff');

    return S.c;
  }

  var BOSS = {
    crusher: { frames: [] }, mecha: { frames: [] },
    cupid: { frames: [] }, solo: { frames: [] }
  };
  function buildBossSet() {
    for (var i = 0; i < 2; i++) {
      BOSS.crusher.frames.push(buildCrusher(i));
      BOSS.mecha.frames.push(buildMecha(i));
      BOSS.cupid.frames.push(buildCupid(i));
      BOSS.solo.frames.push(buildSolo(i));
    }
  }

  /* ============================================================
     PROPS
     ============================================================ */
  function buildProps() {
    var pr = {};
    // crate 20x20
    (function () {
      var S = mk(22, 22), x = S.x;
      px(x, 1, 1, 20, 20, '#2a1608');
      px(x, 2, 2, 18, 18, '#8b5a2b');
      px(x, 2, 2, 18, 3, '#b07a3d');
      px(x, 2, 2, 3, 18, '#a06a34');
      px(x, 17, 2, 3, 18, '#6b3f1b');
      px(x, 2, 17, 18, 3, '#6b3f1b');
      px(x, 4, 4, 14, 14, '#3b2410');
      px(x, 5, 5, 12, 12, '#7a4c22');
      // cyan strap cross
      line(x, 5, 5, 16, 16, 2, '#2a7a9f');
      line(x, 16, 5, 5, 16, 2, '#2a7a9f');
      px(x, 9, 9, 4, 4, '#ffc83d');
      px(x, 10, 10, 2, 2, '#fff2a8');
      pr.crate = S.c;
    })();
    // barrel 16x20
    (function () {
      var S = mk(18, 22), x = S.x;
      px(x, 2, 1, 14, 20, '#2a0c0c');
      px(x, 3, 2, 12, 18, '#c0392b');
      px(x, 1, 4, 16, 12, '#2a0c0c');
      px(x, 2, 5, 14, 10, '#c0392b');
      px(x, 4, 3, 3, 16, '#ff6b5a');
      px(x, 1, 4, 16, 2, '#7a1f18');
      px(x, 1, 15, 16, 2, '#7a1f18');
      px(x, 3, 2, 12, 2, '#e85a4a');
      // hazard
      px(x, 7, 8, 4, 2, '#ffd23d');
      px(x, 8, 10, 2, 2, '#ffd23d');
      px(x, 8, 6, 2, 2, '#ffd23d');
      pr.barrel = S.c;
    })();
    // anchor node (spider drone) 20x20 — anchored center (10,10)
    (function () {
      var S = mk(20, 20), x = S.x;
      ell(x, 10, 10, 5, 5, '#0f2a36');
      ell(x, 10, 10, 4, 4, '#4de1ff');
      px(x, 9, 9, 2, 2, '#ffffff');
      // little gold legs
      px(x, 3, 6, 4, 2, '#ffc83d'); px(x, 13, 6, 4, 2, '#ffc83d');
      px(x, 3, 13, 4, 2, '#ffc83d'); px(x, 13, 13, 4, 2, '#ffc83d');
      px(x, 2, 5, 2, 2, '#c8f7ff'); px(x, 16, 5, 2, 2, '#c8f7ff');
      px(x, 2, 14, 2, 2, '#c8f7ff'); px(x, 16, 14, 2, 2, '#c8f7ff');
      pr.anchor = S.c;
    })();
    // pickups 14x14
    (function () {
      var S = mk(14, 14), x = S.x;
      heart(x, 7, 8, 1, '#2a0a12'); heart(x, 7, 8, 0.9, '#ff3f6b'); px(x, 4, 5, 2, 1, '#ffb3c4');
      pr.heart = S.c;
      S = mk(14, 14); x = S.x;
      ell(x, 7, 7, 6, 6, '#0f2a36'); ell(x, 7, 7, 5, 5, '#4de1ff'); ell(x, 7, 7, 3, 3, '#c8f7ff'); px(x, 6, 4, 2, 2, '#fff');
      pr.orb = S.c;
      S = mk(14, 14); x = S.x;
      px(x, 3, 3, 8, 8, '#2a1c06');
      px(x, 4, 4, 6, 6, '#ffc83d');
      px(x, 1, 6, 3, 2, '#ffc83d'); px(x, 10, 6, 3, 2, '#ffc83d');
      px(x, 4, 1, 2, 3, '#ffc83d'); px(x, 8, 1, 2, 3, '#ffc83d');
      px(x, 4, 10, 2, 3, '#ffc83d'); px(x, 8, 10, 2, 3, '#ffc83d');
      px(x, 6, 6, 2, 2, '#fff2a8');
      pr.gem = S.c;
      // gold/cyan web-power capsule with a lightning bolt (3s basic attack buff)
      S = mk(18, 18); x = S.x;
      px(x, 2, 2, 14, 14, '#0f2a36');
      px(x, 3, 3, 12, 12, '#ffc83d');
      px(x, 5, 5, 8, 8, '#fff3b0');
      px(x, 3, 3, 2, 2, '#4de1ff'); px(x, 13, 3, 2, 2, '#4de1ff');
      px(x, 3, 13, 2, 2, '#4de1ff'); px(x, 13, 13, 2, 2, '#4de1ff');
      px(x, 9, 4, 3, 2, '#0b5f86');
      px(x, 8, 6, 3, 2, '#0b5f86');
      px(x, 6, 8, 5, 2, '#0b5f86');
      px(x, 8, 10, 3, 2, '#0b5f86');
      px(x, 7, 12, 3, 2, '#0b5f86');
      px(x, 9, 5, 2, 1, '#7defff');
      px(x, 8, 7, 2, 2, '#7defff');
      px(x, 7, 8, 2, 2, '#ffffff');
      px(x, 9, 10, 2, 2, '#7defff');
      px(x, 8, 12, 1, 1, '#7defff');
      pr.power = S.c;
    })();
    // L-01 capsule 14x20 (story prop)
    (function () {
      var S = mk(16, 24), x = S.x;
      px(x, 4, 2, 8, 20, '#0e3b4f');
      px(x, 5, 3, 6, 18, '#4de1ff');
      px(x, 6, 4, 2, 14, '#c8f7ff');
      px(x, 4, 8, 8, 2, '#ff4fa3');
      px(x, 4, 14, 8, 2, '#ff4fa3');
      px(x, 6, 6, 4, 4, '#ff9ad8');
      px(x, 4, 0, 8, 3, '#8a93a8');
      px(x, 4, 21, 8, 3, '#8a93a8');
      pr.capsule = S.c;
    })();
    // web ball projectile 8x8
    (function () {
      var S = mk(10, 10), x = S.x;
      ell(x, 5, 5, 4, 4, '#2a6a8a');
      ell(x, 5, 5, 3, 3, '#c8f7ff');
      px(x, 4, 4, 2, 2, '#ffffff');
      pr.web = S.c;
      S = mk(10, 10); x = S.x;
      ell(x, 5, 5, 4, 4, '#0e2c1a'); ell(x, 5, 5, 3, 3, '#6bff9e'); px(x, 4, 4, 2, 2, '#e6ffef');
      pr.acid = S.c;
      S = mk(12, 12); x = S.x;
      heart(x, 6, 6, 1, '#3a0a22'); heart(x, 6, 6, 0.85, '#ff4fa3'); px(x, 3, 4, 2, 1, '#ffd1e8');
      pr.missile = S.c;
      S = mk(10, 10); x = S.x;
      line(x, 2, 2, 7, 7, 3, '#3a0a22'); line(x, 2, 2, 7, 7, 1, '#ff7ad9');
      px(x, 1, 1, 3, 3, '#ffd23d');
      pr.arrow = S.c;
      S = mk(14, 14); x = S.x;
      ell(x, 7, 7, 6, 6, '#1a1020'); ell(x, 7, 7, 5, 5, '#7a5a5a'); ell(x, 5, 5, 2, 2, '#c99a8a');
      pr.boulder = S.c;
      S = mk(12, 12); x = S.x;
      ell(x, 6, 6, 5, 5, '#2a1a08'); ell(x, 6, 6, 4, 4, '#ff8a2e'); px(x, 4, 4, 2, 2, '#ffe14d');
      pr.bomb = S.c;
    })();
    // rifle/bullet small 8x8
    (function () {
      var S = mk(8, 8), x = S.x;
      ell(x, 4, 4, 3, 3, '#3a0a22'); ell(x, 4, 4, 2, 2, '#ff4fa3'); px(x, 3, 3, 1, 1, '#fff');
      pr.bullet = S.c;
      S = mk(8, 8); x = S.x; // fist 20x16
      pr.fist = (function () {
        var F = mk(24, 20), fx = F.x;
        px(fx, 4, 6, 16, 8, '#1a1228'); px(fx, 5, 7, 14, 6, '#5c4780');
        ell(fx, 14, 10, 7, 7, '#1a1228'); ell(fx, 14, 10, 6, 6, '#6a5292');
        px(fx, 10, 6, 3, 3, '#a35bff'); px(fx, 16, 6, 3, 3, '#a35bff');
        px(fx, 10, 13, 10, 2, '#a35bff');
        px(fx, 1, 8, 5, 4, '#ff9a2e'); px(fx, 0, 9, 2, 2, '#ffe14d');
        return F.c;
      })();
    })();
    return pr;
  }

  /* ============================================================
     CAGE drawing (cages holding girlfriends)
     ============================================================ */
  function drawCage(ctx, x, y, hpRatio, locked, t) {
    // x = center, y = ground feet. cage ~ 34 wide x 40 tall
    var left = x - 17, top = y - 42;
    // base plate
    px(ctx, left - 1, y - 4, 36, 4, '#2a1a0a');
    px(ctx, left + 1, y - 3, 32, 2, '#8a6a2a');
    // top bar
    px(ctx, left - 1, top, 36, 5, '#2a1a0a');
    px(ctx, left + 1, top + 1, 32, 3, '#d9a441');
    px(ctx, left + 4, top + 1, 10, 1, '#ffe08a');
    // ring handle
    px(ctx, x - 4, top - 4, 8, 2, '#2a1a0a');
    px(ctx, x - 3, top - 3, 6, 1, '#d9a441');
    // corner posts
    px(ctx, left, top, 3, 39, '#2a1a0a'); px(ctx, left + 1, top, 1, 38, '#b08a3a');
    px(ctx, left + 31, top, 3, 39, '#2a1a0a'); px(ctx, left + 32, top, 1, 38, '#b08a3a');
    // bars
    var bars = [7, 13, 19, 25, 30];
    for (var i = 0; i < bars.length; i++) {
      var bx = left + bars[i];
      var missing = hpRatio < 0.66 && (i === 1 || i === 3) && hpRatio > 0.3;
      var missing2 = hpRatio <= 0.3 && (i !== 0 && i !== 4);
      if (missing2) continue;
      px(ctx, bx, top + 4, 3, 34, '#2a1a0a');
      px(ctx, bx + 1, top + 5, 1, 32, missing ? '#7a5a2a' : '#d9a441');
      if (missing) { px(ctx, bx + 1, top + 4 + ((i * 7) % 10), 1, 6, '#00000000'); }
    }
    // crack lines
    if (hpRatio < 0.66) {
      line(ctx, left + 6, top + 8, left + 14, top + 18, 1, '#4a2a0a');
      line(ctx, left + 14, top + 18, left + 10, top + 30, 1, '#4a2a0a');
    }
    if (hpRatio < 0.33) {
      line(ctx, left + 24, top + 6, left + 18, top + 16, 1, '#4a2a0a');
      line(ctx, left + 18, top + 16, left + 26, top + 28, 1, '#4a2a0a');
    }
    // lock
    if (locked) {
      px(ctx, x - 4, y - 12, 8, 7, '#2a0a22');
      px(ctx, x - 3, y - 11, 6, 5, '#ff4fa3');
      px(ctx, x - 2, y - 14, 4, 3, '#ff4fa3');
      px(ctx, x - 1, y - 9, 2, 2, '#ffd1e8');
      // pulsing energy shield
      var a = 0.16 + 0.1 * Math.sin(t * 0.12);
      ctx.save();
      ctx.fillStyle = 'rgba(255,79,163,' + a.toFixed(3) + ')';
      ctx.fillRect(left - 4, top - 6, 42, 48);
      ctx.strokeStyle = 'rgba(255,160,220,0.7)';
      ctx.lineWidth = 1;
      ctx.strokeRect(left - 3.5, top - 5.5, 41, 47);
      ctx.restore();
    }
  }

  /* ============================================================
     PLATFORMS / GROUND / BACKGROUNDS
     ============================================================ */
  var THEME_CFG = {
    city: {
      sky: ['#1b0c33', '#4a1a55', '#a83a5c', '#f07a48', '#ffc66b'],
      ground: ['#2a2233', '#3b2f47', '#6b5a7a'],
      plat: { top: '#ffb86b', hi: '#8a7a94', body: '#3a3048', dark: '#20182c', acc: '#ff8a4c' }
    },
    factory: {
      sky: ['#100810', '#28120e', '#54200f', '#8f3a16', '#c9641e'],
      ground: ['#241512', '#3a221a', '#6b4a3a'],
      plat: { top: '#ffb347', hi: '#a07a5a', body: '#4a2a1e', dark: '#2a1410', acc: '#ff7a1e' }
    },
    lab: {
      sky: ['#02050f', '#07182c', '#0d314a', '#12586a', '#1f8a8a'],
      ground: ['#0c1b2c', '#14293f', '#1f6f8f'],
      plat: { top: '#4de1ff', hi: '#5a9ab8', body: '#1a3a52', dark: '#0a1a2c', acc: '#4de1ff' }
    },
    fortress: {
      sky: ['#06040f', '#130a28', '#2a1450', '#48206e', '#6a2f8a'],
      ground: ['#1b1430', '#2c2148', '#8a4dff'],
      plat: { top: '#c98aff', hi: '#6a5a8a', body: '#2a2044', dark: '#140e24', acc: '#a35bff' }
    }
  };

  var BG = {};

  function buildGroundCanvas(theme) {
    var cfg = THEME_CFG[theme];
    var S = mk(64, 46), x = S.x;
    var r = rng(theme.length * 997 + 13);
    px(x, 0, 0, 64, 46, cfg.ground[0]);
    px(x, 0, 0, 64, 5, cfg.ground[1]);
    px(x, 0, 0, 64, 1, cfg.ground[2]);
    px(x, 0, 5, 64, 1, '#00000055');
    if (theme === 'city') {
      // lane dashes + cracks + manhole
      px(x, 8, 23, 14, 2, '#c9a24a');
      px(x, 40, 23, 14, 2, '#c9a24a');
      for (var i = 0; i < 3; i++) {
        var cx0 = Math.floor(r() * 56), cy0 = 10 + Math.floor(r() * 28);
        line(x, cx0, cy0, cx0 + 5, cy0 + 3, 1, '#1a1422');
      }
      px(x, 46, 12, 10, 3, '#3b3048'); px(x, 47, 13, 8, 1, '#55456a');
    } else if (theme === 'factory') {
      // metal plates + molten seam
      for (var gx = 0; gx < 64; gx += 16) px(x, gx, 5, 1, 41, cfg.ground[0]);
      px(x, 0, 12, 64, 1, cfg.ground[2]);
      px(x, 0, 26, 64, 2, '#ff7a1e');
      px(x, 0, 28, 64, 1, '#ffd23d');
      px(x, 6, 32, 3, 3, '#5a3a2a'); px(x, 36, 34, 3, 3, '#5a3a2a');
      px(x, 10, 8, 2, 2, '#ffb347'); px(x, 44, 8, 2, 2, '#ffb347');
    } else if (theme === 'lab') {
      for (var lx = 0; lx < 64; lx += 32) {
        px(x, lx, 5, 1, 41, '#1f6f8f');
        px(x, lx, 5, 32, 1, '#1f6f8f');
      }
      px(x, 0, 25, 64, 1, '#12506a');
      px(x, 12, 9, 6, 2, '#2a9abf'); px(x, 46, 30, 6, 2, '#2a9abf');
    } else {
      // fortress bricks
      px(x, 0, 10, 64, 1, cfg.ground[1]);
      px(x, 0, 20, 64, 1, cfg.ground[1]);
      px(x, 0, 30, 64, 1, cfg.ground[1]);
      for (var bx = 0; bx < 64; bx += 16) {
        px(x, bx, 5, 1, 5, cfg.ground[1]);
        px(x, bx + 8, 10, 1, 10, cfg.ground[1]);
        px(x, bx, 20, 1, 10, cfg.ground[1]);
        px(x, bx + 8, 30, 1, 16, cfg.ground[1]);
      }
      line(x, 20, 7, 26, 16, 1, cfg.ground[2]);
      line(x, 26, 16, 22, 24, 1, cfg.ground[2]);
      line(x, 46, 22, 52, 30, 1, cfg.ground[2]);
    }
    px(x, 0, 44, 64, 2, '#00000066');
    return S.c;
  }

  function buildBg(theme) {
    var cfg = THEME_CFG[theme];
    var W = 512, H = VH;
    var out = { far: null, mid: null, ground: buildGroundCanvas(theme) };
    var r = rng(theme.length * 131 + 7);

    /* ---------- FAR ---------- */
    var F = mk(W, H), f = F.x;
    if (theme === 'city') {
      // distant skyline
      var bx = 0;
      while (bx < W) {
        var bw = 18 + Math.floor(r() * 30);
        var bh = 40 + Math.floor(r() * 95);
        px(f, bx, GY - bh, bw, bh + 20, '#3a1c52');
        px(f, bx, GY - bh, bw, 2, '#54296e');
        if (r() < 0.4) px(f, bx + Math.floor(bw / 2), GY - bh - 8, 1, 8, '#54296e');
        // windows
        for (var wy = GY - bh + 6; wy < GY - 8; wy += 8) {
          for (var wx = bx + 3; wx < bx + bw - 3; wx += 6) {
            if (r() < 0.35) px(f, wx, wy, 2, 3, r() < 0.5 ? '#ffb86b' : '#ff8a9c');
          }
        }
        bx += bw + 2 + Math.floor(r() * 8);
      }
      // birds
      for (var b = 0; b < 6; b++) { var px0 = Math.floor(r() * W), py0 = 30 + Math.floor(r() * 60); px(f, px0, py0, 2, 1, '#2a1238'); px(f, px0 - 2, py0 + 1, 2, 1, '#2a1238'); px(f, px0 + 2, py0 + 1, 2, 1, '#2a1238'); }
    } else if (theme === 'factory') {
      // chimneys & tanks
      var fx = 0;
      while (fx < W) {
        var fw = 24 + Math.floor(r() * 36);
        var fh = 50 + Math.floor(r() * 90);
        px(f, fx, GY - fh, fw, fh + 20, '#2a120e');
        px(f, fx, GY - fh, fw, 2, '#4a1e14');
        for (var k = 0; k < 3; k++) { if (r() < 0.6) px(f, fx + 4 + k * 8, GY - fh + 10 + Math.floor(r() * 30), 4, 5, '#ff9a3d'); }
        // chimney
        var chx = fx + Math.floor(fw / 2);
        px(f, chx, GY - fh - 26, 6, 26, '#2a120e');
        px(f, chx, GY - fh - 28, 8, 3, '#4a1e14');
        // smoke
        for (var sm = 0; sm < 4; sm++) ell(f, chx + 2 + sm * 3, GY - fh - 34 - sm * 7, 5 - sm * 0.6, 4, 'rgba(90,50,40,0.5)');
        fx += fw + 6 + Math.floor(r() * 16);
      }
      // horizon glow
      var gr = f.createLinearGradient(0, 140, 0, GY + 20);
      gr.addColorStop(0, 'rgba(255,122,30,0)');
      gr.addColorStop(1, 'rgba(255,122,30,0.28)');
      f.fillStyle = gr; f.fillRect(0, 140, W, GY - 120);
    } else if (theme === 'lab') {
      // wall panels + big glass tanks
      px(f, 0, 20, W, GY, '#081526');
      for (var pxx = 0; pxx < W; pxx += 64) {
        px(f, pxx, 20, 1, GY - 20, '#0f2a44');
        px(f, pxx, 20, 64, 2, '#0f3a5a');
        px(f, pxx + 10, 34, 44, 26, '#0b2038');
        px(f, pxx + 12, 36, 40, 22, '#123a56');
      }
      for (var tx = 20; tx < W; tx += 96) {
        // tank
        ell(f, tx + 18, 80, 14, 30, '#061a2a');
        ell(f, tx + 18, 80, 12, 28, '#0f4a5a');
        ell(f, tx + 18, 88, 10, 18, '#1f9a7a');
        ell(f, tx + 14, 78, 4, 10, '#6bffb0');
        px(f, tx + 12, 108, 12, 8, '#123a4a');
        px(f, tx + 14, 40, 8, 6, '#123a4a');
        // bubbles
        px(f, tx + 20, 70, 2, 2, '#aefcff'); px(f, tx + 16, 86, 2, 2, '#aefcff'); px(f, tx + 24, 94, 1, 1, '#aefcff');
      }
    } else {
      // storm towers / gothic spires
      var sx0 = 0;
      while (sx0 < W) {
        var sw = 30 + Math.floor(r() * 40);
        var sh = 70 + Math.floor(r() * 110);
        // spire body
        px(f, sx0, GY - sh, sw, sh + 20, '#120a24');
        // jagged top
        var peak = Math.floor(sw / 2);
        for (var st = 0; st < peak; st += 4) {
          px(f, sx0 + st, GY - sh - (peak - st) * 0.8, sw - st * 2, 3, '#120a24');
        }
        px(f, sx0 + peak - 1, GY - sh - peak * 0.8 - 14, 2, 16, '#1a1030');
        // purple windows
        for (var w2 = 0; w2 < 5; w2++) {
          if (r() < 0.6) px(f, sx0 + 4 + Math.floor(r() * (sw - 10)), GY - sh + 14 + Math.floor(r() * (sh - 24)), 3, 5, r() < 0.5 ? '#b06bff' : '#6b3fd0');
        }
        sx0 += sw + 4 + Math.floor(r() * 12);
      }
      // clouds
      for (var c = 0; c < 16; c++) {
        ell(f, Math.floor(r() * W), 20 + Math.floor(r() * 70), 34 + Math.floor(r() * 30), 10 + Math.floor(r() * 8), 'rgba(40,24,70,0.85)');
      }
      ell(f, 120, 40, 50, 14, 'rgba(60,36,100,0.8)');
      ell(f, 380, 58, 60, 16, 'rgba(60,36,100,0.8)');
    }
    out.far = F.c;

    /* ---------- MID ---------- */
    var M = mk(W, H), m = M.x;
    if (theme === 'city') {
      var mx = 0;
      while (mx < W) {
        var mw = 34 + Math.floor(r() * 40);
        var mh = 46 + Math.floor(r() * 60);
        px(m, mx, GY - mh, mw, mh + 20, '#1e0f33');
        px(m, mx, GY - mh, mw, 3, '#321a4d');
        // ruined top notch
        if (r() < 0.5) px(m, mx + Math.floor(mw / 2), GY - mh, 8, 8, '#4a1a55');
        // neon sign
        if (r() < 0.55) {
          var nc = ['#ff4fa3', '#4de1ff', '#ffd83d', '#ff7a4c'][Math.floor(r() * 4)];
          var nx = mx + 6, ny = GY - mh + 10 + Math.floor(r() * 20);
          px(m, nx - 1, ny - 1, 18, 8, '#120820');
          px(m, nx, ny, 16, 6, nc);
          px(m, nx + 2, ny + 2, 10, 2, '#ffffff88');
        }
        for (var wy2 = GY - mh + 8; wy2 < GY - 10; wy2 += 9) {
          for (var wx2 = mx + 4; wx2 < mx + mw - 4; wx2 += 7) {
            if (r() < 0.45) px(m, wx2, wy2, 3, 4, r() < 0.6 ? '#ffcf7a' : '#ff9ab5');
          }
        }
        mx += mw + 4 + Math.floor(r() * 10);
      }
      // streetlamp poles along mid
      for (var lp = 50; lp < W; lp += 128) {
        px(m, lp, GY - 66, 3, 66, '#160a26');
        px(m, lp, GY - 66, 14, 3, '#160a26');
        px(m, lp + 10, GY - 64, 6, 4, '#ffe08a');
        ell(m, lp + 13, GY - 58, 8, 5, 'rgba(255,210,120,0.18)');
      }
    } else if (theme === 'factory') {
      // big pipes + machines
      px(m, 0, 96, W, 14, '#3a1c14');
      px(m, 0, 96, W, 3, '#6b3324');
      px(m, 0, 107, W, 3, '#1e0c08');
      for (var prx = 0; prx < W; prx += 64) {
        px(m, prx, 92, 8, 22, '#54301f');
        px(m, prx + 2, 92, 4, 22, '#7a4a30');
      }
      px(m, 0, 64, W, 10, '#2e1610');
      px(m, 0, 64, W, 2, '#5a2c1c');
      // machine blocks
      var mbx = 0;
      while (mbx < W) {
        var mbw = 40 + Math.floor(r() * 34);
        var mbh = 30 + Math.floor(r() * 34);
        px(m, mbx, GY - mbh, mbw, mbh + 16, '#1e0e0c');
        px(m, mbx + 2, GY - mbh + 2, mbw - 4, mbh + 10, '#341a14');
        // molten windows
        var ww = 8;
        px(m, mbx + 6, GY - mbh + 8, ww, 6, '#ff9a3d');
        px(m, mbx + 6, GY - mbh + 9, ww, 2, '#fff0a8');
        px(m, mbx + mbw - 16, GY - mbh + 16, 8, 8, '#ff7a1e');
        // gear
        if (r() < 0.5) {
          ell(m, mbx + mbw / 2, GY - mbh + 18, 7, 7, '#4a2a1e');
          ell(m, mbx + mbw / 2, GY - mbh + 18, 3, 3, '#1e0e0c');
        }
        mbx += mbw + 6 + Math.floor(r() * 14);
      }
    } else if (theme === 'lab') {
      // racks + terminals + laser emitters
      var rx0 = 0;
      while (rx0 < W) {
        var rw = 18 + Math.floor(r() * 20);
        var rh = 34 + Math.floor(r() * 40);
        px(m, rx0, GY - rh, rw, rh + 16, '#0c1f33');
        px(m, rx0 + 2, GY - rh + 2, rw - 4, rh + 8, '#153350');
        for (var ly = GY - rh + 6; ly < GY - 8; ly += 7) {
          px(m, rx0 + 4, ly, rw - 8, 3, '#0c1f33');
          if (r() < 0.7) px(m, rx0 + 5, ly + 1, 2, 2, r() < 0.5 ? '#4de1ff' : '#6bffb0');
          if (r() < 0.4) px(m, rx0 + 10, ly + 1, 2, 2, '#ff4d6b');
        }
        rx0 += rw + 5 + Math.floor(r() * 12);
      }
      for (var em = 30; em < W; em += 110) {
        px(m, em, 36, 6, 8, '#2a4a5a');
        px(m, em + 1, 44, 4, 3, '#ff4d6b');
        px(m, em + 2, 47, 2, 60, 'rgba(255,77,107,0.35)');
      }
    } else {
      // battlements & pillars with purple fire
      px(m, 0, 120, W, 12, '#1d1233');
      px(m, 0, 120, W, 3, '#382460');
      for (var bt = 0; bt < W; bt += 24) {
        px(m, bt, 112, 14, 10, '#1d1233');
        px(m, bt, 112, 14, 2, '#382460');
      }
      for (var pl = 28; pl < W; pl += 96) {
        px(m, pl, 52, 16, GY - 52, '#150d28');
        px(m, pl + 2, 52, 5, GY - 52, '#2c1d50');
        px(m, pl - 3, 46, 22, 8, '#2c1d50');
        px(m, pl - 3, 46, 22, 2, '#4a3280');
        // torch
        px(m, pl + 6, 40, 4, 6, '#3a2a5a');
        ell(m, pl + 8, 34, 4, 5, '#a35bff');
        ell(m, pl + 8, 33, 2, 3, '#e0c8ff');
      }
    }
    out.mid = M.c;
    return out;
  }

  function tileLayer(ctx, layer, camX, factor, VW, H) {
    var w = layer.width;
    var off = -((camX * factor) % w);
    if (off > 0) off -= w;
    for (var x = off; x < VW; x += w) {
      ctx.drawImage(layer, Math.round(x), 0);
    }
  }

  function drawBackground(ctx, theme, camX, t, VW, VH) {
    var cfg = THEME_CFG[theme];
    if (!BG[theme]) BG[theme] = buildBg(theme);
    var bg = BG[theme];
    // sky gradient
    var g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, cfg.sky[0]);
    g.addColorStop(0.35, cfg.sky[1]);
    g.addColorStop(0.62, cfg.sky[2]);
    g.addColorStop(0.85, cfg.sky[3]);
    g.addColorStop(1, cfg.sky[4]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, VH);

    if (theme === 'city') {
      // setting sun
      var sx = VW * 0.68 - (camX * 0.02) % 60;
      var sy = 152;
      ell(ctx, sx, sy, 44, 44, 'rgba(255,170,90,0.18)');
      ell(ctx, sx, sy, 34, 34, 'rgba(255,190,110,0.35)');
      ell(ctx, sx, sy, 26, 26, '#ffd98a');
      ell(ctx, sx, sy, 20, 20, '#fff2c2');
      // stripe clouds
      px(ctx, sx - 46, sy - 10, 34, 4, 'rgba(255,150,110,0.7)');
      px(ctx, sx + 10, sy + 6, 42, 4, 'rgba(255,150,110,0.6)');
      px(ctx, sx - 20, sy + 18, 28, 3, 'rgba(255,150,110,0.5)');
    } else if (theme === 'lab') {
      // scanning grid glow
      var gl = ctx.createLinearGradient(0, 120, 0, VH);
      gl.addColorStop(0, 'rgba(77,225,255,0)');
      gl.addColorStop(1, 'rgba(77,225,255,0.16)');
      ctx.fillStyle = gl; ctx.fillRect(0, 120, VW, VH - 120);
    } else if (theme === 'fortress') {
      // lightning flash
      var cyc = Math.floor(t / 2.4);
      var rnd = rnd01(cyc * 7.13 + 1.7);
      var phase = (t % 2.4) / 2.4;
      if (rnd < 0.62 && phase < 0.22) {
        var a = (1 - phase / 0.22);
        ctx.fillStyle = 'rgba(200,170,255,' + (a * 0.35).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
        // bolt
        var bx0 = 40 + rnd01(cyc * 3.3) * (VW - 80);
        var by0 = 0;
        ctx.fillStyle = 'rgba(235,220,255,' + (0.6 + a * 0.4).toFixed(3) + ')';
        for (var s = 0; s < 16; s++) {
          bx0 += (rnd01(cyc * 5 + s) - 0.5) * 18;
          by0 += 8;
          ctx.fillRect(Math.round(bx0), by0, 2, 9);
        }
      }
      // rain streaks
      ctx.fillStyle = 'rgba(180,160,240,0.25)';
      for (var i = 0; i < 46; i++) {
        var rx0 = (rnd01(i * 3.1) * VW + t * 90 * (0.6 + rnd01(i) * 0.5)) % VW;
        var ry0 = (rnd01(i * 7.7) * VH + t * 160) % VH;
        ctx.fillRect(Math.round(rx0), Math.round(ry0), 1, 5);
      }
    }

    tileLayer(ctx, bg.far, camX, 0.12, VW, VH);
    tileLayer(ctx, bg.mid, camX, 0.36, VW, VH);
  }

  function drawGround(ctx, theme, camX, VW, groundY) {
    var cfg = THEME_CFG[theme];
    if (!BG[theme]) BG[theme] = buildBg(theme);
    var tile = BG[theme].ground;
    var w = tile.width;
    var off = -(camX % w);
    if (off > 0) off -= w;
    for (var x = off; x < VW + w; x += w) {
      ctx.drawImage(tile, Math.round(x), groundY);
    }
    // fill deeper area
    ctx.fillStyle = cfg.ground[0];
    ctx.fillRect(0, groundY + tile.height, VW, Math.max(0, VH - groundY - tile.height));
  }

  function drawPlatform(ctx, x, y, w, theme, conveyor) {
    var cfg = THEME_CFG[theme].plat;
    // shadow
    px(ctx, x, y, w, 2, cfg.top);
    px(ctx, x, y + 2, w, 4, cfg.hi);
    px(ctx, x, y + 6, w, 3, cfg.body);
    px(ctx, x, y + 9, w, 2, cfg.dark);
    // supports
    for (var sx = x + 6; sx < x + w - 4; sx += 22) {
      px(ctx, sx, y + 6, 3, 6, cfg.dark);
      px(ctx, sx, y + 6, 1, 6, cfg.hi);
    }
    // highlight dashes
    for (var hx = x + 3; hx < x + w - 6; hx += 14) px(ctx, hx, y + 3, 6, 1, cfg.top);
    if (conveyor) {
      // arrows showing belt direction
      for (var cx0 = x + 8; cx0 < x + w - 8; cx0 += 18) {
        px(ctx, cx0, y + 1, 2, 1, '#ffffff');
        px(ctx, cx0 + (conveyor > 0 ? 2 : -2), y + 1, 2, 1, '#ffffff');
      }
    }
    px(ctx, x, y + 6, 2, 5, cfg.dark);
    px(ctx, x + w - 2, y + 6, 2, 5, cfg.dark);
  }

  function drawAnchor(ctx, x, y, t, highlight) {
    var bob = Math.sin(t * 0.09 + x * 0.05) * 2;
    var yy = y + bob;
    // glow
    var pul = 0.5 + 0.5 * Math.sin(t * 0.14 + x * 0.03);
    ell(ctx, x, yy, 9 + pul * 2, 9 + pul * 2, highlight ? 'rgba(120,240,255,0.28)' : 'rgba(77,225,255,0.16)');
    blit(ctx, PROPS.anchor, x, yy + 10, 1, false, false);
    if (highlight) {
      ctx.strokeStyle = 'rgba(200,247,255,' + (0.5 + pul * 0.5).toFixed(2) + ')';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x - 11) + 0.5, Math.round(yy - 9) + 0.5, 22, 22);
    }
  }

  function drawPickup(ctx, kind, x, y, t) {
    var bob = Math.sin(t * 0.12 + x * 0.07) * 2.5;
    var spr = PROPS[kind] || PROPS.gem;
    if (kind === 'power') {
      var pul = 0.5 + 0.5 * Math.sin(t * 0.22 + x * 0.07);
      ell(ctx, x, y + bob, Math.round(12 + pul * 3), Math.round(12 + pul * 3), 'rgba(255,215,90,0.22)');
      ell(ctx, x, y + bob, Math.round(8 + pul * 2), Math.round(8 + pul * 2), 'rgba(77,225,255,0.30)');
      px(ctx, Math.round(x - 10 + Math.sin(t * 0.3) * 3), Math.round(y + bob - 11), 2, 2, 'rgba(255,255,255,0.85)');
    } else {
      ell(ctx, x, y + bob, 9, 9, 'rgba(255,255,255,0.14)');
    }
    ctx.drawImage(spr, Math.round(x - spr.width / 2), Math.round(y + bob - spr.height / 2));
  }

  function drawWebLine(ctx, x0, y0, x1, y1, col) {
    col = col || '#e8fbff';
    var dx = x1 - x0, dy = y1 - y0;
    var dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    var n = Math.floor(dist / 4);
    ctx.fillStyle = col;
    for (var i = 0; i <= n; i++) {
      if (i % 2 === 0) {
        var fx = x0 + dx * (i / n), fy = y0 + dy * (i / n);
        ctx.fillRect(Math.round(fx) - 1, Math.round(fy) - 1, 2, 2);
      }
    }
    ctx.fillRect(Math.round(x0) - 1, Math.round(y0) - 1, 3, 3);
    ctx.fillRect(Math.round(x1) - 2, Math.round(y1) - 2, 4, 4);
  }

  /* ============================================================
     INIT
     ============================================================ */
  var PROPS = buildProps();
  buildPlayerSet();
  buildEnemySet();
  buildBossSet();
  var GIRLS = [];
  for (var gi = 0; gi < DATA.girlfriends.length; gi++) GIRLS.push(buildGirl(gi));

  /* ---------------- public draw helpers for game.js ---------------- */
  function drawEnemy(ctx, e, t) {
    var set = EN[e.type];
    var frames = set.frames;
    var fi = 0;
    if (e.type === 'grunt' || e.type === 'dasher' || e.type === 'brute') fi = Math.floor(e.animT / 7) % 4;
    else fi = Math.floor(e.animT / 12) % 2;
    var spr = frames[fi];
    if (e.type === 'special') {
      // shield bubble (blocks web partially) — visual ring
      var sxp = e.x, syp = e.y - e.h / 2;
      var a = 0.25 + 0.15 * Math.sin(t * 0.2 + e.x);
      ctx.save();
      ctx.strokeStyle = 'rgba(93,240,224,' + (0.7 * a + 0.3).toFixed(2) + ')';
      ctx.fillStyle = 'rgba(93,240,224,' + (0.12 + a * 0.1).toFixed(2) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(Math.round(sxp), Math.round(syp), Math.round(e.w * 0.95), 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (e.fuse > 0) {
      // blinking fuse
      if (Math.floor(e.fuse / 4) % 2 === 0) spr = tinted(spr, '#ff6b4d');
    }
    blit(ctx, spr, e.x, e.y, 1, e.facing < 0, e.flash > 0);
  }

  function drawBoss(ctx, boss, t) {
    var set = BOSS[boss.id];
    var fi = Math.floor(t / 14) % 2;
    var spr = set.frames[fi];
    var flash = boss.flash > 0;
    // phase tint for final boss
    if (boss.id === 'solo') {
      if (boss.phase >= 2) spr = tinted(set.frames[fi], '#ffd0ff'); // not ideal, draw normal below instead
      if (boss.phase >= 2 && boss.invuln <= 0) spr = set.frames[fi];
    }
    if (boss.telegraph > 0 && Math.floor(boss.telegraph / 4) % 2 === 0) spr = tinted(spr, '#ffb0a0');
    blit(ctx, spr, boss.x, boss.y, 1, boss.facing < 0, flash);
    // enraged glow for solo phase 3
    if (boss.id === 'solo' && boss.phase >= 3) {
      var a = 0.35 + 0.25 * Math.sin(t * 0.3);
      ell(ctx, boss.x, boss.y - 66, 16 + a * 6, 16 + a * 6, 'rgba(255,77,157,' + (a * 0.4).toFixed(2) + ')');
    }
  }

  function drawGirl(ctx, idx, x, y, scale, flip, flash) {
    blit(ctx, GIRLS[idx], x, y, scale || 1, flip, flash);
  }

  return {
    // sets
    player: P, gf: GIRLS, enemy: EN, boss: BOSS, props: PROPS,
    // drawing
    blit: blit, tinted: tinted, px: px, ell: ell, line: line, heart: heart,
    drawEnemy: drawEnemy, drawBoss: drawBoss, drawGirl: drawGirl,
    drawCage: drawCage, drawPlatform: drawPlatform, drawAnchor: drawAnchor,
    drawPickup: drawPickup, drawWebLine: drawWebLine,
    drawBackground: drawBackground, drawGround: drawGround,
    legSpecs: legSpecs, drawSpiderLeg: drawSpiderLeg,
    THEME_CFG: THEME_CFG,
    rnd01: rnd01, shade: shade
  };
})();
