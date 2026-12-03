// Charts and diagrams built in 3D: bars that grow on cue with value tags, a donut whose slices sweep in, and a data-flow
// diagram (nodes joined by links that draw themselves, with packets riding them). Shots reach them as k.charts.
// Every handle has frame(t), a pure function of t; times are absolute reel seconds (pass shot.at('word')).
//
//   const c = k.charts.bars(shot.root, [['MON', 12], ['TUE', 19], ['WED', 31]], { at: shot.at('grew'), hot: 2 });
//   c.g.position.copy(set.top ? ... : new k.THREE.Vector3(0, 0.8, -1));   c.frame(t)   k.label('wed', c.tops[2], 'Best day')
//   const d = k.charts.donut(shot.root, [['Ads', 45], ['Search', 30], ['Friends', 25]], { at });   d.frame(t)
//   const f = k.charts.flow(shot.root, { nodes: [{ id: 'app', p: [-1, 1, 0], label: 'APP' }, { id: 'db', p: [1, 1, 0], label: 'DATA' }],
//                                        links: [{ from: 'app', to: 'db', at: shot.at('sends') }] });   f.frame(t)
import * as THREE from 'three';
import { clamp, lerp, ease, settle, jolt, grow, TAU } from '../runtime/maths.js';
import { box, sheet, put, group, paint, lit, canvasTex, fonts, mat, contact } from './kit3d.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const toV = (p) => (p instanceof THREE.Vector3 ? p.clone() : V(p[0], p[1], p[2]));
const COLOURS = ['#D9653B', '#2F6F8E', '#E3A21A', '#2F8F83', '#6B5BB8', '#C2557A'];
const HOT = new THREE.Color(), GREY = new THREE.Color(0x9a948a);

// a flat text tag in 3D (always the same plate, repainted only when its text changes)
function tag(parent, w, h, { bg = '#FBF7EE', fg = '#17161A', border = '#17161A', size = 0.7, face = 'sans' } = {}) {
  const px = 512, py = Math.round((512 * h) / w);
  let last = null;
  const tx = canvasTex(px, py, null, { edge: true });
  const m = put(sheet(w, h, new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false })), 0, 0, 0, parent); m.renderOrder = 3;
  return {
    m,
    set(text) {
      if (text === last) return; last = text;
      tx.paint((g, W, H) => {
        g.clearRect(0, 0, W, H); g.fillStyle = bg; g.beginPath(); g.roundRect(6, 6, W - 12, H - 12, H * 0.22); g.fill();
        if (border) { g.strokeStyle = border; g.lineWidth = 10; g.stroke(); }
        let s = Math.round(H * size); g.font = `800 ${s}px ${fonts[face]}`;
        while (s > 20 && g.measureText(text).width > W - 50) { s -= 4; g.font = `800 ${s}px ${fonts[face]}`; }
        g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H / 2 + s * 0.06);
      });
    },
  };
}

