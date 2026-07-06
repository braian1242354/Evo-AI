// Procedural WebAudio sounds (no external assets needed)
let ctx = null;
function getCtx() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch { return null; }
  }
  return ctx;
}

function beep({ freq = 440, dur = 0.1, type = "square", vol = 0.15, slide = 0, delay = 0 }) {
  const c = getCtx();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  const now = c.currentTime + delay;
  o.frequency.setValueAtTime(freq, now);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), now + dur);
  g.gain.setValueAtTime(vol, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + dur);
  o.connect(g); g.connect(c.destination);
  o.start(now); o.stop(now + dur + 0.02);
}

export const sfx = {
  attack: () => beep({ freq: 220, dur: 0.08, type: "square", slide: -120, vol: 0.15 }),
  hit: () => beep({ freq: 180, dur: 0.12, type: "sawtooth", slide: -80, vol: 0.2 }),
  gather: () => { beep({ freq: 300, dur: 0.06, type: "triangle" }); beep({ freq: 500, dur: 0.06, type: "triangle", delay: 0.07 }); },
  levelup: () => { beep({ freq: 440, dur: 0.1, type: "sine" }); beep({ freq: 660, dur: 0.1, type: "sine", delay: 0.1 }); beep({ freq: 880, dur: 0.2, type: "sine", delay: 0.2 }); },
  spell: () => { beep({ freq: 600, dur: 0.15, type: "sine", slide: 400 }); beep({ freq: 800, dur: 0.15, type: "triangle", slide: 600, delay: 0.05 }); },
  heal: () => { beep({ freq: 500, dur: 0.15, type: "sine" }); beep({ freq: 750, dur: 0.2, type: "sine", delay: 0.1 }); },
  chat: () => beep({ freq: 800, dur: 0.05, type: "square", vol: 0.08 }),
  death: () => { beep({ freq: 300, dur: 0.3, type: "sawtooth", slide: -250, vol: 0.25 }); },
  coin: () => { beep({ freq: 1200, dur: 0.05, type: "square", vol: 0.1 }); beep({ freq: 1600, dur: 0.05, type: "square", delay: 0.05, vol: 0.1 }); },
  step: () => beep({ freq: 120, dur: 0.03, type: "triangle", vol: 0.05 }),
  portal: () => { beep({ freq: 300, dur: 0.4, type: "sine", slide: 800, vol: 0.15 }); },
};

// Ambient music - simple loop of soft notes
let ambientTimer = null;
export function startAmbient() {
  if (ambientTimer) return;
  const scale = [261, 293, 329, 392, 440, 523]; // C major pentatonic-ish
  const play = () => {
    const c = getCtx();
    if (!c) return;
    const f = scale[Math.floor(Math.random() * scale.length)];
    beep({ freq: f, dur: 1.5, type: "sine", vol: 0.04 });
    if (Math.random() < 0.4) beep({ freq: f * 1.5, dur: 1.2, type: "sine", vol: 0.03, delay: 0.4 });
  };
  play();
  ambientTimer = setInterval(play, 2500);
}
export function stopAmbient() {
  if (ambientTimer) { clearInterval(ambientTimer); ambientTimer = null; }
}
