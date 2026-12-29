import * as T from './lib/three.min.js';
import * as M from './models.js';
import { play, wake, setMuted, suspend, music, tick, setTense } from './audio.js';

const $ = id => document.getElementById(id);
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const pick = a => a[Math.random() * a.length | 0];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const touchFirst = matchMedia('(pointer:coarse)').matches;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('pp2_' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('pp2_' + k, JSON.stringify(v)); } catch {} } };

/* ---------- Numbers to tune ---------- */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June'], LAST = 6;
const DAY = 1, RENT_DAY = 24;                      // seconds per day, day the rent arrives
const START = 100, PAY = 45;
const RX = 1.15, RZ = .9, HEAVY = 1.75, HEAVY_DMG = 3, CHARGE = .55, FALL = .05, COOL = .2;
const FOE = {
  coffee:   { name: 'Coffee',       cost: 6,  hp: 1, sp: 1.5 },
  grande:   { name: 'Large coffee', cost: 15, hp: 3, sp: 1.15, tip: 'shrinks with every stamp' },
  taxi:     { name: 'Taxi',         cost: 18, hp: 1, sp: 3.1 },
  delivery: { name: 'Delivery',     cost: 24, hp: 1, sp: 1.25, tip: 'spills, unless you slam it hard' },
  fry:      { name: 'Side of fries', cost: 4, hp: 1, sp: 1.9 },
  sub:      { name: 'Subscription', cost: 14, hp: 1, sp: 1.35, tip: 'renews itself, stamp it twice' },
  sale:     { name: 'Flash sale',   cost: 32, hp: 1, sp: 1.5, tip: 'dodges, stamp where it lands' },
  card:     { name: 'Credit card',  cost: 45, hp: 1, sp: .95, tip: 'only a heavy slam breaks it' },
  bill:     { name: 'Utility bill', cost: 10, hp: 1, sp: 2.2 },
  refund:   { name: 'Refund',       cost: 15, hp: 1, sp: 1.5, good: true, tip: 'let it in' },
  rent:     { name: 'Rent',         cost: 90, hp: 9, sp: .62 },
};
const MIX = [
  { coffee: 5, taxi: 1.5, grande: 2.5, delivery: 2.5 }, { coffee: 4, taxi: 2, grande: 3, delivery: 3, sub: 4, refund: 1.2 },
  { coffee: 3, taxi: 3, grande: 3, delivery: 3, sub: 3, card: 3, refund: 1.2 }, { coffee: 3, taxi: 3, grande: 2.5, delivery: 3, sub: 3, card: 2.5, sale: 4, refund: 1.4 },
  { coffee: 3, taxi: 4, grande: 3, delivery: 3, sub: 3, card: 3, sale: 3, bill: 2, refund: 1.5 }, { coffee: 3, taxi: 4, grande: 3, delivery: 4, sub: 4, card: 3.5, sale: 4, bill: 3, refund: 1.5 }];
const FIRST = [['coffee', 'coffee', 'grande', 'coffee', 'taxi', 'delivery'], ['sub'], ['card'], ['sale'], [], []];   // new faces walk in alone, in this order
const GAP = [1.6, 1.2, 1, .84, .72, .62], RENT_HP = [6, 8, 11, 14, 17, 20], SURGE = [8.5, 15.5, 21];
const PERKS = [
  { id: 'ink', t: 'Fresh ink pad', d: 'Two more drops, and they refill faster', c: '#ff9db8', max: 2 },
  { id: 'big', t: 'Bigger stamp', d: 'Your stamp covers 20% more desk', c: '#ffd23e', max: 3 },
  { id: 'quick', t: 'Quick wrist', d: 'Heavy slams charge 35% faster', c: '#ff9db8', max: 2 },
  { id: 'glue', t: 'Sticky ink', d: 'Wet marks slow down expenses', c: '#8fdcf0', max: 2 },
  { id: 'echo', t: 'Carbon copy', d: 'Heavy slams stamp twice', c: '#b9e67a', max: 1 },
  { id: 'staple', t: 'Stapler', d: 'Staples the closest expense for you', c: '#8fdcf0', max: 3 },
  { id: 'coupon', t: 'Coupon', d: 'Expenses cost you 25% less', c: '#b9e67a', max: 2 },
  { id: 'push', t: 'Loud thud', d: 'Slams push nearby expenses back', c: '#ffb066', max: 2 },
  { id: 'side', t: 'Side job', d: '+$30 now and on every payday', c: '#ffd23e', max: 3 },
  { id: 'cash', t: 'Cashback', d: '+$5 for every 5 hits in a row', c: '#ffb066', max: 2 },
];

/* Helpers: each one stands on a day of the calendar and stops its own kind of expense. It ignores everything else, that is what the ink is for. */
const TOWERS = {
  piggy:    { t: 'Piggy bank',       d: 'Stops flash sales',                        c: '#ff5c9e', kinds: ['sale'],                    season: 'sale season',       from: 4 },
  espresso: { t: 'Espresso machine', d: 'Stops every size of coffee',               c: '#f08a3c', kinds: ['coffee', 'grande'],        season: 'coffee season',     from: 3 },
  transit:  { t: 'Transit card',     d: 'Stops taxis',                              c: '#ffc92e', kinds: ['taxi'],                    season: 'taxi month',        from: 2 },
  meal:     { t: 'Meal prep',        d: 'Stops takeout and subscriptions',          c: '#2ec9b7', kinds: ['delivery', 'fry', 'sub'],  season: 'takeout month',     from: 2 },
  vault:    { t: 'Vault',            d: 'Stops credit cards and utility bills',     c: '#8467f5', kinds: ['card', 'bill'],            season: 'credit card month', from: 3 },
};
const OWNER = {}; for (const id in TOWERS) { TOWERS[id].id = id; for (const k of TOWERS[id].kinds) OWNER[k] = id; }
const T_CD = [1, .72, .5], T_RANGE = [3.1, 3.6, 4.1], SEASON = 4.5, ROOM = 3, OVERTIME = 3;   // seconds per shot, reach, how much a season favours its expenses, helpers on the desk at once, seconds of overtime
const INK = 6, INK_T = .85, INK_RENT = 1.8;         // drops in the pad, seconds per drop. A tap takes one, a heavy slam two. The rent is all yours, so ink comes faster while it is here

/* ---------- Scene ---------- */
let R;
try { R = new T.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('fail').style.display = 'grid'; throw e; }
const DPR = Math.min(devicePixelRatio || 1, 2); let quality = 1;
R.toneMapping = T.NeutralToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
const S = new T.Scene(); S.background = new T.Color(0x0b2f38);
const cam = new T.PerspectiveCamera(32, 1, 1, 90);
const pm = new T.PMREMGenerator(R); S.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture; S.environmentIntensity = .42; pm.dispose();
const sky = new T.HemisphereLight(0xcfe4ff, 0x35506b, .62); S.add(sky);
const sun = new T.DirectionalLight(0xffdfb0, 2.5); sun.position.set(-8, 15, 4); sun.castShadow = true;      // the desk lamp
const glow = new T.PointLight(0xff4f93, 5, 12, 1.5), alarm = new T.PointLight(0xff2418, 0, 26, 1.4); S.add(glow, alarm);   // the phone, and panic
sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.002; sun.shadow.normalBias = .04;
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 40 }); S.add(sun, sun.target);

const desk = new T.Mesh(new T.PlaneGeometry(64, 64), new T.MeshStandardMaterial({ roughness: .42, metalness: 0, map: wood() }));
function wood() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    g.fillStyle = ['#14606a', '#125863', '#176873', '#115460'][i]; g.fillRect(0, i * 256, 1024, 256);
    for (let k = 0; k < 46; k++) { const y = i * 256 + Math.random() * 256, a = 2 + Math.random() * 9, f = 1 + (Math.random() * 3 | 0); g.strokeStyle = k % 3 ? '#0a3d4838' : '#3fa3a52a'; g.lineWidth = 1 + Math.random() * 3; g.beginPath(); for (let x = 0; x <= 1024; x += 32) g.lineTo(x, y + Math.sin(x / 1024 * 6.283 * f + k) * a); g.stroke(); }
    g.fillStyle = '#062a33'; g.fillRect(0, i * 256, 1024, 5); g.fillRect((i * 397) % 1024, i * 256, 5, 256);
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(4, 4); t.anisotropy = 8; return t;
}
desk.rotation.x = -Math.PI / 2; desk.position.y = -.12; desk.receiveShadow = true; S.add(desk);

const stampM = M.stamp(), wal = M.wallet(), phoneM = M.phone(), staplerM = M.stapler();
S.add(stampM, wal, phoneM, staplerM);
const mug = M.mug(), plant = M.plant(), pencil = M.pencil(); S.add(mug, plant, pencil);
const lamp = M.lamp(); S.add(lamp);
const comp = new T.EffectComposer(R, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 2 }));
const bloom = new T.UnrealBloomPass(new T.Vector2(4, 4), .45, .45, 1.3);
comp.addPass(new T.RenderPass(S, cam)); comp.addPass(bloom); comp.addPass(new T.OutputPass()); let fancy = true;

/* ---------- Paper drawn on canvases ---------- */
function paper(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
const slab = (g, s) => { g.font = `400 ${s}px Slab`; }, cond = (g, s) => { g.font = `600 ${s}px Barlow`; };
function fit(g, txt, x, y, max, size, f = slab) { do f(g, size); while (g.measureText(txt).width > max && (size -= 2) > 8); g.fillText(txt, x, y); return size; }
function lines(g, txt, max) { let l = '', n = 1; for (const w of txt.split(' ')) { if (g.measureText(l + w).width > max) { n++; l = ''; } l += w + ' '; } return n; }
function wrap(g, txt, x, y, max, lh) { let l = ''; for (const w of txt.split(' ')) { if (g.measureText(l + w).width > max) { g.fillText(l.trim(), x, y); y += lh; l = ''; } l += w + ' '; } g.fillText(l.trim(), x, y); return y; }
const flatMat = (map, o = {}) => new T.MeshBasicMaterial({ map, ...o });
function sheet(w, d, map) { const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshLambertMaterial({ map, color: 0xf0f0f0 })); m.rotation.x = -Math.PI / 2; m.rotation.order = 'YXZ'; m.receiveShadow = true; return m; }
function inkText(txt, colour, w = 512, h = 292) {
  return paper(w, h, g => {
    g.strokeStyle = g.fillStyle = colour; g.lineWidth = 16; g.beginPath(); g.roundRect(16, 16, w - 32, h - 32, 26); g.stroke(); g.lineWidth = 5; g.beginPath(); g.roundRect(34, 34, w - 68, h - 68, 16); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, txt, w / 2, h / 2 + 6, w - 96, 110);
    g.globalCompositeOperation = 'destination-out';           // dry patches, so that it looks like real ink
    for (let i = 0; i < 520; i++) { g.globalAlpha = rnd(.3, 1); g.beginPath(); g.arc(rnd(w), rnd(h), rnd(.5, 2.8), 0, 7); g.fill(); }
  });
}