// bars: rows [[label, value, colour?]] standing on a plinth along x. A bar rises on its cue with a springy landing,
// its value tag rides the top and counts up, its label plate sits on the plinth front. hot = an index that lights in
// the accent from hotAt (the winner). Returns { g, bars, tops (Object3D at each bar's top, for k.label), frame(t) }.
export function bars(parent, rows, { at = 0, stagger = 0.14, dur = 0.8, w = 0.26, gap = 0.12, height = 1.3, max, colors = COLOURS, unit = '', hot = -1, hotAt = null, accent = '#D9653B', plinth = true, labels = true, values = true, depth = null } = {}) {
  const g = group(parent), n = rows.length, span = n * w + (n - 1) * gap, top = max || Math.max(...rows.map((r) => r[1])) * 1.05;
  if (plinth) {
    put(box(span + 0.36, 0.16, (depth || w) + 0.5, paint(0xf1ece2, { rough: 0.7 }), 0.03), 0, 0.08, 0, g);
    put(box(span + 0.4, 0.03, (depth || w) + 0.54, paint(0x2b2d33, { rough: 0.5, map: null }), 0.01), 0, 0.012, 0, g);
  }
  const base = plinth ? 0.16 : 0;
  const made = rows.map(([label, value, c], i) => {
    const x = -span / 2 + w / 2 + i * (w + gap), col = new THREE.Color(c || colors[i % colors.length]);
    const pivot = group(g, x, base, 0);
    const m = put(box(w, 1, depth || w, new THREE.MeshStandardMaterial({ color: col, roughness: 0.42, metalness: 0.05 }), 0.025), 0, 0.5, 0, pivot);
    const capTop = group(g, x, base, 0);
    const vt = values ? tag(capTop, w + gap, (w + gap) * 0.5, { size: 0.64 }) : null;   // as wide as a bar's slot: neighbours never overlap
    if (vt) { vt.m.position.set(0, (w + gap) * 0.4, (depth || w) / 2 + 0.02); vt.m.userData.billboard = true; }   // over the front edge: the top face never hides it
    let lt = null;
    if (labels) { lt = tag(g, w + gap * 0.9, 0.12, { bg: '#17161A', fg: '#FBF7EE', border: null, size: 0.66 }); lt.m.position.set(x, plinth ? 0.08 : -0.08, (depth || w) / 2 + 0.256); lt.set(String(label)); }
    return { x, value, col, base: col.clone(), pivot, m, capTop, vt, lt, label };
  });
  return {
    g, bars: made, tops: made.map((b) => b.capTop),
    frame(t) {
      made.forEach((b, i) => {
        const t0 = at + i * stagger, u = settle(t - t0, 1.3 / dur, 0.6), hgt = Math.max(0.004, (b.value / top) * height * u);
        b.pivot.scale.set(1, hgt, 1); b.m.visible = t >= t0 - 0.02;
        b.capTop.position.y = base + hgt;
        if (b.vt) { b.vt.m.visible = t >= t0 + 0.05; b.vt.set(fmt(b.value * clamp(ease.out((t - t0) / dur)), b.value, unit)); b.vt.m.scale.setScalar(grow(t - t0 - 0.05, 3.4, 0.5)); }
        const lit2 = hot === i && hotAt != null && t >= hotAt, hu = hotAt != null ? clamp((t - hotAt) / 0.3) : 0;
        b.m.material.color.copy(b.base);
        if (hot >= 0 && hotAt != null && t >= hotAt) b.m.material.color.lerp(lit2 ? HOT.set(accent) : GREY, lit2 ? hu : 0.55 * hu);   // the winner takes the accent, the rest go grey
        b.m.material.emissive.set(lit2 ? accent : 0x000000); b.m.material.emissiveIntensity = lit2 ? 0.18 + 0.1 * Math.sin(TAU * 1.5 * t) : 0;
        if (lit2) b.pivot.scale.x = b.pivot.scale.z = 1 + 0.12 * jolt(t - hotAt, 3, 0.45);
      });
    },
  };
}

