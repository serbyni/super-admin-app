/*
 * Draws the default occasion decorations (original artwork, no third-party assets) into
 * supabase/seed/occasions/<key>/:
 *   ambient.json + ambient.svg  full-page animation (Lottie) and its still poster
 *   card.json + card.svg        small animated corner decoration for cards, and its poster
 *   background.svg              tile pattern for the page background
 *   header.svg                  garland strip repeated under the header
 *   button.svg                  small icon added to the main buttons
 *   banner.svg                  illustration for the greeting banner and "menu coming soon"
 *   book.svg                    corner ornament for the 3D menu book
 * Each animation is described once (layers of simple shapes with keyframes) and written both as
 * Lottie (bodymovin 5.7) and as an SVG of its first frame. Run: node scripts/occasions/build-assets.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "../../supabase/seed/occasions");

/* ── Scene model ─────────────────────────────────────────────────────────── */
// part: {el:[cx,cy,w,h]} | {rc:[cx,cy,w,h,r]} | {pt:[[x,y]...]} + fill colour, opacity (0–100)
// layer: {at:[x,y] pivot, parts, p?/r?/s?/o?: [[frame, value]...]}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const st = (k) => ({ a: 0, k });
const kf = (frames, dims) => ({
  a: 1,
  k: frames.map(([t, v], i) => {
    const s = dims === 1 ? [v] : v;
    return i < frames.length - 1
      ? { t, s, i: { x: [0.45], y: [1] }, o: { x: [0.55], y: [0] } }
      : { t, s };
  }),
});
const first = (frames, fallback) => (frames ? frames[0][1] : fallback);

function lottieShape(part) {
  const fill = { ty: "fl", c: st([...hex(part.fill), 1]), o: st(part.op ?? 100), r: 1, nm: "f" };
  const tr = {
    ty: "tr",
    p: st([0, 0]),
    a: st([0, 0]),
    s: st([100, 100]),
    r: st(0),
    o: st(100),
    sk: st(0),
    sa: st(0),
  };
  let geo;
  if (part.el) geo = { ty: "el", d: 1, p: st(part.el.slice(0, 2)), s: st(part.el.slice(2)) };
  else if (part.rc)
    geo = {
      ty: "rc",
      d: 1,
      p: st(part.rc.slice(0, 2)),
      s: st(part.rc.slice(2, 4)),
      r: st(part.rc[4] ?? 0),
    };
  else
    geo = {
      ty: "sh",
      d: 1,
      ks: st({ i: part.pt.map(() => [0, 0]), o: part.pt.map(() => [0, 0]), v: part.pt, c: true }),
    };
  return { ty: "gr", nm: "g", it: [geo, fill, tr] };
}

function lottie(name, w, h, frames, layers) {
  return {
    v: "5.7.4",
    fr: 30,
    ip: 0,
    op: frames,
    w,
    h,
    nm: name,
    ddd: 0,
    assets: [],
    // Lottie draws the first layer (and first shape) on top: reverse so lists read back-to-front.
    layers: [...layers].reverse().map((l, i) => ({
      ddd: 0,
      ind: i + 1,
      ty: 4,
      nm: `l${i}`,
      sr: 1,
      ip: 0,
      op: frames,
      st: 0,
      bm: 0,
      ao: 0,
      ks: {
        o: l.o ? kf(l.o, 1) : st(100),
        r: l.r ? kf(l.r, 1) : st(0),
        p: l.p
          ? kf(
              l.p.map(([t, v]) => [t, [...v, 0]]),
              3,
            )
          : st([...l.at, 0]),
        a: st([0, 0, 0]),
        s: l.s
          ? kf(
              l.s.map(([t, v]) => [t, [v, v, 100]]),
              3,
            )
          : st([100, 100, 100]),
      },
      shapes: l.parts.map(lottieShape).reverse(),
    })),
  };
}

