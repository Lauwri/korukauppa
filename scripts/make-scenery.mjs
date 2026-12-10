// Piirtää taustan hopeiset viivapiirrokset SVG-tiedostoiksi (public/scenery/):
// kaksi hoikkaa kuusta ja maan viiva, poro sekä tähtiä. Kuviot ovat omaa käsialaa,
// ja ne on piirretty yhtenä ohuena viivana kuin taivutetusta hopealangasta.
// Aja uudelleen: node scripts/make-scenery.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

// Siemenellinen satunnaisluku, jotta piirros on joka kerta sama.
let seed = 20261224;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const rr = (a, b) => a + (b - a) * rnd();
const f = (n) => Math.round(n * 10) / 10;

/** Pehmeä käyrä pisteiden kautta (Catmull-Rom -> Bezier). */
function curve(p, closed = false, tension = 0.5) {
  const n = p.length;
  const at = (i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1 = [p1[0] + ((p2[0] - p0[0]) * tension) / 3, p1[1] + ((p2[1] - p0[1]) * tension) / 3];
    const c2 = [p2[0] - ((p3[0] - p1[0]) * tension) / 3, p2[1] - ((p3[1] - p1[1]) * tension) / 3];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + (closed ? 'Z' : '');
}

/** Hopealangan sävyt: vaalea ja tumma vuorottelevat viistosti. */
const silver = (w, h) => `<linearGradient id="s" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="${h}" spreadMethod="reflect">
      <stop offset="0" stop-color="#aab0b5"/>
      <stop offset="0.3" stop-color="#7f878d"/>
      <stop offset="0.55" stop-color="#c3c8cc"/>
      <stop offset="0.8" stop-color="#8a9197"/>
      <stop offset="1" stop-color="#b4babf"/>
    </linearGradient>`;

/** Kokoaa SVG:n: sama viiva kahdesti (pehmeä varjo ja hopealanka). filled = täytetyt kuviot (tähdet). */
function svg(viewBox, w, h, grad, body, filled = false) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${w}" height="${h}" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <defs>
    ${silver(...grad)}
    <g id="a">${body}</g>
  </defs>
  <use href="#a" stroke="#4d555b" ${filled ? 'fill="#4d555b" ' : ''}opacity="0.14" transform="translate(2.5 3.5)"/>
  <use href="#a" stroke="url(#s)"${filled ? ' fill="url(#s)"' : ''}/>
</svg>
`;
}

// ---------------------------------------------------------------- kuuset ja maa
const TW = 1000;
const TH = 3200;
const GROUND = 3060;

/** Piste ja suunta pehmeällä käyrällä (lineaarinen likiarvo pisteiden välillä). */
function along(pts, t) {
  const seg = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
  const u = t * (pts.length - 1) - seg;
  const [a, b] = [pts[seg], pts[seg + 1]];
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
}

function spruce(cx, topY, baseY, maxLen, phase, scale = 1) {
  const out = [];
  const xAt = (y) => {
    const t = (y - topY) / (baseY - topY);
    return cx + Math.sin(t * 3.1 + phase) * 16 * t * scale;
  };
  // runko ja latvan kärki
  const trunk = [];
  for (let y = topY - 58 * scale; y <= baseY; y += 90 * scale) trunk.push([xAt(y), y]);
  trunk.push([xAt(baseY), baseY]);
  out.push(`<path stroke-width="${f(7.5 * scale)}" d="${curve(trunk)}"/>`);

  // oksakerrokset: lyhyet ylhäällä, pitenevät alaspäin. Jokainen oksa on pienten kaarten
  // ketju, josta riippuu havuja, kuten käsin piirretyssä kuusessa.
  const zone = (baseY - topY) * 0.66;
  let y = topY + 14 * scale;
  const boughs = [];
  const needles = [];
  while (y < topY + zone) {
    const frac = (y - topY) / zone;
    for (const side of [-1, 1]) {
      const y0 = y + rr(-9, 11) * scale;
      const x0 = xAt(y0);
      const len = (20 * scale + maxLen * frac ** 0.8) * rr(0.78, 1.1);
      const drop = len * rr(0.36, 0.52);
      const spine = [
        [x0, y0],
        [x0 + side * len * 0.3, y0 + drop * 0.1],
        [x0 + side * len * 0.66, y0 + drop * 0.48],
        [x0 + side * len, y0 + drop],
      ];
      // kaariketju oksan päällä
      const k = Math.max(2, Math.round(len / (40 * scale)));
      const sag = (7 + frac * 9) * scale;
      let d = `M${f(x0)} ${f(y0)}`;
      let prev = [x0, y0];
      for (let i = 1; i <= k; i++) {
        const p = along(spine, i / k);
        const mx = (prev[0] + p[0]) / 2;
        const my = (prev[1] + p[1]) / 2 + sag;
        d += `Q${f(mx)} ${f(my)} ${f(p[0])} ${f(p[1])}`;
        // havut riippuvat jokaisesta nivelestä
        const nl = rr(14, 26) * scale * (0.7 + frac * 0.7);
        needles.push(`M${f(p[0])} ${f(p[1])}q${f(side * nl * 0.05)} ${f(nl * 0.6)} ${f(side * nl * 0.35)} ${f(nl)}`);
        if (i < k && frac > 0.25) {
          const q = along(spine, (i - 0.5) / k);
          const n2 = nl * 0.7;
          needles.push(`M${f(q[0])} ${f(q[1] + sag * 0.5)}q${f(-side * n2 * 0.1)} ${f(n2 * 0.6)} ${f(side * n2 * 0.12)} ${f(n2)}`);
        }
        prev = p;
      }
      // kärki kääntyy hieman ylös ja haarautuu
      const tip = spine[3];
      d += `M${f(tip[0])} ${f(tip[1])}q${f(side * len * 0.05)} ${f(-len * 0.01)} ${f(side * len * 0.09)} ${f(-len * 0.05)}`;
      boughs.push(d);
    }
    y += (30 + frac * 52) * scale * rr(0.9, 1.1);
  }
  out.push(`<path stroke-width="${f(5.5 * scale)}" d="${boughs.join('')}"/>`);
  out.push(`<path stroke-width="${f(4.2 * scale)}" d="${needles.join('')}"/>`);

  // paljas runko: kuivia oksantynkiä ja kaarnan viiruja
  const marks = [];
  const bare = baseY - topY - zone;
  for (let k = 0; k < 5; k++) {
    const ys = topY + zone + bare * (0.06 + k * 0.17) + rr(-20, 20) * scale;
    const side = k % 2 ? 1 : -1;
    const l = rr(28, 60) * scale;
    marks.push(`M${f(xAt(ys))} ${f(ys)}q${f(side * l * 0.6)} ${f(l * 0.02)} ${f(side * l)} ${f(l * 0.34)}m${f(-side * l * 0.4)} ${f(-l * 0.2)}l${f(side * l * 0.22)} ${f(l * 0.3)}`);
  }
  for (let ys = topY + zone + 40 * scale; ys < baseY - 30 * scale; ys += rr(46, 84) * scale) {
    const side = rnd() < 0.5 ? -1 : 1;
    const l = rr(9, 16) * scale;
    marks.push(`M${f(xAt(ys) + side * 9 * scale)} ${f(ys)}q${f(side * l * 0.3)} ${f(l * 0.8)} ${f(side * l * 0.1)} ${f(l * 1.6)}`);
  }
  // juurten levenevä tyvi
  const bx = xAt(baseY);
  marks.push(`M${f(bx - 5 * scale)} ${f(baseY - 70 * scale)}q${f(-6 * scale)} ${f(52 * scale)} ${f(-34 * scale)} ${f(72 * scale)}`);
  marks.push(`M${f(bx + 5 * scale)} ${f(baseY - 60 * scale)}q${f(5 * scale)} ${f(44 * scale)} ${f(30 * scale)} ${f(62 * scale)}`);
  out.push(`<path stroke-width="${f(4.6 * scale)}" d="${marks.join('')}"/>`);
  return out.join('');
}

/** Heinätupsu maan viivalla. */
function tuft(x, y, s = 1) {
  let d = '';
  for (const [dx, h] of [[-14, 30], [-5, 46], [5, 38], [14, 26]]) d += `M${f(x + dx * 0.3 * s)} ${f(y)}q${f(dx * 0.2 * s)} ${f(-h * 0.6 * s)} ${f(dx * s)} ${f(-h * s)}`;
  return d;
}

const ground = [
  curve([
    [30, GROUND + 34],
    [180, GROUND + 14],
    [330, GROUND + 2],
    [520, GROUND - 6],
    [700, GROUND + 4],
    [850, GROUND + 20],
    [975, GROUND + 26],
  ]),
  curve([
    [120, GROUND + 78],
    [260, GROUND + 62],
    [420, GROUND + 58],
    [560, GROUND + 66],
  ]),
  curve([
    [640, GROUND + 60],
    [760, GROUND + 56],
    [880, GROUND + 64],
  ]),
];

const extras = [tuft(150, GROUND + 18), tuft(505, GROUND - 4, 0.8), tuft(905, GROUND + 22, 0.9), tuft(250, GROUND + 64, 0.7), tuft(735, GROUND + 58, 0.7)].join('');
const pebbles = [[210, GROUND + 40], [455, GROUND + 30], [690, GROUND + 28], [860, GROUND + 46], [600, GROUND + 92], [330, GROUND + 100]]
  .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2"/>`)
  .join('');