/* ---------- Layout: the desk pad reshapes for portrait and landscape ---------- */
let padW, padD, zW, zP, tall, pad, crosses = [], cellPos = [];
const v3 = new T.Vector3();
let camPos = new T.Vector3(), camLook = new T.Vector3(0, 0, .4);
function layout() {
  const w = innerWidth, h = innerHeight, a = w / h;
  R.setPixelRatio(DPR * quality); R.setSize(w, h, false); comp.setPixelRatio(DPR * quality); comp.setSize(w, h); bloom.setSize(w * .3, h * .3); cam.aspect = a;
  const t = a < .95; const nw = t ? 8.6 : clamp(11.5 * a / 1.25, 11, 17), nd = t ? clamp(8.6 / a * .98, 12, 17) : 11.4;
  const changed = nw !== padW || nd !== padD; padW = nw; padD = nd; tall = t; zW = padD / 2 - .5; zP = -padD / 2 - .7;
  const dir = new T.Vector3(0, Math.sin(t ? 1.08 : .98), Math.cos(t ? 1.08 : .98));
  camLook.set(0, 0, t ? -.5 : -.6);
  let lo = 8, hi = 60;
  for (let i = 0; i < 22; i++) {
    const d = (lo + hi) / 2; cam.position.copy(camLook).addScaledVector(dir, d); cam.lookAt(camLook); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    let ok = true;
    for (const p of [[-padW / 2, 0, padD / 2], [padW / 2, 0, padD / 2], [-padW / 2, 0, -padD / 2], [padW / 2, 0, -padD / 2], [0, 4.4, zP], [0, 0, padD / 2 + .5]]) { v3.set(...p).project(cam); if (Math.abs(v3.x) > (t ? 1 : .98) || v3.y < -1 || v3.y > (t ? .93 : .99)) ok = false; }
    ok ? hi = d : lo = d;
  }
  cam.position.copy(camLook).addScaledVector(dir, hi); camPos.copy(cam.position); cam.lookAt(camLook);
  wal.position.set(0, 0, zW); wal.rotation.x = -.5; wal.scale.setScalar(1.1); phoneM.position.set(0, 0, zP); phoneM.rotation.x = -.16; phoneM.scale.setScalar(.86);
  staplerM.position.set(-2.4, 0, zW); staplerM.rotation.y = .3;
  const e = padW / 2; glow.position.set(0, 3, zP + 2.2); alarm.position.set(0, 4, zW - 1); lamp.position.set(-e - 2.6, -.1, 2.6); lamp.rotation.y = .35;
  mug.position.set(-e - 1.6, -.1, -padD / 2 + 1.5); mug.rotation.y = .35; plant.position.set(e + 1.7, -.1, -padD / 2 + .8); pencil.position.set(e + 1.2, -.1, 2.5); pencil.rotation.y = 1.35;
  mug.visible = plant.visible = pencil.visible = lamp.visible = !t;
  if (changed && ready) { drawPad(); for (const t of G.towers) { if (cellPos[t.i][1] >= zW - 2.1) { const [x, z] = cellPos[t.i]; t.i = -1; t.i = cellAt(x, z); } seat(t); } relay(); }
}
const PX = () => { const w = 1400; return [w, Math.round(w * padD / padW)]; };
function drawPad() {
  const [w, h] = PX(), u = w / padW, m = Math.min(G.month || 1, LAST);
  const head = tall ? 1.6 : 1.35, cols = tall ? 5 : 7, rows = Math.ceil(30 / cols), gw = w / cols, gh = (h - head * u) / rows;
  cellPos = [];
  const tx = paper(w, h, g => {
    g.fillStyle = '#fff6e0'; g.fillRect(0, 0, w, h); g.fillStyle = '#e0322b'; g.fillRect(0, 0, w, head * u);
    g.fillStyle = '#fff6e0'; g.textBaseline = 'middle'; g.textAlign = 'left'; slab(g, u * .74); g.fillText(MONTHS[m - 1], u * .4, head * u * .54);
    g.textAlign = 'right'; cond(g, u * .5); g.fillText(`Month ${m} of ${LAST}`, w - u * .4, head * u * .54);
    g.strokeStyle = '#d9c7a5'; g.lineWidth = u * .035; g.textAlign = 'left'; g.textBaseline = 'top';
    for (let i = 0; i < cols * rows; i++) {
      const x = (i % cols) * gw, y = head * u + (i / cols | 0) * gh; const rent = i + 1 === RENT_DAY;
      if (rent) { g.fillStyle = '#ffd9cf'; g.fillRect(x, y, gw, gh); } g.strokeRect(x, y, gw, gh);
      if (i < 30) { g.fillStyle = rent ? '#c3221c' : '#8c7a5e'; slab(g, u * .42); g.fillText(i + 1, x + u * .16, y + u * .16); if (rent) { cond(g, u * .42); g.fillText('Rent', x + u * .16, y + u * .66); }
        cellPos.push([(x + gw * .5) / u - padW / 2, (y + gh * .5) / u - padD / 2]); }
    }
  });
  if (!pad) { pad = new T.Group(); S.add(pad); }
  for (const c of [...pad.children]) { pad.remove(c); c.geometry.dispose(); c.material.map?.dispose(); c.material.dispose(); }
  const top = sheet(padW, padD, tx); pad.add(top);
  const under = new T.Mesh(new T.BoxGeometry(padW + .12, .1, padD + .12), new T.MeshLambertMaterial({ color: 0xe5d6b6 })); under.position.y = -.06; under.receiveShadow = true; pad.add(under);
  crosses.forEach(c => S.remove(c)); crosses = [];
  for (let i = 0; i < 30; i++) { const c = new T.Mesh(crossGeo, crossMat); c.rotation.set(-Math.PI / 2, 0, rnd(-.15, .15)); c.position.set(cellPos[i][0], .012, cellPos[i][1]); c.visible = i < G.day - 1 && G.state !== 'title'; const s = Math.min(gw, gh) / u * .72; c.scale.set(s, s, 1); S.add(c); crosses.push(c); }
}
const crossGeo = new T.PlaneGeometry(1, 1); let crossMat;

/* ---------- State ---------- */
const G = { state: 'boot', month: 1, day: 1, t: 0, bal: START, shown: 0, combo: 0, best: 0, saved: 0, lost: {}, perks: {}, foes: [], seen: {}, spawnT: 0, rent: null, rentIn: false, stapT: 2, hits: 0, lossTotal: 0, panic: 0, wipe: false, ink: INK, rush: 0, hold: 0, disp: null, towers: [], season: [], sheet: 'perk' };
let ready = false, paused = false, papers = [], anims = [], decals = [], coins = [], bits, shake = 0, stop = 0, time = 0, headless = false;
const perk = id => G.perks[id] || 0;

/* ---------- Floating words and tags ---------- */
const hud = $('hud'), floats = [];
for (let i = 0; i < 16; i++) { const e = document.createElement('div'); e.className = 'f'; hud.append(e); floats.push({ e, t: 9 }); }
let fi = 0;
function say(txt, x, y, z, cls = '') { if (headless) return; const f = floats[fi = (fi + 1) % floats.length]; f.e.textContent = txt; f.e.className = 'f ' + cls; f.w = f.e.offsetWidth; f.t = 0; f.d = cls.includes('big') ? 1.5 : cls === 'bad' ? 1.1 : .8; f.p = [x, y, z]; }
function screen(x, y, z) { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight]; }
let tipT = 0;
function tip(txt, d = 4) { $('tip').textContent = txt; $('tip').style.opacity = 1; tipT = d; }
const tags = [];
function tag(foe, d) {
  if (headless) return; const e = document.createElement('div'); e.className = 'tag' + (d.good ? ' ok' : ''); const b = document.createElement('b'); b.textContent = d.good ? `+$${d.cost}` : `$${foe.cost}`;
  e.append(`${d.name} `, b, d.tip ? `, ${d.tip}` : ''); hud.append(e); tags.push({ e, foe, t: 3.4, w: e.offsetWidth });
}

/* ---------- Expenses ---------- */
const pools = {};
function make(kind) {
  const p = pools[kind] ||= []; const o = p.pop(); if (o) { o.g.visible = true; return o; }
  const a = kind === 'rent' ? M.rentActor(G.month) : M.actor(kind), k = a.k || M.KIT[kind], g = new T.Group(), inner = new T.Group(); inner.add(a.o); g.add(inner); inner.rotation.order = 'ZXY';
  if (kind !== 'rent') g.scale.setScalar(1.24); S.add(g); return { g, inner, a, k };
}
function spawn(kind, x = rnd(-1, 1) * (padW / 2 - 1), from) {
  const d = FOE[kind], o = make(kind), m = G.month, f = { ...o, kind, d, x: 0, z: 0, y: 0, tx: x, hp: kind === 'rent' ? RENT_HP[m - 1] : d.hp, cost: kind === 'rent' ? 45 + 35 * m : d.cost, sp: d.sp * (kind === 'rent' ? 1 : 1 + .1 * (m - 1)), rad: o.k.rad * (kind === 'grande' ? 1.4 : 1), big: kind === 'grande' ? 1.56 : 1, bigNow: kind === 'grande' ? 1.56 : 1, dizzy: 0, age: rnd(6), st: 'hop', t: 0, squash: 0, slow: 0, wob: rnd(6), next: rnd(1, 2), dead: false };
  f.max = f.hp; f.from = from || [clamp(x * .3, -1.1, 1.1), 2.4, zP + .4]; f.to = [from ? x : x, from ? from[2] + .8 : -padD / 2 + (kind === 'rent' ? 1.2 : rnd(.9, 3.6))]; f.dur = kind === 'rent' ? .9 : .5;
  f.inner.scale.set(1, 1, 1); f.inner.rotation.set(0, 0, 0); f.inner.position.set(0, 0, 0); f.a.play('air', 1, 0); f.g.rotation.set(0, 0, 0); f.g.position.set(...f.from); f.x = f.from[0]; f.z = f.from[2];
  G.foes.push(f); play.pop(); if (!from) screenGlow = 1;
  if (!G.seen[kind]) { G.seen[kind] = 1; tag(f, kind === 'rent' ? { ...d } : d); }
  return f;
}
let screenGlow = 0;
function remove(f) { f.g.visible = false; if (f.kind === 'rent') S.remove(f.g); else pools[f.kind].push({ g: f.g, inner: f.inner, a: f.a, k: f.k }); }
function flatten(f) { f.dead = true; f.t = 0; f.st = 'dead'; if (f.kind === 'rent') { f.inner.rotation.set(0, 0, 0); f.inner.scale.set(1.45, .07, 1.35); f.a.play('scare', 0); } else pressed(f, 1.3); }
function pressed(f, s) { f.inner.rotation.set(-Math.PI / 2, 0, 0); f.inner.scale.set(s, s, .1); f.inner.position.set(0, .11, .85); f.a.play('flat', 1, 0); f.a.tick(0); }   // on its back, face up

