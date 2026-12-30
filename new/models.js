import * as T from './lib/three.min.js';
import { CAST } from './lib/cast.js';
export const INK = 0x2a1a1f;
// Glossy vinyl toys: they pick up the lamp, the phone glow and the panic light.
export const toon = new T.MeshStandardMaterial({ vertexColors: true, roughness: .3, metalness: 0 });
const gold = new T.MeshStandardMaterial({ vertexColors: true, roughness: .22, metalness: .75, emissive: 0x7a4a00, emissiveIntensity: .7 });
export const hullMat = new T.MeshBasicMaterial({ color: INK, side: T.BackSide });

const box = (w, h, d, r = .08) => new T.RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const cyl = (a, b, h, s = 20) => new T.CylinderGeometry(a, b, h, s);
const sph = r => new T.SphereGeometry(r, 14, 10);

// Bake many coloured primitives into one mesh, plus one inverted hull for the ink outline.
// part: [geometry, colour, position, rotation, scale, outline width]
export function bake(parts, line = .045) {
  const P = [], N = [], C = [], H = [], m = new T.Matrix4(), v = new T.Vector3(), n = new T.Vector3(), col = new T.Color();
  for (const [g0, c, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], w = line] of parts) {
    const g = (g0.index ? g0.toNonIndexed() : g0.clone());
    m.compose(v.set(...p).clone(), new T.Quaternion().setFromEuler(new T.Euler(...r)), new T.Vector3(...s));
    g.applyMatrix4(m); col.set(c);
    const a = g.attributes.position.array, b = g.attributes.normal.array, sm = new Map();
    const key = i => `${a[i].toFixed(3)},${a[i + 1].toFixed(3)},${a[i + 2].toFixed(3)}`;
    for (let i = 0; i < a.length; i += 3) {
      P.push(a[i], a[i + 1], a[i + 2]); N.push(b[i], b[i + 1], b[i + 2]); C.push(col.r, col.g, col.b);
      if (w) { const k = key(i), o = sm.get(k) || sm.set(k, new T.Vector3()).get(k); o.add(n.set(b[i], b[i + 1], b[i + 2])); }
    }
    if (w) for (let i = 0; i < a.length; i += 3) { n.copy(sm.get(key(i))).normalize(); H.push(a[i] + n.x * w, a[i + 1] + n.y * w, a[i + 2] + n.z * w); }
  }
  const geo = new T.BufferGeometry(), hull = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(C, 3));
  hull.setAttribute('position', new T.Float32BufferAttribute(H, 3));
  return { geo, hull };
}
export function mesh(b, shadow = true) {
  const g = new T.Group(), a = new T.Mesh(b.geo, b === coin ? gold : toon), h = new T.Mesh(b.hull, hullMat);
  a.castShadow = shadow; g.add(a, h); return g;
}

const BLK = 0x1b1014;

/* ---------- The cast: modelled, rigged and animated in Blender (blender/cast.py) ---------- */
const TPL = {}, CLIPS = {}, PLAIN = {};
export const KIT = Object.fromEntries(Object.entries({ coffee: .5, grande: .5, taxi: .62, delivery: .62, sub: .6, sale: .6, card: .72, fry: .4, bill: .48, refund: .55 }).map(([k, rad]) => [k, { rad }]));