const trees =
  spruce(470, 170, GROUND - 4, 250, 0.4) +
  spruce(250, 980, GROUND + 6, 205, 2.2) +
  spruce(110, GROUND - 330, GROUND + 22, 62, 1.1, 0.5) + // pieni taimi
  `<path stroke-width="6.5" d="${ground.join('')}"/>` +
  `<path stroke-width="4.6" d="${extras}"/>` +
  `<g stroke-width="5">${pebbles}</g>`;
const treeSvg = svg(`0 0 ${TW} ${TH}`, TW, TH, [380, 300], trees);

// ---------------------------------------------------------------- poro
// Poro astelee oikealle pää pystyssä ja etujalka koholla. Piirretty avoimina viivoina
// kuin nopea kynäpiirros: selkä, vatsa, jalat, pää ja sarvet omina vetoinaan.
const deerLines = [
  // niska, selkä, lautanen ja takajalan takareuna
  curve([[452, 150], [438, 188], [416, 230], [386, 260], [332, 274], [272, 276], [224, 268], [192, 280], [176, 310], [172, 346], [178, 384], [158, 436], [169, 500], [176, 558]]),
  // takajalan etureuna (polvesta kintereeseen ja sorkkaan)
  curve([[234, 356], [230, 378], [212, 420], [180, 448], [186, 502], [190, 558]]),
  // takajalan sorkka
  curve([[176, 558], [174, 570], [194, 570], [190, 558]]),
  // vatsa
  curve([[234, 356], [288, 374], [350, 372], [398, 354]]),
  // kaulan etureuna ja rinta
  curve([[480, 164], [476, 198], [462, 238], [448, 282], [432, 322], [414, 350]]),
  // seisova etujalka
  curve([[414, 350], [420, 402], [416, 446], [420, 508], [424, 558]]),
  curve([[392, 362], [400, 404], [402, 446], [408, 508], [411, 558]]),
  curve([[411, 558], [408, 570], [428, 570], [424, 558]]),
  // pää: otsa, turpa ja leuka
  curve([[452, 150], [474, 128], [504, 112], [530, 104], [540, 114], [526, 128], [500, 142], [480, 164]]),
  // korva
  curve([[456, 146], [436, 130], [422, 132], [438, 150], [454, 158]]),
  // häntä
  curve([[192, 280], [176, 268], [166, 252], [180, 262], [196, 274]]),
];
const deerBack = [
  // taaempi takajalka astuu eteen
  curve([[250, 372], [266, 414], [256, 456], [272, 512], [283, 558], [281, 570], [264, 570], [268, 558], [257, 514], [240, 458], [244, 420]]),
  // taaempi etujalka koholla, polvi koukussa
  curve([[436, 330], [456, 362], [473, 394], [465, 432], [456, 462], [444, 460], [450, 428], [455, 398], [440, 370], [424, 350]]),
];
const deerDetail = [
  // lapa ja reisi
  curve([[412, 266], [398, 306], [400, 344]]),
  curve([[238, 288], [254, 320], [242, 352]]),
  // kaulan karvaa
  'M462 222q4 14-4 26M454 250q4 14-4 26M446 278q4 13-5 24',
  // kylkiviivoja
  'M300 300q14 6 30 2M318 322q14 6 30 2',
  // sieraimen ja suun viiva
  'M528 116q-8 6-18 6',
];
function antler(dx, dy, k) {
  const T = (pts) => curve(pts.map(([x, y]) => [462 + (x - 462) * k + dx, 134 + (y - 134) * k + dy]));
  return [
    T([[462, 134], [452, 96], [432, 52], [424, 4], [436, -40], [462, -68]]),
    T([[432, 52], [404, 28], [392, -8]]),
    T([[424, 4], [398, -22], [390, -58]]),
    T([[436, -40], [422, -78], [428, -104]]),
    T([[462, -68], [470, -100], [486, -118]]),
    T([[464, 124], [482, 96], [504, 78], [520, 54]]),
    T([[504, 78], [526, 76], [542, 64]]),
  ].join('');
}
const deerGround = [curve([[60, 590], [180, 576], [330, 570], [480, 576], [610, 590]]), curve([[150, 612], [280, 604], [400, 606]]), tuft(96, 588, 0.7), tuft(560, 584, 0.7)];
const deer =
  `<path stroke-width="5.5" d="${deerBack.join('')}"/>` +
  `<path stroke-width="7" d="${deerLines.join('')}"/>` +
  `<path stroke-width="4.5" d="${deerDetail.join('')}"/>` +
  `<path stroke-width="6" d="${antler(0, 0, 1)}${antler(18, 2, 0.9)}"/>` +
  `<path stroke-width="5.5" d="${deerGround.join('')}"/>` +
  `<circle cx="488" cy="134" r="2.2" stroke-width="5"/>`;
