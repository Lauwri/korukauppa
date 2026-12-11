// Parallaksi: taustan talvimaisema näkyy kerran, ja vierittäessä sivu kulkee hitaasti sen sisään.
// Kerrokset (kaukaiset vaarat, tähdet, kuuset ja poro, etualan lehdet) kasvavat ja nousevat kukin omaa
// vauhtiaan koko sivun matkan: kaukaiset vähän, läheiset paljon. Mikään ei toistu.
// Lisäksi kuvien ja osioiden hopeiset lehtikoristeet leijuvat hieman sisällön perässä.
// Vain transform ja translate muuttuvat, joten liike pysyy kevyenä myös puhelimessa.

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
  img: HTMLImageElement;
  origin: string;
}

const box = document.querySelector<HTMLElement>('[data-backdrop]');
const drifters = Array.from(document.querySelectorAll<HTMLElement>('[data-drift]'));
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
// Lyhyellä sivulla matka maiseman sisään jää kesken: koko matkaan tarvitaan vähintään näin monta ikkunallista.
const MIN_SCREENS = 4.5;

if (box) {
  const scene = JSON.parse(box.dataset.scene || '{}') as { portrait?: string; layers?: LayerData[] };
  const portrait = window.matchMedia(scene.portrait || '(max-aspect-ratio: 1/1)');
  const layers: Layer[] = [];
  const near = new Set<HTMLElement>();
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

  // Vain näkyvillä olevia koristeita liikutetaan.
  const watcher =
    'IntersectionObserver' in window
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              const el = entry.target as HTMLElement;
              if (entry.isIntersecting) near.add(el);
              else near.delete(el);
            }
            request();
          },
          { rootMargin: '25% 0px' },
        )
      : null;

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
      layers.push({ data, img, origin: '' });
      images.push(img);
    }
    // Vaihto tehdään kerralla, kun kaikki kerrokset on ladattu, jottei mikään ilmesty erikseen.
    let waiting = images.length;
    let failed = false;
    const done = () => {
      if (--waiting > 0 || failed) return;
      ready = true;
      state = 'kerrokset ladattu';
      if (active) document.documentElement.classList.add('layered');
      request();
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
    const view = window.innerHeight;
    const y = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
    if (ready && layers.length) {
      // Taustan oma korkeus (lvh) ei muutu, kun puhelimen osoitepalkki piiloutuu.
      const full = box.offsetHeight;
      const range = Math.max(1, document.documentElement.scrollHeight - full, full * MIN_SCREENS);
      // 0 sivun alussa, 1 sivun lopussa.
      const progress = Math.min(1, y / range);
      const tall = portrait.matches;
      for (const layer of layers) {
        const motion = tall ? layer.data.tall : layer.data.wide;
        const origin = `50% ${motion.focus * 100}%`;
        if (layer.origin !== origin) layer.img.style.transformOrigin = layer.origin = origin;
        const rise = (-motion.lift * full * progress).toFixed(2);
        const scale = (1 + motion.zoom * progress).toFixed(4);
        layer.img.style.transform = `translate3d(0, ${rise}px, 0) scale(${scale})`;
      }
      state = `kerrokset liikkuvat, vieritys ${Math.round(y)}, matkasta ${Math.round(progress * 100)} %`;
    }
    for (const el of near) {
      const frame = el.parentElement;
      if (!frame) continue;
      const rect = frame.getBoundingClientRect();
      const fromCentre = rect.top + rect.height / 2 - view / 2;
      const rate = Number(el.dataset.drift) || 0.06;
      const up = Number(el.dataset.driftUp) || 26;
      const down = Number(el.dataset.driftDown) || 26;
      const shift = Math.min(down, Math.max(-up, -fromCentre * rate));
      el.style.translate = `0 ${shift.toFixed(1)}px`;
    }
    report();
  };

  const request = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };

  const start = () => {
    active = !calm.matches;
    document.documentElement.classList.toggle('parallax', active);
    document.documentElement.classList.toggle('layered', active && ready);
    if (active) {
      if (watcher) drifters.forEach((el) => watcher.observe(el));
      else drifters.forEach((el) => near.add(el));
      if (!built) state = 'ladataan kerroksia';
      build();
      draw();
    } else {
      // Liike pois: yhtenäinen, paikallaan pysyvä kuva.
      watcher?.disconnect();
      near.clear();
      drifters.forEach((el) => (el.style.translate = ''));
    }
    report();
  };

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);
  window.addEventListener('load', request);
  calm.addEventListener('change', start);
  start();
}
