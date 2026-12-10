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

/** Kokoaa SVG:n: sama viiva kahdesti (pehmeä varjo ja hopealanka). */
function svg(viewBox, w, h, grad, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${w}" height="${h}" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <defs>
    ${silver(...grad)}
    <g id="a">${body}</g>
  </defs>
  <use href="#a" stroke="#4d555b" opacity="0.14" transform="translate(2.5 3.5)"/>
  <use href="#a" stroke="url(#s)"/>
</svg>
`;
}

// ---------------------------------------------------------------- kuuset ja maa
const TW = 1000;
const TH = 3200;
const GROUND = 3060;

function spruce(cx, topY, baseY, maxLen, phase) {
  const out = [];
  const xAt = (y) => {
    const t = (y - topY) / (baseY - topY);
    return cx + Math.sin(t * 3.1 + phase) * 16 * t;
  };
  // runko
  const trunk = [];
  for (let y = topY - 46; y <= baseY; y += 90) trunk.push([xAt(y), y]);
  trunk.push([xAt(baseY), baseY]);
  out.push(`<path stroke-width="7.5" d="${curve(trunk)}"/>`);

  // oksakerrokset: lyhyet ylhäällä, pitenevät alaspäin ja riippuvat kuin kuusen oksat
  const zone = (baseY - topY) * 0.64;
  let y = topY + 22;
  let gap = 36;
  const boughs = [];
  const ticks = [];
  while (y < topY + zone) {
    const frac = (y - topY) / zone;
    for (const side of [-1, 1]) {
      const y0 = y + rr(-10, 12);
      const x0 = xAt(y0);
      const len = (26 + maxLen * frac ** 0.82) * rr(0.8, 1.08);
      const drop = len * rr(0.34, 0.5);
      const pts = [
        [x0, y0],
        [x0 + side * len * 0.32, y0 + drop * 0.12],
        [x0 + side * len * 0.68, y0 + drop * 0.5],
        [x0 + side * len, y0 + drop],
        [x0 + side * (len + len * 0.07), y0 + drop - len * 0.035],
      ];
      boughs.push(curve(pts));
      // riippuvat havut oksan alla
      const n = Math.floor(len / 62);
      for (let k = 1; k <= n; k++) {
        const t = k / (n + 1);
        const bx = x0 + side * len * (0.25 + t * 0.7);
        const by = y0 + drop * (0.08 + t * 0.85);
        const tl = rr(18, 34) * (0.6 + frac * 0.6);
        ticks.push(`M${f(bx)} ${f(by)}q${f(side * tl * 0.1)} ${f(tl * 0.6)} ${f(side * tl * 0.42)} ${f(tl)}`);
      }
    }
    gap = 36 + frac * 58;
    y += gap * rr(0.9, 1.1);
  }
  out.push(`<path stroke-width="6" d="${boughs.join('')}"/>`);
  out.push(`<path stroke-width="5" d="${ticks.join('')}"/>`);

  // muutama kuiva oksantynkä paljaassa rungossa
  const stubs = [];
  for (let k = 0; k < 4; k++) {
    const ys = topY + zone + (baseY - topY - zone) * (0.1 + k * 0.2) + rr(-30, 30);
    const side = k % 2 ? 1 : -1;
    const l = rr(26, 54);
    stubs.push(`M${f(xAt(ys))} ${f(ys)}q${f(side * l * 0.6)} ${f(l * 0.02)} ${f(side * l)} ${f(l * 0.3)}`);
  }
  out.push(`<path stroke-width="5.5" d="${stubs.join('')}"/>`);
  return out.join('');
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

const trees = spruce(610, 170, GROUND - 2, 250, 0.4) + spruce(370, 980, GROUND + 4, 205, 2.2) + `<path stroke-width="6.5" d="${ground.join('')}"/>`;
const treeSvg = svg(`0 0 ${TW} ${TH}`, TW, TH, [380, 300], trees);

// ---------------------------------------------------------------- poro
// Sivusta nähty poro yhtenä ääriviivana: pää pystyssä, katse puihin päin.
const body = curve(
  [
    // selkä ja kaula
    [150, 268], [205, 256], [270, 258], [330, 252], [368, 240], [396, 214], [420, 180], [440, 150], [456, 128],
    // pää
    [470, 118], [492, 120], [518, 138], [544, 158], [556, 172], [548, 184], [524, 184], [500, 182],
    // kaulan etureuna ja rinta
    [486, 206], [474, 244], [462, 284], [452, 318],
    // lähempi etujalka
    [448, 356], [444, 400], [441, 440], [443, 470], [445, 512], [446, 538], [456, 556], [438, 560], [434, 540],
    [431, 510], [428, 470], [424, 440], [418, 404], [406, 378],
    // vatsa
    [396, 386], [350, 392], [300, 388], [262, 378], [246, 364],
    // lähempi takajalka: reisi, kinner ja sorkka
    [240, 384], [241, 410], [227, 444], [225, 480], [227, 518], [229, 540], [239, 556], [221, 560], [217, 540],
    [213, 514], [209, 480], [200, 440], [196, 404], [178, 366], [158, 328], [146, 298], [143, 280],
  ],
  true,
  0.55,
);
const farFront = curve([[400, 388], [392, 420], [386, 444], [385, 480], [385, 520], [386, 540], [394, 556], [378, 560], [374, 540], [372, 510], [372, 476], [374, 444], [378, 416], [380, 392]]);
const farHind = curve([[268, 382], [272, 412], [262, 446], [262, 482], [264, 520], [266, 540], [276, 556], [258, 560], [254, 540], [250, 514], [247, 480], [244, 452]]);
const ear = curve([[458, 126], [440, 108], [428, 104], [434, 120], [450, 134]]);
const tail = curve([[146, 282], [128, 292], [120, 308], [136, 306], [150, 298]]);
function antler(dx, dy, k) {
  const T = (pts) => curve(pts.map(([x, y]) => [480 + (x - 480) * k + dx, 134 + (y - 134) * k + dy]));
  return [
    T([[480, 134], [466, 90], [446, 40], [438, -14], [450, -64], [476, -98], [508, -112]]),
    T([[446, 40], [418, 8], [400, -32]]),
    T([[438, -14], [410, -48], [398, -88]]),
    T([[450, -64], [436, -102], [438, -134]]),
    T([[476, -98], [482, -132], [494, -156]]),
    T([[478, 118], [506, 92], [530, 70], [548, 46]]),
    T([[530, 70], [554, 66], [572, 52]]),
  ].join('');
}
const deerGround = curve([[80, 580], [200, 570], [330, 566], [470, 570], [590, 580]]);
const deer =
  `<path stroke-width="6" d="${farFront}${farHind}"/>` +
  `<path stroke-width="7" d="${body}"/>` +
  `<path stroke-width="6" d="${ear}${tail}"/>` +
  `<path stroke-width="6" d="${antler(-12, -14, 1)}${antler(12, -8, 0.9)}"/>` +
  `<path stroke-width="6" d="${deerGround}"/>` +
  `<circle cx="504" cy="146" r="2" stroke-width="5"/>`;
const deerSvg = svg('0 -200 660 800', 660, 800, [240, 190], deer);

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
for (let i = 0; i < 18; i++) {
  const y = 70 + (i / 18) * (SH - 180) + rr(-40, 40);
  const x = i % 2 ? rr(40, 420) : rr(560, 960);
  stars.push(star(x, y, rr(11, 24)));
  if (i % 3 === 0) dots.push(`<circle cx="${f(x + rr(-120, 120))}" cy="${f(y + rr(50, 110))}" r="2.4"/>`);
}
const starSvg = svg(`0 0 ${SW} ${SH}`, SW, SH, [300, 260], `<path stroke-width="4" d="${stars.join('')}"/><g stroke-width="5">${dots.join('')}</g>`);

mkdirSync('public/scenery', { recursive: true });
writeFileSync('public/scenery/puu.svg', treeSvg);
writeFileSync('public/scenery/poro.svg', deerSvg);
writeFileSync('public/scenery/tahdet.svg', starSvg);
for (const [n, s] of [['puu', treeSvg], ['poro', deerSvg], ['tahdet', starSvg]]) console.log(`${n}.svg`, (s.length / 1024).toFixed(1), 'kB');