/* ---------- Helpers ---------- */
const tower = id => G.towers.find(t => t.id === id), free = i => cellPos[i][1] < zW - 2.1 && i !== RENT_DAY - 1 && !G.towers.some(t => t.i === i);
function cellAt(x, z) { let b = -1, bd = 9e9; for (let i = 0; i < 30; i++) if (free(i)) { const d = Math.hypot(cellPos[i][0] - x, cellPos[i][1] - z); if (d < bd) { bd = d; b = i; } } return b; }
function helper(id, i) {
  const a = M.actor(id), g = new T.Group(), D = TOWERS[id], ring = new T.Mesh(new T.RingGeometry(.975, 1, 56), flatMat(null, { transparent: true, opacity: .55, depthWrite: false })); g.add(a.o); g.scale.setScalar(1.08); g.rotation.x = -.3; a.play('idle', 1, 0);
  ring.material.color.set(D.c); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 1400; S.add(g, ring); const t = { id, D, a, g, ring, i, lv: 1, cd: .8, sq: 0, x: 0, z: 0, fire: 0, boost: 0 }; G.towers.push(t); seat(t); return t;
}
function seat(t) { [t.x, t.z] = cellPos[t.i]; t.z += .25; t.g.position.set(t.x, .02, t.z); t.ring.position.set(t.x, .035, t.z); const r = T_RANGE[t.lv - 1]; t.ring.scale.set(r, r, 1); }
function dropHelper(t) { S.remove(t.g, t.ring); t.ring.geometry.dispose(); t.ring.material.dispose(); G.towers = G.towers.filter(q => q !== t); }
function dropHelpers() { G.towers.slice().forEach(dropHelper); }
const shots = Array.from({ length: 12 }, () => { const m = new T.Mesh(new T.SphereGeometry(.17, 10, 8), new T.MeshBasicMaterial()); m.visible = false; S.add(m); return m; }); let si = 0;
function fire(t, f) {
  t.fire = .5; t.a.play('shoot', 1, 0); const m = shots[si = (si + 1) % shots.length]; m.material.color.set(t.D.c).multiplyScalar(1.7); m.scale.setScalar(1.35); m.visible = true; play.coin(2);
  anim(.15, k => m.position.set(lerp(t.x, f.x, k), 1 + Math.sin(k * Math.PI) * .7, lerp(t.z, f.z, k)), () => {
    m.visible = false; if (f.dead || f.gone || G.state !== 'play') return; burst(f.x, .7, f.z, new T.Color(t.D.c).getHex(), 14);
    hurt(f, HEAVY_DMG, true, 'tower');
  });
}
const covers = (t, f) => OWNER[f.kind] === t.id && Math.hypot(f.x - t.x, f.z - t.z) < T_RANGE[t.lv - 1];
function helpersAct(dt) {
  for (const t of G.towers) {
    t.boost = Math.max(0, t.boost - dt); if ((t.cd -= dt * (t.boost > 0 ? 2.5 : 1)) > 0) continue; let hit = null;
    for (const f of G.foes) if (!f.dead && f.st === 'walk' && covers(t, f) && (!hit || f.z > hit.z)) hit = f;
    if (hit) { t.cd = T_CD[t.lv - 1]; fire(t, hit); }
  }
}
/* How much of a month one helper would stop: its share of the usual crowd plus the bunches a season sends. */
function share(id, m) {
  const mix = MIX[m - 1], th = G.season[m], n = 22 / GAP[m - 1], extra = th ? 3 * (3 + m) : 0; let own = 0, all = 0;
  for (const k in mix) if (!FOE[k].good) { const w = mix[k] * (OWNER[k] === th ? SEASON : 1); all += w; if (OWNER[k] === id) own += w; }
  return Math.round((own / all * n + (id === th ? extra : 0)) / (n + extra) * 20) * 5;
}
const note = id => { const m = Math.min(LAST, G.month + 1), D = TOWERS[id]; return { ...D, soon: `${share(id, m)}% of ${MONTHS[m - 1]}`, later: m < LAST ? `${share(id, m + 1)}% of ${MONTHS[m]}` : '' }; };
const NDISC = 40, discs = new T.InstancedMesh(new T.CircleGeometry(.72, 22), new T.MeshBasicMaterial({ transparent: true, opacity: .8, depthWrite: false }), NDISC); discs.frustumCulled = false; discs.renderOrder = 1500; S.add(discs);
const bubbles = new T.InstancedMesh(new T.SphereGeometry(1.02, 18, 12), new T.MeshStandardMaterial({ transparent: true, opacity: .34, roughness: .05, metalness: 0, depthWrite: false }), NDISC); bubbles.frustumCulled = false; bubbles.renderOrder = 1600; S.add(bubbles);
let ghost = null;
function placing(id) { G.state = 'place'; lock = .25; G.pick = id; const a = M.actor(id), g = new T.Group(); g.add(a.o); g.scale.setScalar(1.08); g.rotation.x = -.3; a.play('idle', 1, 0); S.add(g); const ring = new T.Mesh(new T.RingGeometry(.97, 1, 56), flatMat(null, { transparent: true, opacity: .9, depthWrite: false })); ring.material.color.set(TOWERS[id].c); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 1400; S.add(ring); ghost = { a, g, ring }; G.swap = G.towers.length >= ROOM; tip(G.swap ? `Room for ${ROOM} helpers. Stamp the one to replace` : 'Stamp a day to put it there', 99); }
function placeCell(x, z) { if (!G.swap) return cellAt(x, z); let b = G.towers[0]; for (const t of G.towers) if (Math.hypot(t.x - x, t.z - z) < Math.hypot(b.x - x, b.z - z)) b = t; return b.i; }
function placeAt(x, z) { const i = placeCell(x, z); if (i < 0) return; if (G.swap) { const o = G.towers.find(t => t.i === i); burst(o.x, .5, o.z, 0xfff8e6, 16); dropHelper(o); G.swap = false; } S.remove(ghost.g, ghost.ring); ghost = null; const t = helper(G.pick, i); t.sq = 1; play.coin(); burst(t.x, .3, t.z, new T.Color(t.D.c).getHex(), 20); lock = 9; tip('', 0); $('tip').style.opacity = 0; later(.6, offerPerk); }

function sidestep(f) { const far = f.x > padW / 2 - 2.6 ? -1 : f.x < -padW / 2 + 2.6 ? 1 : pick([-1, 1]); f.st = 'dodge'; f.t = 0; f.dx = f.x; f.dx2 = clamp(f.x + far * rnd(1.9, 2.5), -padW / 2 + 1, padW / 2 - 1); play.dodge(); }
function hurt(f, dmg, heavy, src) {
  if (f.st === 'flat') {                                    // second stamp cancels a subscription for good
    flatten(f); say('Cancelled!', f.x, 1.6, f.z); bank(f.cost); return true;
  }
  if (f.shield) {
    f.shield = false; if (src !== 'tower') { f.squash = .7; f.push = -2; play.pop(); burst(f.x, 1, f.z, 0xbfefff, 8); say('Bubble!', f.x, 1.7, f.z, 'bad'); return true; }
  }
  if (f.kind === 'card' && !heavy) {                        // plastic: a tap only shoves it
    f.squash = .6; f.push = -5; play.clank(); burst(f.x, .7, f.z, 0xffd23e, 4); say('Hold!', f.x, 1.7, f.z, 'bad'); return true;
  }
  if (f.kind === 'sale' && !heavy && f.st === 'walk' && f.dizzy <= 0 && src !== 'staple') { sidestep(f); say('Missed!', f.x, 1.7, f.z, 'bad'); return true; }
  f.hp -= dmg; f.squash = 1;
  if (f.d.good) { flatten(f); say('That was your refund!', f.x, 1.6, f.z, 'bad'); G.combo = 0; play.steal(); return false; }
  if (f.hp > 0) {
    play.clank(); burst(f.x, .5, f.z, 0xfff8e6, 5);
    if (f.kind === 'rent') { if (heavy) { f.slow = .7; f.z = Math.max(f.z - .5, -padD / 2); } f.inner.scale.y = lerp(.3, 1, f.hp / f.max); }
    else { f.z -= .3; f.st = 'hopback'; f.t = 0; f.big = 1 + .28 * (f.hp - 1); }
    return true;
  }
  if (f.kind === 'sub' && !heavy && src !== 'echo') { f.st = 'flat'; f.t = 0; f.hp = 1; pressed(f, 1.25); say('Auto-renews…', f.x, 1.4, f.z); return true; }
  flatten(f); bank(f.cost, f);
  if (f.kind === 'delivery' && !heavy) for (const k of [-1, 0, 1]) { const y = spawn('fry', clamp(f.x + k * 1.5, -padW / 2 + .6, padW / 2 - .6), [f.x, .6, f.z]); y.to[1] = f.z + (k ? -.3 : .5); y.dur = .38; }
  if (f.kind === 'rent') { play.crash(); shake = 1; stop = .16; burst(f.x, .8, f.z, 0xd9574a, 40); burst(f.x, 1.6, f.z, 0xffd23e, 34); burst(f.x, 2.4, f.z, 0x5bb7c9, 24); say('Rent declined!', f.x, 2.5, f.z, 'big'); endMonth(true); }
  else { if (src !== 'slam') say(`$${f.cost} saved`, f.x, 1.5, f.z); burst(f.x, .3, f.z, 0xe0322b, 9); }
  return true;
}
function bank(v, f) { G.saved += v; G.hits++; fear(.03); if (f && f.z > zW - 4) { fear(.03); if (f.z > zW - 2.4) say('Close!', f.x, 2.2, f.z, 'good'); } }
function steal(f) {
  f.dead = true; remove(f); f.gone = true;
  if (f.d.good) { G.bal += f.d.cost; say(`Refund +$${f.d.cost}`, 0, 2.6, zW, 'good'); play.coin(); walJ = .6; return; }
  const c = Math.max(1, Math.round(f.cost * .75 ** perk('coupon'))); G.bal -= c; G.lossTotal += c; const l = G.lost[f.kind] ||= { n: 0, c: 0 }; l.n++; l.c += c;
  G.combo = 0; fear(.06 + c / 300); shake = Math.max(shake, f.kind === 'rent' ? 1 : .45); walJ = 1; play.steal(); say(`-$${c}`, f.x * .5, 2.6, zW, 'bad' + (c > 40 ? ' big' : ''));
  for (let i = 0; i < Math.min(12, 3 + c / 5); i++) coins.push({ x: rnd(-.7, .7), y: 1.3, z: zW, vx: rnd(-5, 5), vy: rnd(5, 9), vz: rnd(-6, -1), r: rnd(6) });
  if (G.bal <= 0) { G.bal = 0; over(false); } else if (f.kind === 'rent') endMonth(false);
}
let walJ = 0;

