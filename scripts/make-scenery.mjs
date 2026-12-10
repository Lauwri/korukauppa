// Piirtää taustan hopeisen puun ja poron SVG-tiedostoiksi (public/scenery/).
// Kuviot ovat omaa käsialaa: laserleikatun metallin tyylinen elämänpuu ja poro.
// Aja uudelleen: node scripts/make-scenery.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

// --- pieni siemenellinen satunnaisluku, jotta puu on joka kerta sama ---
let seed = 20261224;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const rr = (a, b) => a + (b - a) * rnd();
const f = (n) => Math.round(n);
const RAD = Math.PI / 180;

/** Kapeneva oksa keskiviivan pisteistä. pts: [{x,y,w}] */
function limb(pts) {
  const left = [];
  const right = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    const h = pts[i].w / 2;
    left.push([pts[i].x + nx * h, pts[i].y + ny * h]);
    right.push([pts[i].x - nx * h, pts[i].y - ny * h]);
  }
  const all = [...left, ...right.reverse()];
  return smooth(all);
}

/** Pehmeä suljettu käyrä pisteiden kautta (Catmull-Rom -> Bezier). */
function smooth(p, tension = 0.5) {
  const n = p.length;
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = p[(i - 1 + n) % n];
    const p1 = p[i];
    const p2 = p[(i + 1) % n];
    const p3 = p[(i + 2) % n];
    const c1 = [p1[0] + ((p2[0] - p0[0]) * tension) / 3, p1[1] + ((p2[1] - p0[1]) * tension) / 3];
    const c2 = [p2[0] - ((p3[0] - p1[0]) * tension) / 3, p2[1] - ((p3[1] - p1[1]) * tension) / 3];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + 'Z';
}

/** Lehti: terävä kärki, pyöreä kanta. */
function leaf(x, y, angle, len, wid) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const P = (u, v) => `${f(x + u * c - v * s)} ${f(y + u * s + v * c)}`;
  return `M${P(0, 0)}C${P(len * 0.18, -wid)} ${P(len * 0.62, -wid * 0.72)} ${P(len, 0)}C${P(len * 0.62, wid * 0.72)} ${P(len * 0.18, wid)} ${P(0, 0)}Z`;
}

const paths = [];
const leaves = [];

/**
 * Kasvattaa oksan: se lähtee suuntaan `angle` ja kaartuu kohti suuntaa `toward`.
 * Oksasta haarautuu pienempiä oksia, ja ohuimpien päihin tulee lehtiä.
 */
function grow(x, y, angle, length, width, depth, toward = -90 * RAD, side = 1) {
  const steps = Math.max(6, Math.round(length / 40));
  const pts = [{ x, y, w: width }];
  let a = angle;
  const bend = ((toward - angle) * rr(0.55, 0.9)) / steps;
  const wobble = rr(0.02, 0.045) * (rnd() < 0.5 ? -1 : 1);
  const kids = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    a += bend + wobble * Math.sin(t * 6);
    x += Math.cos(a) * (length / steps);
    y += Math.sin(a) * (length / steps);
    const w = width * (1 - t) ** 0.8 + 6 * t;
    pts.push({ x, y, w, a });
  }
  paths.push(limb(pts));

  if (depth > 0) {
    const count = 2;
    for (let k = 0; k < count; k++) {
      const t = 0.34 + (k / count) * 0.6 + rr(-0.04, 0.04);
      const p = pts[Math.round(t * steps)];
      side = -side;
      const spread = rr(38, 62) * RAD * side;
      kids.push([p.x, p.y, p.a + spread, length * rr(0.44, 0.58) * (1 - t * 0.2), Math.max(9, p.w * 0.74), depth - 1, toward + side * rr(0.1, 0.5), side]);
    }
  }
  // lehdet: kärkeen aina, ohuille oksille myös varteen
  const tip = pts[pts.length - 1];
  leaves.push(leaf(tip.x, tip.y, tip.a + rr(-0.15, 0.15), rr(84, 108), rr(23, 29)));
  if (depth <= 1) {
    const n = depth === 0 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const t = depth === 0 ? 0.35 + k * 0.33 : 0.82;
      const p = pts[Math.round(t * steps)];
      side = -side;
      leaves.push(leaf(p.x, p.y, p.a + side * rr(40, 62) * RAD, rr(72, 96), rr(21, 27)));
    }
  }
  kids.forEach((k) => grow(...k));
}