const n = (v) => +v.toFixed(2);
function svgPart(p) {
  const fill = `fill="${p.fill}"${p.op !== undefined && p.op < 100 ? ` fill-opacity="${p.op / 100}"` : ""}`;
  if (p.el)
    return `<ellipse cx="${n(p.el[0])}" cy="${n(p.el[1])}" rx="${n(p.el[2] / 2)}" ry="${n(p.el[3] / 2)}" ${fill}/>`;
  if (p.rc) {
    const [cx, cy, w, h, r = 0] = p.rc;
    return `<rect x="${n(cx - w / 2)}" y="${n(cy - h / 2)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}" ${fill}/>`;
  }
  return `<path d="M${p.pt.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z" ${fill}/>`;
}
const svgLayer = (l) => {
  const [x, y] = first(l.p, l.at);
  const r = first(l.r, 0);
  const s = first(l.s, 100) / 100;
  const o = first(l.o, 100) / 100;
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(r)}) scale(${n(s)})"${o < 1 ? ` opacity="${n(o)}"` : ""}>${l.parts.map(svgPart).join("")}</g>`;
};
const svg = (w, h, body, label = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${label ? ` role="img" aria-label="${label}"` : ` aria-hidden="true"`}>${body}</svg>\n`;
const poster = (w, h, layers) => svg(w, h, layers.map(svgLayer).join(""));

/* ── Shape helpers (relative to the layer pivot) ─────────────────────────── */
const circle = (cx, cy, r, fill, op) => ({ el: [cx, cy, r * 2, r * 2], fill, op });
const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i));
/** Star with `k` points. */
const star = (cx, cy, R, r, k, fill, op, rot = -Math.PI / 2) => ({
  pt: ring(k * 2, (a, i) => {
    const rr = i % 2 ? r : R;
    return [cx + Math.cos(a + rot) * rr, cy + Math.sin(a + rot) * rr];
  }),
  fill,
  op,
});
/** Crescent: outer circle minus an offset circle, as one outline. */
function crescent(cx, cy, R, fill, op, cut = 0.38) {
  const pts = [];
  const d = R * cut * 2;
  const r2 = R * 0.86;
  // Outer arc from top to bottom through the left, inner arc back through the cut circle.
  const outer = (t) => [cx + Math.cos(t) * R, cy + Math.sin(t) * R];
  // Intersections of the two circles (centres cx and cx+d).
  const x = (R * R - r2 * r2 + d * d) / (2 * d);
  const y = Math.sqrt(Math.max(0, R * R - x * x));
  const a0 = Math.atan2(-y, x);
  const a1 = Math.atan2(y, x);
  for (let i = 0; i <= 28; i++) pts.push(outer(a1 + ((Math.PI * 2 - (a1 - a0)) * i) / 28));
  const b0 = Math.atan2(-y, x - d);
  const b1 = Math.atan2(y, x - d);
  // Back along the cut circle, on the side inside the outer one.
  for (let i = 0; i <= 20; i++) {
    const t = b0 - ((Math.PI * 2 - (b1 - b0)) * i) / 20;
    pts.push([cx + d + Math.cos(t) * r2, cy + Math.sin(t) * r2]);
  }
  return { pt: pts, fill, op };
}
const tri = (x1, y1, x2, y2, x3, y3, fill, op) => ({
  pt: [
    [x1, y1],
    [x2, y2],
    [x3, y3],
  ],
  fill,
  op,
});
/** Snowflake: 3 crossed bars + centre. */
const flake = (r, fill, op) => [
  ...[0, 60, 120].map((deg) => {
    const a = (deg * Math.PI) / 180;
    const w = r * 0.16;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return {
      pt: [
        [c * r - s * w, s * r + c * w],
        [c * r + s * w, s * r - c * w],
        [-c * r + s * w, -s * r - c * w],
        [-c * r - s * w, -s * r + c * w],
      ],
      fill,
      op,
    };
  }),
  circle(0, 0, r * 0.28, fill, op),
];

/* ── Seeded randomness (same files every run) ────────────────────────────── */
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (a) => a[Math.floor(rnd() * a.length)];

/* ── Ambient (360 × 640, 6 s loop) ───────────────────────────────────────── */
const AW = 360;
const AH = 640;
const AF = 180;

/** Particles drifting the full height (down or up) and looping seamlessly: two copies a screen apart. */
function drift(count, make, { up = false, sway = 14, spin = 0 } = {}) {
  const out = [];
  const span = AH + 60;
  for (let i = 0; i < count; i++) {
    const x = 12 + rnd() * (AW - 24);
    const y0 = rnd() * span - 30;
    const parts = make(i);
    const sw = (rnd() - 0.5) * sway * 2;
    const r0 = rnd() * 360;
    for (const copy of [0, 1]) {
      const start = up ? y0 + copy * span : y0 - copy * span;
      const end = up ? start - span : start + span;
      out.push({
        at: [x, start],
        parts,
        p: [
          [0, [x, start]],
          [AF / 2, [x + sw, (start + end) / 2]],
          [AF, [x, end]],
        ],
        ...(spin
          ? {
              r: [
                [0, r0],
                [AF, r0 + spin],
              ],
            }
          : {}),
      });
    }
  }
  return out;
}

const twinkle = (i) => [
  [0, 30 + (i % 3) * 20],
  [AF / 2, 100],
  [AF, 30 + (i % 3) * 20],
];

function lantern(fill, glow, metal) {
  return [
    { rc: [0, -60, 1.5, 120], fill: metal },
    { rc: [0, 2, 10, 6, 2], fill: metal },
    {
      pt: [
        [-10, 6],
        [10, 6],
        [14, 18],
        [10, 40],
        [-10, 40],
        [-14, 18],
      ],
      fill,
    },
    circle(0, 22, 7, glow, 90),
    { rc: [0, 42, 16, 5, 2], fill: metal },
    tri(-4, 45, 4, 45, 0, 52, metal),
  ];
}

const C = {
  ramadan: { night: "#1F2A5C", gold: "#E8B84A", red: "#C8553D", cream: "#FFF4D6", teal: "#2E8C87" },
  eid_fitr: {
    pink: "#E86A92",
    mint: "#5CC8A8",
    yellow: "#F7C948",
    violet: "#8E6CCF",
    cream: "#FFF6E9",
  },
  eid_adha: { green: "#2F8F6B", gold: "#D9A441", wool: "#F4EFE6", dark: "#3B3230", sky: "#E8F3EC" },
  christmas: {
    green: "#2E7D4F",
    dark: "#1E5A38",
    red: "#C8323C",
    gold: "#F2C14E",
    white: "#FFFFFF",
    brown: "#7A4E2D",
  },
  summer: {
    sea: "#2BA6C9",
    sun: "#FFC23D",
    coral: "#FF7A59",
    sand: "#F3D9A4",
    white: "#FFFFFF",
    lime: "#9BD15A",
  },
  winter: { ice: "#A9D6F0", white: "#FFFFFF", navy: "#2C4A6B", warm: "#D9784A", cup: "#F4EDE4" },
};

const ambient = {
  ramadan: () => {
    const c = C.ramadan;
    const stars = ring(14, (_, i) => ({
      at: [20 + rnd() * (AW - 40), 140 + rnd() * (AH - 180)],
      parts: [star(0, 0, 5, 2, 4, c.gold)],
      o: twinkle(i),
    }));
    const lanterns = [40, 130, 230, 320].map((x, i) => ({
      at: [x, 0],
      parts: lantern([c.red, c.teal][i % 2], c.cream, c.gold).map((p) => ({ ...p })),
      r: [
        [0, i % 2 ? 6 : -6],
        [AF / 2, i % 2 ? -6 : 6],
        [AF, i % 2 ? 6 : -6],
      ],
    }));
    // Lantern strings hang from the top: shift parts down by their string length.
    lanterns.forEach((l, i) => {
      const drop = 60 + (i % 2) * 40;
      l.parts = l.parts.map((p) => shift(p, 0, drop));
    });
    return [
      ...stars,
      ...lanterns,
      {
        at: [300, 90],
        parts: [crescent(0, 0, 22, c.gold, 85)],
        o: [
          [0, 70],
          [AF / 2, 100],
          [AF, 70],
        ],
      },
    ];
  },
  eid_fitr: () => {
    const c = C.eid_fitr;
    const colours = [c.pink, c.mint, c.yellow, c.violet];
    return drift(
      16,
      () =>
        [pick([{ rc: [0, 0, 8, 4, 1] }, { el: [0, 0, 6, 6] }, tri(-4, 3, 4, 3, 0, -4)])].map(
          (p) => ({ ...p, fill: pick(colours), op: 85 }),
        ),
      { spin: 540, sway: 20 },
    );
  },
  eid_adha: () => {
    const c = C.eid_adha;
    return [
      ...ring(10, (_, i) => ({
        at: [24 + rnd() * (AW - 48), 30 + rnd() * (AH - 60)],
        parts: [star(0, 0, 9, 5, 8, i % 2 ? c.gold : c.green, 55)],
        o: twinkle(i),
        r: [
          [0, 0],
          [AF, i % 2 ? 45 : -45],
        ],
      })),
      ...drift(8, () => [circle(0, 0, 2.5, c.gold, 70)], { up: true, sway: 10 }),
    ];
  },
  christmas: () => [
    // Café pages are light: tinted snow (white would vanish).
    ...drift(14, () => flake(5 + rnd() * 3, C.winter.ice, 95), { spin: 120 }),
    ...drift(10, () => [
      circle(0, 0, 2.5, pick([C.christmas.red, C.christmas.gold, C.christmas.green]), 70),
    ]),
  ],
  summer: () => {
    const c = C.summer;
    return [
      {
        at: [300, 70],
        parts: [
          ...ring(10, (a) => ({
            pt: [
              [Math.cos(a - 0.12) * 30, Math.sin(a - 0.12) * 30],
              [Math.cos(a) * 46, Math.sin(a) * 46],
              [Math.cos(a + 0.12) * 30, Math.sin(a + 0.12) * 30],
            ],
            fill: c.sun,
            op: 80,
          })),
          circle(0, 0, 26, c.sun),
        ],
        r: [
          [0, 0],
          [AF, 36],
        ],
      },
      ...drift(12, () => [circle(0, 0, 3 + rnd() * 4, c.sea, 40)], { up: true, sway: 12 }),
    ];
  },
  winter: () => [
    ...drift(14, () => flake(4 + rnd() * 4, C.winter.ice, 95), { spin: 90 }),
    ...drift(12, () => [circle(0, 0, 2 + rnd() * 1.5, C.winter.navy, 30)]),
  ],
};

function shift(p, dx, dy) {
  if (p.el) return { ...p, el: [p.el[0] + dx, p.el[1] + dy, p.el[2], p.el[3]] };
  if (p.rc) return { ...p, rc: [p.rc[0] + dx, p.rc[1] + dy, ...p.rc.slice(2)] };
  return { ...p, pt: p.pt.map(([x, y]) => [x + dx, y + dy]) };
}
const moved = (parts, dx, dy) => parts.map((p) => shift(p, dx, dy));
const scaled = (parts, k) =>
  parts.map((p) =>
    p.el
      ? { ...p, el: p.el.map((v) => v * k) }
      : p.rc
        ? { ...p, rc: p.rc.map((v) => v * k) }
        : { ...p, pt: p.pt.map(([x, y]) => [x * k, y * k]) },
  );

/* ── Card decorations (96 × 96, 3 s loop) ────────────────────────────────── */
const CW = 96;
const CF = 90;
const bob = (x, y, d = 4) => [
  [0, [x, y]],
  [CF / 2, [x, y - d]],
  [CF, [x, y]],
];
const pulse = (lo, hi) => [
  [0, lo],
  [CF / 2, hi],
  [CF, lo],
];

const art = {
  ramadan: () => {
    const c = C.ramadan;
    return {
      base: [crescent(0, 0, 26, c.gold), star(30, -16, 9, 3.6, 5, c.gold)],
      card: [
        {
          at: [44, 50],
          parts: [crescent(0, 0, 26, c.gold)],
          o: pulse(80, 100),
          r: [
            [0, -8],
            [CF / 2, 4],
            [CF, -8],
          ],
        },
        { at: [72, 30], parts: [star(0, 0, 9, 3.6, 5, c.gold)], s: pulse(80, 120) },
        { at: [22, 22], parts: [star(0, 0, 4, 1.6, 4, c.cream)], o: pulse(20, 100) },
      ],
    };
  },
  eid_fitr: () => {
    const c = C.eid_fitr;
    const box = [
      { rc: [0, 10, 44, 34, 4], fill: c.pink },
      { rc: [0, 10, 8, 34], fill: c.yellow },
    ];
    const lid = [
      { rc: [0, -10, 50, 10, 3], fill: c.violet },
      { rc: [0, -10, 8, 10], fill: c.yellow },
      { el: [-9, -20, 16, 10], fill: c.yellow },
      { el: [9, -20, 16, 10], fill: c.yellow },
    ];
    return {
      base: [...box, ...lid],
      card: [
        { at: [48, 56], parts: box, p: bob(48, 56, 3) },
        {
          at: [48, 56],
          parts: lid,
          p: [
            [0, [48, 56]],
            [CF * 0.35, [48, 46]],
            [CF * 0.6, [48, 56]],
            [CF, [48, 56]],
          ],
          r: [
            [0, 0],
            [CF * 0.35, -8],
            [CF * 0.6, 0],
            [CF, 0],
          ],
        },
        { at: [20, 24], parts: [circle(0, 0, 3, c.mint)], o: pulse(0, 100), s: pulse(60, 130) },
        { at: [78, 20], parts: [star(0, 0, 5, 2, 4, c.yellow)], o: pulse(100, 20) },
      ],
    };
  },
  eid_adha: () => {
    const c = C.eid_adha;
    const sheep = [
      { rc: [-12, 18, 5, 14, 2], fill: c.dark },
      { rc: [10, 18, 5, 14, 2], fill: c.dark },
      ...[
        [-16, -2],
        [-6, -8],
        [6, -8],
        [16, -2],
        [-12, 8],
        [0, 10],
        [12, 8],
        [0, -1],
      ].map(([x, y]) => circle(x, y, 10, c.wool)),
      { el: [24, -10, 16, 20], fill: c.dark },
      { el: [18, -16, 10, 6], fill: c.dark },
      circle(27, -12, 1.6, c.wool),
      { el: [-26, -4, 6, 6], fill: c.wool },
    ];
    return {
      base: sheep,
      card: [
        { at: [46, 60], parts: [{ el: [0, 0, 56, 8], fill: c.green, op: 25 }] },
        {
          at: [44, 46],
          parts: sheep,
          p: bob(44, 46, 3),
          r: [
            [0, -3],
            [CF / 2, 3],
            [CF, -3],
          ],
        },
        {
          at: [80, 18],
          parts: [star(0, 0, 7, 4, 8, c.gold)],
          r: [
            [0, 0],
            [CF, 45],
          ],
        },
      ],
    };
  },
  christmas: () => {
    const c = C.christmas;
    const tree = [
      { rc: [0, 34, 8, 10, 1], fill: c.brown },
      tri(-26, 30, 26, 30, 0, 4, c.dark),
      tri(-21, 14, 21, 14, 0, -12, c.green),
      tri(-15, -2, 15, -2, 0, -26, c.green),
    ];
    const balls = [
      [-10, 22, c.red],
      [10, 18, c.gold],
      [-6, 4, c.gold],
      [7, -8, c.red],
      [0, 24, c.white],
    ];
    return {
      base: [
        ...tree,
        ...balls.map(([x, y, f]) => circle(x, y, 2.6, f)),
        star(0, -28, 7, 3, 5, c.gold),
      ],
      card: [
        {
          at: [48, 50],
          parts: tree,
          r: [
            [0, -2],
            [CF / 2, 2],
            [CF, -2],
          ],
        },
        ...balls.map(([x, y, f], i) => ({
          at: [48 + x, 50 + y],
          parts: [circle(0, 0, 2.6, f)],
          o: i % 2 ? pulse(100, 40) : pulse(40, 100),
        })),
        {
          at: [48, 22],
          parts: [star(0, 0, 7, 3, 5, c.gold)],
          s: pulse(85, 120),
          r: [
            [0, 0],
            [CF, 72],
          ],
        },
      ],
    };
  },
  summer: () => {
    const c = C.summer;
    const glass = [
      {
        pt: [
          [-18, -22],
          [18, -22],
          [14, 26],
          [-14, 26],
        ],
        fill: c.white,
        op: 70,
      },
      {
        pt: [
          [-16, -8],
          [16, -8],
          [13, 24],
          [-13, 24],
        ],
        fill: c.coral,
      },
      { el: [8, -24, 16, 16], fill: c.lime },
      { el: [8, -24, 10, 10], fill: c.sand },
      {
        pt: [
          [-4, -40],
          [-1, -40],
          [-6, 0],
          [-9, 0],
        ],
        fill: c.sea,
      },
    ];
    return {
      base: glass,
      card: [
        {
          at: [48, 54],
          parts: glass,
          r: [
            [0, -3],
            [CF / 2, 3],
            [CF, -3],
          ],
        },
        {
          at: [42, 56],
          parts: [{ rc: [0, 0, 10, 10, 2], fill: c.white, op: 80 }],
          p: bob(42, 56, 3),
          r: [
            [0, -10],
            [CF, 20],
          ],
        },
        {
          at: [54, 64],
          parts: [{ rc: [0, 0, 8, 8, 2], fill: c.white, op: 80 }],
          p: bob(54, 64, 2),
        },
        ...[0, 1, 2].map((i) => ({
          at: [44 + i * 5, 74],
          parts: [circle(0, 0, 1.6, c.white, 90)],
          p: [
            [0, [44 + i * 5, 76]],
            [CF, [44 + i * 5, 52 - i * 3]],
          ],
          o: [
            [0, 0],
            [CF * 0.3, 100],
            [CF, 0],
          ],
        })),
        { at: [82, 16], parts: [circle(0, 0, 8, c.sun)], s: pulse(90, 115) },
      ],
    };
  },
  winter: () => {
    const c = C.winter;
    const cup = [
      { el: [0, 26, 52, 8], fill: c.navy, op: 30 },
      {
        pt: [
          [-20, -6],
          [20, -6],
          [16, 22],
          [-16, 22],
        ],
        fill: c.cup,
      },
      { rc: [0, 4, 40, 8], fill: c.warm },
      { el: [23, 6, 12, 14], fill: c.cup },
      { el: [23, 6, 6, 8], fill: c.white },
      { el: [0, -6, 40, 6], fill: "#8A5A3C" },
    ];
    const steam = (x) => [{ el: [x, 0, 5, 12], fill: c.navy, op: 35 }];
    return {
      base: [...cup, ...moved(steam(-7), 0, -20), ...moved(steam(6), 0, -26)],
      card: [
        { at: [46, 58], parts: cup },
        ...[-8, 2, 12].map((x, i) => ({
          at: [46 + x, 44],
          parts: steam(0),
          p: [
            [0, [46 + x, 46]],
            [CF, [46 + x + (i - 1) * 4, 14]],
          ],
          o: [
            [0, 0],
            [CF * (0.2 + i * 0.1), 90],
            [CF, 0],
          ],
          s: [
            [0, 70],
            [CF, 130],
          ],
        })),
        {
          at: [80, 18],
          parts: flake(7, c.ice),
          r: [
            [0, 0],
            [CF, 60],
          ],
        },
      ],
    };
  },
};

/* ── Static artwork ──────────────────────────────────────────────────────── */
const g = (parts, x = 0, y = 0, k = 1, extra = "") =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n(k)})"${extra}>${parts.map(svgPart).join("")}</g>`;

/** 120 × 120 tile: a few motifs, soft, for a repeating page background. */
const background = {
  ramadan: () =>
    svg(
      120,
      120,
      g([crescent(0, 0, 9, C.ramadan.gold)], 30, 34) +
        g([star(0, 0, 5, 2, 4, C.ramadan.gold)], 86, 22) +
        g([star(0, 0, 7, 3, 8, C.ramadan.teal, 70)], 82, 86) +
        g([star(0, 0, 3, 1.2, 4, C.ramadan.gold)], 24, 96),
    ),
  eid_fitr: () =>
    svg(
      120,
      120,
      [
        [20, 22, C.eid_fitr.pink],
        [70, 40, C.eid_fitr.mint],
        [36, 80, C.eid_fitr.yellow],
        [96, 96, C.eid_fitr.violet],
      ]
        .map(([x, y, f]) => g([circle(0, 0, 4, f)], x, y))
        .join("") + g([star(0, 0, 6, 2.4, 4, C.eid_fitr.yellow)], 98, 18),
    ),
  eid_adha: () =>
    svg(
      120,
      120,
      g([star(0, 0, 14, 9, 8, C.eid_adha.green, 60)], 30, 30) +
        g([star(0, 0, 14, 9, 8, C.eid_adha.gold, 60)], 90, 90) +
        g([circle(0, 0, 3, C.eid_adha.gold)], 90, 30) +
        g([circle(0, 0, 3, C.eid_adha.green)], 30, 90),
    ),
  christmas: () =>
    svg(
      120,
      120,
      g(flake(8, C.christmas.green, 60), 28, 30) +
        g(
          [
            { el: [-5, 0, 12, 7], fill: C.christmas.green },
            { el: [5, 0, 12, 7], fill: C.christmas.green },
            circle(0, 3, 3, C.christmas.red),
          ],
          88,
          80,
        ) +
        g(flake(4, C.christmas.red, 50), 84, 24) +
        g([circle(0, 0, 2.5, C.christmas.gold)], 30, 92),
    ),
  summer: () =>
    svg(
      120,
      120,
      [30, 90]
        .map(
          (y) =>
            `<path d="M0 ${y} Q15 ${y - 8} 30 ${y} T60 ${y} T90 ${y} T120 ${y}" fill="none" stroke="${C.summer.sea}" stroke-opacity="0.55" stroke-width="3" stroke-linecap="round"/>`,
        )
        .join("") +
        g([circle(0, 0, 6, C.summer.sun)], 90, 58) +
        g([star(0, 0, 6, 3, 5, C.summer.coral, 70)], 28, 60),
    ),
  winter: () =>
    svg(
      120,
      120,
      g(flake(9, C.winter.ice), 30, 30) +
        g(flake(6, C.winter.navy, 40), 88, 82) +
        g([circle(0, 0, 2.5, C.winter.ice)], 90, 26) +
        g([circle(0, 0, 2, C.winter.ice)], 26, 92),
    ),
};

/** 240 × 36 strip, repeats horizontally under the header. */
const header = {
  ramadan: () => {
    const c = C.ramadan;
    return svg(
      240,
      36,
      `<path d="M0 4 Q60 16 120 4 T240 4" fill="none" stroke="${c.gold}" stroke-width="1.5"/>` +
        [
          [30, 9, c.red],
          [90, 9, c.teal],
          [150, 9, c.red],
          [210, 9, c.teal],
        ]
          .map(([x, y, f]) => g(scaled(lantern(f, c.cream, c.gold).slice(1), 0.45), x, y))
          .join("") +
        [60, 180].map((x) => g([star(0, 0, 4, 1.6, 5, c.gold)], x, 14)).join(""),
    );
  },
  eid_fitr: () => {
    const c = C.eid_fitr;
    const cols = [c.pink, c.mint, c.yellow, c.violet];
    return svg(
      240,
      36,
      `<path d="M0 3 Q120 12 240 3" fill="none" stroke="${c.violet}" stroke-width="1.5"/>` +
        ring(8, (_, i) =>
          g(
            [tri(-11, 0, 11, 0, 0, 22, cols[i % 4])],
            15 + i * 30,
            4 + Math.sin((i / 7) * Math.PI) * 4,
          ),
        ).join(""),
    );
  },
  eid_adha: () => {
    const c = C.eid_adha;
    return svg(
      240,
      36,
      `<path d="M0 3 Q120 12 240 3" fill="none" stroke="${c.gold}" stroke-width="1.5"/>` +
        ring(8, (_, i) =>
          g(
            [tri(-11, 0, 11, 0, 0, 22, i % 2 ? c.gold : c.green)],
            15 + i * 30,
            4 + Math.sin((i / 7) * Math.PI) * 4,
          ),
        ).join(""),
    );
  },
  christmas: () => {
    const c = C.christmas;
    return svg(
      240,
      36,
      ring(12, (_, i) =>
        g([{ el: [0, 0, 26, 14], fill: i % 2 ? c.green : c.dark }], 10 + i * 20, 8),
      ).join("") +
        [
          [24, c.red],
          [72, c.gold],
          [120, c.red],
          [168, c.gold],
          [216, c.red],
        ]
          .map(([x, f]) => g([{ rc: [0, -5, 3, 4], fill: c.gold }, circle(0, 2, 5, f)], x, 22))
          .join(""),
    );
  },
  summer: () => {
    const c = C.summer;
    return svg(
      240,
      36,
      `<path d="M0 10 Q30 0 60 10 T120 10 T180 10 T240 10 V0 H0Z" fill="${c.sea}" fill-opacity="0.8"/><path d="M0 18 Q30 8 60 18 T120 18 T180 18 T240 18" fill="none" stroke="${c.sea}" stroke-opacity="0.45" stroke-width="3"/>` +
        [40, 160].map((x) => g([circle(0, 0, 3, c.white)], x, 6)).join(""),
    );
  },
  winter: () => {
    const c = C.winter;
    return svg(
      240,
      36,
      `<rect width="240" height="6" fill="${c.white}"/>` +
        ring(12, (_, i) =>
          g([tri(-5, 0, 5, 0, 0, 10 + ((i * 7) % 5) * 4, c.ice)], 10 + i * 20, 5),
        ).join(""),
    );
  },
};

/** 24 × 24 icon for buttons. */
const button = {
  ramadan: () =>
    svg(
      24,
      24,
      g([crescent(0, 0, 8, C.ramadan.gold)], 11, 12) +
        g([star(0, 0, 3.4, 1.4, 5, C.ramadan.gold)], 19, 6),
    ),
  eid_fitr: () => svg(24, 24, g(scaled(art.eid_fitr().base, 0.36), 12, 13)),
  eid_adha: () => svg(24, 24, g(scaled(art.eid_adha().base, 0.34), 11, 12)),
  christmas: () => svg(24, 24, g(scaled(art.christmas().base, 0.34), 12, 12)),
  summer: () =>
    svg(
      24,
      24,
      g(
        [
          ...ring(8, (a) => ({
            pt: [
              [Math.cos(a - 0.2) * 6, Math.sin(a - 0.2) * 6],
              [Math.cos(a) * 11, Math.sin(a) * 11],
              [Math.cos(a + 0.2) * 6, Math.sin(a + 0.2) * 6],
            ],
            fill: C.summer.sun,
          })),
          circle(0, 0, 6, C.summer.sun),
        ],
        12,
        12,
      ),
    ),
  winter: () => svg(24, 24, g(flake(10, C.winter.ice), 12, 12)),
};

/** 320 × 140 illustration: backdrop + the card art, large. */
function banner(key) {
  const base = art[key]().base;
  const back = {
    ramadan:
      `<rect width="320" height="140" rx="24" fill="${C.ramadan.night}"/>` +
      ring(9, (_, i) =>
        g([star(0, 0, 3, 1.2, 4, C.ramadan.gold)], 24 + i * 34, 20 + ((i * 37) % 90)),
      ).join("") +
      g(scaled(lantern(C.ramadan.red, C.ramadan.cream, C.ramadan.gold), 0.9), 60, 50) +
      g(scaled(lantern(C.ramadan.teal, C.ramadan.cream, C.ramadan.gold), 0.75), 262, 40),
    eid_fitr:
      `<rect width="320" height="140" rx="24" fill="${C.eid_fitr.cream}"/>` +
      ring(14, (_, i) =>
        g(
          [
            {
              rc: [0, 0, 8, 4, 1],
              fill: [C.eid_fitr.pink, C.eid_fitr.mint, C.eid_fitr.yellow, C.eid_fitr.violet][i % 4],
            },
          ],
          18 + i * 21,
          16 + ((i * 53) % 108),
        ),
      ).join(""),
    eid_adha:
      `<rect width="320" height="140" rx="24" fill="${C.eid_adha.sky}"/><path d="M0 112 Q160 88 320 112 V140 H0Z" fill="${C.eid_adha.green}" fill-opacity="0.35"/>` +
      g([star(0, 0, 18, 11, 8, C.eid_adha.gold, 70)], 56, 40) +
      g([star(0, 0, 12, 7, 8, C.eid_adha.green, 50)], 268, 34),
    christmas:
      `<rect width="320" height="140" rx="24" fill="${C.christmas.dark}"/>` +
      ring(16, (_, i) =>
        g([circle(0, 0, 2 + (i % 3), C.christmas.white, 80)], 14 + i * 19, 12 + ((i * 41) % 112)),
      ).join(""),
    summer:
      `<rect width="320" height="140" rx="24" fill="${C.summer.sand}"/><path d="M0 70 Q40 58 80 70 T160 70 T240 70 T320 70 V0 H0Z" fill="${C.summer.sea}" fill-opacity="0.8"/>` +
      g([circle(0, 0, 18, C.summer.sun)], 264, 34),
    winter:
      `<rect width="320" height="140" rx="24" fill="${C.winter.navy}"/><path d="M0 110 Q80 96 160 110 T320 108 V140 H0Z" fill="${C.winter.white}"/>` +
      ring(10, (_, i) =>
        g(flake(4 + (i % 3) * 2, C.winter.white, 80), 20 + i * 31, 18 + ((i * 29) % 70)),
      ).join(""),
  }[key];
  return svg(320, 140, back + g(base, 160, 74, 1.5));
}

/** 160 × 160 corner ornament for the menu book (top-left corner; mirrored by the renderer). */
function book(key) {
  const accent = {
    ramadan: C.ramadan.gold,
    eid_fitr: C.eid_fitr.pink,
    eid_adha: C.eid_adha.gold,
    christmas: C.christmas.red,
    summer: C.summer.sea,
    winter: C.winter.navy,
  }[key];
  const frame = `<path d="M8 150 V40 Q8 8 40 8 H150" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round"/><path d="M20 150 V48 Q20 20 48 20 H150" fill="none" stroke="${accent}" stroke-width="1.2" stroke-opacity="0.6"/>`;
  return svg(160, 160, frame + g(art[key]().base, 40, 40, 0.75));
}

/* ── Write ───────────────────────────────────────────────────────────────── */
const write = (key, file, content) => {
  const path = join(OUT, key, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof content === "string" ? content : JSON.stringify(content));
};

for (const key of Object.keys(C)) {
  seed = 7 + key.length * 131;
  const amb = ambient[key]();
  write(key, "ambient.json", lottie(`${key}-ambient`, AW, AH, AF, amb));
  write(key, "ambient.svg", poster(AW, AH, amb));
  const { card } = art[key]();
  write(key, "card.json", lottie(`${key}-card`, CW, CW, CF, card));
  write(key, "card.svg", poster(CW, CW, card));
  write(key, "background.svg", background[key]());
  write(key, "header.svg", header[key]());
  write(key, "button.svg", button[key]());
  write(key, "banner.svg", banner(key));
  write(key, "book.svg", book(key));
}
console.log(`occasion assets written to ${OUT}`);
