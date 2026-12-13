// audio.js — every sound is synthesized with WebAudio: steel, bows, fire, and a slow campfire pad.
// Nothing plays until the first click or keypress, as browsers require.

let ctx = null;
let master = null;
let musicTimer = null;
export let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startMusic();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol = 0.2, filterFreq = 1200, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  source.connect(filter).connect(gain).connect(master);
  source.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.12),
  move: () => noise(0.12, 0.06, 500),
  sword: () => { noise(0.16, 0.22, 2600); tone(190, 0.12, 'square', 0.08, 90); },
  bow: () => { noise(0.1, 0.14, 1800); tone(880, 0.18, 'sine', 0.07, 320, 0.03); },
  fire: () => { noise(0.5, 0.3, 700); tone(120, 0.45, 'sawtooth', 0.1, 45); },
  heal: () => { tone(523, 0.25, 'sine', 0.14); tone(784, 0.35, 'sine', 0.12, null, 0.1); },
  hit: () => tone(140, 0.14, 'square', 0.16, 70),
  crit: () => { tone(1180, 0.2, 'square', 0.14, 2400); noise(0.2, 0.24, 3200); },
  miss: () => noise(0.18, 0.12, 2400),
  death: () => tone(320, 0.5, 'triangle', 0.18, 55),
  smoke: () => noise(0.4, 0.16, 900),
  turn: () => { tone(392, 0.16, 'triangle', 0.14); tone(587, 0.22, 'triangle', 0.12, null, 0.09); },
  enemyTurn: () => { tone(196, 0.2, 'triangle', 0.16); tone(147, 0.3, 'triangle', 0.14, null, 0.1); },
  victory: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.16, null, i * 0.14)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.5, 'triangle', 0.15, null, i * 0.18)),
  boon: () => { tone(784, 0.25, 'sine', 0.14); tone(1175, 0.4, 'sine', 0.12, null, 0.1); },
};

// A slow minor pad with a wandering pluck — quiet enough to think over.
function startMusic() {
  const chords = [[220, 262, 330], [175, 220, 262], [196, 247, 294], [165, 196, 247]];
  const plucks = [440, 523, 587, 659, 587, 523, 494, 440];
  let bar = 0;
  const playBar = () => {
    if (!ctx) return;
    const chord = chords[bar % chords.length];
    for (const freq of chord) tone(freq, 3.6, 'triangle', 0.028);
    tone(chord[0] / 2, 3.6, 'sine', 0.05);
    tone(plucks[bar % plucks.length], 0.7, 'sine', 0.035, null, 0.9);
    tone(plucks[(bar + 3) % plucks.length], 0.7, 'sine', 0.028, null, 2.1);
    bar += 1;
    musicTimer = setTimeout(playBar, 3600);
  };
  playBar();
}

export function stopMusic() {
  if (musicTimer) clearTimeout(musicTimer);
  musicTimer = null;
}
