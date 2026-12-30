// All sound is synthesised, so there are no audio files to load.
let ac, master, mus, sfx, noise, muted = false, next = 0, beat = 0, on = false;
export let tense = 0;
export const setTense = v => { tense = v; };
let joy = 0; export const setJoy = v => { joy = v; };

export function wake() {
  if (!ac) {
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(ac.destination);
    master = ac.createGain(); master.gain.value = muted ? 0 : .8; master.connect(comp);
    mus = ac.createGain(); mus.gain.value = .3; mus.connect(master);
    sfx = ac.createGain(); sfx.gain.value = .75; sfx.connect(master);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state !== 'running') ac.resume();
}
export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : .8, ac.currentTime, .02); }
export function suspend(s) { if (ac) s ? ac.suspend() : ac.resume(); }

function tone(f, dur, { type = 'sine', to = f, v = .5, at = 0, out = sfx, a = .003 } = {}) {
  if (!ac) return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + .02);
}
function hiss(dur, freq, { v = .5, q = .8, type = 'bandpass', at = 0, out = sfx } = {}) {
  if (!ac) return;
  const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * .6); s.stop(t + dur + .02);
}
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const play = {
  slam(heavy) {
    tone(heavy ? 120 : 170, heavy ? .4 : .16, { to: heavy ? 32 : 55, v: heavy ? 1 : .8 });
    hiss(heavy ? .22 : .06, heavy ? 500 : 1300, { v: heavy ? .8 : .5 });
    tone(heavy ? 420 : 620, .04, { type: 'square', v: .12 });
  },
  hit(combo) {
    hiss(.09, 2600, { v: .3 });
    const n = PENTA[Math.min(combo, PENTA.length - 1)];
    tone(392 * 2 ** (n / 12), .16, { type: 'triangle', v: .35, at: .015 });
  },
  clank() { tone(240, .1, { type: 'square', to: 150, v: .2 }); hiss(.05, 900, { v: .4 }); },
  miss() { tone(130, .12, { type: 'triangle', to: 90, v: .25 }); },
  steal() { [880, 740, 587, 440].forEach((f, i) => tone(f, .1, { type: 'square', v: .13, at: i * .055 })); hiss(.2, 5200, { v: .2 }); },
  coin(i = 0) { tone(988, .07, { type: 'square', v: .1, at: i * .06 }); tone(1319, .22, { type: 'square', v: .1, at: .07 + i * .06 }); },
  ready() { tone(1175, .09, { type: 'triangle', v: .3 }); },
  tear() { hiss(.32, 3400, { v: .5, q: .5 }); hiss(.2, 1500, { v: .3, at: .12 }); },
  paper() { hiss(.14, 2200, { v: .25, q: .4 }); },
  stomp() { tone(80, .24, { to: 34, v: .8 }); hiss(.1, 260, { v: .5 }); },
  crash() { for (let i = 0; i < 5; i++) { hiss(.25, 700 - i * 100, { v: .6, at: i * .07 }); tone(130 - i * 14, .25, { to: 30, v: .6, at: i * .07 }); } },
  staple() { hiss(.04, 3600, { v: .45 }); tone(900, .03, { type: 'square', v: .15 }); },
  pop() { tone(320, .09, { to: 760, v: .16 }); },
  dodge() { tone(500, .1, { to: 900, type: 'triangle', v: .2 }); },
  alarm() { [0, .22, .44].forEach(a => tone(220, .18, { type: 'sawtooth', v: .18, to: 196, at: a })); },
  siren() { for (let i = 0; i < 4; i++) { tone(520, .2, { type: 'sawtooth', to: 1040, v: .17, at: i * .26 }); tone(1040, .1, { type: 'sawtooth', to: 520, v: .12, at: i * .26 + .17 }); } hiss(.8, 900, { v: .35 }); },
  clock(v = 1) { tone(1500, .03, { type: 'square', v: .1 * v }); tone(1100, .03, { type: 'square', v: .08 * v, at: .5 }); },
  heart() { tone(70, .13, { to: 40, v: .9 }); tone(62, .13, { to: 38, v: .6, at: .14 }); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, .28, { type: 'triangle', v: .35, at: i * .11 })); },
  lose() { [392, 349, 311, 233].forEach((f, i) => tone(f, .4, { type: 'triangle', v: .35, at: i * .2, to: f * .94 })); },
};

// Office shuffle: walking bass, off-beat clicks, a marimba phrase. Gets faster and denser when rent is near.
const BASS = [[43, 47, 50, 52], [48, 52, 55, 57], [43, 47, 50, 53], [50, 54, 57, 48]];
const MEL = [67, 0, 71, 74, 0, 76, 74, 0, 72, 0, 76, 79, 0, 76, 72, 0, 67, 71, 0, 74, 77, 0, 74, 71, 74, 0, 69, 0, 66, 69, 72, 0];
const hz = m => 440 * 2 ** ((m - 69) / 12);
export function music(run) { on = run; if (ac) next = ac.currentTime + .05; }
export function tick() {
  if (!ac || !on || ac.state !== 'running') return;
  const sp = 60 / (112 + tense * 26 + joy * 40) / 2;
  if (next < ac.currentTime - .3) next = ac.currentTime + .02;
  while (next < ac.currentTime + .12) {
    const at = next - ac.currentTime, bar = (beat >> 3) % 4, e = beat % 8;
    if (e % 2 === 0) tone(hz(BASS[bar][e / 2]), .24, { type: 'triangle', v: .75, at, out: mus });
    if (e % 2) hiss(.03, 7500, { v: .3, at, out: mus });
    if (e === 2 || e === 6) hiss(.07, 1900, { v: .35, at, out: mus });
    const m = MEL[beat % 32];
    if (m && (joy || (beat >> 5) % 2)) { tone(hz(m), .2, { v: .36, at, out: mus }); if (joy) tone(hz(m + 12), .16, { type: 'square', v: .14, at, out: mus }); }
    if (tense && e % 2 === 0) tone(hz(31), .12, { type: 'sawtooth', v: .18, at, out: mus });
    beat++; next += sp * (e % 2 ? .86 : 1.14);
  }
}