/* ---------- Slamming ---------- */
const P = { x: 3.3, z: 3.2, down: false, hold: 0, cd: 0, fall: -1, heavy: false, up: 0, queued: false, readyBeep: false };
const size = () => 1.2 ** perk('big');
const inkMax = () => INK + 2 * perk('ink'); let dry = 0;
const chargeT = () => CHARGE * .65 ** perk('quick');
function press() { if (paused) return; P.down = true; P.hold = 0; P.readyBeep = false; if (P.fall < 0 && P.cd <= 0) drop(false); else P.queued = true; }
function release() { if (!P.down) return; P.down = false; if (P.hold >= chargeT() && G.state === 'play' && !G.wipe) drop(true); P.hold = 0; }
function drop(heavy) { P.fall = FALL; P.heavy = heavy; P.queued = false; P.sx = P.x; P.sz = P.z; }
const inks = {};
function mark(x, z, k, s, y = 0) {
  let d = decals.length < 34 ? null : decals.shift();
  if (!d) { d = new T.Mesh(crossGeo, flatMat(null, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); S.add(d); d = { m: d }; }
  d.m.material.map = inks[k]; d.m.material.needsUpdate = true; d.m.rotation.set(-Math.PI / 2, 0, rnd(-.16, .16)); d.m.scale.set(2.5 * s, 1.45 * s, 1); d.m.renderOrder = 2 + (markN++ % 1000); d.m.position.set(x, y + .02, z);
  d.t = 0; d.x = x; d.z = z; d.s = s; d.keep = k === 'yes'; d.m.visible = true; decals.push(d);
}
let markN = 0;
function impact(x, z, heavy, src) {
  if (G.state === 'play' && G.wipe) return wipeAt(x, z);
  if (G.state === 'play' && !src) {                          // every stamp costs ink, hit or miss
    if (heavy && G.ink < 2) heavy = false;
    if (G.ink < 1) { play.miss(); say('Out of ink!', x, 1.2, z, 'bad'); dry = 1; if (!G.seen.dry) { G.seen.dry = 1; tip('Ink refills by itself. Leave some work to your helpers', 5); } return; }
    G.ink -= heavy ? 2 : 1;
  }
  const s = size() * (heavy ? HEAVY : 1) * (src === 'echo' ? .8 : 1), rx = RX * s, rz = RZ * s;
  shake = Math.max(shake, heavy ? .75 : .16); play.slam(heavy); dust(x, z, s);
  if (G.state !== 'play') { menuSlam(x, z); return; }
  let busy = false; if (!src) for (const t of G.towers) if (Math.hypot(t.x - x, t.z - z) < 1.05 * s) { t.sq = 1; t.boost = OVERTIME; busy = true; say('Overtime!', t.x, 2, t.z, 'good'); }
  mark(x, z, 'no', s); burst(x, .15, z, 0xe0322b, heavy ? 18 : 5);
  let n = 0, kills = 0, bad = false; const was = G.saved;
  for (const f of [...G.foes]) {
    if (f.dead || f.y > 1.1 || (f.st === 'hop' && f.t < f.dur * .7)) continue;
    const dx = (f.x - x) / (rx + f.rad * .55), dz = (f.z - z) / (rz + f.rad * .55);
    if (dx * dx + dz * dz <= 1) { n++; if (f.d.good) bad = true; hurt(f, heavy ? HEAVY_DMG : 1, heavy, src || 'slam'); if (f.dead && !f.d.good) kills++; if (G.state !== 'play') break; }
    else if (perk('push') && f.kind !== 'rent') { const l = Math.hypot(f.x - x, f.z - z); if (l < rx + 2) { f.push = -(2.6 + 1.6 * perk('push')) * (1 - l / (rx + 2)) * 2; } }
  }
  if (G.state !== 'play') return;
  if (n && !bad) {
    G.combo++; G.best = Math.max(G.best, G.combo); play.hit(G.combo - 1); stop = Math.max(stop, kills ? (heavy ? .07 : .035) : .02);
    if (perk('cash') && G.combo % 5 === 0) { const c = 5 * perk('cash'); G.bal += c; say(`Cashback +$${c}`, 0, 2.6, zW, 'good'); play.coin(); }
    if (kills > 1) G.ink = Math.min(inkMax(), G.ink + Math.min(2, kills - 1));      // a good group gives ink back
    if (kills > 2) { const c = kills; G.bal += c; say(`Bulk decline ×${kills}  +$${c}`, x, 2, z, 'big'); play.coin(); }
    else if (G.saved > was) say(`$${G.saved - was} saved`, x, 1.5, z);
  } else if (!n && !busy && src !== 'echo') { if (G.combo > 4) say('Combo lost', x, 1, z, 'bad'); G.combo = 0; play.miss(); }
  if (heavy && perk('echo') && src !== 'echo') later(.22, () => G.state === 'play' && impact(x, z, true, 'echo'));
}
const later = (t, f) => anims.push({ t: -t, d: .001, end: f });
const anim = (d, step, end) => anims.push({ t: 0, d, step, end });

/* ---------- Particles ---------- */
const BN = 220, dummy = new T.Matrix4(), q0 = new T.Quaternion(), e0 = new T.Euler(), sc = new T.Vector3(), po = new T.Vector3(), cc = new T.Color();
bits = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: new T.Color(1.35, 1.35, 1.35) }), BN); bits.frustumCulled = false; S.add(bits);
const B = Array.from({ length: BN }, () => ({ l: 0 })); let bi = 0;
for (let i = 0; i < BN; i++) bits.setColorAt(i, cc.set(0xffffff));
function burst(x, y, z, c, n) { if (headless) return; for (let i = 0; i < n; i++) { const a = rnd(6.28), v = rnd(2, 6.5), b = B[bi]; Object.assign(b, { x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v * .8, vy: rnd(2, 7), l: rnd(.35, .75), s: rnd(.08, .24), r: rnd(6) }); bits.setColorAt(bi, cc.set(c)); bi = (bi + 1) % BN; } bits.instanceColor.needsUpdate = true; }
const NN = 90, noteTex = paper(256, 128, (g, w, h) => { g.fillStyle = '#6fcf74'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e4f8d8'; g.lineWidth = 9; g.strokeRect(13, 13, w - 26, h - 26); g.fillStyle = '#e4f8d8'; g.beginPath(); g.arc(w / 2, h / 2, 34, 0, 7); g.fill(); g.fillStyle = '#2c7d3c'; g.font = '700 50px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', w / 2, h / 2 + 3); });
const cash = new T.InstancedMesh(new T.PlaneGeometry(1.15, .58), new T.MeshStandardMaterial({ map: noteTex, side: T.DoubleSide, roughness: .7 }), NN); cash.frustumCulled = false; S.add(cash); const CN = Array.from({ length: NN }, () => ({ l: 0 })); let ci = 0;
function rain(n, x, z, spread) { if (headless) return; for (let i = 0; i < n; i++) { Object.assign(CN[ci], { x: x + rnd(-1, 1) * spread, z: z + rnd(-1, 1) * spread * .7, y: rnd(6, 14), v: rnd(5, 9), a: rnd(6), b: rnd(6), s: rnd(2, 6), l: 3 }); ci = (ci + 1) % NN; } }
function gush(n, x, z) { if (headless) return; for (let i = 0; i < n; i++) { Object.assign(CN[ci], { x, z, y: 1, v: -rnd(7, 15), vx: rnd(-7, 7), vz: rnd(-5, 6), a: rnd(6), b: rnd(6), s: rnd(3, 8), l: 3 }); ci = (ci + 1) % NN; } }
const rings = Array.from({ length: 4 }, () => { const m = new T.Mesh(new T.RingGeometry(.86, 1, 40), new T.MeshBasicMaterial({ color: 0xfff8e6, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; S.add(m); return { m, t: 1 }; }); let ri = 0;
function dust(x, z, s) { const r = rings[ri = (ri + 1) % 4]; r.t = 0; r.s = s; r.m.position.set(x, .06, z); r.m.visible = true; }
const coinPool = Array.from({ length: 24 }, () => { const c = M.mesh(M.coin); c.visible = false; S.add(c); return c; });
const aim = new T.Mesh(new T.RingGeometry(.93, 1, 48), new T.MeshBasicMaterial({ color: 0xe0322b, transparent: true, opacity: .5, depthWrite: false })); aim.rotation.x = -Math.PI / 2; aim.renderOrder = 2000; S.add(aim);
const fill = new T.Mesh(new T.CircleGeometry(1, 48), new T.MeshBasicMaterial({ color: 0xe0322b, transparent: true, opacity: .28, depthWrite: false })); fill.rotation.x = -Math.PI / 2; fill.renderOrder = 1999; S.add(fill);
const drops = new T.InstancedMesh(new T.CircleGeometry(.15, 14), new T.MeshBasicMaterial({ depthWrite: false, depthTest: false, transparent: true }), 10); drops.frustumCulled = false; drops.renderOrder = 2001; S.add(drops);
const stap = M.mesh(M.staple); stap.visible = false; S.add(stap);

/* ---------- Papers you stamp: title, perks, receipt ---------- */
function put(w, d, tw, draw, x, z, act, y = .1) { const m = sheet(w, d, paper(tw, Math.round(tw * d / w), draw)); m.castShadow = true; m.position.set(x, y, z); S.add(m); const p = { m, w, d, x, z, y, act }; papers.push(p); return p; }
function toss(p, dir = 1) {
  papers = papers.filter(q => q !== p); const m = p.m, z = m.position.z, x = m.position.x;
  anim(.6, k => { m.position.set(x + dir * k * k * 9, p.y + k * 7, z - k * k * 16); m.rotation.set(-Math.PI / 2 + k * 1.9, dir * k * .7, dir * -k * .5); }, () => { S.remove(m); m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); });
}
function slideIn(p, delay = 0) { const z = p.z; p.m.position.z = z + 22; anims.push({ t: -delay, d: .38, step: k => { p.m.position.z = z + 22 * (1 - k) ** 3; }, end: () => play.paper() }); }
function clearMarks() { decals.forEach(d => d.m.visible = false); decals.forEach(d => d.t = 99); }
let lock = 0;
function relay() {                                          // rebuild open papers after a rotation or resize
  const s = G.state; if (s === 'play' || s === 'place') return; papers.forEach(p => { S.remove(p.m); }); papers = [];
  if (s === 'title') title(); else if (s === 'perk') perkSheets(G.offer, true); else if (s === 'over') receipt(true);
}
function title() {
  G.state = 'title'; clearMarks(); P.x = tall ? 3.2 : padW * .4; P.z = zW - (tall ? .3 : 0); let hb;
  put(padW + .05, padD + .05, 1400, (g, w, h) => {
    const u = w / padW; g.fillStyle = '#ffd23e'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a1a1f'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const best = store.get('best', null), short = tall && padD < 15.5, top = tall ? (short ? h * .19 : h * .25) : h * .3;
    if (tall) { fit(g, 'Payday', w / 2, top, w * .86, 420); fit(g, 'Panic', w / 2, top + u * 2, w * .86, 420); } else fit(g, 'Payday Panic', w / 2, top + u * .6, w * .88, 420);
    cond(g, u * (tall ? .52 : .56)); g.fillText('Your expenses are coming for your wallet.', w / 2, tall ? top + u * 3.1 : top + u * 1.75);
    const box = (x, y, bw, bh, t, ts) => { g.setLineDash([u * .22, u * .15]); g.lineWidth = u * .07; g.strokeStyle = '#2a1a1f'; g.strokeRect(x - bw / 2, y - bh / 2, bw, bh); g.textBaseline = 'middle'; fit(g, t, x, y, bw * .86, u * ts); };
    const y1 = tall ? top + u * (short ? 4.7 : 5.2) : h * .64, y2 = tall ? y1 + u * 1.7 : y1, x1 = tall ? w / 2 : w / 2 - u * 1.9, x2 = tall ? w / 2 : w / 2 + u * 2.6;
    box(x1, y1, u * 4.6, u * (tall ? 1.6 : 1.7), 'Stamp to start', .62); box(x2, y2, u * 3.7, u * (tall ? 1.2 : 1.7), 'How to play', .5);
    hb = [x2 / u - padW / 2, y2 / u - padD / 2, 1.85, tall ? .6 : .85];
    if (best) { cond(g, u * .46); g.fillText(best.won ? `Best: made it to July, $${best.saved} declined` : `Best: ${MONTHS[best.m - 1]}, $${best.saved} declined`, w / 2, tall ? y2 + u * 1.05 : y1 + u * 1.3); }
  }, 0, 0, () => { if (Math.abs(P.sx - hb[0]) < hb[2] && Math.abs(P.sz - hb[1]) < hb[3]) return how(true); play.tear(); newRun(); });
}
function how(on) { $('how').style.display = on ? 'grid' : 'none'; if (on) { play.paper(); $('howx').focus({ preventScroll: true }); } else C.focus({ preventScroll: true }); }
function newRun() {
  papers.slice().forEach((p, i) => toss(p, i % 2 ? -1 : 1));
  G.foes.forEach(f => { if (!f.gone) remove(f); });
  dropHelpers(); if (ghost) { S.remove(ghost.g, ghost.ring); ghost = null; } G.season = [];
  for (let m = 2, was = 'espresso'; m <= LAST; m++) { was = pick(Object.keys(TOWERS).filter(k => k !== was && TOWERS[k].from <= m)); G.season[m] = was; }
  Object.assign(G, { state: 'play', month: 1, day: 1, t: 0, bal: START - PAY, shown: 0, combo: 0, best: 0, saved: 0, lost: {}, perks: {}, foes: [], rent: null, hits: 0, lossTotal: 0, seen: {}, stapT: 2, panic: 0, wipe: false, ink: INK, rush: 0, disp: null });
  tags.forEach(t => t.t = 0); startMonth(1); helper('espresso', cellAt(tall ? 1.8 : 3.2, -.6)); later(8.4, () => G.state === 'play' && tip('Your espresso machine handles coffee. Save the ink for the rest', 5)); later(2.7, () => tip(touchFirst ? 'Tap an expense to decline it' : 'Click an expense to decline it', 5));
}
const TAKERS = ['Tax', 'Student loan', 'Health insurance', 'Pension', 'Wedding gift', 'Team dinner', 'Union fee', 'Dentist'], GROSS = 2400;
function payday(m, pay) {
  G.hold = 2.7; phoneScreen(1); const base = G.bal, cut = [...TAKERS].sort(() => rnd() - .5).slice(0, 3), all = GROSS - pay, a = Math.round(all * rnd(.38, .46)), b = Math.round(all * rnd(.26, .32)), parts = [a, b, all - a - b];
  G.bal += pay; G.disp = base; let v = base;
  later(.25, () => { v += GROSS; G.disp = v; walJ = 1; rain(60, 0, 1, padW * .5); say('Payday!', 0, 2.5, 0, 'big good'); say(`+$${GROSS}`, 0, 2.6, zW, 'good big'); play.win(); });
  parts.forEach((c, i) => later(1.15 + i * .38, () => { v -= c; G.disp = i > 1 ? null : v; walJ = .5; shake = Math.max(shake, .3); play.steal(); say(`${cut[i]} -$${c}`, 0, 2.4, zW - 1.1 - (2 - i) * 1.15, 'bad'); }));
  later(2.55, () => { G.disp = null; phoneScreen(m === 1 ? 0 : 2); if (m > 1) stampede(); });
}
function stampede() { G.rush = 6.2; setTense(1); play.alarm(); shake = .5; say('They smell your salary!', 0, 2.6, -1, 'bad big'); phoneScreen(2); later(6.4, () => { if (G.state === 'play' && !G.rentIn) { setTense(0); phoneScreen(0); } }); }
/* The panic button fills with every expense stopped, faster when it was close or when money is lost. Full, it freezes the desk and one stamp declines every expense of one kind. It keeps until used. */
function fear(v) { if (G.wipe || G.state !== 'play' || G.panic >= 1) return; G.panic = Math.min(1, G.panic + v); if (G.panic >= 1) { play.win(); say('Panic button ready!', 0, 2.6, 0, 'big'); if (!G.seen.wipe) tip(touchFirst ? 'Press the panic button, then stamp one kind to decline them all' : 'Press the panic button or E, then stamp one kind to decline them all', 7); } }
function panicButton() { if (G.state !== 'play' || paused || G.hold > 0) return; if (G.wipe) { G.wipe = false; wiped = ''; $('tip').style.opacity = 0; return; } if (G.panic < 1) return; G.wipe = true; G.seen.wipe = 1; P.hold = 0; P.down = false; wiped = ''; play.siren(); shake = .5; tip('Stamp one expense to decline every one like it', 99); }
let wiped = '';
function wipeKind(x, z) { let b = null, bd = 2.6; for (const f of G.foes) if (!f.dead && !f.d.good && f.kind !== 'rent') { const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; b = f; } } return b?.kind; }
function wipeAt(x, z) {
  const k = wipeKind(x, z); if (!k) { play.miss(); return; } const a = G.foes.filter(f => !f.dead && f.kind === k).sort((p, q) => q.z - p.z); G.wipe = false; G.panic = 0; wiped = ''; $('tip').style.opacity = 0; play.slam(true); shake = 1; stop = .1;
  let sum = 0; a.forEach((f, i) => { sum += f.cost; f.dead = true; f.t = -i * .06; f.st = 'dead'; G.saved += f.cost; G.hits++; later(i * .06, () => { pressed(f, 1.3); f.t = 0; mark(f.x, f.z, 'no', 1); burst(f.x, .5, f.z, 0xe0322b, 14); play.hit(i); }); });
  G.bal += a.length; later(.15, () => say(`${FOE[k].name} ×${a.length}, all declined! +$${a.length}`, 0, 2.6, 0, 'big')); G.lastWipe = { k, n: a.length, sum };
}
function startMonth(m) {
  G.month = m; G.day = 1; G.t = 0; G.rentIn = false; G.rent = null; G.spawnT = m === 1 ? .5 : 1; G.state = 'play'; G.n = 0; clearMarks(); drawPad(); music(true); setTense(0);
  G.k = 0; G.rush = 0; G.surge = 0; G.ink = inkMax(); G.wipe = false; G.did = m > 1; payday(m, PAY + 30 * perk('side')); if (G.season[m]) later(3, () => tip(`${MONTHS[m - 1]} is ${TOWERS[G.season[m]].season}. ${m === 2 ? 'Bubbles eat your first stamp' : 'Watch the bubbles'}`, 5));
   if (m === 3) later(9.5, () => tip('Credit cards only break under a heavy slam', 5));
}
function endMonth(won) {
  setTense(0); phoneScreen(0); G.wipe = false; G.state = 'clear'; let left = 0;
  for (const f of G.foes) if (!f.dead) { left++; if (!f.d.good) G.saved += f.cost; flatten(f); burst(f.x, .4, f.z, 0xffd23e, 5); }
  G.won = won; if (won) gush(70, 0, 0); later(1.35, () => { if (G.state !== 'clear') return; if (G.month >= LAST) over(true); else offer(); });
}
function offer() {
  const m = G.month + 1, ok = id => (tower(id)?.lv || 0) < 3 && share(id, m) + share(id, Math.min(LAST, m + 1)) > 0, want = G.season[m], rest = Object.keys(TOWERS).filter(id => id !== want && ok(id)).sort(() => rnd() - .5), a = [...(ok(want) ? [want] : []), ...rest].slice(0, 3).sort(() => rnd() - .5).map(note);
  if (a.length < 3) return offerPerk(); G.offer = a; G.sheet = 'tower'; G.state = 'perk'; perkSheets(a); play.win(); tip(`${MONTHS[m - 1]} is ${TOWERS[want].season}. Pick a helper`, 99);
}
function offerPerk() {
  const a = PERKS.filter(p => perk(p.id) < p.max).sort(() => rnd() - .5).slice(0, 3); G.offer = a; G.sheet = 'perk'; G.state = 'perk'; perkSheets(a); play.win(); tip('Now pick a perk', 6);
}
const level = k => k.kinds ? tower(k.id)?.lv || 0 : perk(k.id);
function perkSheets(a, still) {
  clearMarks(); lock = .55;
  a.forEach((k, i) => {
    const w = tall ? padW * .88 : Math.min(5, padW * .315), d = tall ? padD * .235 : w * .96, gap = tall ? d + .35 : w + .35;
    const p = put(w, d, tall ? 1000 : 560, (g, W, H) => {
      const u = W / w; g.fillStyle = k.c; g.fillRect(0, 0, W, H); g.fillStyle = '#0001'; g.fillRect(0, 0, W, u * .45); g.fillStyle = '#2a1a1f'; g.textAlign = 'left'; g.textBaseline = 'top';
      const L = u * .35, lv = level(k), top = u * .62, WW = W - L * 2 - (k.kinds && tall ? W * .3 : 0), HH = k.kinds ? H * (tall ? .74 : .64) : H; let q = 1, y;
      const ts = fit(g, k.t, L, top, WW, u * .8); y = top + ts * 1.3;
      for (; q > .5; q -= .05) {                              // shrink until the text fits inside the note
        const ds = u * (tall ? .58 : .68) * q, lh = ds * 1.12; cond(g, ds); if (lines(g, k.d, WW) * lh + y > HH - u * (k.kinds ? 0 : .3)) continue;
        wrap(g, k.d, L, y, WW, lh); break;
      }
      if (k.soon) { g.textAlign = 'left'; g.textBaseline = 'alphabetic'; if (tall) { cond(g, u * .56); fit(g, k.later ? `${k.soon}, ${k.later}` : k.soon, L, H - u * .3, WW, u * .56, cond); } else { fit(g, k.soon, L, H - u * .98, W * .6, u * .6, cond); fit(g, k.later || ' ', L, H - u * .36, W * .6, u * .5, cond); } }
      if (lv) { g.textAlign = 'right'; cond(g, u * .4); g.textBaseline = 'middle'; g.fillText(`Level ${lv + 1}`, k.kinds && tall ? L + WW : W - L, u * .24); }
    }, tall ? 0 : (i - 1) * gap, tall ? (i - 1) * gap - .75 : -.6, () => {
      if (k.kinds) {
        mark(p.x, p.z, 'yes', tall ? 1.3 : 1.25, .13); play.coin(); lock = 9; const t = tower(k.id);
        later(.55, () => { papers.slice().forEach((q, j) => toss(q, j % 2 ? -1 : 1)); play.tear(); clearMarks(); if (t) { t.lv++; t.sq = 1; seat(t); burst(t.x, .5, t.z, new T.Color(t.D.c).getHex(), 24); say(`${k.t} level ${t.lv}`, t.x, 2, t.z, 'good'); $('tip').style.opacity = 0; later(1, offerPerk); } else placing(k.id); }); return;
      }
      G.perks[k.id] = lv0(k) + 1; if (k.id === 'side') { G.bal += 30; say('+$30', 0, 2.6, zW, 'good'); } mark(p.x, p.z, 'yes', tall ? 1.3 : 1.25, .13); play.coin(); lock = 9;
      later(.55, () => { papers.slice().forEach((q, j) => toss(q, j % 2 ? -1 : 1)); play.tear(); clearMarks(); startMonth(G.month + 1); lock = 0; });
    });
    if (k.kinds) { const a = M.actor(k.id); a.play('idle', 1, 0); a.o.rotation.x = Math.PI / 2 - .35; const q = tall ? Math.min(1.75, d * .5) : w * .175; a.o.scale.setScalar(q); a.o.position.set(tall ? w * .34 : w * .34, tall ? -d * .3 : -d * .44, .06); p.m.add(a.o); p.a = a; }
    p.m.rotation.y = tall ? 0 : (i - 1) * -.03; if (!still) slideIn(p, i * .08);
  });
}
const lv0 = k => perk(k.id);
function over(win) {
  if (G.state === 'over') return; G.state = 'over'; G.win = win; music(false); win ? play.win() : play.lose(); shake = win ? .3 : 1;
  const b = store.get('best', null), score = (win ? 1000000 : G.month * 100000) + G.saved; G.rec = !b || score > b.score; if (G.rec) store.set('best', { m: G.month, won: win, saved: G.saved, score });
  later(win ? .4 : .9, () => { G.foes.forEach(f => { if (!f.dead) flatten(f); }); receipt(); });
}
function receipt(still) {
  clearMarks(); lock = still ? .2 : 1; const d = tall ? padD * .74 : padD * .92, w = tall ? padW * .84 : 8.6;
  const p = put(w, d, 1000, (g, W, H) => {
    const u = W / w, c = '#2a1a1f'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.fillStyle = G.win ? '#1d7a3a' : '#c3221c'; g.textAlign = 'center'; g.textBaseline = 'top';
    fit(g, G.win ? 'You made it to July!' : `Broke in ${MONTHS[G.month - 1]}`, W / 2, u * .45, W * .86, u * 1.05); g.fillStyle = c; cond(g, u * .52);
    const top = Object.entries(G.lost).sort((a, b) => b[1].c - a[1].c)[0];
    g.fillText(G.win ? `$${G.bal} left, and nobody asked how.` : top ? { coffee: 'It was the coffee. It is always the coffee.', taxi: 'You could have walked.', delivery: 'You have food at home.', sub: 'You forgot to cancel again.', grande: 'You did not need the large.', fry: 'Nobody ordered the fries.', card: 'Future you is furious.', sale: 'It was 70% off. You are 100% broke.', bill: 'Someone left the lights on.', rent: 'The landlord says thanks.' }[top[0]] : '', W / 2, u * 1.75);
    let y = u * 2.7; const row = (a, b, big) => { big ? slab(g, u * .56) : cond(g, u * .5); g.textAlign = 'left'; g.fillText(a, u * .6, y); g.textAlign = 'right'; g.fillText(b, W - u * .6, y); y += u * (big ? .95 : tall ? .78 : .68); };
    const line = () => { g.setLineDash([u * .16, u * .1]); g.lineWidth = u * .045; g.strokeStyle = c; g.beginPath(); g.moveTo(u * .6, y); g.lineTo(W - u * .6, y); g.stroke(); y += u * .2; };
    line(); const rows = Object.entries(G.lost).sort((a, b) => b[1].c - a[1].c).slice(0, tall ? 7 : 3); for (const [k, v] of rows) row(`${v.n} × ${FOE[k].name}`, `-$${v.c}`); if (!rows.length) row('Nothing. Not one coffee.', '$0'); line();
    row('Declined', `$${G.saved}`, true); row('Best streak', `${G.best}`); if (G.rec) { g.fillStyle = '#1d7a3a'; g.textAlign = 'center'; slab(g, u * .5); g.fillText('New record!', W / 2, y); }
    const bh = u * 1.35, by = H - bh - u * (tall ? .6 : 1.75); g.setLineDash([u * .2, u * .14]); g.strokeStyle = '#c3221c'; g.fillStyle = '#c3221c'; g.lineWidth = u * .07; g.strokeRect(W * .16, by, W * .68, bh); g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, G.win ? 'Stamp to play again' : 'Stamp to try again', W / 2, by + bh / 2, W * .6, u * .66);
  }, 0, tall ? -.4 : 0, () => { play.tear(); newRun(); }, .16);
  p.m.rotation.y = -.02; if (!still) slideIn(p);
}
function menuSlam(x, z) {
  if (lock > 0) return; if (G.state === 'place') return placeAt(x, z); const p = papers.find(p => Math.abs(x - p.x) < p.w / 2 && Math.abs(z - p.z) < p.d / 2);
  if (p) { p.act(); }
}

/* ---------- Update ---------- */
function choose() { const m = { ...MIX[G.month - 1] }, th = TOWERS[G.season[G.month]]; if (th) for (const k of th.kinds) if (m[k]) m[k] *= SEASON; let s = 0; for (const k in m) s += m[k]; s = rnd(s); for (const k in m) if ((s -= m[k]) <= 0) return k; return 'coffee'; }
/* A season sends its own expenses in bunches, in bubbles that swallow the first stamp. Matching helpers shoot straight through. A matching helper in the way is worth more than quick hands. */
function surge() {
  G.surge++; const D = TOWERS[G.season[G.month]], ks = D.kinds.filter(k => MIX[G.month - 1][k]), n = 3 + G.month, x = rnd(-1, 1) * (padW / 2 - 2.4);
  if (G.surge === 1) say(D.season[0].toUpperCase() + D.season.slice(1) + '!', 0, 2.6, -1, 'bad big'); play.alarm();
  for (let i = 0; i < n; i++) later(i * .24, () => { if (G.state === 'play') spawn(pick(ks), clamp(x + rnd(-1.8, 1.8), -padW / 2 + 1, padW / 2 - 1)).shield = true; });
}
function wave() {
  G.n++;
  if (G.rush > 0) {                                          // the salary rush: small ones run in from three sides
    const side = rnd() < .6 ? pick([-1, 1]) : 0, th = TOWERS[G.season[G.month]], k = th && rnd() < .4 ? pick(th.kinds.filter(k => MIX[G.month - 1][k] || k === 'fry')) : pick(G.month > 3 ? ['coffee', 'fry', 'bill'] : G.month > 1 ? ['coffee', 'coffee', 'fry'] : ['coffee']), f = side ? spawn(k, side * (padW / 2 - .9), [side * (padW / 2 + 2.4), 1, rnd(-padD * .3, .4)]) : spawn(k);
    f.sp *= 1.3; return .62 - .045 * G.month;
  }
  const intro = FIRST[G.month - 1][G.k]; if (intro) { G.k++; spawn(intro, G.k === 1 && G.month === 1 ? 0 : rnd(-1, 1) * (padW / 2 - 1.6)); return G.month === 1 ? (G.k < 3 ? 1.9 : 2.2) : 2.4; }
  const g = GAP[G.month - 1];
  if (G.n % 5 === 0) {                                       // a tight group, made for one heavy slam
    const n = Math.min(3 + (G.month > 3), 4), k = pick(G.month > 2 ? ['coffee', 'coffee', 'bill'] : ['coffee']), x = rnd(-1, 1) * (padW / 2 - 2);
    for (let i = 0; i < n; i++) later(i * .09, () => G.state === 'play' && spawn(k, x + (i - (n - 1) / 2) * .95)); return g * 1.9;
  }
  spawn(choose()); return g * rnd(.75, 1.25);
}
function update(dt) {
  time += dt; lock -= dt; const real = dt; if (G.wipe) dt = 0;       // the desk holds still while a kind is picked
  if (G.state === 'play' && !G.wipe) {
    G.ink = Math.min(inkMax(), G.ink + dt * (G.rentIn ? INK_RENT : 1) / (INK_T * .8 ** perk('ink')));
    if (G.hold > 0) G.hold -= dt; else G.t += dt; if (G.rush > 0) G.rush -= dt;
    if (!G.did && G.t > 15) { G.did = true; stampede(); tip('Hold, then let go for a heavy slam. It takes two drops', 5); }
    const d = Math.min(30, 1 + (G.t / DAY | 0));
    while (G.day < d) { const c = crosses[G.day - 1]; if (c) c.visible = true; G.day++; }
    if (G.season[G.month] && G.t > (SURGE[G.surge] ?? 99)) surge();
    if (G.t > RENT_DAY * DAY && !G.rentIn) { G.rentIn = true; G.rent = spawn('rent', 0); G.rush = 0; setTense(1); phoneScreen(3); play.alarm(); say('Rent is due!', 0, 3, -1, 'big bad'); if (G.month === 1) tip('Helpers cannot stop the rent. That one is yours, and ink refills faster now', 6); }
    if (G.hold <= 0 && (G.spawnT -= dt) <= 0) G.spawnT = wave() * (G.rentIn ? 1.5 : 1);
    if (G.hold <= 0) helpersAct(dt);
    if (perk('staple') && (G.stapT -= dt) <= 0) {
      const f = G.foes.filter(f => !f.dead && !f.d.good && f.kind !== 'card' && f.st === 'walk').sort((a, b) => b.z - a.z)[0];
      if (f && f.kind !== 'card') { G.stapT = 3.4 * .68 ** (perk('staple') - 1); play.staple(); const a = staplerM.position; stap.visible = true; staplerM.rotation.y = Math.atan2(f.x - a.x, f.z - a.z); walS = 1;
        anim(.13, k => stap.position.set(lerp(a.x, f.x, k), .7, lerp(a.z, f.z, k)), () => { stap.visible = false; if (!f.dead && G.state === 'play') hurt(f, 1, false, 'staple'); }); } else G.stapT = .2;
    }
  }
  /* expenses */
  for (const f of G.foes) {
    if (f.gone) continue; f.t += dt; f.age += dt; const I = f.inner;
    if (f.dead) { if (f.t > .9) { const k = (f.t - .9) / .25; const gs = f.kind === 'rent' ? 1 : 1.24; f.g.scale.setScalar(Math.max(.01, gs * (1 - k))); if (k >= 1) { f.gone = true; f.g.scale.setScalar(gs); remove(f); } } f.g.position.set(f.x, .02, f.z); continue; }
    if (f.st === 'hop') {
      const k = Math.min(1, f.t / f.dur); f.x = lerp(f.from[0], f.to[0], k); f.z = lerp(f.from[2], f.to[1], k); f.y = lerp(f.from[1], 0, k) + Math.sin(k * Math.PI) * 1.4;
      if (k >= 1) { f.st = 'walk'; f.t = 0; f.y = 0; f.squash = .8; if (f.kind === 'rent') { play.stomp(); shake = .6; } }
    } else if (f.st === 'flat') {
      f.y = 0; if (f.t > 2) { I.position.x = Math.sin(f.t * 50) * .05; } if (f.t > 2.7) { f.st = 'walk'; I.scale.set(1, 1, 1); I.position.set(0, 0, 0); f.squash = -1; f.renew = 1; play.pop(); say('Renewed!', f.x, 1.7, f.z, 'bad'); }
    } else if (G.state === 'play' || G.state === 'clear') {
      if (f.st === 'hopback') { f.y = Math.sin(Math.min(1, f.t / .28) * Math.PI) * .8; f.z -= dt * 1.4; if (f.t > .28) { f.st = 'walk'; f.y = 0; } }
      else if (f.st === 'dodge') { const k = Math.min(1, f.t / .34); f.x = lerp(f.dx, f.dx2, k); f.y = Math.sin(k * Math.PI) * 1.5; if (k >= 1) { f.st = 'walk'; f.y = 0; f.squash = .7; f.dizzy = 1; } }
      else {
        let v = f.sp; f.slow -= dt; if (f.slow > 0) v *= .12; f.dizzy -= dt; if (f.dizzy > 0) v *= .08;
        if (perk('glue') && f.kind !== 'rent') for (const d of decals) if (d.t < 4 && Math.abs(d.x - f.x) < 1.3 * d.s && Math.abs(d.z - f.z) < .85 * d.s) { v *= perk('glue') > 1 ? .3 : .5; break; }
        const near = clamp((f.z + padD * .1) / (padD * .5), 0, 1), dx = 0 - f.x, dz = zW - f.z, l = Math.hypot(dx, dz) || 1;
        const hx = lerp(Math.sin(f.age * 1.3 + f.wob) * .28, dx / l, near), hz = lerp(1, dz / l, near), hl = Math.hypot(hx, hz);
        f.x += hx / hl * v * dt; f.z += hz / hl * v * dt; if (f.push) { f.z += f.push * dt; f.push *= Math.max(0, 1 - 7 * dt); f.z = Math.max(f.z, -padD / 2 + .3); }
        f.x = clamp(f.x, -padW / 2 + .4, padW / 2 - .4); f.g.rotation.y = lerp(f.g.rotation.y, Math.atan2(hx, hz) * .7, Math.min(1, dt * 8));
        if (f.dizzy > 0) f.g.rotation.y = Math.sin(f.age * 16) * .5;
        if (f.kind === 'rent') {
          if ((f.next -= dt) < 0 && G.month > 1 && f.z < zW - 3.5) { f.next = 3.6 - G.month * .25; for (let i = 0; i < (G.month > 3 ? 2 : 1); i++) spawn('bill', f.x + (i ? -1 : 1) * rnd(1.6, 2.4), [f.x, 1, f.z + .5]); }
          const s = Math.floor(f.age * 1.7); if (s !== f.step) { f.step = s; if (f.slow <= 0) { play.stomp(); shake = Math.max(shake, .22); } }
        }
        if (l < (f.kind === 'rent' ? 1.7 : 1.05)) { steal(f); if (G.state !== 'play') break; continue; }
      }
    }
    /* waddle */
    f.squash *= Math.max(0, 1 - 9 * dt); const big = f.kind === 'rent';
    if (f.st !== 'flat') {
      f.bigNow = lerp(f.bigNow, f.big, Math.min(1, dt * 14)); const q = f.squash * .4, hy = big ? lerp(.3, 1, f.hp / f.max) : 1; I.scale.set(1 + q * .6 + (1 - hy) * .25, (1 - q) * hy, 1 + q * .6 + (1 - hy) * .25); I.scale.multiplyScalar(f.bigNow); I.rotation.set(big ? -.2 : -.42, 0, 0);
      const over = G.wipe ? f.kind === wiped : P.hold > .08 && G.state === 'play' && !f.d.good && Math.hypot((f.x - P.x) / RX, (f.z - P.z) / RZ) < HEAVY * size() + (big ? .6 : .2), close = f.z > zW - (big ? 3.4 : 2.7) && Math.abs(f.x) < 2.6;
      const c = f.st !== 'walk' ? 'air' : f.dizzy > 0 ? 'dizzy' : over ? 'scare' : close ? 'grab' : 'walk'; f.a.play(c, c === 'walk' || c === 'grab' ? (big ? .85 : 1.05 * f.sp) : 1.2);
    }
    if (!headless) f.a.tick(dt);
    f.g.position.set(f.x, f.y, f.z);
  }
  if (G.foes.some(f => f.gone)) G.foes = G.foes.filter(f => !f.gone);
  /* stamp */
  dt = real; P.cd -= dt; P.up = Math.max(0, P.up - dt);
  if (P.fall >= 0) { P.fall -= dt; if (P.fall < 0) { P.fall = -1; P.cd = P.heavy ? COOL * 1.5 : COOL; P.up = P.cd; impact(P.sx, P.sz, P.heavy); P.hold = 0; } }
  else if (P.queued && P.cd <= 0) drop(false);
  else if (P.down && P.cd <= 0 && G.state === 'play' && !G.wipe && G.ink >= 2) { const c = P.hold >= chargeT(); P.hold += dt; if (!c && P.hold >= chargeT()) { play.ready(); P.readyBeep = true; } }
  for (let i = anims.length - 1; i >= 0; i--) { const a = anims[i]; a.t += dt; if (a.t < 0) continue; const k = Math.min(1, a.t / a.d); a.step?.(k); if (k >= 1) { anims.splice(i, 1); a.end?.(); } }
  for (const d of decals) d.t += dt;
}

/* ---------- Draw ---------- */
let inkShown = -2, walS = 0, comboShown = -1;
function view(dt) {
  const falling = P.fall >= 0, ch = clamp(P.hold / chargeT(), 0, 1), on = G.state === 'play', s = size();
  const rest = G.state === 'perk' || G.state === 'over' ? 0 : 1.75 + ch * 1.5, k = falling ? P.fall / FALL : P.up > 0 ? 1 - P.up / P.cd0 : 1;
  const h = falling ? Math.min(stampY, rest) * .35 * k : P.up > COOL * .55 ? 0 : rest; P.cd0 = COOL;
  stampY = falling ? h : lerp(stampY, h, Math.min(1, dt * (h ? 16 : 60)));
  const hs = falling && P.heavy || (P.up > 0 && P.heavy) ? HEAVY : 1 + ch * (HEAVY - 1) * .6; stampS = lerp(stampS, hs * s, Math.min(1, dt * 25));
  const hit = falling || P.up > COOL * .55, park = G.state === 'perk' || G.state === 'over'; const tx = hit ? P.sx : park ? padW / 2 - 1.3 : P.x, tz = hit ? P.sz : park ? padD / 2 - .2 : P.z; const f = falling ? 1 : Math.min(1, dt * 26);
  const px = stampM.position.x; stampM.position.set(lerp(px, tx, f), stampY + .02, lerp(stampM.position.z, tz, f)); stampM.scale.setScalar(stampS);
  const sq = P.up > COOL * .55 ? .8 : 1; stampM.scale.y *= sq; stampM.rotation.z = clamp((px - tx) * .22, -.35, .35) * (falling ? 0 : 1); stampM.rotation.x = -.28 * Math.min(1, stampY / 1.7) + (ch >= 1 ? Math.sin(time * 60) * .025 : 0);
  const inkNow = on ? Math.floor(G.ink * 4) + inkMax() * 100 : -1; if (inkNow !== inkShown) { inkShown = inkNow; const e = $('ink'); while (e.children.length < inkMax()) e.append(document.createElement('i')); [...e.children].forEach((c, i) => { c.style.display = i < inkMax() ? '' : 'none'; c.style.setProperty('--f', clamp(G.ink - i, 0, 1)); }); e.style.opacity = on ? 1 : 0; } $('ink').className = dry > 0 ? 'dry' : '';
  const full = ch >= 1, rs = s * (full ? HEAVY : 1); aim.visible = on || G.state === 'place'; aim.position.set(P.x, .05, P.z); aim.scale.set(RX * rs, RZ * rs, 1); aim.material.opacity = full ? .95 : on && G.ink < 1 ? .15 : .5; dry = Math.max(0, dry - dt * 3);
  for (let i = 0; i < 10; i++) { const m = inkMax(), a = Math.PI / 2 + (i - (m - 1) / 2) * -.24, q = on && !G.wipe && i < m ? clamp(G.ink - i, .28, 1) * (1 + dry * .5) : 0, rr = 1.32 * rs; dummy.compose(po.set(P.x + Math.cos(a) * RX * rr, .06, P.z + Math.sin(a) * RZ * rr), q0.setFromEuler(e0.set(-Math.PI / 2, 0, 0)), sc.set(q, q, q)); drops.setMatrixAt(i, dummy); drops.setColorAt(i, cc.set(G.ink >= i + 1 ? 0xe0322b : 0x7c5a50)); } drops.instanceMatrix.needsUpdate = true; drops.instanceColor.needsUpdate = true;
  if (G.wipe && on) { const k = wipeKind(P.x, P.z) || ''; if (k !== wiped) { wiped = k; const a = G.foes.filter(f => !f.dead && f.kind === k); tip(k ? `${FOE[k].name} ×${a.length}, worth $${a.reduce((v, f) => v + f.cost, 0)}. Stamp to decline them all` : 'Stamp one expense to decline every one like it', 99); } }
  fill.visible = on && ch > .12; fill.position.set(P.x, .045, P.z); fill.scale.set(RX * s * HEAVY * ch, RZ * s * HEAVY * ch, 1);
  /* helpers */
  for (const t of G.towers) { t.a.tick(dt); if (t.fire > 0 && (t.fire -= dt) <= 0) t.a.play('idle', 1, .1); t.sq = Math.max(0, t.sq - dt * 4); t.g.scale.set(1.08 * (1 + t.sq * .25), 1.08 * (1 - t.sq * .4), 1.08 * (1 + t.sq * .25)); if (t.boost > 0) t.g.position.x = t.x + Math.sin(time * 60) * .05; t.g.visible = t.ring.visible = !(G.state === 'perk' || G.state === 'over' || G.state === 'title'); }
  if (ghost) { ghost.a.tick(dt); const i = placeCell(P.x, P.z), [x, z] = cellPos[i], r = T_RANGE[0]; if (G.swap) for (const t of G.towers) t.g.visible = t.i !== i; ghost.g.position.set(lerp(ghost.g.position.x, x, Math.min(1, dt * 18)), .05, lerp(ghost.g.position.z, z + .25, Math.min(1, dt * 18))); ghost.ring.position.set(ghost.g.position.x, .04, ghost.g.position.z); ghost.ring.scale.set(r, r, 1); }
  for (const p of papers) p.a?.tick(dt);
  let nb = 0; if (on) for (const f of G.foes) if (f.shield && !f.dead && nb < NDISC) { const q = (f.kind === 'fry' ? .8 : f.kind === 'grande' ? 1.4 : 1.12) * (1 + Math.sin(f.age * 6) * .03); dummy.compose(po.set(f.x, f.y + .95, f.z + .1), q0.identity(), sc.set(q, q, q)); bubbles.setMatrixAt(nb, dummy); bubbles.setColorAt(nb++, cc.set(TOWERS[OWNER[f.kind]].c)); }
  bubbles.count = nb; bubbles.instanceMatrix.needsUpdate = true; if (bubbles.instanceColor) bubbles.instanceColor.needsUpdate = true;
  let nd = 0; if (on) for (const f of G.foes) { const o = OWNER[f.kind]; if (f.dead || nd >= NDISC || !o || (G.wipe ? f.kind !== wiped : f.st !== 'walk' || !tower(o))) continue; const q = f.kind === 'rent' ? 2.1 : f.kind === 'fry' ? .75 : 1.05; dummy.compose(po.set(f.x, .03, f.z + .05), q0.setFromEuler(e0.set(-Math.PI / 2, 0, 0)), sc.set(q, q, q)); discs.setMatrixAt(nd, dummy); discs.setColorAt(nd++, cc.set(G.wipe ? 0xff2a1a : TOWERS[o].c)); }
  discs.count = nd; discs.instanceMatrix.needsUpdate = true; if (discs.instanceColor) discs.instanceColor.needsUpdate = true;
  /* wallet */
  walJ = Math.max(0, walJ - dt * 2.2); wal.rotation.z = Math.sin(time * 38) * .13 * walJ; wal.position.y = Math.abs(Math.sin(time * 17)) * .35 * walJ; const br = 1 + Math.sin(time * 3) * .012; wal.scale.set(1.15 / br, 1.15 * br, 1.15);
  let n = null; for (const f of G.foes) if (!f.dead && (!n || f.z > n.z)) n = f; const lx = clamp(((n ? n.x : P.x) - 0) * .02, -.07, .07); wal.pupils.forEach(p => { p.position.x = lerp(p.position.x, lx, .2); p.position.y = lerp(p.position.y, n && n.z > 1 ? -.02 : .07, .2); });
  wal.actor?.play(G.hold > 1.4 || G.state === 'clear' || G.state === 'perk' ? 'cheer' : on && (G.rush > 0 || G.wipe || G.bal < 35 || n && n.z > zW - 3.4 && !n.d.good) ? 'fear' : 'calm', 1, .2); wal.tick(dt);
  wal.notes.forEach((o, i) => { o.visible = G.state === 'title' || G.bal > i * 26; });
  staplerM.visible = !!perk('staple') && G.state !== 'over'; walS = Math.max(0, walS - dt * 5); staplerM.position.y = Math.sin(walS * Math.PI) * .5;
  screenGlow = Math.max(0, screenGlow - dt * 5); glass.material.color.setScalar(1.05 + screenGlow * .55 + (scr > 1 ? Math.sin(time * 14) * .18 : 0)); glow.intensity = 4 + screenGlow * 4.5; phoneM.rotation.z = Math.sin(time * 50) * (.02 * Math.min(1, screenGlow) + (G.rush > 0 ? .025 : 0));
  /* fear: red light, racing heart, sweating wallet */
  const danger = !on ? 0 : G.wipe ? 1 : clamp((G.rush > 0 ? .35 : 0) + (n && n.z > zW - 3.4 && !n.d.good ? .35 : 0) + (G.bal < 35 ? .35 : 0), 0, .9); heart += dt * (5 + danger * 9); const beat = Math.max(0, Math.sin(heart)) ** 3, red = calm ? .5 : beat;
  alarm.intensity = lerp(alarm.intensity, danger * (3 + 15 * red), Math.min(1, dt * 12)); $('fear').style.opacity = (danger * (.35 + .65 * red)).toFixed(2); sky.intensity = .62 - danger * .25;
  if (danger > .3) { if (!calm) wal.rotation.z += Math.sin(time * 46) * .035 * danger; if ((sweat -= dt) < 0) { sweat = .22 - danger * .1; const b = B[bi]; Object.assign(b, { x: rnd(-1.1, 1.1), y: 1.9, z: zW, vx: rnd(-3, 3), vz: -1, vy: rnd(4, 7), l: .5, s: .17, r: 0 }); bits.setColorAt(bi, cc.set(0x7fd8ff)); bits.instanceColor.needsUpdate = true; bi = (bi + 1) % BN; } if (G.wipe && Math.sin(heart) > .95 && !thump) { thump = true; play.heart(); } } if (Math.sin(heart) < 0) thump = false;
  $('pfill').style.transform = `scaleX(${G.panic})`; $('panic').className = G.wipe ? 'on' : G.panic >= 1 ? 'full' : ''; $('ptext').textContent = G.wipe ? 'Never mind' : G.panic >= 1 ? 'Panic button!' : 'Panic button'; $('panic').disabled = !on || G.panic < 1; $('panic').style.opacity = on ? 1 : 0;
  /* effects */
  for (let i = 0; i < BN; i++) { const b = B[i]; if (b.l > 0) { b.l -= dt; b.vy -= 22 * dt; b.x += b.vx * dt; b.y = Math.max(.05, b.y + b.vy * dt); b.z += b.vz * dt; b.r += dt * 9; const q = b.s * Math.min(1, b.l * 4); dummy.compose(po.set(b.x, b.y, b.z), q0.setFromEuler(e0.set(b.r, b.r * .7, 0)), sc.set(q, q * .3, q)); } else dummy.makeScale(0, 0, 0); bits.setMatrixAt(i, dummy); } bits.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < NN; i++) { const c = CN[i]; if (c.l > 0) { c.l -= dt; if (c.v < 6) c.v += 20 * dt; c.y -= c.v * dt; c.x += (Math.sin(c.a) * 1.2 + (c.vx || 0)) * dt; c.z += (c.vz || 0) * dt; if (c.vx) { c.vx *= 1 - dt; c.vz *= 1 - dt; } c.a += c.s * dt; if (c.y < .08) { c.y = .08; c.v = 6; c.vx = c.vz = 0; c.l = Math.min(c.l, .7); c.s = 0; } const q = Math.min(1, c.l * 3); dummy.compose(po.set(c.x, c.y, c.z), q0.setFromEuler(c.s ? e0.set(c.a, c.b + c.a * .4, c.a * .7) : e0.set(-1.57, 0, c.b)), sc.set(q, q, q)); } else dummy.makeScale(0, 0, 0); cash.setMatrixAt(i, dummy); } cash.instanceMatrix.needsUpdate = true;
  for (const r of rings) if (r.m.visible) { r.t += dt * 3.6; r.m.scale.setScalar(r.s * (1.1 + r.t * 1.5)); r.m.material.opacity = 1 - r.t; if (r.t >= 1) r.m.visible = false; }
  coins = coins.filter(c => { c.vy -= 24 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.r += dt * 10; return c.y > -.5; }); coinPool.forEach((m, i) => { const c = coins[i]; m.visible = !!c; if (c) { m.position.set(c.x, c.y, c.z); m.rotation.set(c.r, c.r * .6, 0); } });
  for (const d of decals) { d.m.material.opacity = d.keep ? 1 : clamp(1.15 - d.t / 14, 0, .9); if (d.t > 17) d.m.visible = false; }
  shake = Math.max(0, shake - dt * 3.2); const sh = calm ? 0 : shake * shake * .55; cam.position.set(camPos.x + rnd(-sh, sh), camPos.y + rnd(-sh, sh), camPos.z + rnd(-sh, sh)); cam.lookAt(camLook); cam.updateMatrixWorld();
  for (const p of papers) if (p.act && G.state === 'perk') { const o = Math.abs(P.x - p.x) < p.w / 2 && Math.abs(P.z - p.z) < p.d / 2; p.m.position.y = lerp(p.m.position.y, p.y + (o ? .22 : 0), .2); }
  /* words */
  for (const f of floats) { if (f.t > 5) continue; f.t += dt; const q = f.t / f.d; if (q >= 1) { f.e.style.opacity = 0; f.t = 9; continue; } const [x, y] = screen(...f.p), pop = q < .12 ? .5 + q / .12 * .65 : q < .2 ? 1.15 - (q - .12) * 1.9 : 1; f.e.style.opacity = q > .75 ? (1 - q) * 4 : 1; f.e.style.transform = `translate(${clamp(x - f.w / 2, 6, Math.max(6, innerWidth - f.w - 6))}px,${Math.max(64, y - q * 46)}px) scale(${pop})`; }
  for (let i = tags.length - 1; i >= 0; i--) { const g = tags[i]; g.t -= dt; if (g.t <= 0 || g.foe.dead) { g.e.remove(); tags.splice(i, 1); continue; } const [x, y] = screen(g.foe.x, g.foe.y + (g.foe.k.h || 1.7) + .5, g.foe.z); g.e.style.opacity = Math.min(1, g.t * 3); g.e.style.transform = `translate(${clamp(x - g.w / 2, 6, Math.max(6, innerWidth - g.w - 6))}px,${Math.max(66, y - 30)}px)`; }
  if (tipT > 0 && (tipT -= dt) <= 0) $('tip').style.opacity = 0;
  if (G.shown !== (G.disp ?? G.bal) || G.hudM !== G.day + G.state) { const goal = G.disp ?? G.bal, d = goal - G.shown; G.shown = Math.abs(d) < 1.5 ? goal : G.shown + d * Math.min(1, dt * 12); $('money').textContent = '$' + Math.round(G.shown); $('mon').textContent = G.state === 'title' ? 'Balance' : `${MONTHS[G.month - 1]} ${G.day}`; G.hudM = G.day + G.state; $('bal').className = on && G.disp == null && G.bal < 35 ? 'low' : ''; }
  if (comboShown !== G.combo + G.state) { comboShown = G.combo + G.state; $('combo').textContent = `${G.combo} in a row`; $('combo').style.opacity = G.combo > 2 && on ? 1 : 0; }
}
let stampY = 1.7, stampS = 1, glass, screens, scr = 0, thump = false, heart = 0, sweat = 0;
const GLOW = [0xff4f93, 0x4dff9a, 0xff3b1f, 0x8a5bff];
function phoneScreen(i) { scr = i; glass.material.map = screens[i]; glow.color.set(GLOW[i]); screenGlow = 1.6; }

/* ---------- Input ---------- */
const ray = new T.Raycaster(), ground = new T.Plane(new T.Vector3(0, 1, 0), -.25), nd = new T.Vector2(), hitP = new T.Vector3(); let pid = null;
function point(e) { nd.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); cam.position.copy(camPos); cam.lookAt(camLook); cam.updateMatrixWorld(); ray.setFromCamera(nd, cam); if (ray.ray.intersectPlane(ground, hitP)) { P.x = clamp(hitP.x, -padW / 2 - .6, padW / 2 + .6); P.z = clamp(hitP.z, -padD / 2 - .3, padD / 2); } }
const C = $('c');
C.addEventListener('pointerdown', e => { if (e.button > 0 || (pid !== null && pid !== e.pointerId)) return; e.preventDefault(); C.focus({ preventScroll: true }); pid = e.pointerId; try { C.setPointerCapture(pid); } catch {} wake(); point(e); press(); });
C.addEventListener('pointermove', e => { if (pid === null || pid === e.pointerId) point(e); });
const up = e => { if (e.pointerId !== pid) return; pid = null; release(); };
C.addEventListener('pointerup', up); C.addEventListener('pointercancel', e => { if (e.pointerId === pid) { pid = null; P.down = false; P.hold = 0; } });
C.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { if ($('how').style.display === 'grid') { if (e.code === 'Escape') how(false); return; } if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) { wake(); if (paused) pause(false); else press(); } } else if (e.code === 'KeyE') panicButton(); else if (e.code === 'KeyP') pause(!paused); else if (e.code === 'KeyM') mute(); });
addEventListener('keyup', e => { if (e.code === 'Space') release(); });
function pause(p) { if (p && G.state === 'title') return; paused = p; $('pause').style.display = p ? 'grid' : 'none'; P.down = false; P.hold = 0; suspend(p); last = 0; }
$('panic').onclick = () => { wake(); panicButton(); C.focus({ preventScroll: true }); };
$('how').onclick = () => how(false); if (!touchFirst) $('how').querySelectorAll('.tap').forEach(e => { e.textContent = 'Click'; });
$('bp').onclick = () => pause(!paused); $('pause').onclick = () => pause(false);
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.state === 'play') pause(true); else suspend(true); } else if (!paused) suspend(false); });
let muted = store.get('mute', false);
function mute(v = !muted) { muted = v; store.set('mute', v); setMuted(v); $('son').style.display = v ? 'none' : ''; $('sof').style.display = v ? '' : 'none'; }
$('bs').onclick = () => { wake(); mute(); };

