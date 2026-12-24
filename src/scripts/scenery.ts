// Parallaksi: taustan talvimaisema näkyy kerran, ja vierittäessä sivu kulkee hitaasti sen sisään.
// Kerrokset (kaukaiset vaarat, tähdet, kuuset ja poro, etualan lehdet) kasvavat ja nousevat kukin omaa
// vauhtiaan koko sivun matkan: kaukaiset vähän, läheiset paljon. Mikään ei toistu.
// Lisäksi kuvien ja osioiden hopeiset lehtikoristeet leijuvat hieman sisällön perässä.
//
// Suorituskyky: liike annetaan selaimelle vieritykseen sidottuina animaatioina (ScrollTimeline ja
// ViewTimeline), kun selain osaa ne (Chrome, Edge, Safari 26 ja uudemmat). Silloin selain laskee
// liikkeen itse vierityksen tahdissa, eikä skripti tee vierittäessä mitään. Muuten (esim. Firefox)
// käytetään vanhaa tapaa: skripti siirtää kerroksia kerran ruudunpäivitystä kohden. Molemmat tavat
// antavat täsmälleen saman lopputuloksen.

interface Motion {
  zoom: number;
  lift: number;
  focus: number;
}
interface LayerData {
  name: string;
  tall: Motion;
  wide: Motion;
  sources: { media: string; type: string; srcset: string; sizes: string }[];
  src: string;
}
interface Layer {
  data: LayerData;
  picture: HTMLElement;
  img: HTMLImageElement;
  origin: string;
  anim?: Animation;
}
interface Drifter {
  el: HTMLElement;
  frame: HTMLElement;
  rate: number;
  up: number;
  down: number;
  anim?: Animation;
}

// Vieritykseen sidotut aikajanat. TypeScriptin DOM-tyypeissä niitä ei vielä ole.
type TimelineCtor = new (options: Record<string, unknown>) => AnimationTimeline;
const ScrollTimelineCtor = (window as unknown as { ScrollTimeline?: TimelineCtor }).ScrollTimeline;
const ViewTimelineCtor = (window as unknown as { ViewTimeline?: TimelineCtor }).ViewTimeline;
const linked = Boolean(ScrollTimelineCtor && ViewTimelineCtor);

const box = document.querySelector<HTMLElement>('[data-backdrop]');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
// Lyhyellä sivulla matka maiseman sisään jää kesken: koko matkaan tarvitaan vähintään näin monta ikkunallista.
const MIN_SCREENS = 4.5;

const drifters: Drifter[] = Array.from(document.querySelectorAll<HTMLElement>('[data-drift]')).flatMap((el) =>
  el.parentElement
    ? [
        {
          el,
          frame: el.parentElement,
          rate: Number(el.dataset.drift) || 0.06,
          up: Number(el.dataset.driftUp) || 26,
          down: Number(el.dataset.driftDown) || 26,
        },
      ]
    : [],
);

// Koristeen siirtymä, kun sen kehyksen keskikohta on fromCentre pikseliä ikkunan keskikohdan alapuolella.
const driftAt = (d: Drifter, fromCentre: number) => Math.min(d.down, Math.max(-d.up, -fromCentre * d.rate));

// Kerroksen asento, kun matkasta on kuljettu progress (0 sivun alussa, 1 lopussa).
const pose = (motion: Motion, full: number, progress: number) =>
  `translate3d(0, ${(-motion.lift * full * progress).toFixed(2)}px, 0) scale(${(1 + motion.zoom * progress).toFixed(4)})`;