// donut: parts [[label, value, colour?]] as thick ring slices lying on the floor plane (y up), sweeping in one after
// another from `at`. lift (m) raises the hot slice from hotAt. Returns { g, slices (Object3D at each slice's middle,
// for k.label), frame(t) }. Tilt it toward the lens with g.rotation.x.
export function donut(parent, parts, { at = 0, stagger = 0.25, dur = 0.5, r = 0.55, inner = 0.3, depth = 0.14, colors = COLOURS, hot = -1, hotAt = null, lift = 0.12, gap = 0.025 } = {}) {
  const g = group(parent), total = parts.reduce((n, p) => n + p[1], 0);
  let a0 = Math.PI / 2;
  const made = parts.map(([label, value, c], i) => {
    const span = (value / total) * TAU, geo = sector(r, inner, depth, span - gap, Math.max(8, Math.round((span / TAU) * 96)));
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: new THREE.Color(c || colors[i % colors.length]), roughness: 0.45 })); m.castShadow = m.receiveShadow = true;
    const holder = group(g); holder.rotation.y = a0 + gap / 2; holder.add(m);
    const mid = a0 + span / 2, spot = group(g, Math.cos(mid) * (r + inner) / 2, depth, -Math.sin(mid) * (r + inner) / 2);
    a0 += span;
    return { m, holder, spot, mid, count: geo.userData.count, label, value };
  });
  return {
    g, slices: made.map((s) => s.spot),
    frame(t) {
      made.forEach((s, i) => {
        const u = ease.out((t - at - i * stagger) / dur); s.m.visible = u > 0;
        s.m.geometry.setDrawRange(0, 6 + Math.ceil(s.count.steps * u) * s.count.per + (u >= 1 ? 6 : 0));   // start cap, the swept steps, the end cap
        const up = hot === i && hotAt != null ? lift * settle(t - hotAt, 2.4, 0.5) : 0;
        s.holder.position.set(Math.cos(s.mid) * up * 0.6, up, -Math.sin(s.mid) * up * 0.6);
      });
    },
  };
}
// a ring slice from angle 0 to `span` (radians, counter-clockwise seen from above), its triangles ordered by angle so
// setDrawRange can sweep it in; the end cap comes last
function sector(R, r, h, span, steps) {
  const P = [], N = [], at = (a, rad, y) => [Math.cos(a) * rad, y, -Math.sin(a) * rad];
  const quad = (a, b, c, d, n0, n1, n2, n3) => { P.push(...a, ...b, ...c, ...a, ...c, ...d); N.push(...n0, ...n1, ...n2, ...n0, ...n2, ...n3); };
  const rad = (a) => [Math.cos(a), 0, -Math.sin(a)], neg = (v) => v.map((x) => -x), up = [0, 1, 0], dn = [0, -1, 0];
  // start cap
  const sn = [Math.sin(0), 0, Math.cos(0)]; quad(at(0, r, 0), at(0, R, 0), at(0, R, h), at(0, r, h), sn, sn, sn, sn);
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * span, b = ((i + 1) / steps) * span;
    quad(at(a, r, h), at(a, R, h), at(b, R, h), at(b, r, h), up, up, up, up);
    quad(at(a, R, 0), at(a, r, 0), at(b, r, 0), at(b, R, 0), dn, dn, dn, dn);
    quad(at(a, R, h), at(a, R, 0), at(b, R, 0), at(b, R, h), rad(a), rad(a), rad(b), rad(b));
    quad(at(a, r, 0), at(a, r, h), at(b, r, h), at(b, r, 0), neg(rad(a)), neg(rad(a)), neg(rad(b)), neg(rad(b)));
  }
  const en = [-Math.sin(span), 0, -Math.cos(span)]; quad(at(span, R, 0), at(span, r, 0), at(span, r, h), at(span, R, h), en, en, en, en);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.userData.count = { per: 24, steps };
  return geo;
}