// ---------------------------------------------------------------- puu
const W = 1300;
const H = 3200;
const GROUND = 3060;
const CX = 650;
const CROWN_Y = 1080;

// Runko: loiva S-mutka, levenee tyveä kohti.
const trunk = [];
const trunkAt = (y) => {
  const t = (GROUND - y) / (GROUND - CROWN_Y);
  return { x: CX + Math.sin(t * 5.2 + 0.4) * 52 * (0.35 + t * 0.65) - 10, t };
};
for (let y = GROUND + 20; y >= CROWN_Y - 10; y -= 40) {
  const { x, t } = trunkAt(y);
  const flare = Math.max(0, 1 - (GROUND - y) / 300);
  trunk.push({ x, y, w: 104 - 46 * Math.min(1, Math.max(0, t)) + flare * flare * 190 });
}
paths.push(limb(trunk));

// Maa: virtaava kiila rungon alla, kuten metallisessa seinäkoristeessa.
const ground = smooth([
  [70, GROUND + 58],
  [300, GROUND + 22],
  [520, GROUND - 4],
  [650, GROUND - 22],
  [790, GROUND - 2],
  [1010, GROUND + 14],
  [1240, GROUND + 30],
  [1040, GROUND + 62],
  [800, GROUND + 78],
  [560, GROUND + 96],
  [330, GROUND + 92],
]);

// Sivuoksat rungon varrella: vuorotellen vasemmalle ja oikealle.
const sideBranches = [
  [2640, -1, 440, 32],
  [2360, 1, 500, 34],
  [2080, -1, 540, 36],
  [1800, 1, 560, 38],
  [1540, -1, 560, 40],
  [1300, 1, 520, 38],
];
for (const [y, dir, len, w] of sideBranches) {
  const { x } = trunkAt(y);
  const start = (-90 + dir * rr(62, 76)) * RAD;
  grow(x + dir * 14, y, start, len, w, 1, (-90 + dir * rr(8, 30)) * RAD, dir);
}

// Latvus: runko haarautuu viuhkaksi.
const top = trunkAt(CROWN_Y);
for (const [deg, len, w] of [
  [-62, 620, 42],
  [-27, 720, 48],
  [5, 800, 52],
  [36, 720, 48],
  [66, 620, 42],
]) {
  grow(top.x + deg * 0.25, CROWN_Y + 20, (-90 + deg * 1.2) * RAD, len, w, 2, (-90 + deg * 0.25) * RAD, deg > 0 ? 1 : -1);
}

const silver = (id, x2, y2) => `
    <linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${x2}" y2="${y2}" spreadMethod="reflect">
      <stop offset="0" stop-color="#d9dcde"/>
      <stop offset="0.22" stop-color="#b4b9bd"/>
      <stop offset="0.45" stop-color="#e6e8ea"/>
      <stop offset="0.7" stop-color="#a9afb4"/>
      <stop offset="1" stop-color="#cfd3d6"/>
    </linearGradient>`;

const treeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 0 ${W + 300} ${H}" width="${W + 300}" height="${H}">
  <defs>${silver('s', 420, 300)}
  </defs>
  <use href="#t" fill="#6f777d" opacity="0.16" transform="translate(7 9)"/>
  <g id="t">
    <path d="${ground}"/>
    ${paths.map((d) => `<path d="${d}"/>`).join('')}
    <path d="${leaves.join('')}"/>
  </g>
  <use href="#t" fill="url(#s)"/>
