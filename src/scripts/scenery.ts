// Parallaksi: taustan talvimaisema liikkuu koko sivun matkan hitaammin kuin sisältö, ja sen kerrokset
// (tähdet, kaukaiset vaarat, kuuset ja poro, etualan lehdet) kukin omaa vauhtiaan.
// Kun maisema on liukunut ohi, sama maisema tulee alhaalta uudelleen: liike ei lopu kesken pitkälläkään sivulla.
// Lisäksi kuvien ja osioiden hopeiset lehtikoristeet leijuvat hieman sisällön perässä.
// Vain transform ja translate muuttuvat, joten liike pysyy kevyenä myös puhelimessa.

interface LayerData {
  name: string;
  ratio: number;
  sources: { media: string; type: string; srcset: string; sizes: string }[];
  src: string;
}
interface Layer {
  ratio: number;
  copies: HTMLImageElement[];
}

const box = document.querySelector<HTMLElement>('[data-backdrop]');
const drifters = Array.from(document.querySelectorAll<HTMLElement>('[data-drift]'));
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
// Taustan vauhti suhteessa vieritykseen. Lopullinen vauhti sovitetaan sivun pituuteen (ks. pace).
const SPEED = 0.26;

if (box) {
  const scene = JSON.parse(box.dataset.scene || '{}') as { period?: number; layers?: LayerData[] };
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

  // Kerrokset rakennetaan vasta, kun liike on sallittu. Jokaisesta kerroksesta on kaksi kappaletta:
  // parhaillaan näkyvä maisema ja sen alta seuraavaksi tuleva.
  const build = () => {
    if (built || !scene.layers?.length) return;
    built = true;
    const images: HTMLImageElement[] = [];
    for (const data of scene.layers) {
      const layer: Layer = { ratio: data.ratio, copies: [] };
      for (let i = 0; i < 2; i++) {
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
        layer.copies.push(img);
        images.push(img);
      }
      layers.push(layer);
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

  // Vauhti sovitetaan niin, että sivun lopun aukiolla on kohdallaan kokonainen maisema.
  // Mitat luetaan taustan omasta korkeudesta (lvh), joka ei muutu, kun puhelimen osoitepalkki piiloutuu.
  let paceKey = '';
  let paceValue = SPEED;
  const pace = (period: number) => {
    const full = box.offsetHeight;
    const page = document.documentElement.scrollHeight;
    const key = `${period.toFixed(1)}/${full}/${page}`;
    if (key === paceKey) return paceValue;
    paceKey = key;
    paceValue = SPEED;
    const clearing = document.querySelector<HTMLElement>('.clearing');
    if (!clearing) return paceValue;
    const top = document.querySelector<HTMLElement>('.header')?.offsetHeight ?? 0;
    const target = Math.min(page - full, clearing.offsetTop - top - Math.max(0, (full - top - clearing.offsetHeight) / 2));
    const rounds = Math.round((SPEED * target) / period);
    const speed = rounds >= 1 && target > 0 ? (rounds * period) / target : SPEED;
    if (speed >= 0.16 && speed <= 0.42) paceValue = speed;
    return paceValue;
  };

  const draw = () => {
    queued = false;
    if (!active) return;
    const view = window.innerHeight;
    const y = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
    if (ready && layers.length) {
      // Maiseman korkeus ikkunassa ja toistojen väli (maisema + siirtymäkaista).
      const height = layers[layers.length - 1].copies[0].offsetHeight;
      const period = height * (scene.period || 1.1);
      const moved = (pace(period) * y) / period;
      const part = moved - Math.floor(moved);
      layers.forEach((layer, index) => {
        // Sama osuus matkasta kaikille, mutta etualan matka on pidempi: siitä syntyy syvyys.
        const step = period * layer.ratio;
        // Taustan toistot limittyvät pikselin verran, jottei niiden väliin jää hiusviivaa.
        const lap = index === 0 ? 1 : 0;
        layer.copies[0].style.transform = `translate3d(0, ${(-part * step).toFixed(2)}px, 0)`;
        layer.copies[1].style.transform = `translate3d(0, ${((1 - part) * step - lap).toFixed(2)}px, 0)`;
      });
      state = `kerrokset liikkuvat, vieritys ${Math.round(y)}, tausta ${Math.round(-part * period)}`;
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