if (box) {
  const scene = JSON.parse(box.dataset.scene || '{}') as { portrait?: string; layers?: LayerData[] };
  const portrait = window.matchMedia(scene.portrait || '(max-aspect-ratio: 1/1)');
  const root = document.documentElement;
  const layers: Layer[] = [];
  const near = new Set<Drifter>();
  const byEl = new Map(drifters.map((d) => [d.el, d]));
  let active = false;
  let queued = false;
  let built = false;
  let ready = false;
  // Vianetsintä: osoitteen perään ?parallaksi näyttää ruudun alareunassa, mitä tausta tekee.
  const probe = /[?&]parallaksi\b/.test(window.location.search) ? document.createElement('output') : null;
  let state = 'odottaa';
  if (probe) {
    probe.style.cssText =
      'position:fixed;left:0;right:0;bottom:0;z-index:99;padding:0.5rem 0.75rem;font:14px/1.4 system-ui,sans-serif;color:#fff;background:rgb(20 40 30 / 0.92)';
    document.body.append(probe);
  }
  const report = () => {
    if (probe) probe.textContent = `Parallaksi: ${calm.matches ? 'pois, koska laitteessa on Vähennä liikettä päällä' : state}`;
  };

  // Matkan pituus pikseleinä. Taustan oma korkeus (lvh) ei muutu, kun puhelimen osoitepalkki piiloutuu.
  const measure = () => {
    const full = box.offsetHeight;
    return { full, range: Math.max(1, root.scrollHeight - full, full * MIN_SCREENS) };
  };

  // Kasvun keskipiste. Huojunta tehdään kuvan kehyksessä (picture), joten sen keskipiste asetetaan samaan kohtaan.
  const place = (layer: Layer, motion: Motion) => {
    const origin = `50% ${motion.focus * 100}%`;
    if (layer.origin === origin) return;
    layer.origin = origin;
    layer.img.style.transformOrigin = origin;
    layer.picture.style.transformOrigin = `50% calc((100% - var(--hc)) / 2 + var(--hc) * ${motion.focus})`;
  };

  // ---------- Vieritykseen sidotut animaatiot ----------

  const sceneTimeline = linked && ScrollTimelineCtor ? new ScrollTimelineCtor({ source: root, axis: 'block' }) : null;

  // Kerrokset: aikajana kulkee 0:sta 1:een koko vieritysmatkan. Matka maiseman sisään on valmis kohdassa
  // range / max; lyhyellä sivulla se jää kesken samaan kohtaan kuin ennenkin.
  const layerFrames = (motion: Motion, full: number, range: number): Keyframe[] => {
    const max = Math.max(1, root.scrollHeight - root.clientHeight);
    const done = range / max;
    if (done >= 1) return [{ transform: pose(motion, full, 0) }, { transform: pose(motion, full, max / range) }];
    return [
      { offset: 0, transform: pose(motion, full, 0) },
      { offset: done, transform: pose(motion, full, 1) },
      { offset: 1, transform: pose(motion, full, 1) },
    ];
  };

  // Koristeet: kehyksen näkyvyyden aikajana (cover) on 0, kun kehys tulee ikkunan alareunasta, ja 1, kun se
  // poistuu yläreunasta. inset 0: aikajana ei saa huomioida sivun scroll-padding-arvoa. Siirtymä on sillä matkalla suora viiva, joka rajataan ylä- ja alarajaan.
  const drifterFrames = (d: Drifter): Keyframe[] => {
    const half = (root.clientHeight + d.frame.offsetHeight) / 2;
    const at = (p: number) => driftAt(d, (1 - 2 * p) * half);
    const span = half * d.rate;
    const points = new Set([0, 1]);
    if (span > 0) {
      points.add(Math.min(1, Math.max(0, (1 - d.up / span) / 2)));
      points.add(Math.min(1, Math.max(0, (1 + d.down / span) / 2)));
    }
    return [...points].sort((a, b) => a - b).map((p) => ({ offset: p, translate: `0 ${at(p).toFixed(2)}px` }));
  };

  const linkLayers = () => {
    if (!sceneTimeline || !ready) return;
    const { full, range } = measure();
    const tall = portrait.matches;
    for (const layer of layers) {
      const motion = tall ? layer.data.tall : layer.data.wide;
      place(layer, motion);
      const frames = layerFrames(motion, full, range);
      if (layer.anim) (layer.anim.effect as KeyframeEffect).setKeyframes(frames);
      else layer.anim = layer.img.animate(frames, { timeline: sceneTimeline, fill: 'both', easing: 'linear' } as KeyframeAnimationOptions);
    }
    state = 'kerrokset liikkuvat (selain hoitaa liikkeen)';
  };

  const linkDrifters = () => {
    if (!ViewTimelineCtor) return;
    for (const d of drifters) {
      const frames = drifterFrames(d);
      if (d.anim) (d.anim.effect as KeyframeEffect).setKeyframes(frames);
      else {
        const timeline = new ViewTimelineCtor({ subject: d.frame, axis: 'block', inset: '0px' });
        d.anim = d.el.animate(frames, { timeline, fill: 'both', easing: 'linear' } as KeyframeAnimationOptions);
      }
    }
  };

  const unlink = () => {
    for (const item of [...layers, ...drifters]) {
      item.anim?.cancel();
      item.anim = undefined;
    }
  };

  // Mitat muuttuvat vain, kun ikkunan koko tai sivun pituus muuttuu: silloin animaatiot lasketaan uudelleen.
  const resized = 'ResizeObserver' in window ? new ResizeObserver(() => request()) : null;

  // ---------- Varatapa: skripti liikuttaa kerroksia ----------

  // Vain näkyvillä olevia koristeita liikutetaan.
  const watcher =
    !linked && 'IntersectionObserver' in window
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              const d = byEl.get(entry.target as HTMLElement);
              if (!d) continue;
              if (entry.isIntersecting) near.add(d);
              else near.delete(d);
            }
            request();
          },
          { rootMargin: '25% 0px' },
        )
      : null;

  const drawByScript = () => {
    const view = window.innerHeight;
    const y = Math.max(0, window.scrollY || root.scrollTop || 0);
    // Ensin luetaan kaikki mitat ja vasta sitten kirjoitetaan tyylit, jottei selain joudu laskemaan
    // sivun asettelua uudelleen kesken ruudunpäivityksen.
    const shifts = [...near].map((d) => {
      const rect = d.frame.getBoundingClientRect();
      return [d, driftAt(d, rect.top + rect.height / 2 - view / 2)] as const;
    });
    if (ready && layers.length) {
      const { full, range } = measure();
      // 0 sivun alussa, 1 sivun lopussa.
      const progress = Math.min(1, y / range);
      const tall = portrait.matches;
      for (const layer of layers) {
        const motion = tall ? layer.data.tall : layer.data.wide;
        place(layer, motion);
        layer.img.style.transform = pose(motion, full, progress);
      }
      state = `kerrokset liikkuvat, vieritys ${Math.round(y)}, matkasta ${Math.round(progress * 100)} %`;
    }
    for (const [d, shift] of shifts) d.el.style.translate = `0 ${shift.toFixed(1)}px`;
  };

  // ---------- Yhteinen ----------

  // Kerrokset rakennetaan vasta, kun liike on sallittu.
  const build = () => {
    if (built || !scene.layers?.length) return;
    built = true;
    const images: HTMLImageElement[] = [];
    for (const data of scene.layers) {
      const picture = document.createElement('picture');
      picture.className = `layer layer--${data.name}`;
      for (const source of data.sources) {
        const el = document.createElement('source');
        if (source.media) el.media = source.media;
        el.type = source.type;
        el.sizes = source.sizes;
        el.srcset = source.srcset;
        picture.append(el);
      }
      const img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      picture.append(img);
      img.src = data.src;
      box.append(picture);
      layers.push({ data, picture, img, origin: '' });
      images.push(img);
    }
    // Vaihto tehdään kerralla, kun kaikki kerrokset on ladattu, jottei mikään ilmesty erikseen.
    let waiting = images.length;
    let failed = false;
    const done = () => {
      if (--waiting > 0 || failed) return;
      ready = true;
      state = 'kerrokset ladattu';
      // Animaatiot ovat paikallaan ennen kuin kerrokset tulevat näkyviin.
      draw();
      if (active) root.classList.add('layered');
      report();
    };
    for (const img of images) {
      if (img.complete && img.naturalWidth > 0) done();
      else {
        img.addEventListener('load', done, { once: true });
        // Jos jokin kerros ei lataudu, pysytään yhtenäisessä, paikallaan pysyvässä kuvassa.
        img.addEventListener(
          'error',
          () => {
            failed = true;
            state = 'kerroskuva ei latautunut, tausta pysyy paikallaan';
            report();
          },
          { once: true },
        );
      }
    }
  };

  const draw = () => {
    queued = false;
    if (!active) return;
    if (linked) {
      linkLayers();
      linkDrifters();
    } else drawByScript();
    report();
  };

  const request = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };

  const start = () => {
    active = !calm.matches;
    root.classList.toggle('parallax', active);
    root.classList.toggle('layered', active && ready);
    if (active) {
      if (linked) {
        resized?.observe(root);
        drifters.forEach((d) => resized?.observe(d.frame));
      } else if (watcher) drifters.forEach((d) => watcher.observe(d.el));
      else drifters.forEach((d) => near.add(d));
      if (!built) state = 'ladataan kerroksia';
      build();
      draw();
    } else {
      // Liike pois: yhtenäinen, paikallaan pysyvä kuva.
      watcher?.disconnect();
      resized?.disconnect();
      unlink();
      near.clear();
      drifters.forEach((d) => (d.el.style.translate = ''));
    }
    report();
  };

  // Varatavassa jokainen vieritys piirretään. Vieritykseen sidotut animaatiot tarvitsevat vain kokomuutokset
  // (ja vianetsintärivin päivityksen).
  if (!linked || probe) window.addEventListener('scroll', linked ? report : request, { passive: true });
  window.addEventListener('resize', request);
  window.addEventListener('load', request);
  portrait.addEventListener('change', request);
  calm.addEventListener('change', start);
  start();
}