</svg>
`;

mkdirSync('public/scenery', { recursive: true });
writeFileSync('public/scenery/puu.svg', treeSvg);
console.log('puu.svg', (treeSvg.length / 1024).toFixed(1), 'kB,', paths.length, 'oksaa,', leaves.length, 'lehteä');

// ---------------------------------------------------------------- poro
// Sivusta nähty poro, joka katsoo oikealle puuta kohti.
const L = (pts) => limb(pts.map(([x, y, w]) => ({ x, y, w })));
const deer = [];

// Vartalo, kaula ja pää yhtenä pehmeänä muotona.
deer.push(
  smooth([
    [140, 270],
    [200, 252],
    [280, 256],
    [345, 250],
    [374, 238],
    [410, 214],
    [440, 182],
    [466, 160],
    [492, 150],
    [520, 160],
    [552, 184],
    [582, 204],
    [588, 220],
    [570, 232],
    [540, 228],
    [514, 226],
    [498, 258],
    [492, 302],
    [478, 342],
    [450, 374],
    [380, 386],
    [300, 380],
    [230, 374],
    [180, 358],
    [138, 326],
    [126, 294],
  ]),
);
// Jalat: etujalat suorina, takajaloissa kinner.
deer.push(L([[436, 340, 64], [440, 420, 34], [436, 470, 25], [440, 540, 21], [442, 572, 24], [450, 590, 34]]));
deer.push(L([[400, 350, 56], [392, 425, 30], [384, 474, 23], [380, 545, 19], [380, 574, 22], [388, 590, 32]]));
deer.push(L([[178, 300, 100], [198, 380, 60], [174, 442, 31], [182, 520, 22], [186, 572, 24], [196, 590, 34]]));
deer.push(L([[222, 310, 84], [244, 386, 50], [226, 446, 28], [236, 524, 20], [242, 574, 22], [252, 590, 32]]));
// Häntä ja korva
const deerLeaves = [leaf(136, 280, 150 * RAD, 44, 17), leaf(476, 162, -150 * RAD, 46, 13)];
// Sarvet: pääkaari taakse ja ylös, kärjet eteen. Kaksi sarvea hieman eri asennoissa.
function antler(dx, dy, k) {
  const P = (pts) => L(pts.map(([x, y, w]) => [478 + (x - 478) * k + dx, 126 + (y - 126) * k + dy, w * k]));
  deer.push(P([[480, 130, 17], [462, 82, 14], [440, 30, 13], [430, -28, 12], [442, -80, 11], [470, -116, 9], [506, -132, 5]]));
  deer.push(P([[441, 34, 12], [412, 2, 10], [392, -40, 5]]));
  deer.push(P([[431, -24, 11], [402, -58, 9], [388, -100, 5]]));
  deer.push(P([[442, -78, 10], [428, -118, 8], [430, -152, 5]]));
  deer.push(P([[468, -114, 9], [474, -150, 7], [488, -176, 4]]));
  deer.push(P([[476, 112, 13], [504, 84, 11], [528, 62, 10], [548, 36, 5]]));
  deer.push(P([[526, 64, 9], [552, 60, 7], [572, 46, 4]]));
}
antler(8, 26, 1);
antler(36, 34, 0.9);
const deerGround = smooth([
  [40, 608],
  [170, 590],
  [320, 584],
  [470, 590],
  [600, 604],
  [470, 622],
  [300, 630],
  [150, 624],
]);

const deerSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -170 660 810" width="660" height="810">
  <defs>${silver('s', 260, 190)}
  </defs>
  <use href="#d" fill="#6f777d" opacity="0.16" transform="translate(5 6)"/>
  <g id="d">
    <path d="${deerGround}"/>
    ${deer.map((d) => `<path d="${d}"/>`).join('')}
    <path d="${deerLeaves.join('')}"/>
  </g>
  <use href="#d" fill="url(#s)"/>
</svg>
`;
writeFileSync('public/scenery/poro.svg', deerSvg);
console.log('poro.svg', (deerSvg.length / 1024).toFixed(1), 'kB');