/* ---------- Loop ---------- */
let last = 0, slow = 0, frames = 0;
function loop(t) {
  requestAnimationFrame(loop); if (headless) return; if (!last) { last = t; return; } let dt = Math.min(.1, (t - last) / 1000); last = t; if (paused) return;
  if (++frames > 60 && G.state === 'play') { slow = slow * .97 + dt * .03; if (slow > .021 && (fancy || quality > .5)) { if (fancy) fancy = false; else { quality -= .17; layout(); if (quality < .7) sun.castShadow = false; } slow = 0; frames = 0; } }
  tick(); if (stop > 0 && !calm) { stop -= dt; view(dt * .15); } else { stop = 0; for (let r = dt; r > 0; r -= .0167) update(Math.min(.0167, r)); view(dt); }
  fancy ? comp.render(dt) : R.render(S, cam);
}
async function boot() {
  try { await Promise.all([document.fonts.load('400 40px Slab'), document.fonts.load('600 40px Barlow')]); } catch {}
  await M.load(); wal.wakeUp();
  inks.no = inkText('DECLINED', '#d3231d'); inks.yes = inkText('APPROVED', '#1d7a3a');
  crossMat = flatMat(paper(128, 128, g => { g.strokeStyle = '#2f55c9'; g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.moveTo(16, 20); g.quadraticCurveTo(70, 58, 112, 110); g.moveTo(108, 14); g.quadraticCurveTo(66, 70, 18, 112); g.stroke(); }), { transparent: true, opacity: .34, depthWrite: false });
  const burstScreen = (bg, star, a, b, btn) => paper(512, 842, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = star; g.beginPath(); for (let i = 0; i < 32; i++) { const q = i / 32 * 6.283, r = i % 2 ? 188 : 242; g.lineTo(w / 2 + Math.cos(q) * r, h * .4 + Math.sin(q) * r); } g.fill(); g.fillStyle = '#2a1a1f'; g.textAlign = 'center'; fit(g, a, w / 2, h * .4 + 6, 330, 118); fit(g, b, w / 2, h * .4 + 74, 320, 62, cond); g.fillStyle = '#fff8e6'; g.beginPath(); g.roundRect(56, h * .75, w - 112, 118, 24); g.fill(); g.fillStyle = '#2a1a1f'; fit(g, btn, w / 2, h * .75 + 80, w - 150, 58); });
  screens = [burstScreen('#ff4f93', '#ffd23e', 'SALE', 'ends never', 'Buy again'), burstScreen('#1fae5a', '#d8ffb0', 'PAID', 'salary received', 'See balance'), burstScreen('#ff3b1f', '#ffe14d', 'PANIC', 'everyone knows', 'Hide wallet'), burstScreen('#5a2fd0', '#ffb066', 'RENT', 'due today', 'Pay now')];
  glass = new T.Mesh(new T.PlaneGeometry(3.1, 5.1), flatMat(screens[0]));
  glass.position.set(0, 2.8, .2); phoneM.add(glass);
  G.month = 1; layout(); ready = true; drawPad(); title(); mute(muted);
  addEventListener('resize', layout); requestAnimationFrame(loop);
}
boot();
// Used by the test scripts only.
window.__pp = { TOWERS, OWNER, covers, share, note, panicButton, inkMax, dropHelpers, helper, tower, free, cells: () => cellPos, G, P, FOE, perk, update, view, press, release, menuSlam, impact, render: () => fancy ? comp.render() : R.render(S, cam), fancy: v => { fancy = v; }, info: () => R.info.render, screen, size: () => [padW, padD, zW], papers: () => papers, headless: v => { headless = v; }, state: () => ({ paused, lock, quality, fancy }), give: k => { G.perks[k] = perk(k) + 1; }, spawn, month: m => startMonth(m), cards: ids => { papers.forEach(p => S.remove(p.m)); papers = []; G.state = 'perk'; G.offer = ids.slice(0, 3).map(i => TOWERS[i] ? note(i) : PERKS.find(p => p.id === i)); perkSheets(G.offer); return papers.map(p => p.room ?? '?').join(' '); } };
