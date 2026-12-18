'use strict';
/*
 * Menu sounds. To use your own audio, drop files into src/ui/sounds/ named:
 *   cursor.wav  – moving between games, tabs, menu items and mods
 *   confirm.wav – confirming, turning a mod off
 *   toggle-on.wav – turning a mod on
 *   launch.wav  – pressing Launch
 *   install.wav – a mod finished installing
 *   back.wav    – uninstalling / removing
 *   error.wav   – something went wrong
 * (.mp3 or .ogg work too.) Any file that's missing falls back to a soft built-in placeholder.
 */
(function () {
  const KEY = 'mj.soundMuted';
  const NAMES = ['cursor', 'confirm', 'back', 'error', 'launch', 'install', 'toggle-on'];
  const EXTS = ['wav', 'mp3', 'ogg'];
  const files = {};
  let ctx = null;
  let muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch { /* storage unavailable */ }

  // Look for user-supplied files once at startup.
  for (const n of NAMES) {
    (async () => {
      for (const ext of EXTS) {
        try {
          const r = await fetch(`sounds/${n}.${ext}`);
          if (r.ok) { files[n] = `sounds/${n}.${ext}`; return; }
        } catch { /* not there */ }
      }
    })();
  }

  function ac() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // Placeholder: short, muted, low tones — no bells or chimes.
  function blip(freqFrom, freqTo, dur, vol, delay = 0, type = 'sine') {
    const c = ac();
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1400;
    o.type = type;
    o.frequency.setValueAtTime(freqFrom, t);
    o.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  const synth = {
    cursor: () => blip(620, 430, 0.07, 0.12),
    confirm: () => { blip(380, 300, 0.09, 0.14); blip(560, 470, 0.11, 0.1, 0.06); },
    back: () => blip(420, 240, 0.12, 0.12, 0, 'triangle'),
    error: () => { blip(210, 170, 0.14, 0.14, 0, 'triangle'); blip(190, 150, 0.16, 0.12, 0.12, 'triangle'); },
    'toggle-on': () => { blip(400, 520, 0.08, 0.14); blip(600, 700, 0.12, 0.1, 0.06); },
    install: () => { blip(340, 460, 0.12, 0.14); blip(520, 640, 0.18, 0.1, 0.09); },
    launch: () => { blip(300, 520, 0.25, 0.14); blip(450, 700, 0.35, 0.1, 0.12); },
  };

  function play(name) {
    if (muted) return;
    try {
      if (files[name]) {
        const a = new Audio(files[name]);
        a.volume = 0.55;
        a.play().catch(() => {});
      } else if (synth[name]) synth[name]();
    } catch { /* never let sound break the UI */ }
  }

  window.MJSound = {
    play,
    muted: () => muted,
    setMuted(v) { muted = !!v; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* ignore */ } },
  };
})();