const deerSvg = svg('0 -170 660 800', 660, 800, [240, 190], deer);

// ---------------------------------------------------------------- tähdet
// Nelisakaraisia tähtiä koko matkan varrelle. Liikkuvat hitaammin kuin puut, joten ne jäävät kauemmas.
const SW = 1000;
const SH = 2600;
function star(x, y, r) {
  const q = r * 0.16;
  return `M${f(x)} ${f(y - r)}Q${f(x + q)} ${f(y - q)} ${f(x + r * 0.72)} ${f(y)}Q${f(x + q)} ${f(y + q)} ${f(x)} ${f(y + r)}Q${f(x - q)} ${f(y + q)} ${f(x - r * 0.72)} ${f(y)}Q${f(x - q)} ${f(y - q)} ${f(x)} ${f(y - r)}Z`;
}
const stars = [];
const dots = [];
for (let i = 0; i < 22; i++) {
  const y = 70 + (i / 22) * (SH - 180) + rr(-40, 40);
  const x = i % 2 ? rr(40, 430) : rr(560, 960);
  const big = i % 4 === 1;
  const r = big ? rr(30, 42) : rr(12, 22);
  stars.push(star(x, y, r));
  // pieni seuralainen ison tähden vieressä
  if (big) stars.push(star(x + rr(40, 70) * (rnd() < 0.5 ? -1 : 1), y + rr(36, 60), rr(8, 12)));
  if (i % 2 === 0) dots.push(`<circle cx="${f(x + rr(-130, 130))}" cy="${f(y + rr(50, 120))}" r="${f(rr(1.6, 3))}"/>`);
}
const starSvg = svg(`0 0 ${SW} ${SH}`, SW, SH, [300, 260], `<path stroke-width="1.5" d="${stars.join('')}"/><g stroke-width="3">${dots.join('')}</g>`, true);

mkdirSync('public/scenery', { recursive: true });
writeFileSync('public/scenery/puu.svg', treeSvg);
writeFileSync('public/scenery/poro.svg', deerSvg);
writeFileSync('public/scenery/tahdet.svg', starSvg);
for (const [n, s] of [['puu', treeSvg], ['poro', deerSvg], ['tahdet', starSvg]]) console.log(`${n}.svg`, (s.length / 1024).toFixed(1), 'kB');