// flow: a data-flow diagram. nodes [{ id, p: [x, y, z], label, color, w, h, show }] are rounded tiles with a label face
// that pop in at `show` (default: the first link that touches them, else 0). links [{ from, to, at, color, bend, packets,
// every, travel }] draw a tube between two nodes from `at` (0.45 s), then packets ride it, one every `every` s, each taking
// `travel` s; the target node jolts as each one lands. Returns { g, node(id) (an Object3D for k.label), frame(t) }.
export function flow(parent, { nodes = [], links = [], color = [2.2, 1.0, 0.45], tube = 0.024 } = {}) {
  const g = group(parent), byId = {};
  nodes.forEach((n, i) => {
    const w = n.w || 0.62, h = n.h || 0.34, col = new THREE.Color(n.color || COLOURS[i % COLOURS.length]);
    const holder = group(g, ...n.p);
    const body = put(box(w, h, 0.14, new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }), 0.05), 0, 0, 0, holder);
    const face = put(sheet(w * 0.9, h * 0.62, new THREE.MeshBasicMaterial({ map: canvasTex(512, Math.round((512 * h * 0.62) / (w * 0.9)), (c, W, H) => {
      let s = Math.round(H * 0.7); c.font = `800 ${s}px ${fonts.sans}`; while (s > 20 && c.measureText(n.label).width > W - 30) { s -= 4; c.font = `800 ${s}px ${fonts.sans}`; }
      c.fillStyle = '#FFF8EC'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n.label || n.id, W / 2, H / 2 + s * 0.06);
    }, { edge: true }), transparent: true })), 0, 0, 0.072, holder);
    face.renderOrder = 2;
    const firstLink = links.filter((L) => L.from === n.id || L.to === n.id).map((L) => L.at ?? 0);
    byId[n.id] = { n, holder, body, show: n.show ?? (firstLink.length ? Math.min(...firstLink) - 0.25 : 0), lands: [] };
  });
  const made = links.map((L) => {
    const A = byId[L.from], B = byId[L.to]; if (!A || !B) { console.error(`k.charts.flow: no node "${!A ? L.from : L.to}"`); return null; }
    const a = toV(A.n.p), b = toV(B.n.p), mid = a.clone().lerp(b, 0.5); mid.y += L.bend ?? 0.25;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b), geo = new THREE.TubeGeometry(curve, 64, tube, 8, false);
    const c = L.color || color, mesh = put(new THREE.Mesh(geo, lit(c[0] * 0.6, c[1] * 0.6, c[2] * 0.6)), 0, 0, 0, g); mesh.castShadow = false;
    const per = 8 * 6, total = geo.index.count;
    const packets = Array.from({ length: L.packets ?? 3 }, () => { const p = put(new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.07, 4, 10), lit(c[0], c[1], c[2])), 0, 0, 0, g); p.castShadow = false; return p; });
    const at = L.at ?? 0, every = L.every ?? 0.45, travel = L.travel ?? 0.6;
    B.lands.push({ at: at + 0.45 + travel, every, n: L.count ?? 1e6 });
    return { L, mesh, total, per, curve, packets, at, every, travel, count: L.count ?? 1e6 };
  }).filter(Boolean);
  const tmp = V(), tan = V(), Y = V(0, 1, 0);
  return {
    g, node: (id) => byId[id]?.holder,
    frame(t) {
      Object.values(byId).forEach((N) => {
        const v = t - N.show; N.holder.visible = v > -0.01; N.holder.scale.setScalar(grow(v, 3.2, 0.5));
        let since = 99; for (const s of N.lands) { const k = Math.floor((t - s.at) / s.every); if (k >= 0 && k < s.n) since = Math.min(since, t - (s.at + k * s.every)); }
        N.body.scale.setScalar(1 + 0.1 * jolt(since, 3.4, 0.45)); N.holder.position.y = N.n.p[1] + 0.012 * Math.sin(TAU * 0.4 * t + N.n.p[0]);
      });
      made.forEach((M) => {
        const u = ease.out((t - M.at) / 0.45); M.mesh.visible = u > 0;
        M.mesh.geometry.setDrawRange(0, Math.floor((M.total * u) / 3) * 3);
        M.packets.forEach((p, j) => {
          // packet j rides every packets.length-th slot; the slot's start time and its 0..1 progress
          const t0 = M.at + 0.45, k = Math.floor((t - t0 - j * M.every) / (M.every * M.packets.length));
          const start = t0 + j * M.every + k * M.every * M.packets.length, v = (t - start) / M.travel, idx = j + k * M.packets.length;
          p.visible = t >= t0 && k >= 0 && v >= 0 && v <= 1 && idx < M.count; if (!p.visible) return;
          M.curve.getPointAt(ease.both(v), tmp); M.curve.getTangentAt(ease.both(v), tan);
          p.position.copy(tmp); p.quaternion.setFromUnitVectors(Y, tan);
        });
      });
    },
  };
}

function fmt(v, final, unit = '') { const dec = Number.isInteger(final) ? 0 : 1; const s = Math.abs(final) >= 10000 ? Math.round(v).toLocaleString('en-US') : v.toFixed(dec); return unit === '%' || unit === 'x' ? s + unit : unit === '$' ? '$' + s : unit ? s + ' ' + unit : s; }