// The alpha of the vertex colour holds the ink width, from which the outline shell is built.
function dress(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, c = geo.attributes.color, N = p.count, col = new Float32Array(N * 3), at = new Float32Array(N * 3), sum = new Map(), keys = [], v = new T.Vector3();
  for (let i = 0; i < N; i++) { col[i * 3] = c.getX(i); col[i * 3 + 1] = c.getY(i); col[i * 3 + 2] = c.getZ(i); const k = keys[i] = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; (sum.get(k) || sum.set(k, new T.Vector3()).get(k)).add(v.fromBufferAttribute(n, i)); }
  for (let i = 0; i < N; i++) { v.copy(sum.get(keys[i])).normalize().multiplyScalar(c.getW(i) / 10); at[i * 3] = p.getX(i) + v.x; at[i * 3 + 1] = p.getY(i) + v.y; at[i * 3 + 2] = p.getZ(i) + v.z; }
  const ix = geo.index.array, keep = []; for (let i = 0; i < ix.length; i += 3) if (c.getW(ix[i]) > .01) keep.push(ix[i], ix[i + 1], ix[i + 2]);
  const hull = new T.BufferGeometry(); hull.setAttribute('position', new T.Float32BufferAttribute(at, 3)); hull.setIndex(keep);
  for (const a of ['skinIndex', 'skinWeight']) if (geo.attributes[a]) hull.setAttribute(a, geo.attributes[a]);
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return hull;
}
export async function load() {
  const g = await new T.GLTFLoader().parseAsync(Uint8Array.from(atob(CAST), c => c.charCodeAt(0)).buffer, ''), found = [];
  g.scene.traverse(o => { if (o.isMesh) found.push(o); });
  for (const m of found) {
    const hull = dress(m.geometry), name = (m.userData.name || m.name).replace(/_\d+$/, ''); m.material = toon;
    if (!m.isSkinnedMesh) { PLAIN[name] = { geo: m.geometry, hull }; continue; }
    const h = new T.SkinnedMesh(hull, hullMat); h.bind(m.skeleton, m.bindMatrix); m.parent.add(h); m.castShadow = true; m.frustumCulled = h.frustumCulled = false;
    TPL[name] = m.parent; m.parent.position.set(0, 0, 0);
  }
  for (const a of g.animations) { const [k, c] = a.name.split('|'); (CLIPS[k] ||= {})[c] = a; }
  TPL.grande = TPL.coffee; CLIPS.grande = CLIPS.coffee;
}
export function actor(kind) {
  const o = T.cloneSkinned(TPL[kind]), bones = {}, mix = new T.AnimationMixer(o), acts = {}; let now = null;
  o.traverse(b => { if (b.isBone) bones[b.userData.name || b.name] = b; });
  for (const k in CLIPS[kind]) acts[k] = mix.clipAction(CLIPS[kind][k]);
  return { o, bones, play(name, speed = 1, fade = .14) {
    const a = acts[name]; a.timeScale = speed; if (now === a) return; a.reset(); a.time = Math.random() * a.getClip().duration; a.play();
    if (now && fade) { a.enabled = true; now.crossFadeTo(a, fade, false); } else { now?.stop(); a.setEffectiveWeight(1); } now = a;
  }, tick(dt) { mix.update(dt); } };
}

// The card bill ('rent' in the code) is a stack of statements. It gets one more bundle every month and flattens as you stamp it.
const FLOORS = [0xf08a4b, 0xf5b84d, 0x5bb7c9, 0xb98be0, 0xf28aa5, 0x9ccc65];
function tinted(b, hex) {
  const g = new T.BufferGeometry(), s = b.geo.attributes, c = s.color.array.slice(), t = new T.Color(hex);
  for (let i = 0; i < c.length; i += 3) if (c[i] > .15 && c[i + 2] / c[i] > .85) { c[i] *= t.r; c[i + 1] *= t.g; c[i + 2] *= t.b; }
  g.setAttribute('position', s.position); g.setAttribute('normal', s.normal); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(b.geo.index); return { geo: g, hull: b.hull };
}
export function rentActor(floors) {
  const a = actor('rent'), top = a.bones.top; let y = 1.78 - .6;
  for (let i = 1; i < floors; i++) { const f = mesh(tinted(PLAIN.floor, FLOORS[i % 6])); f.position.y = y; f.scale.x = f.scale.z = 1 - i * .025; top.add(f); y += .77; }
  const r = mesh(PLAIN.roof); r.position.y = y; top.add(r); a.k = { rad: 1.25, h: y + 1.4 }; return a;
}

