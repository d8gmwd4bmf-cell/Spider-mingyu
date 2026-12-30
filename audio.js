/* ============================================================
   SPIDER-MAN: 민규의 구출 작전 — audio.js
   Procedural Web Audio chiptune BGM + crisp arcade SFX
   ============================================================ */
window.SFX = (function () {
  'use strict';

  var ac = null, master = null, musicGain = null, sfxGain = null;
  var muted = false;
  var noiseBuf = null;
  var curTrackName = null, curTrack = null, stepIdx = 0, nextTime = 0, timer = null;
  var pendingMusic = null;
  var lastBlip = 0;

  try { muted = (window.localStorage && localStorage.getItem('sp_muted') === '1'); } catch (e) {}

  function ensure() {
    if (ac) {
      if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
      return ac;
    }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.6;
      master.connect(ac.destination);
      musicGain = ac.createGain();
      musicGain.gain.value = 0.5;
      musicGain.connect(master);
      sfxGain = ac.createGain();
      sfxGain.gain.value = 0.9;
      sfxGain.connect(master);
      // noise buffer
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
      if (pendingMusic) { var pm = pendingMusic; pendingMusic = null; music(pm); }
    } catch (e) { ac = null; }
    return ac;
  }

  function unlock() {
    var a = ensure();
    if (a && a.state === 'suspended') { try { a.resume(); } catch (e) {} }
  }

  function setMuted(m) {
    muted = !!m;
    try { if (window.localStorage) localStorage.setItem('sp_muted', muted ? '1' : '0'); } catch (e) {}
    if (master && ac) { try { master.gain.setTargetAtTime(muted ? 0 : 0.6, ac.currentTime, 0.02); } catch (e) {} }
  }
  function isMuted() { return muted; }
  function toggleMute() { setMuted(!muted); return muted; }

  function midiFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  /* ---------------- tone helpers ---------------- */
  function tone(dest, freq, t0, dur, wave, vol, slideTo, attack) {
    if (!ac) return;
    var o = ac.createOscillator();
    var g = ac.createGain();
    o.type = wave || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) {
      try { o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur); } catch (e) {}
    }
    var a = attack == null ? 0.004 : attack;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  function noise(dest, t0, dur, vol, filterType, freq, q, slideTo) {
    if (!ac || !noiseBuf) return;
    var s = ac.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    var fl = ac.createBiquadFilter();
    fl.type = filterType || 'lowpass';
    fl.frequency.setValueAtTime(freq || 1200, t0);
    if (slideTo) { try { fl.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur); } catch (e) {} }
    fl.Q.value = q || 0.8;
    var g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(fl); fl.connect(g); g.connect(dest);
    s.start(t0, Math.random() * 0.5);
    s.stop(t0 + dur + 0.03);
  }

  /* ---------------- SFX ---------------- */
  var sfx = {
    shoot: function (t0) {
      tone(sfxGain, 1150, t0, 0.07, 'square', 0.07, 420);
      noise(sfxGain, t0, 0.04, 0.05, 'highpass', 2200);
    },
    slash: function (t0) {
      noise(sfxGain, t0, 0.14, 0.16, 'bandpass', 1800, 1.2, 300);
      tone(sfxGain, 520, t0, 0.12, 'sawtooth', 0.08, 140);
    },
    swing: function (t0) {
      tone(sfxGain, 320, t0, 0.22, 'triangle', 0.14, 980);
      noise(sfxGain, t0, 0.12, 0.05, 'highpass', 1500);
    },
    ult: function (t0) {
      tone(sfxGain, 130, t0, 0.55, 'sawtooth', 0.2, 40);
      tone(sfxGain, 520, t0, 0.45, 'square', 0.12, 1040);
      noise(sfxGain, t0, 0.5, 0.22, 'lowpass', 3000, 0.7, 120);
      tone(sfxGain, 880, t0 + 0.08, 0.4, 'triangle', 0.1, 1760);
    },
    hit: function (t0) {
      tone(sfxGain, 260, t0, 0.06, 'square', 0.1, 90);
      noise(sfxGain, t0, 0.04, 0.07, 'bandpass', 900);
    },
    explode: function (t0) {
      noise(sfxGain, t0, 0.34, 0.26, 'lowpass', 1400, 0.6, 90);
      tone(sfxGain, 95, t0, 0.3, 'sawtooth', 0.14, 32);
    },
    crate: function (t0) {
      noise(sfxGain, t0, 0.11, 0.16, 'bandpass', 700, 1.0, 250);
      tone(sfxGain, 180, t0, 0.07, 'square', 0.07, 80);
    },
    powerup: function (t0) {
      var notes = [72, 76, 79, 84];
      for (var i = 0; i < notes.length; i++) tone(sfxGain, midiFreq(notes[i]), t0 + i * 0.055, 0.12, 'square', 0.09);
    },
    lifeup: function (t0) {
      var notes = [79, 84, 88, 91, 96, 100];
      for (var i = 0; i < notes.length; i++) {
        var last = i === notes.length - 1;
        tone(sfxGain, midiFreq(notes[i]), t0 + i * 0.065, last ? 0.45 : 0.14, 'square', 0.095);
        tone(sfxGain, midiFreq(notes[i] - 12), t0 + i * 0.065, last ? 0.45 : 0.14, 'triangle', 0.085);
      }
      noise(sfxGain, t0, 0.18, 0.05, 'highpass', 3600);
    },
    buff: function (t0) {
      var notes = [76, 81, 88, 93];
      for (var i = 0; i < notes.length; i++) {
        tone(sfxGain, midiFreq(notes[i]), t0 + i * 0.045, 0.16, 'square', 0.085);
        tone(sfxGain, midiFreq(notes[i] - 12), t0 + i * 0.045, 0.16, 'triangle', 0.075);
      }
      tone(sfxGain, midiFreq(100), t0 + 0.19, 0.34, 'triangle', 0.08);
      noise(sfxGain, t0, 0.16, 0.06, 'highpass', 3200);
    },
    buffshot: function (t0) {
      tone(sfxGain, 1480, t0, 0.06, 'square', 0.065, 620);
      tone(sfxGain, 2220, t0, 0.045, 'triangle', 0.05, 1100);
      noise(sfxGain, t0, 0.04, 0.05, 'highpass', 2600);
    },
    rescue: function (t0) {
      var notes = [[76, 0], [79, 0.09], [84, 0.18], [88, 0.27], [91, 0.36], [96, 0.48]];
      for (var i = 0; i < notes.length; i++) {
        tone(sfxGain, midiFreq(notes[i][0]), t0 + notes[i][1], i === 5 ? 0.5 : 0.16, 'square', 0.1);
        tone(sfxGain, midiFreq(notes[i][0] - 12), t0 + notes[i][1], i === 5 ? 0.5 : 0.16, 'triangle', 0.09);
      }
    },
    hurt: function (t0) {
      tone(sfxGain, 330, t0, 0.2, 'sawtooth', 0.14, 85);
      noise(sfxGain, t0, 0.1, 0.1, 'bandpass', 600);
    },
    warning: function (t0) {
      for (var i = 0; i < 4; i++) {
        tone(sfxGain, i % 2 ? 780 : 560, t0 + i * 0.28, 0.26, 'square', 0.11);
        tone(sfxGain, i % 2 ? 390 : 280, t0 + i * 0.28, 0.26, 'sawtooth', 0.06);
      }
    },
    blip: function (t0) {
      tone(sfxGain, 1100, t0, 0.025, 'square', 0.045);
    },
    thunder: function (t0) {
      noise(sfxGain, t0, 0.9, 0.24, 'lowpass', 420, 0.5, 70);
      tone(sfxGain, 60, t0, 0.8, 'sawtooth', 0.12, 28);
    },
    powerloss: function (t0) {
      tone(sfxGain, 720, t0, 0.85, 'square', 0.1, 70);
      tone(sfxGain, 360, t0, 0.85, 'triangle', 0.12, 40);
      noise(sfxGain, t0, 0.6, 0.08, 'peaking', 800);
    },
    select: function (t0) { tone(sfxGain, 880, t0, 0.07, 'square', 0.09); tone(sfxGain, 1320, t0 + 0.05, 0.09, 'square', 0.08); },
    jump: function (t0) { tone(sfxGain, 380, t0, 0.12, 'square', 0.07, 720); },
    boom: function (t0) {
      noise(sfxGain, t0, 0.7, 0.3, 'lowpass', 900, 0.5, 60);
      tone(sfxGain, 70, t0, 0.6, 'sawtooth', 0.18, 26);
      noise(sfxGain, t0 + 0.12, 0.4, 0.16, 'bandpass', 2200, 0.8, 500);
    }
  };

  function play(name) {
    var a = ensure();
    if (!a || muted) return;
    var fn = sfx[name];
    if (!fn) return;
    try {
      var t0 = a.currentTime + 0.001;
      if (name === 'blip') {
        if (t0 - lastBlip < 0.045) return;
        lastBlip = t0;
      }
      fn(t0);
    } catch (e) {}
  }

  /* ---------------- BGM ---------------- */
  // Chord tones
  var CH = {
    min: [0, 3, 7, 12, 15],
    maj: [0, 4, 7, 12, 14],
    dom: [0, 4, 7, 10, 12],
    min7: [0, 3, 7, 10, 12]
  };

  function mkTrack(cfg) {
    var len = cfg.bars * 16;
    var grid = [];
    for (var i = 0; i < len; i++) grid.push([]);
    function add(step, ev) { grid[((step % len) + len) % len].push(ev); }

    // drums
    for (var b = 0; b < cfg.bars; b++) {
      var base = b * 16;
      var d = cfg.drums;
      for (var s = 0; s < 16; s++) {
        if (d.kick.indexOf(s) >= 0) add(base + s, { k: 'kick' });
        if (d.snare.indexOf(s) >= 0) add(base + s, { k: 'snare' });
        if (d.hat.indexOf(s) >= 0) add(base + s, { k: 'hat', v: d.hatVol || 1 });
      }
    }
    // chords: bass + arp
    for (var bb = 0; bb < cfg.chords.length; bb++) {
      var ch = cfg.chords[bb];
      var root = ch[0], type = ch[1];
      var tones = CH[type] || CH.min;
      var base2 = bb * 16;
      // bass pattern
      var bp = cfg.bassPat || [0, 3, 6, 8, 11, 14];
      for (var bi = 0; bi < bp.length; bi++) {
        var st = bp[bi];
        var oct = (bi % 2 === 1) ? 12 : 0;
        var note = root - 12 + (bi === 3 ? 7 : 0) + oct;
        add(base2 + st, { k: 'bass', m: note, d: 1.7, w: cfg.bassWave || 'triangle', v: cfg.bassVol || 0.16 });
      }
      // arp
      if (cfg.arp) {
        var stepAmt = cfg.arpStep || 2;
        for (var a = 0; a < 16; a += stepAmt) {
          var tn = tones[(a / stepAmt + bb) % tones.length];
          add(base2 + a, { k: 'arp', m: root + 12 + tn, d: 1.1, w: cfg.arpWave || 'square', v: cfg.arpVol || 0.045 });
        }
      }
    }
    // lead melody: [step, midi, durSteps]
    if (cfg.lead) {
      for (var li = 0; li < cfg.lead.length; li++) {
        var L = cfg.lead[li];
        add(L[0], {
          k: 'lead', m: L[1], d: (L[2] || 2) * 0.92,
          w: cfg.leadWave || 'square', v: cfg.leadVol || 0.085
        });
      }
    }
    return { bpm: cfg.bpm, len: len, grid: grid };
  }

  var TRACKS = {};

  function buildTracks() {
    // A minor helpers: A3=57, C4=60, D4=62, E4=64, F4=65, G4=67, A4=69, B4=71, C5=72, D5=74, E5=76, F5=77, G5=79, A5=81
    var drv = { kick: [0, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], hatVol: 0.7 };
    var drvLite = { kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14], hatVol: 0.5 };

    TRACKS.title = mkTrack({
      bpm: 100, bars: 4, drums: drvLite, arp: true, arpStep: 4, arpVol: 0.04,
      chords: [[57, 'min'], [53, 'maj'], [60, 'maj'], [55, 'maj']],
      bassPat: [0, 8], bassWave: 'triangle',
      leadWave: 'triangle', leadVol: 0.11,
      lead: [
        [0, 69, 4], [4, 72, 2], [6, 71, 2], [8, 69, 6], [14, 67, 2],
        [16, 65, 4], [20, 69, 4], [24, 72, 4], [28, 71, 4],
        [32, 67, 4], [36, 72, 4], [40, 76, 6], [46, 74, 2],
        [48, 71, 4], [52, 74, 4], [56, 72, 4], [60, 67, 4]
      ]
    });

    TRACKS.opening = mkTrack({
      bpm: 104, bars: 4, drums: drvLite, arp: true, arpStep: 2, arpVol: 0.045, arpWave: 'triangle',
      chords: [[57, 'min'], [53, 'maj'], [60, 'maj'], [55, 'maj']],
      bassPat: [0, 6, 8, 14], bassWave: 'triangle', bassVol: 0.16,
      leadWave: 'square', leadVol: 0.075,
      lead: [
        [0, 76, 4], [4, 74, 2], [6, 72, 2], [8, 69, 6], [14, 72, 2],
        [16, 72, 4], [20, 69, 4], [24, 65, 4], [28, 69, 4],
        [32, 71, 4], [36, 72, 4], [40, 76, 4], [44, 79, 4],
        [48, 79, 2], [50, 76, 2], [52, 74, 4], [56, 71, 4], [60, 67, 4]
      ]
    });

    TRACKS.stage1 = mkTrack({
      bpm: 152, bars: 4, drums: drv, arp: true, arpStep: 1, arpVol: 0.038, arpWave: 'square',
      chords: [[57, 'min'], [53, 'maj'], [60, 'maj'], [55, 'maj']],
      bassPat: [0, 2, 4, 6, 8, 10, 12, 14], bassWave: 'sawtooth', bassVol: 0.11,
      leadWave: 'square', leadVol: 0.08,
      lead: [
        [0, 69, 2], [2, 72, 2], [4, 76, 2], [6, 72, 2], [8, 74, 2], [10, 72, 2], [12, 69, 4],
        [16, 65, 2], [18, 69, 2], [20, 72, 2], [22, 69, 2], [24, 71, 2], [26, 67, 2], [28, 65, 4],
        [32, 67, 2], [34, 72, 2], [36, 76, 2], [38, 79, 2], [40, 76, 2], [42, 74, 2], [44, 72, 4],
        [48, 71, 2], [50, 74, 2], [52, 79, 2], [54, 74, 2], [56, 71, 2], [58, 74, 2], [60, 67, 4]
      ]
    });

    TRACKS.stage2 = mkTrack({
      bpm: 140, bars: 4, drums: drv, arp: true, arpStep: 1, arpVol: 0.035, arpWave: 'square',
      chords: [[50, 'min'], [46, 'maj'], [53, 'maj'], [48, 'maj']], // Dm Bb F C
      bassPat: [0, 3, 4, 7, 8, 11, 12, 14], bassWave: 'sawtooth', bassVol: 0.12, bassOct: 12,
      leadWave: 'square', leadVol: 0.075,
      lead: [
        [0, 74, 2], [2, 74, 1], [3, 77, 2], [5, 74, 2], [7, 72, 1], [8, 74, 4], [12, 69, 4],
        [16, 70, 2], [18, 74, 2], [20, 77, 2], [22, 74, 2], [24, 72, 4], [28, 70, 4],
        [32, 72, 2], [34, 77, 2], [36, 81, 2], [38, 77, 2], [40, 76, 2], [42, 72, 2], [44, 76, 4],
        [48, 79, 2], [50, 76, 2], [52, 72, 2], [54, 76, 2], [56, 74, 4], [60, 72, 4]
      ]
    });

    TRACKS.stage3 = mkTrack({
      bpm: 146, bars: 4, drums: drv, arp: true, arpStep: 2, arpVol: 0.05, arpWave: 'triangle',
      chords: [[52, 'min'], [48, 'maj'], [55, 'maj'], [50, 'maj']], // Em C G D
      bassPat: [0, 4, 6, 8, 12, 14], bassWave: 'sawtooth', bassVol: 0.11,
      leadWave: 'square', leadVol: 0.08,
      lead: [
        [0, 76, 3], [3, 79, 1], [4, 76, 4], [8, 74, 2], [10, 71, 2], [12, 76, 4],
        [16, 72, 3], [19, 76, 1], [20, 79, 4], [24, 76, 2], [26, 74, 2], [28, 72, 4],
        [32, 74, 3], [35, 79, 1], [36, 83, 4], [40, 79, 2], [42, 76, 2], [44, 74, 4],
        [48, 74, 2], [50, 78, 2], [52, 81, 4], [56, 78, 2], [58, 74, 2], [60, 69, 4]
      ]
    });

    TRACKS.stage4 = mkTrack({
      bpm: 160, bars: 4, drums: drv, arp: true, arpStep: 1, arpVol: 0.04, arpWave: 'square',
      chords: [[57, 'min'], [55, 'maj'], [53, 'maj'], [52, 'dom']], // Am G F E
      bassPat: [0, 2, 4, 6, 8, 10, 12, 14], bassWave: 'sawtooth', bassVol: 0.12,
      leadWave: 'square', leadVol: 0.085,
      lead: [
        [0, 81, 2], [2, 79, 2], [4, 76, 2], [6, 79, 2], [8, 81, 2], [10, 84, 2], [12, 81, 4],
        [16, 79, 2], [18, 77, 2], [20, 74, 2], [22, 77, 2], [24, 79, 2], [26, 83, 2], [28, 79, 4],
        [32, 77, 2], [34, 76, 2], [36, 72, 2], [38, 76, 2], [40, 77, 2], [42, 81, 2], [44, 77, 4],
        [48, 76, 2], [50, 74, 2], [52, 71, 2], [54, 76, 2], [56, 80, 4], [60, 76, 4]
      ]
    });

    TRACKS.boss = mkTrack({
      bpm: 172, bars: 4, drums: { kick: [0, 4, 8, 12, 14], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], hatVol: 0.8 },
      arp: true, arpStep: 1, arpVol: 0.04, arpWave: 'square',
      chords: [[57, 'min'], [57, 'min'], [53, 'maj'], [52, 'dom']],
      bassPat: [0, 2, 4, 6, 8, 10, 12, 14], bassWave: 'sawtooth', bassVol: 0.13,
      leadWave: 'square', leadVol: 0.085,
      lead: [
        [0, 69, 2], [2, 69, 1], [3, 72, 1], [4, 76, 2], [6, 75, 2], [8, 76, 2], [10, 72, 2], [12, 69, 4],
        [16, 69, 2], [18, 72, 1], [19, 76, 1], [20, 81, 2], [22, 79, 2], [24, 76, 2], [26, 72, 2], [28, 69, 4],
        [32, 65, 2], [34, 69, 1], [35, 72, 1], [36, 77, 2], [38, 76, 2], [40, 72, 2], [42, 69, 2], [44, 65, 4],
        [48, 64, 2], [50, 68, 1], [51, 71, 1], [52, 76, 2], [54, 77, 2], [56, 76, 2], [58, 80, 2], [60, 76, 4]
      ]
    });

    TRACKS.ending = mkTrack({
      bpm: 78, bars: 4, drums: { kick: [], snare: [], hat: [] }, arp: true, arpStep: 4, arpVol: 0.05, arpWave: 'triangle',
      chords: [[57, 'min'], [53, 'maj'], [60, 'maj'], [55, 'maj']],
      bassPat: [0, 8], bassWave: 'triangle', bassVol: 0.14,
      leadWave: 'triangle', leadVol: 0.12,
      lead: [
        [0, 76, 4], [4, 72, 4], [8, 69, 6], [14, 71, 2],
        [16, 72, 4], [20, 69, 4], [24, 65, 6], [30, 69, 2],
        [32, 67, 4], [36, 72, 4], [40, 76, 6], [46, 74, 2],
        [48, 71, 4], [52, 74, 4], [56, 72, 6], [62, 71, 2]
      ]
    });
  }
  buildTracks();

  function scheduleStep(tr, step, t0, stepDur) {
    var evs = tr.grid[step];
    if (!evs) return;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.k === 'kick') {
        tone(musicGain, 150, t0, 0.13, 'sine', 0.34, 40, 0.002);
      } else if (e.k === 'snare') {
        noise(musicGain, t0, 0.11, 0.17, 'bandpass', 1900, 0.8);
        tone(musicGain, 190, t0, 0.07, 'triangle', 0.08, 120);
      } else if (e.k === 'hat') {
        noise(musicGain, t0, 0.035, 0.06 * (e.v || 1), 'highpass', 6500);
      } else if (e.k === 'bass') {
        tone(musicGain, midiFreq(e.m), t0, e.d * stepDur, e.w, e.v, null, 0.006);
      } else if (e.k === 'arp') {
        tone(musicGain, midiFreq(e.m), t0, e.d * stepDur, e.w, e.v, null, 0.004);
      } else if (e.k === 'lead') {
        tone(musicGain, midiFreq(e.m), t0, e.d * stepDur, e.w, e.v, null, 0.008);
      }
    }
  }

  function tick() {
    if (!ac || !curTrack) return;
    var stepDur = 60 / curTrack.bpm / 4;
    var guard = 0;
    while (nextTime < ac.currentTime + 0.14 && guard < 8) {
      scheduleStep(curTrack, stepIdx, nextTime, stepDur);
      stepIdx = (stepIdx + 1) % curTrack.len;
      nextTime += stepDur;
      guard++;
    }
    if (nextTime < ac.currentTime) nextTime = ac.currentTime + 0.05;
  }

  function music(name) {
    if (!name) { stopMusic(); return; }
    if (curTrackName === name) return;
    if (!ac) { pendingMusic = name; return; }
    stopMusic();
    if (!TRACKS[name]) return;
    curTrackName = name;
    curTrack = TRACKS[name];
    stepIdx = 0;
    nextTime = ac.currentTime + 0.06;
    timer = setInterval(tick, 40);
  }

  function stopMusic() {
    if (timer) { clearInterval(timer); timer = null; }
    curTrack = null; curTrackName = null;
  }

  return {
    unlock: unlock, ensure: ensure, play: play,
    music: music, stopMusic: stopMusic,
    setMuted: setMuted, isMuted: isMuted, toggleMute: toggleMute,
    sfxList: Object.keys(sfx)
  };
})();