// The wallet watches the nearest expense, so its pupils are moved by the game after each clip step.
export function wallet() {
  const g = new T.Group(); g.pupils = [0, 1].map(() => ({ position: { x: 0, y: 0 } })); g.notes = [];
  const note = bake([[box(1, .62, .05, .01), 0x7cc47f, [0, 0, 0], [0, 0, 0], [1, 1, 1], .03], [cyl(.15, .15, .06, 16), 0xe9f7dc, [0, .08, .01], [Math.PI / 2, 0, 0], [1, 1, 1], 0]]);
  for (let i = 0; i < 7; i++) { const n = mesh(note, false); n.position.set(-.75 + i * .25, 1.32 + (i % 3) * .12, -.12 + (i % 2) * .16); n.rotation.z = (i - 3) * -.07; g.notes.push(n); g.add(n); }
  g.wakeUp = () => { const a = g.actor = actor('wallet'); g.add(a.o); a.play('calm'); g.rest = ['pupilL', 'pupilR'].map(k => a.bones[k].position.clone()); };
  g.tick = dt => { const a = g.actor; if (!a) return; a.tick(dt); ['pupilL', 'pupilR'].forEach((k, i) => { const p = g.pupils[i].position; a.bones[k].position.set(g.rest[i].x + p.x, g.rest[i].y + p.y, g.rest[i].z); }); };
  return g;
}
export function stamp(dark = 0xb5211b, main = 0xe0322b, knob = 0xe7a45c) {
  const pts = [[0, 0], [.42, 0], [.36, .16], [.2, .34], [.17, .7], [.24, .95], [.44, 1.12], [.5, 1.38], [.4, 1.62], [.18, 1.74], [0, 1.76]].map(a => new T.Vector2(...a));
  const m = mesh(bake([[box(2.1, .22, 1.15, .05), dark, [0, .11, 0]], [box(2.24, .42, 1.28, .12), main, [0, .42, 0]], [new T.LatheGeometry(pts, 24), knob, [0, .6, 0]],
    [cyl(.215, .215, .12, 20), 0xffd23e, [0, 1.02, 0], [0, 0, 0], [1, 1, 1], .02], [box(1.3, .2, .04, .02), 0xfff8e6, [0, .42, .64], [0, 0, 0], [1, 1, 1], 0]], .055));
  m.children.forEach(o => o.material = o.material.clone()); return m;      // its own materials, because it turns see-through while it waits
}
export function phone() {
  return mesh(bake([[box(3.5, 5.6, .34, .32), 0x2b2f45, [0, 2.8, 0]], [box(.9, .14, .06, .05), 0x11131f, [0, 5.3, .17], [0, 0, 0], [1, 1, 1], 0],
    [box(2.4, .5, 1.5, .12), 0xffc21f, [0, .2, -.2]], [box(1.6, 2, .2, .08), 0xffc21f, [0, 1, -.6], [-.35, 0, 0]]], .07));
}
export function stapler() {
  return mesh(bake([[box(.5, .16, 1.7, .06), 0x2b2f45, [0, .1, 0]], [box(.44, .3, 1.6, .12), 0x2f6fe0, [0, .5, -.05], [.16, 0, 0]], [box(.3, .12, 1.3, .03), 0xc9d2e0, [0, .3, .05], [.1, 0, 0]]], .045));
}
export function mug() {
  return mesh(bake([[cyl(.95, .85, 1.7, 24), 0xfff8ec, [0, .85, 0]], [cyl(.84, .84, .06, 24), 0x4a2a1c, [0, 1.7, 0], [0, 0, 0], [1, 1, 1], 0], [new T.TorusGeometry(.48, .13, 8, 18), 0xfff8ec, [1.05, .85, 0]], [cyl(.96, .93, .35, 24), 0xe0322b, [0, .95, 0], [0, 0, 0], [1, 1, 1], 0]], .06));
}
export function plant() {
  const p = [[cyl(.95, .7, 1.2, 20), 0xe2703a, [0, .6, 0]], [cyl(1.05, 1.05, .25, 20), 0xc85a28, [0, 1.15, 0]]];
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .35 + (i % 3) * .3; p.push([sph(.5), i % 2 ? 0x3f9b4f : 0x62bd5e, [Math.cos(a) * r, 1.9 + (i % 4) * .35, Math.sin(a) * r], [Math.sin(a) * .7, 0, -Math.cos(a) * .7], [.42, 1.5, .2]]); }
  return mesh(bake(p, .05));
}
export function pencil() {
  return mesh(bake([[cyl(.16, .16, 4.4, 6), 0xffc21f, [0, .17, 0], [0, 0, Math.PI / 2]], [new T.ConeGeometry(.16, .5, 6), 0xf3d3a2, [2.45, .17, 0], [0, 0, -Math.PI / 2]], [cyl(.17, .17, .3, 12), 0xc9d2e0, [-2.3, .17, 0], [0, 0, Math.PI / 2]], [cyl(.16, .16, .35, 12), 0xff83b3, [-2.6, .17, 0], [0, 0, Math.PI / 2]]], .045));
}
// Lucky cat, unlocked with savings. Its paw waves.
export function cat() {
  const w = 0xfff8ec, r = 0xe0322b, y = 0xffd23e, g = mesh(bake([[sph(.8), w, [0, .75, 0], [0, 0, 0], [1, .98, .85]], [sph(.66), w, [0, 1.85, 0], [0, 0, 0], [1.12, .92, .9]],
    ...[-1, 1].flatMap(k => [[new T.ConeGeometry(.26, .45, 12), w, [k * .45, 2.46, 0], [0, 0, k * -.3]], [new T.ConeGeometry(.15, .28, 10), 0xff9db8, [k * .45, 2.44, .13], [0, 0, k * -.3], [1, 1, 1], 0], [sph(.09), INK, [k * .28, 1.93, .57], [0, 0, 0], [1.2, .5, .4], 0], [sph(.24), w, [k * .42, .18, .5], [0, 0, 0], [1, .8, 1.2]]]),
    [sph(.07), 0xff7fa5, [0, 1.76, .61], [0, 0, 0], [1.2, .8, .6], 0], [cyl(.56, .6, .17, 22), r, [0, 1.33, 0]], [sph(.15), y, [0, 1.22, .56], [0, 0, 0], [1, 1, 1], .03], [cyl(.3, .3, .1, 20), y, [0, .72, .7], [Math.PI / 2 - .1, 0, 0], [1, 1.2, 1], .035], [box(.07, .34, .05, .01), 0xb87400, [0, .74, .78], [-.1, 0, 0], [1, 1, 1], 0]], .055));
  const paw = mesh(bake([[cyl(.17, .2, .75, 14), w, [0, .36, 0]], [sph(.25), w, [0, .85, .02]]], .05)); paw.position.set(.74, 1.1, .1); g.add(paw); g.paw = paw; return g;
}
export const coin = bake([[cyl(.24, .24, .08, 16), 0xffd23e], [cyl(.15, .15, .1, 16), 0xf0a81c, [0, 0, 0], [0, 0, 0], [1, 1, 1], 0]], .035);
export const staple = bake([[box(.5, .06, .06, .01), 0xe8eef7, [0, 0, 0]]], .03);
export function lamp() {
  const g = mesh(bake([[cyl(1.05, 1.15, .28, 28), 0x2b2f45, [0, .14, 0]], [cyl(.1, .1, 3.4, 10), 0x2b2f45, [-.35, 1.9, 0], [0, 0, .22]], [sph(.22), 0xffb02e, [-.72, 3.5, 0]], [cyl(.1, .1, 2.1, 10), 0x2b2f45, [.1, 4.05, 0], [0, 0, -1]], [cyl(.38, 1.05, 1.1, 24), 0xffb02e, [1.15, 4.35, 0], [0, 0, .5]]], .06));
  const bulb = new T.Mesh(sph(.5), new T.MeshBasicMaterial({ color: new T.Color(3.2, 2.3, 1.1) })); bulb.position.set(1.4, 3.86, 0); g.add(bulb); return g;
}
